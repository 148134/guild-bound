import { beginHunt, crossDoor, NIGHT, pursue } from './game/hunt'
import type { Hunt } from './game/hunt'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PLAYER_SPEED } from './game/constants'
import { dialogues } from './game/dialogues'
import { clampToBounds, findInteractable, stepMove } from './game/physics'
import { rooms, START_ROOM_ID, UMTC_ROOM_ID, UMTC_LANDMARK_ROOM_ID } from './game/rooms'
import type { ActiveDialogue, DoorDef, Nearby, Vec } from './game/types'
import { useGameLoop } from './game/useGameLoop'
import { useMultiplayer } from './game/useMultiplayer'
import { DialogBox } from './components/DialogBox'
import { Hud, InteractPrompt } from './components/Hud'
import { RoomView } from './components/RoomView'
import { EmoteMenu } from './components/EmoteMenu'
import { QuestBoard } from './components/QuestBoard'
import { ArenaPanel } from './components/ArenaPanel'
import { ARENA_KEYS, ARENA_ROOM } from './game/arena'
import type { ArenaEffect, ArenaMove } from './game/arena'
import { emoteAsset } from './game/emotes'
import { useNeighborhood } from './game/useNeighborhood'
import { GameStats } from './components/GameStats'
import { Joystick } from './components/Joystick'
import { useVoice } from './game/useVoice'
import { VoiceControls } from './components/VoiceControls'
import { useGameState } from './game/useGameState'
import { NameGate, loadProfile } from './components/NameGate'
import type { Profile } from './components/NameGate'
import { Lobby } from './classroom/Lobby'
import type { Entry } from './classroom/Lobby'
import { ClassroomPage } from './classroom/ClassroomPage'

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

const sameNearby = (a: Nearby | null, b: Nearby | null) =>
  a === b || (!!a && !!b && a.kind === b.kind && a.id === b.id)

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(loadProfile)
  const [mode, setMode] = useState<'game' | 'lobby'>('game')
  const [worldRoom, setWorldRoom] = useState(START_ROOM_ID)
  const [scenery, setScenery] = useState<'west' | 'east'>('west')
  const [entry, setEntry] = useState<Entry | null>(null)

  if (!profile) return <NameGate onSubmit={setProfile} />
  if (entry) return <ClassroomPage initialRoom={scenery} code={entry.code} name={profile.name} skin={profile.skin} token={entry.token} onLeave={() => setEntry(null)} />
  if (mode === 'lobby') return <Lobby name={profile.name} skin={profile.skin} onEnter={setEntry} onBack={() => setMode('game')} />
  return <Game initialRoom={worldRoom} name={profile.name} skin={profile.skin} onClassrooms={(roomId) => {
    setWorldRoom(roomId)
    setScenery(roomId === 'east-chamber' ? 'east' : 'west')
    setMode('lobby')
  }} />
}

function Game({ name, skin, initialRoom, onClassrooms }: { name: string; skin: number; initialRoom: string; onClassrooms: (roomId: string) => void }) {
  const { state: game } = useGameState()
  const [roomId, setRoomId] = useState(initialRoom)
  const [nearby, setNearby] = useState<Nearby | null>(null)
  const [dialogue, setDialogue] = useState<ActiveDialogue | null>(null)
  const [transitioning, setTransitioning] = useState(false)
  const [objectivesHidden, setObjectivesHidden] = useState(() => {
    try { return localStorage.getItem('barangay:objectives-hidden') === 'yes' } catch { return false }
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
  const fighter = roomId === ARENA_ROOM && myId ? arena?.fighters[myId] : undefined
  const [, setArenaClock] = useState(0)
  const hasFighters = !!arena && Object.keys(arena.fighters).length > 0
  useEffect(() => {
    if (roomId !== ARENA_ROOM || !hasFighters) return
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
      if (e.ko && e.attacker === myId) neighborhood.bump('brawlWins', 100)
      if (e.ko && e.target === myId) neighborhood.bump('brawlLosses')
      if (e.target === myId && (e.ko || (e.move === 'meme' && e.outcome === 'hit'))) {
        targetRef.current = null
        keysRef.current.clear()
        joyRef.current = { x: 0, y: 0 }
      }
      if (!emotes.sound || Math.hypot(posRef.current.x - e.origin.x, posRef.current.y - e.origin.y) > 225) continue
      if (e.move === 'meme' || e.ko) {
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
        note.type = e.move === 'slap' ? 'triangle' : 'sine'
        note.frequency.setValueAtTime(e.move === 'slipper' ? 650 : e.move === 'block' ? 480 : 210, at)
        note.frequency.exponentialRampToValueAtTime(e.move === 'dodge' ? 160 : 75, at + .14)
        gain.gain.setValueAtTime(.055, at)
        gain.gain.exponentialRampToValueAtTime(.001, at + .16)
        note.connect(gain).connect(audio.destination)
        note.start(at); note.stop(at + .18)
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
  const enterArena = () => {
    if (phase !== 'free' || transitioning || dialogueRef.current || fighter) return
    resumeFightAudio()
    neighborhood.stopShot(); clearInput()
    joinArena(true)
  }
  const exitArena = () => { clearInput(); joinArena(false) }
  const combatAction = (move: ArenaMove) => {
    if (!fighter || phase !== 'free' || dialogueRef.current || transitionRef.current) return
    resumeFightAudio()
    actArena(move)
  }
  const combatKeysRef = useRef({ active: false, action: combatAction })
  combatKeysRef.current = { active: !!fighter && phase === 'free', action: combatAction }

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

  const enterDoor = (door: DoorDef) => {
    if (transitionRef.current) return
    if (door.kind === 'classrooms') {
      if (phase === 'free' && !fighter) { clearInput(); onClassrooms(roomIdRef.current) }
      return
    }
    const destination = door.to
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

  // The toolbar is a shortcut to the real outdoor landmark, not an image-only menu.
  // Once there, it retains its classroom-lobby action.
  const openClassrooms = () => {
    if (phase !== 'free' || fighter || dialogueRef.current || transitionRef.current) return
    if (roomIdRef.current === UMTC_LANDMARK_ROOM_ID) {
      clearInput()
      onClassrooms(roomIdRef.current)
      return
    }
    const landmarkDoor = rooms[UMTC_ROOM_ID].doors.find(d => d.id === 'umtc-to-landmark')
    if (landmarkDoor) enterDoor(landmarkDoor)
  }

  const interact = () => {
    if (modal || dialogueRef.current || transitionRef.current || fighter?.hp === 0 || (fighter?.stunUntil ?? 0) > performance.now()) return
    if (phase === 'free' && !fighter) {
      const marker = neighborhood.nearby()
      if (marker) {
        targetRef.current = null
        neighborhood.useSpot(marker)
        return
      }
    }
    const current = rooms[roomIdRef.current]
    const target = findInteractable(posRef.current, current, !huntRef.current && !fighter)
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
    if (modal || dialogueRef.current || transitionRef.current || fighter?.hp === 0 || (fighter?.stunUntil ?? 0) > performance.now()) return
    targetRef.current = clampToBounds(p, rooms[roomIdRef.current])
  }

  // Keyboard input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase()

      if (dialogueRef.current) {
        if (key === 'escape') closeRef.current()
        return // let buttons in the dialog handle Enter/Space natively
      }

      const onButton = e.target instanceof HTMLButtonElement
      const combatMove = ARENA_KEYS[key]
      if (combatMove && combatKeysRef.current.active && !(key === ' ' && onButton)) {
        e.preventDefault()
        if (!e.repeat) combatKeysRef.current.action(combatMove)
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
    if (modal || dialogueRef.current || transitionRef.current || fighter?.hp === 0 || (fighter?.stunUntil ?? 0) > performance.now()) { neighborhood.tick(dt, false, false); return }
    const current = rooms[roomIdRef.current]
    const keys = keysRef.current

    let ix = joyRef.current.x + (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0)
    let iy = joyRef.current.y + (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0)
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

    const dodging = !!fighter && fighter.dodgeUntil > performance.now()
    if (dodging && ix === 0 && iy === 0) { ix = dirRef.current.x; iy = dirRef.current.y }
    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy)
      ix /= len
      iy /= len
      const step = Math.min(PLAYER_SPEED * (dodging ? 1.85 : 1) * dt, maxStep)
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
    const candidate = findInteractable(posRef.current, current, !huntRef.current && !fighter)
    const found: Nearby | null = marker ? { kind: 'quest', id: marker.id, label: marker.action === 'shoot' && neighborhood.shot ? 'Shoot!' : marker.label } : (hunt || fighter) && candidate?.kind !== 'door' ? null : candidate
    if (!sameNearby(nearbyRef.current, found)) {
      nearbyRef.current = found
      setNearby(found)
    }
  })

  const activeNode = dialogue ? dialogues[dialogue.dialogueId]?.[dialogue.nodeId] : undefined
  const startHunt = () => { if (fighter) return; neighborhood.stopShot(); clearInput(); setPhase('intro') }

  return (
    <div className="app game-app">
      <header className="app-header game-header">
        <h1>Barangay Bizarre</h1>
        <GameStats state={game} />
        <button className="btn btn-small game-classrooms" disabled={phase !== 'free' || transitioning || !!fighter || !!dialogue} onClick={openClassrooms}>
          Classrooms
        </button>
      </header>

      <div className={`stage${phase === 'running' ? ' night' : ''}${danger && !modal ? ' danger' : ''}${phase === 'free' && neighborhood.eventDef.id === 'brownout' && !neighborhood.eventComplete ? ' brownout-event' : ''}`}>
        {phase === 'free' && !dialogue && !fighter && (
          <button className="hunt-launch" disabled={transitioning} onClick={startHunt}>
            Curfew Chase · Play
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
                <small>Barangay Bizarre · Solo hunt</small>
                <h2 id="hunt-title">{phase === 'caught' ? 'You died!' : phase === 'dawn' ? 'You survived' : 'Aling Belen'}</h2>
                <p>{phase === 'caught' ? `Aling Belen caught you after ${Math.floor(huntRef.current?.elapsed ?? 0)} seconds.`
                  : phase === 'dawn' ? 'The sun is up. Aling Belen has gone home for breakfast.'
                  : 'You stayed out past curfew! Survive 60 seconds while Aling Belen chases you around the barangay. One touch and it’s game over.'}</p>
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
        {phase === 'free' && roomId === ARENA_ROOM && !dialogue && !transitioning && (
          <ArenaPanel arena={arena} fighter={fighter} myId={myId} status={status} now={arenaNow} effects={arenaEffects} onJoin={enterArena} onLeave={exitArena} onMove={combatAction} />
        )}
        {phase === 'free' && !dialogue && !transitioning && !fighter && (
          <QuestBoard game={neighborhood} room={roomId} hidden={objectivesHidden} onToggleVisibility={toggleObjectives} onShoot={interact} onHunt={startHunt} onOpen={clearInput} />
        )}
        {!modal && !dialogue && !transitioning && (
          <EmoteMenu onEmote={sendEmote} cooling={emotes.cooling} sound={emotes.sound} toggleSound={emotes.toggleSound} />
        )}
        {!modal && !dialogue && !transitioning && fighter?.hp !== 0 && <Joystick joyRef={joyRef} />}
        {!modal && !dialogue && !transitioning && fighter?.hp !== 0 && <InteractPrompt nearby={nearby} onInteract={interact} />}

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

      {status !== 'offline' && <div className="game-voice-slot">
        {status === 'online' ? <VoiceControls voice={voice} /> : <span className="chip chip-muted">Voice reconnecting…</span>}
      </div>}
    </div>
  )
}
