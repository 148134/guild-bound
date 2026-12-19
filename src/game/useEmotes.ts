import { useCallback, useEffect, useRef, useState } from 'react'
import { EMOTE_COOLDOWN_MS, EMOTE_MS, SELF_EMOTE, emoteAsset, isEmote } from './emotes'
import type { EmoteId, EmoteMap } from './emotes'

const SOUND_KEY = 'guildbound:emote-sound'

/** Transient sticker state, audio and local cooldown shared by world and classroom views. */
export function useEmotes(scope: string) {
  const [active, setActive] = useState<EmoteMap>({})
  const [cooling, setCooling] = useState(false)
  const [sound, setSound] = useState(() => {
    try { return localStorage.getItem(SOUND_KEY) !== 'off' } catch { return true }
  })
  const soundRef = useRef(sound)
  soundRef.current = sound
  const nextAllowed = useRef(0)
  const sequence = useRef(0)
  const timers = useRef(new Map<string, number>())
  const cooldownTimer = useRef(0)
  const audio = useRef<HTMLAudioElement | null>(null)

  const toggleSound = useCallback(() => {
    const next = !soundRef.current
    soundRef.current = next
    setSound(next)
    if (!next) audio.current?.pause()
    try { localStorage.setItem(SOUND_KEY, next ? 'on' : 'off') } catch { /* private browsing */ }
  }, [])

  const show = useCallback((who: string, id: EmoteId, local: boolean) => {
    const seq = ++sequence.current
    window.clearTimeout(timers.current.get(who))
    setActive(prev => ({ ...prev, [who]: { id, sequence: seq } }))
    timers.current.set(who, window.setTimeout(() => {
      timers.current.delete(who)
      setActive(prev => {
        if (prev[who]?.sequence !== seq) return prev
        const next = { ...prev }
        delete next[who]
        return next
      })
    }, EMOTE_MS))

    // Limit concurrent audio so an active classroom cannot become a wall of noise.
    if (!soundRef.current || (!local && audio.current && !audio.current.paused && !audio.current.ended)) return
    audio.current?.pause()
    const clip = new Audio(emoteAsset(id, 'mp3'))
    clip.volume = local ? 0.7 : 0.5
    audio.current = clip
    void clip.play().catch(() => { /* browser may require a user gesture before playing remote audio */ })
  }, [])

  const receive = useCallback((who: unknown, id: unknown) => {
    if (typeof who !== 'string' || !who || who === SELF_EMOTE || !isEmote(id)) return
    show(who, id, false)
  }, [show])

  const trigger = useCallback((id: EmoteId, send: (id: EmoteId) => void) => {
    if (performance.now() < nextAllowed.current) return
    nextAllowed.current = performance.now() + EMOTE_COOLDOWN_MS
    setCooling(true)
    window.clearTimeout(cooldownTimer.current)
    cooldownTimer.current = window.setTimeout(() => setCooling(false), EMOTE_COOLDOWN_MS)
    show(SELF_EMOTE, id, true)
    send(id)
  }, [show])

  useEffect(() => {
    setActive({})
    setCooling(false)
    nextAllowed.current = 0
    return () => {
      for (const timer of timers.current.values()) window.clearTimeout(timer)
      timers.current.clear()
      window.clearTimeout(cooldownTimer.current)
      audio.current?.pause()
      audio.current = null
    }
  }, [scope])

  return { active, cooling, sound, toggleSound, receive, trigger }
}
