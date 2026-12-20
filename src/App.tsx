import { beginHunt, crossDoor, NIGHT, pursue } from './game/hunt'
import type { Hunt } from './game/hunt'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PLAYER_SPEED } from './game/constants'
import { dialogues } from './game/dialogues'
import { clampToBounds, findInteractable, stepMove } from './game/physics'
import { rooms, START_ROOM_ID } from './game/rooms'
import type { ActiveDialogue, DoorDef, Nearby, Vec } from './game/types'
import { useGameLoop } from './game/useGameLoop'
import { useMultiplayer } from './game/useMultiplayer'
import { DialogBox } from './components/DialogBox'
import { Hud, InteractPrompt } from './components/Hud'
import { RoomView } from './components/RoomView'
import { EmoteMenu } from './components/EmoteMenu'
import { QuestBoard } from './components/QuestBoard'
import { ArenaPanel } from './components/ArenaPanel'
import { ARENA_KEYS, CANTEEN, isArena, isBoss } from './game/arena'
import type { ArenaEffect, ArenaMode, ArenaMove } from './game/arena'
import { emoteAsset } from './game/emotes'
import { useNeighborhood } from './game/useNeighborhood'
import { PhoneMenu, usePhoneLayout } from './components/PhoneMenu'
import { GameStats } from './components/GameStats'
import { Joystick } from './components/Joystick'
import { useVoice } from './game/useVoice'
import { VoiceControls } from './components/VoiceControls'
import { useGameState } from './game/useGameState'
import { NameGate, loadProfile } from './components/NameGate'
import type { Profile } from './components/NameGate'

const FADE_MS = 140
const mapCache = new Map<string, Promise<void>>()
function warmMap(id: string) {
  const cached = mapCache.get(id)
  if (cached) return cached
  const ready = new Promise<void>(resolve => {
    const image = new Image()
    image.onload = () => {
      if (typeof image.decode === 'function') void image.decode().then(resolve, resolve)
      else resolve()
    }
    image.onerror = () => { mapCache.delete(id); resolve() }
    image.src = `${import.meta.env.BASE_URL}maps/neighborhood/${id}.webp`
  })
  mapCache.set(id, ready)
  return ready
}
const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'])

function movementInput(keys: Set<string>, stick: Vec): Vec {
  return {
    x: stick.x + Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')),
    y: stick.y + Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')),
  }
}

const sameNearby = (a: Nearby | null, b: Nearby | null) =>
  a === b || (!!a && !!b && a.kind === b.kind && a.id === b.id)

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(loadProfile)
  if (!profile) return <NameGate onSubmit={setProfile} />
  return <Game initialRoom={START_ROOM_ID} name={profile.name} skin={profile.skin} />
}

function Game({ name, skin, initialRoom }: { name: string; skin: number; initialRoom: string }) {
  const phone = usePhoneLayout()
  const { state: game } = useGameState()
  const [roomId, setRoomId] = useState(initialRoom)
  const [nearby, setNearby] = useState<Nearby | null>(null)
  const [dialogue, setDialogue] = useState<ActiveDialogue | null>(null)
  const [transitioning, setTransitioning] = useState(false)
  const [objectivesHidden, setObjectivesHidden] = useState(() => {
    try {
      const saved = localStorage.getItem('barangay:objectives-hidden')
      return saved === null ? phone : saved === 'yes'
    } catch { return phone }
  })
  const toggleObjectives = () => {
    const next = !objectivesHidden
    setObjectivesHidden(next)
    try { localStorage.setItem('barangay:objectives-hidden', next ? 'yes' : 'no') } catch { /* storage disabled */ }
  }

  // Mutable game state read by the loop, the renderer and input handlers (avoids stale closures).
  // The player's position lives ONLY in refs: RoomView reads them every frame, so walking never re-renders React.
  const roomIdRef = useRef(roomId)
  const posRef = useRef<Vec>({ ...rooms[initialRoom].spawn })
  const dirRef = useRef<Vec>({ x: 0, y: 1 })
  const nearbyRef = useRef<Nearby | null>(null)
  const targetRef = useRef<Vec | null>(null)
  const keysRef = useRef(new Set<string>())
  const joyRef = useRef<Vec>({ x: 0, y: 0 })
  const dialogueRef = useRef<ActiveDialogue | null>(null)
  const transitionRef = useRef(false)
  const timersRef = useRef<number[]>([])
  const mountedRef = useRef(true)
  useEffect(() => { Object.keys(rooms).forEach(id => { void warmMap(id) }) }, [])

  const { others, online, status, myId, sendSignal, signalRef, remotesRef, emotes, sendEmote, neighborhoodEvent, eventClaim, claimNeighborhood, arena, arenaEffects, joinArena, actArena } = useMultiplayer(roomId, name, skin, posRef, dirRef)
  const neighborhood = useNeighborhood(name + ':' + skin, roomId, posRef, neighborhoodEvent, eventClaim, claimNeighborhood)
  const voice = useVoice({ myId, others, posRef, sendSignal, signalRef })
  const fighter = isArena(roomId) && myId ? arena?.fighters[myId] : undefined
  const outOfPlay = fighter?.hp === 0 || !!fighter?.raidResult
  const [, setArenaClock] = useState(0)
  const hasFighters = !!arena && Object.keys(arena.fighters).length > 0
  useEffect(() => {
    if (!isArena(roomId) || !hasFighters) return
    const timer = window.setInterval(() => setArenaClock(n => n + 1), 100)
    return () => window.clearInterval(timer)
  }, [roomId, hasFighters])
  const arenaNow = performance.now()

  const room = rooms[roomId]
  const huntRef = useRef<Hunt | null>(null)
  const keeper = useRef<SVGGElement>(null)
  const [phase, setPhase] = useState<'free' | 'intro' | 'running' | 'caught' | 'dawn'>('free')
  const [seconds, setSeconds] = useState(NIGHT)
  const audioRef = useRef<AudioContext | null>(null)
  const fightAudioRef = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => { void audioRef.current?.close(); fightAudioRef.current?.pause() }, [])
  useEffect(() => { if (!emotes.sound) fightAudioRef.current?.pause() }, [emotes.sound])
  useEffect(() => () => { fightAudioRef.current?.pause() }, [roomId])

  const bell = (pitch: number) => {
    const audio = audioRef.current
    if (!audio || audio.state !== 'running') return
    const now = audio.currentTime
    for (const ratio of [1, 2.71, 4.13]) {
      const note = audio.createOscillator()
      const gain = audio.createGain()
      note.frequency.value = pitch * ratio
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(0.075 / ratio, now + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4)
      note.connect(gain).connect(audio.destination)
      note.start(now)
      note.stop(now + 1.5)
    }
  }
  const [danger, setDanger] = useState(false)
  const modal = phase !== 'free' && phase !== 'running'
  const lastEmoteSeq = useRef(0)
  useEffect(() => {
    const sequence = emotes.active.me?.sequence
    if (sequence === undefined || sequence === lastEmoteSeq.current) return
    lastEmoteSeq.current = sequence
    neighborhood.emote(phase === 'free' && !fighter && !transitionRef.current)
  }, [emotes.active.me?.sequence, neighborhood.emote, phase, fighter])

  const seenEffects = useRef(new WeakSet<ArenaEffect>())
  useEffect(() => {
    if (!myId) return
    for (const e of arenaEffects) {
      if (seenEffects.current.has(e)) continue
      seenEffects.current.add(e)
      if (e.ko && e.attacker === myId && !isBoss(e.target)) neighborhood.bump('brawlWins', 100)
      if (e.ko && e.target === myId && !isBoss(e.attacker)) neighborhood.bump('brawlLosses')
      if (e.push && e.target === myId) targetRef.current = null
      if (e.target === myId && (e.ko || e.stun || (e.move === 'meme' && e.outcome === 'hit'))) {
        targetRef.current = null
        keysRef.current.clear()
        joyRef.current = { x: 0, y: 0 }
      }
      if (!emotes.sound || Math.hypot(posRef.current.x - e.origin.x, posRef.current.y - e.origin.y) > 225) continue
      if ((e.move === 'ultimate' || e.move === 'blast') && e.target && !e.ko) continue
      if ((e.move === 'meme' && e.skin == null) || e.ko) {
        fightAudioRef.current?.pause()
        const clip = new Audio(emoteAsset(e.ko ? 'huh' : 'laugh', 'mp3'))
        clip.volume = .55
        fightAudioRef.current = clip
        void clip.play().catch(() => {})
      } else {
        const audio = audioRef.current
        if (!audio || audio.state !== 'running') continue
        const at = audio.currentTime
        const note = audio.createOscillator()
        const gain = audio.createGain()
        const charge = e.outcome === 'charge'
        const burst = e.outcome === 'release' || e.move === 'blast'
        const duration = charge ? .9 : burst ? .5 : .16
        note.type = e.move === 'slap' || burst ? 'triangle' : 'sine'
        note.frequency.setValueAtTime(charge ? 110 : burst ? 255 : e.move === 'slipper' ? 650 : e.move === 'block' ? 480 : 210, at)
        note.frequency.exponentialRampToValueAtTime(charge ? 850 : burst ? 36 : e.move === 'dodge' ? 160 : 75, at + duration)
        gain.gain.setValueAtTime(charge ? .01 : burst ? .13 : .055, at)
        if (charge) gain.gain.linearRampToValueAtTime(.042, at + .8)
        gain.gain.exponentialRampToValueAtTime(.001, at + duration)
        note.connect(gain).connect(audio.destination)
        note.start(at); note.stop(at + duration + .02)
      }
    }
  }, [arenaEffects, myId, neighborhood.bump, emotes.sound])

  const clearInput = () => {
    keysRef.current.clear()
    joyRef.current = { x: 0, y: 0 }
    targetRef.current = null
    nearbyRef.current = null
    setNearby(null)
  }

  const resumeFightAudio = () => {
    if (!emotes.sound || !window.AudioContext) return
    try { audioRef.current ??= new AudioContext(); void audioRef.current.resume().catch(() => {}) } catch { /* silent if unavailable */ }
  }
  const enterArena = (mode: ArenaMode, avatar: number) => {
    if (phase !== 'free' || transitioning || dialogueRef.current || (fighter && !fighter.raidResult)) return
    resumeFightAudio()
    neighborhood.stopShot(); clearInput()
    joinArena(true, mode, avatar)
  }
  const exitArena = () => { clearInput(); joinArena(false) }
  const combatAction = (move: ArenaMove) => {
    if (!fighter || outOfPlay || phase !== 'free' || dialogueRef.current || transitionRef.current) return
    resumeFightAudio()
    if (move === 'dodge') {
      // Sample on press, even during a cast or before the next walking frame.
      let { x, y } = movementInput(keysRef.current, joyRef.current)
      const target = targetRef.current
      if (!x && !y && target) {
        x = target.x - posRef.current.x
        y = target.y - posRef.current.y
      }
      const length = Math.hypot(x, y)
      const dir = length ? { x: x / length, y: y / length } : dirRef.current
      if (actArena(move, dir)) targetRef.current = null
      return
    }
    actArena(move)
  }
  const combatKeysRef = useRef({ active: false, action: combatAction })
  combatKeysRef.current = { active: !!fighter && !outOfPlay && phase === 'free', action: combatAction }

  const resetRun = (start: boolean) => {
    neighborhood.stopShot()
    clearInput()
    const hall = rooms[START_ROOM_ID]
    roomIdRef.current = hall.id
    setRoomId(hall.id)
    posRef.current = { ...hall.spawn }
    dirRef.current = { x: 0, y: 1 }
    huntRef.current = start ? beginHunt(hall) : null
    if (start && window.AudioContext) {
      try {
        audioRef.current ??= new AudioContext()
        void audioRef.current.resume().then(() => bell(330)).catch(() => {})
      } catch { /* Play silently when audio is unavailable. */ }
    }
    setSeconds(NIGHT)
    setDanger(false)
    setPhase(start ? 'running' : 'free')
  }

  const closeDialogue = () => {
    dialogueRef.current = null
    setDialogue(null)
  }

  const chooseDialogue = (next: string | null) => {
    const current = dialogueRef.current
    if (!current) return
    if (next === null || !dialogues[current.dialogueId]?.[next]) {
      closeDialogue()
      return
    }
    const updated = { ...current, nodeId: next }
    dialogueRef.current = updated
    setDialogue(updated)
  }

  const travelTo = (destination: DoorDef['to']) => {
    if (transitionRef.current || !rooms[destination.roomId] || destination.roomId === roomIdRef.current) return
    if (fighter) joinArena(false)
    transitionRef.current = true
    clearInput()
    setTransitioning(true)

    timersRef.current.push(
      window.setTimeout(async () => {
        await Promise.race([warmMap(destination.roomId), new Promise<void>(resolve => {
          timersRef.current.push(window.setTimeout(resolve, 1800))
        })])
        if (!mountedRef.current || !transitionRef.current) return
        if (huntRef.current) {
          crossDoor(huntRef.current, rooms[roomIdRef.current], posRef.current, rooms[destination.roomId], destination.spawn)
        }
        posRef.current = { ...destination.spawn }
        dirRef.current = { x: 0, y: 1 }
        roomIdRef.current = destination.roomId
        setRoomId(destination.roomId)

        timersRef.current.push(
          window.setTimeout(() => {
            transitionRef.current = false
            setTransitioning(false)
          }, 120),
        )
      }, FADE_MS),
    )
  }

  const enterDoor = (door: DoorDef) => travelTo(door.to)

  const selectLocation = (destination: string) => {
    if (phase !== 'free' || fighter || dialogueRef.current || transitionRef.current || !rooms[destination]) return
    travelTo({ roomId: destination, spawn: rooms[destination].spawn })
  }

  const interact = () => {
    if (modal || dialogueRef.current || transitionRef.current || fighter?.cast || outOfPlay || (fighter?.stunUntil ?? 0) > performance.now()) return
    if (phase === 'free' && !fighter) {
      const marker = neighborhood.nearby()
      if (marker) {
        targetRef.current = null
        neighborhood.useSpot(marker)
        return
      }
    }
    const current = rooms[roomIdRef.current]
    const target = findInteractable(posRef.current, current)
    if (!target || ((huntRef.current || fighter) && target.kind !== 'door')) return

    if (target.kind === 'prop') {
      const prop = current.props.find((item) => item.id === target.id)
      const dialogueId = prop?.interactionId
      if (!dialogueId || !dialogues[dialogueId]?.start) return
      targetRef.current = null
      const opened = { dialogueId, nodeId: 'start' }
      dialogueRef.current = opened
      setDialogue(opened)
    } else if (target.kind === 'npc') {
      const npc = current.npcs.find((n) => n.id === target.id)
      if (!npc || !dialogues[npc.dialogueId]?.start) return
      targetRef.current = null
      const opened = { dialogueId: npc.dialogueId, nodeId: 'start' }
      dialogueRef.current = opened
      setDialogue(opened)
    } else {
      const door = current.doors.find((d) => d.id === target.id)
      if (door) enterDoor(door)
    }
  }

  const interactRef = useRef(interact)
  interactRef.current = interact
  const closeRef = useRef(closeDialogue)
  closeRef.current = closeDialogue

  const moveTo = (p: Vec) => {
    if (modal || dialogueRef.current || transitionRef.current || fighter?.cast || outOfPlay || (fighter?.stunUntil ?? 0) > performance.now()) return
    targetRef.current = clampToBounds(p, rooms[roomIdRef.current])
  }

  // Keyboard input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement && (e.key.startsWith('Arrow') || e.key === ' ' || e.key === 'Enter')) return
      const key = e.key.toLowerCase()

      if (dialogueRef.current) {
        if (key === 'escape') closeRef.current()
        return // let buttons in the dialog handle Enter/Space natively
      }

      const onButton = e.target instanceof HTMLButtonElement
      const combatMove = ARENA_KEYS[key]
      if (combatMove && combatKeysRef.current.active && !(key === ' ' && onButton)) {
        e.preventDefault()
        if (!e.repeat || combatMove === 'slap') combatKeysRef.current.action(combatMove)
        return
      }
      if (key === 'e' || ((key === 'enter' || key === ' ') && !onButton)) {
        e.preventDefault()
        if (!e.repeat) interactRef.current()
        return
      }
      if (MOVE_KEYS.has(key)) {
        e.preventDefault()
        keysRef.current.add(key)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase())
    }
    const onBlur = () => keysRef.current.clear()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  // Clear pending transition timers on unmount
  useEffect(() => {
    mountedRef.current = true
    const timers = timersRef
    return () => {
      mountedRef.current = false
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current = []
    }
  }, [])

  useGameLoop((dt) => {
    if (modal || dialogueRef.current || transitionRef.current || fighter?.cast || outOfPlay || (fighter?.stunUntil ?? 0) > performance.now()) { neighborhood.tick(dt, false, false); return }
    const current = rooms[roomIdRef.current]
    let { x: ix, y: iy } = movementInput(keysRef.current, joyRef.current)
    const keyboard = ix !== 0 || iy !== 0
    let maxStep = Infinity

    if (keyboard) {
      targetRef.current = null
    } else if (targetRef.current) {
      const dx = targetRef.current.x - posRef.current.x
      const dy = targetRef.current.y - posRef.current.y
      const dist = Math.hypot(dx, dy)
      if (dist < 2) {
        targetRef.current = null
      } else {
        ix = dx / dist
        iy = dy / dist
        maxStep = dist
      }
    }

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy)
      ix /= len
      iy /= len
      const step = Math.min(PLAYER_SPEED * dt, maxStep)
      const cur = posRef.current
      const next = stepMove(cur, ix * step, iy * step, current)
      if (next === cur) {
        // Blocked: give up on a click-to-move target instead of pushing into the obstacle forever.
        if (!keyboard) targetRef.current = null
      } else {
        posRef.current = next
        dirRef.current = { x: ix, y: iy }
      }
    }

    neighborhood.tick(dt, ix !== 0 || iy !== 0, phase === 'free' && !fighter)
    const hunt = huntRef.current
    if (hunt) {
      if (hunt.result) return
      const gap = pursue(hunt, current, posRef.current, dt)
      if (keeper.current) {
        keeper.current.style.visibility = hunt.room === current ? 'visible' : 'hidden'
        keeper.current.setAttribute('transform', `translate(${hunt.pos.x} ${hunt.pos.y})`)
      }
      const remaining = Math.max(0, Math.ceil(NIGHT - hunt.elapsed))
      if (remaining !== seconds) setSeconds(remaining)
      if ((gap < 115) !== danger) {
        setDanger(gap < 115)
        if (gap < 115) bell(220)
      }
      if (hunt.result) {
        clearInput()
        bell(hunt.result === 'caught' ? 87 : 523)
        neighborhood.bump(hunt.result === 'caught' ? 'caught' : 'huntWins', hunt.result === 'dawn' ? 120 : 0)
        setPhase(hunt.result)
        return
      }
    }

    const marker = !hunt && !fighter ? neighborhood.nearby() : undefined
    const candidate = findInteractable(posRef.current, current)
    const found: Nearby | null = marker ? { kind: 'quest', id: marker.id, label: marker.action === 'shoot' && neighborhood.shot ? 'Shoot!' : marker.label } : (hunt || fighter) && candidate?.kind !== 'door' ? null : candidate
    if (!sameNearby(nearbyRef.current, found)) {
      nearbyRef.current = found
      setNearby(found)
    }
  })

  const activeNode = dialogue ? dialogues[dialogue.dialogueId]?.[dialogue.nodeId] : undefined
  const startHunt = () => { if (fighter) return; neighborhood.stopShot(); clearInput(); setPhase('intro') }

  const stats = <GameStats progress={neighborhood.progress} />
  const voiceSlot = status !== 'offline' && <div className="game-voice-slot">
    {status === 'online' ? <VoiceControls voice={voice} /> : <span className="chip chip-muted">Voice reconnecting…</span>}
  </div>
  const travel = (
    <select className="btn btn-small campus-travel" aria-label="Travel to campus location"
      disabled={phase !== 'free' || transitioning || !!fighter || !!dialogue}
      value={roomId} onChange={e => { selectLocation(e.target.value); e.currentTarget.blur() }}>
      {Object.values(rooms).map(place => <option key={place.id} value={place.id}>{place.name.replace('UMTC · ', '')}</option>)}
    </select>
  )

  return (
    <div className={phone ? 'app game-app phone' : 'app game-app'}>
      {!phone && <header className="app-header game-header">
        <h1>UMTC Campus Sim</h1>
        {stats}
        {travel}
      </header>}

      <div className={`stage${phase === 'running' ? ' night' : ''}${danger && !modal ? ' danger' : ''}${phase === 'free' && neighborhood.eventDef.id === 'brownout' && !neighborhood.eventComplete ? ' brownout-event' : ''}`}>
        {phone && !modal && !dialogue && !transitioning && <>
          {!fighter && phase === 'free' && <div className="phone-travel">{travel}</div>}
          <PhoneMenu live={voice.enabled && !voice.muted}>
            {stats}
            {voiceSlot}
          </PhoneMenu>
        </>}
        {phase === 'free' && !dialogue && !fighter && !isArena(roomId) && (
          <button className="hunt-launch" disabled={transitioning} onClick={startHunt}>
            Campus Chase · Play
          </button>
        )}
        {phase === 'running' && (
          <div className="hunt-clock">
            <strong>{danger ? 'Run!' : 'Dawn in'} {seconds}s</strong>
            <button disabled={transitioning} onClick={() => resetRun(false)}>End hunt</button>
          </div>
        )}
        {modal && (
          <div className="hunt-overlay" role="dialog" aria-modal="true" aria-labelledby="hunt-title">
            <div className="hunt-card">
              <img alt="" src={`${import.meta.env.BASE_URL}aling-belen.webp`} />
              <div>
                <small>UMTC Campus Sim · Solo hunt</small>
                <h2 id="hunt-title">{phase === 'caught' ? 'You died!' : phase === 'dawn' ? 'You survived' : 'Aling Belen'}</h2>
                <p>{phase === 'caught' ? `Aling Belen caught you after ${Math.floor(huntRef.current?.elapsed ?? 0)} seconds.`
                  : phase === 'dawn' ? 'The sun is up. Aling Belen has gone home for breakfast.'
                  : 'You stayed out past curfew! Survive 60 seconds while Aling Belen, the campus patrol, chases you around campus. One touch and it’s game over.'}</p>
                <div className="row">
                  <button autoFocus className="btn" onClick={() => resetRun(true)}>{phase === 'intro' ? 'Break curfew' : 'Play again'}</button>
                  <button className="btn btn-ghost" onClick={() => phase === 'intro' ? setPhase('free') : resetRun(false)}>Explore</button>
                </div>
              </div>
            </div>
          </div>
        )}
        <RoomView
          key={roomId + (phase === 'running' ? ':hunt' : ':explore')}
          keeper={phase === 'running' ? keeper : undefined}
          room={room}
          activeEmotes={emotes.active}
          questMarkers={phase === 'free' && !fighter ? neighborhood.markers : []}
          arena={arena}
          arenaEffects={arenaEffects}
          arenaNow={arenaNow}
          posRef={posRef}
          dirRef={dirRef}
          remotesRef={remotesRef}
          name={name}
          skin={skin}
          myId={myId}
          others={others}
          nearby={nearby}
          onMoveTo={moveTo}
          lastEvent={game.lastEvent}
          chestsReady={game.chestsReady}
        />
        <Hud roomName={room.name} online={online} status={status} />
        {phase === 'free' && isArena(roomId) && !dialogue && !transitioning && (
          <ArenaPanel onChase={roomId === CANTEEN ? startHunt : undefined} arena={arena} fighter={fighter} myId={myId} status={status} now={arenaNow} effects={arenaEffects} skin={skin} onJoin={enterArena} onLeave={exitArena} onMove={combatAction} />
        )}
        {phase === 'free' && !dialogue && !transitioning && !fighter && (
          <QuestBoard game={neighborhood} room={roomId} hidden={objectivesHidden} onToggleVisibility={toggleObjectives} onShoot={interact} onHunt={startHunt} onOpen={clearInput} />
        )}
        {!modal && !dialogue && !transitioning && (
          <EmoteMenu onEmote={sendEmote} cooling={emotes.cooling} sound={emotes.sound} toggleSound={emotes.toggleSound} />
        )}
        {!modal && !dialogue && !transitioning && !outOfPlay && <Joystick joyRef={joyRef} />}
        {!modal && !dialogue && !transitioning && !outOfPlay && <InteractPrompt nearby={nearby} onInteract={interact} />}

        <AnimatePresence>
          {dialogue && activeNode && (
            <DialogBox
              node={activeNode}
              nodeKey={`${dialogue.dialogueId}:${dialogue.nodeId}`}
              onChoose={chooseDialogue}
              onClose={closeDialogue}
            />
          )}
        </AnimatePresence>

        <motion.div
          className="fade"
          initial={false}
          animate={{ opacity: transitioning ? 0.92 : 0 }}
          transition={{ duration: FADE_MS / 1000 }}
        />
      </div>

      {!phone && voiceSlot}
    </div>
  )
}
