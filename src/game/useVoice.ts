import { useCallback, useEffect, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import type { RemotePlayer } from './useMultiplayer'
import type { Vec } from './types'
import { createVoiceFx } from './voiceFx'
import type { VoiceEffectId, VoiceFx } from './voiceFx'

/** World units. Full volume up close, fading to silence at HEAR_R. */
export const FULL_VOL_R = 70
export const HEAR_R = 300
const CONNECT_R = 340 // start a call a bit before you can hear them
const DROP_R = 420 // hang up a bit after you can't (hysteresis avoids flapping)
const TICK_MS = 250
const RETRY_COOLDOWN_MS = 4000
const RTC_CONFIG: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }

interface Peer {
  pc: RTCPeerConnection
  audio: HTMLAudioElement
  pending: RTCIceCandidateInit[] // ICE candidates that arrived before the remote description
}

interface Options {
  myId: string | null
  others: RemotePlayer[]
  posRef: MutableRefObject<Vec>
  sendSignal: (to: string, data: unknown) => void
  signalRef: MutableRefObject<((from: string, data: any) => void) | null>
}

export type Voice = ReturnType<typeof useVoice>

const volumeFor = (d: number) => {
  if (d <= FULL_VOL_R) return 1
  if (d >= HEAR_R) return 0
  const t = 1 - (d - FULL_VOL_R) / (HEAR_R - FULL_VOL_R)
  return t * t // quadratic falloff sounds more natural than linear
}

/**
 * Proximity voice chat: a WebRTC audio mesh where you only hold calls with nearby players
 * (so cost stays flat in a crowded room) and each remote voice's volume follows distance.
 * Signaling is relayed through the game's existing WebSocket.
 */
export function useVoice({ myId, others, posRef, sendSignal, signalRef }: Options) {
  const [enabled, setEnabled] = useState(false)
  const [muted, setMuted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hearing, setHearing] = useState(0)
  const [effect, setEffectState] = useState<VoiceEffectId>('normal')
  const [monitor, setMonitorState] = useState(false)
  const fxRef = useRef<VoiceFx | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const peersRef = useRef(new Map<string, Peer>())
  const cooldownRef = useRef(new Map<string, number>())
  const othersRef = useRef(others)
  othersRef.current = others
  const myIdRef = useRef(myId)
  myIdRef.current = myId
  const sendRef = useRef(sendSignal)
  sendRef.current = sendSignal

  const closePeer = useCallback((id: string, notify: boolean) => {
    const peer = peersRef.current.get(id)
    if (!peer) return
    peersRef.current.delete(id)
    cooldownRef.current.set(id, performance.now() + RETRY_COOLDOWN_MS)
    peer.pc.onicecandidate = null
    peer.pc.ontrack = null
    peer.pc.onconnectionstatechange = null
    peer.pc.close()
    peer.audio.srcObject = null
    if (notify) sendRef.current(id, { bye: true })
  }, [])

  const closeAll = useCallback(
    (notify: boolean) => {
      for (const id of Array.from(peersRef.current.keys())) closePeer(id, notify)
    },
    [closePeer],
  )

  const createPeer = useCallback(
    (id: string): Peer => {
      const pc = new RTCPeerConnection(RTC_CONFIG)
      const audio = new Audio()
      audio.autoplay = true
      audio.volume = 0
      const peer: Peer = { pc, audio, pending: [] }

      streamRef.current?.getTracks().forEach((t) => pc.addTrack(t, streamRef.current!))
      pc.onicecandidate = (e) => {
        if (e.candidate) sendRef.current(id, { candidate: e.candidate.toJSON() })
      }
      pc.ontrack = (e) => {
        audio.srcObject = e.streams[0] ?? new MediaStream([e.track])
        audio.play().catch(() => {})
      }
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (peersRef.current.get(id) === peer) closePeer(id, false)
        }
      }
      peersRef.current.set(id, peer)
      return peer
    },
    [closePeer],
  )

  // Incoming signaling from other players.
  useEffect(() => {
    signalRef.current = async (from, data) => {
      if (data.bye) {
        closePeer(from, false)
        return
      }
      if (!streamRef.current) {
        sendRef.current(from, { bye: true }) // voice is off here: tell them to stop trying
        return
      }
      try {
        if (data.desc?.type === 'offer') {
          closePeer(from, false)
          const peer = createPeer(from)
          await peer.pc.setRemoteDescription(data.desc)
          for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {})
          await peer.pc.setLocalDescription(await peer.pc.createAnswer())
          sendRef.current(from, { desc: peer.pc.localDescription })
        } else if (data.desc?.type === 'answer') {
          const peer = peersRef.current.get(from)
          if (!peer) return
          await peer.pc.setRemoteDescription(data.desc)
          for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {})
        } else if (data.candidate) {
          const peer = peersRef.current.get(from)
          if (!peer) return
          if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data.candidate).catch(() => {})
          else peer.pending.push(data.candidate)
        }
      } catch {
        closePeer(from, false)
      }
    }
    return () => {
      signalRef.current = null
    }
  }, [signalRef, closePeer, createPeer])

  // Proximity loop: connect/disconnect nearby players and set each voice's volume by distance.
  useEffect(() => {
    if (!enabled) return
    const tick = async () => {
      const me = posRef.current
      const id0 = myIdRef.current
      const present = new Set<string>()
      let audible = 0

      for (const o of othersRef.current) {
        present.add(o.id)
        const d = Math.hypot(o.x - me.x, o.y - me.y)
        const peer = peersRef.current.get(o.id)
        if (peer) {
          if (d > DROP_R) {
            closePeer(o.id, true)
          } else {
            const v = volumeFor(d)
            peer.audio.volume = v
            if (v > 0) audible++
          }
        } else if (
          id0 &&
          d < CONNECT_R &&
          id0 < o.id && // the lower id always makes the offer, so both sides never offer at once
          (cooldownRef.current.get(o.id) ?? 0) < performance.now()
        ) {
          try {
            const p = createPeer(o.id)
            await p.pc.setLocalDescription(await p.pc.createOffer({ offerToReceiveAudio: true }))
            sendRef.current(o.id, { desc: p.pc.localDescription })
          } catch {
            closePeer(o.id, false)
          }
        }
      }
      // Players who left the room or went silent: drop their calls.
      for (const id of Array.from(peersRef.current.keys())) if (!present.has(id)) closePeer(id, false)
      setHearing(audible)
    }
    const timer = window.setInterval(tick, TICK_MS)
    return () => window.clearInterval(timer)
  }, [enabled, posRef, closePeer, createPeer])

  // New socket (door transition / reconnect) = new identity: old calls are meaningless.
  useEffect(() => {
    closeAll(false)
    cooldownRef.current.clear()
  }, [myId, closeAll])

  const stopStream = () => {
    fxRef.current?.close() // stops the raw mic and closes the audio graph
    fxRef.current = null
    streamRef.current = null
  }

  const join = useCallback(async () => {
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Voice needs a secure (https) page and a browser with microphone support.')
      return
    }
    try {
      const raw = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      try {
        const fx = await createVoiceFx(raw)
        fxRef.current = fx
        streamRef.current = fx.stream // peers get the processed voice, not the raw mic
      } catch {
        streamRef.current = raw // voice effects unsupported here: plain voice still works
        setError('Voice effects are not supported in this browser.')
      }
      setEffectState('normal')
      setMonitorState(false)
      setMuted(false)
      setEnabled(true)
    } catch {
      setError('Microphone blocked. Allow mic access in your browser to use voice.')
    }
  }, [])

  const leave = useCallback(() => {
    closeAll(true)
    if (!fxRef.current) streamRef.current?.getTracks().forEach((t) => t.stop())
    stopStream()
    setEnabled(false)
    setHearing(0)
  }, [closeAll])

  const toggleMute = useCallback(() => {
    const next = !muted
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next))
    setMuted(next)
  }, [muted])

  const setEffect = useCallback((id: VoiceEffectId) => {
    fxRef.current?.setEffect(id)
    setEffectState(id)
  }, [])

  const toggleMonitor = useCallback(() => {
    const next = !monitor
    fxRef.current?.setMonitor(next)
    setMonitorState(next)
  }, [monitor])

  useEffect(
    () => () => {
      closeAll(true)
      if (!fxRef.current) streamRef.current?.getTracks().forEach((t) => t.stop())
      stopStream()
    },
    [closeAll],
  )

  return { enabled, muted, error, hearing, effect, monitor, join, leave, toggleMute, setEffect, toggleMonitor }
}
