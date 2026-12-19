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

const FADE_MS = 260
const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'])

const sameNearby = (a: Nearby | null, b: Nearby | null) =>
  a === b || (!!a && !!b && a.kind === b.kind && a.id === b.id)

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(loadProfile)
  const [mode, setMode] = useState<'game' | 'lobby'>('game')
  const [scenery, setScenery] = useState<'west' | 'east'>('west')
  const [entry, setEntry] = useState<Entry | null>(null)

  if (!profile) return <NameGate onSubmit={setProfile} />
  if (entry) return <ClassroomPage initialRoom={scenery} code={entry.code} name={profile.name} skin={profile.skin} token={entry.token} onLeave={() => setEntry(null)} />
  if (mode === 'lobby') return <Lobby name={profile.name} skin={profile.skin} onEnter={setEntry} onBack={() => setMode('game')} />
  return <Game name={profile.name} skin={profile.skin} onClassrooms={(roomId) => {
    setScenery(roomId === 'east-chamber' ? 'east' : 'west')
    setMode('lobby')
  }} />
}

function Game({ name, skin, onClassrooms }: { name: string; skin: number; onClassrooms: (roomId: string) => void }) {
  const { state: game } = useGameState()
  const [roomId, setRoomId] = useState(START_ROOM_ID)
  const [nearby, setNearby] = useState<Nearby | null>(null)
  const [dialogue, setDialogue] = useState<ActiveDialogue | null>(null)
  const [transitioning, setTransitioning] = useState(false)

  // Mutable game state read by the loop, the renderer and input handlers (avoids stale closures).
  // The player's position lives ONLY in refs: RoomView reads them every frame, so walking never re-renders React.
  const roomIdRef = useRef(roomId)
  const posRef = useRef<Vec>({ ...rooms[START_ROOM_ID].spawn })
  const dirRef = useRef<Vec>({ x: 0, y: 1 })
  const nearbyRef = useRef<Nearby | null>(null)
  const targetRef = useRef<Vec | null>(null)
  const keysRef = useRef(new Set<string>())
  const joyRef = useRef<Vec>({ x: 0, y: 0 })
  const dialogueRef = useRef<ActiveDialogue | null>(null)
  const transitionRef = useRef(false)
  const timersRef = useRef<number[]>([])

  const { others, online, status, myId, sendSignal, signalRef, remotesRef } = useMultiplayer(roomId, name, skin, posRef, dirRef)
  const voice = useVoice({ myId, others, posRef, sendSignal, signalRef })

  const room = rooms[roomId]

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
    transitionRef.current = true
    targetRef.current = null
    setTransitioning(true)
    nearbyRef.current = null
    setNearby(null)

    timersRef.current.push(
      window.setTimeout(() => {
        posRef.current = { ...door.to.spawn }
        dirRef.current = { x: 0, y: 1 }
        roomIdRef.current = door.to.roomId
        setRoomId(door.to.roomId)

        timersRef.current.push(
          window.setTimeout(() => {
            transitionRef.current = false
            setTransitioning(false)
          }, 80),
        )
      }, FADE_MS),
    )
  }

  const interact = () => {
    if (dialogueRef.current || transitionRef.current) return
    const current = rooms[roomIdRef.current]
    const target = findInteractable(posRef.current, current)
    if (!target) return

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
    if (dialogueRef.current || transitionRef.current) return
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
    const timers = timersRef
    return () => {
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current = []
    }
  }, [])

  useGameLoop((dt) => {
    if (dialogueRef.current || transitionRef.current) return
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

    // Only touch React state when the nearby target actually changes (not every frame).
    const found = findInteractable(posRef.current, current)
    if (!sameNearby(nearbyRef.current, found)) {
      nearbyRef.current = found
      setNearby(found)
    }
  })

  const activeNode = dialogue ? dialogues[dialogue.dialogueId]?.[dialogue.nodeId] : undefined

  return (
    <div className="app">
      <header className="app-header">
        <h1>Guild Bound</h1>
        <GameStats state={game} />
        <button className="btn btn-small" onClick={() => onClassrooms(roomId)}>
          Classrooms
        </button>
      </header>

      <div className="stage">
        <RoomView
          room={room}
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
        {!dialogue && <Joystick joyRef={joyRef} />}
        {!dialogue && <InteractPrompt nearby={nearby} onInteract={interact} />}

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
          animate={{ opacity: transitioning ? 1 : 0 }}
          transition={{ duration: FADE_MS / 1000 }}
        />
      </div>

      {status === 'online' && <VoiceControls voice={voice} />}
    </div>
  )
}
