import { ClashCutIn } from './components/ClashCutIn'
import { beginHunt, crossDoor, NIGHT, pursue } from './game/hunt'
import type { Hunt } from './game/hunt'
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { PLAYER_SPEED } from './game/constants'
import { useField } from './game/field'
import { FieldBar } from './components/Meadow'
import { clampToBounds, findInteractable, stepMove } from './game/physics'
import { rooms, START_ROOM_ID } from './game/rooms'
import type { DoorDef, Nearby, Vec } from './game/types'
import { useGameLoop } from './game/useGameLoop'
import { isRooted } from './game/combo'
import { useMultiplayer } from './game/useMultiplayer'
import { Hud, InteractPrompt } from './components/Hud'
import { RoomView } from './components/RoomView'
import { EmoteMenu } from './components/EmoteMenu'
import { QuestBoard } from './components/QuestBoard'
import { ArenaPanel } from './components/ArenaPanel'
import { activeClash, ARENA_KEYS, KITS, isArena, isBoss } from './game/arena'
import type { ArenaEffect, ArenaMode, ArenaMove } from './game/arena'
import { useSoundtrack } from './game/sound'
import type { Soundtrack } from './game/sound'
import { emoteAsset } from './game/emotes'
import { useNeighborhood } from './game/useNeighborhood'
import { PhoneMenu, usePhoneLayout } from './components/PhoneMenu'
import { GameStats } from './components/GameStats'
import { GuildLogo } from './components/GuildLogo'
import { Joystick } from './components/Joystick'
import { useVoice } from './game/useVoice'
import { VoiceControls } from './components/VoiceControls'
import { useGameState } from './game/useGameState'
import { guestLook, save } from './market/guest'
import { World } from './market/World'
import './market/market.css'
import { NameGate } from './components/NameGate'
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
  const audio = useSoundtrack()
  const [look, setLook] = useState(guestLook)
  const [inside, setInside] = useState(false)
  const [help, setHelp] = useState(false)
  const equip = (next: Profile) => {
    const updated = { ...look, ...next }
    save('look', updated)
    setLook(updated)
  }
  // The floating garden is the front door; its gate leads straight to the campus.
  return <div className="guild-game">
    {inside ? <Game audio={audio} initialRoom={START_ROOM_ID} profile={look} save={equip}/>
      : <World look={look} garden blocked={help} audio={audio} returning={false}
          open={place => { if (place === 'help') setHelp(true); else { save('look', look); setInside(true) } }}/>}
    {help && <div className="wardrobe shade" onClick={() => setHelp(false)}>
      <div className="outfitter" role="dialog" aria-label="Garden gate" style={{ display: 'block', padding: 20, maxWidth: 420, height: 'auto' }}>
        <h2>Garden gate</h2>
        <p>Tap the magical door or walk to its steps to enter the Campus Commons.</p>
        <p>Move with WASD, the arrow keys, the joystick or a tap on the ground.</p>
        <button type="button">Back to the garden</button>
      </div>
    </div>}
  </div>
}

function Game({ profile, save, audio, initialRoom }: { audio:Soundtrack; profile: Profile; save: (p: Profile)=>void; initialRoom: string }) {
  const {name,skin,outfit,saveSkin}=profile
  const phone = usePhoneLayout()
  const [hudHidden, setHudHidden] = useState(false)
  const { state: game } = useGameState()
  const [roomId, setRoomId] = useState(initialRoom)
  const [nearby, setNearby] = useState<Nearby | null>(null)
  const [wardrobe,setWardrobe] = useState(false)
  const [transitioning, setTransitioning] = useState(false)
  const [objectivesHidden, setObjectivesHidden] = useState(() => {
    try {
      const saved = localStorage.getItem('barangay:objectives-hidden')
      return saved === null || saved === 'yes'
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
  const wardrobeRef = useRef(false)
  const transitionRef = useRef(false)
  const timersRef = useRef<number[]>([])
  const mountedRef = useRef(true)
  useEffect(() => { Object.keys(rooms).forEach(id => { void warmMap(id) }) }, [])

  const { fieldRef, attackField, others, online, status, myId, sendSignal, signalRef, remotesRef, emotes, sendEmote, neighborhoodEvent, eventClaim, claimNeighborhood, arena, arenaEffects, joinArena, actArena } = useMultiplayer(roomId, name, skin, outfit, posRef, dirRef)
  const neighborhood = useNeighborhood(name + ':' + saveSkin, roomId, posRef, neighborhoodEvent, eventClaim, claimNeighborhood)
  const voice = useVoice({ myId, others, posRef, sendSignal, signalRef })
  const combatant = myId ? arena?.fighters[myId] : undefined
  const fighter = combatant?.mode === 'roam' ? undefined : combatant
  const clashing = !!activeClash(arena, myId)
  const outOfPlay = fighter?.hp === 0 || !!fighter?.raidResult
  const [, setArenaClock] = useState(0)
  const hasFighters = !!arena && Object.keys(arena.fighters).length > 0
  useEffect(() => {
    if (!isArena(roomId) || !hasFighters) return
    const timer = window.setInterval(() => setArenaClock(n => n + 1), 100)
    return () => window.clearInterval(timer)
  }, [roomId, hasFighters])
  const fighterBoost = useRef(0)
  const fighterSlow = useRef(0)
  const arenaNow = performance.now()
  fighterBoost.current = (myId ? arena?.fighters[myId]?.boostUntil : 0) ?? 0
  fighterSlow.current = (myId ? arena?.fighters[myId]?.slowUntil : 0) ?? 0

  const huntRef = useRef<Hunt | null>(null)
  const keeper = useRef<SVGGElement>(null)
  const [phase, setPhase] = useState<'free' | 'intro' | 'running' | 'caught' | 'dawn'>('free')
  const roomFor = (id: string) => rooms[id]
  const room = roomFor(roomId)
  const field = useField(room, name, skin, phase==='free' && !fighter, posRef, dirRef, targetRef, fieldRef, attackField)
  const [seconds, setSeconds] = useState(NIGHT)
  const inRaid = fighter?.mode === 'raid' && !fighter.raidResult && arena?.boss?.stage !== 'cleared'
  const hearingVoice = voice.hearing > 0
  useEffect(() => audio.setScene(inRaid, hearingVoice), [audio, inRaid, hearingVoice])
  const fightAudioRef = useRef<HTMLAudioElement | null>(null)
  useEffect(() => { if (!emotes.sound) fightAudioRef.current?.pause() }, [emotes.sound])
  useEffect(() => () => { fightAudioRef.current?.pause() }, [roomId])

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
    for (const e of field.active ? [...field.effects, ...arenaEffects] : arenaEffects) {
      if (seenEffects.current.has(e)) continue
      seenEffects.current.add(e)
      if ((fighter?.mode === 'pvp' || e.duel) && e.ko && e.attacker === myId && !isBoss(e.target)) neighborhood.bump('brawlWins', 100)
      if ((fighter?.mode === 'pvp' || e.duel) && e.ko && e.target === myId && !isBoss(e.attacker)) neighborhood.bump('brawlLosses')
      if (field.active && e.outcome === 'heal' && e.target === myId && e.skin!=null) {
        const kit = KITS[e.skin]
        const heal = e.move==='ultimate' ? kit.ultimate.heal : kit.meme.heal
        if (heal) field.heal(heal)
      }
      if ((e.push && e.target === myId) || (myId && e.pushes?.[myId])) targetRef.current = null
      if (e.target === myId && (e.ko || e.stun || (e.move === 'meme' && e.outcome === 'hit'))) {
        targetRef.current = null
        keysRef.current.clear()
        joyRef.current = { x: 0, y: 0 }
      }
      const self = myId ?? 'me'
      const distance = Math.hypot(posRef.current.x - e.origin.x, posRef.current.y - e.origin.y)
      audio.play(e, e.attacker === self || e.target === self, distance)
      if (!emotes.sound || distance > 225) continue
      if ((e.move === 'ultimate' || e.move === 'blast') && e.target && !e.ko) continue
      if ((e.move === 'meme' && e.skin == null) || e.ko) {
        fightAudioRef.current?.pause()
        const clip = new Audio(emoteAsset(e.ko ? 'huh' : 'laugh', 'mp3'))
        clip.volume = .55
        fightAudioRef.current = clip
        void clip.play().catch(() => {})
      }
    }
  }, [audio, fighter?.mode, field.active, field.effects, arenaEffects, myId, neighborhood.bump, emotes.sound])

  const clearInput = () => {
    keysRef.current.clear()
    joyRef.current = { x: 0, y: 0 }
    targetRef.current = null
    nearbyRef.current = null
    setNearby(null)
  }

  const enterArena = (mode: ArenaMode, avatar: number) => {
    if (phase !== 'free' || transitioning || wardrobeRef.current || (fighter && !fighter.raidResult)) return
    neighborhood.stopShot(); clearInput()
    joinArena(true, mode, avatar)
  }
  const exitArena = () => { clearInput(); joinArena(false) }
  const combatAction = (move: ArenaMove) => {
    if ((!fighter && !field.active) || outOfPlay || phase !== 'free' || wardrobeRef.current || transitionRef.current) return
    if (move === 'dodge') {
      if (fighterSlow.current > performance.now()) return
      // Sample on press, even during a cast or before the next walking frame.
      let { x, y } = movementInput(keysRef.current, joyRef.current)
      const target = targetRef.current
      if (!x && !y && target) {
        x = target.x - posRef.current.x
        y = target.y - posRef.current.y
      }
      const length = Math.hypot(x, y)
      const dir = length ? { x: x / length, y: y / length } : dirRef.current
      if (field.active && !combatant) { field.act(move,dir); return }
      if (actArena(move, dir)) targetRef.current = null
      return
    }
    if (!combatant && field.active && (move === 'slap' || move === 'slipper')) {
      field.act(move)
      return
    }
    actArena(move)
  }
  const combatKeysRef = useRef({ active: false, action: combatAction })
  combatKeysRef.current = { active: (!!combatant || field.active) && !outOfPlay && phase === 'free', action: combatAction }

  const resetRun = (start: boolean) => {
    neighborhood.stopShot()
    clearInput()
    const hall = rooms[START_ROOM_ID]
    roomIdRef.current = hall.id
    setRoomId(hall.id)
    posRef.current = { ...hall.spawn }
    dirRef.current = { x: 0, y: 1 }
    huntRef.current = start ? beginHunt(hall) : null
    if (start) audio.bell(330)
    setSeconds(NIGHT)
    setDanger(false)
    setPhase(start ? 'running' : 'free')
  }

  const toggleOutfit = (show:boolean) => {
    clearInput()
    wardrobeRef.current=show
    setWardrobe(show)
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

  const enterDoor = (door: DoorDef) => {
    travelTo(door.to)
  }

  const selectLocation = (destination: string) => {
    if (phase !== 'free' || fighter || wardrobeRef.current || transitionRef.current || !rooms[destination]) return
    travelTo({ roomId: destination, spawn: rooms[destination].spawn })
  }

  const interact = () => {
    if (clashing || modal || wardrobeRef.current || transitionRef.current || combatant?.cast || outOfPlay || (fighter?.stunUntil ?? 0) > performance.now()) return
    if (phase === 'free' && !fighter) {
      const marker = neighborhood.nearby()
      if (marker) {
        targetRef.current = null
        neighborhood.useSpot(marker)
        return
      }
    }
    const current = roomFor(roomIdRef.current)
    const target = findInteractable(posRef.current, current)
    if (!target) return

    const door = current.doors.find(d => d.id === target.id)
    if (door) enterDoor(door)
  }

  const interactRef = useRef(interact)
  interactRef.current = interact


  const moveTo = (p: Vec) => {
    if (clashing || modal || wardrobeRef.current || transitionRef.current || combatant?.cast || outOfPlay || (fighter?.stunUntil ?? 0) > performance.now()) return
    targetRef.current = clampToBounds(p, rooms[roomIdRef.current])
  }

  // Keyboard input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement && (e.key.startsWith('Arrow') || e.key === ' ' || e.key === 'Enter')) return
      const key = e.key.toLowerCase()

      if (wardrobeRef.current) {
        if (key === 'escape') toggleOutfit(false)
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
    if (!wardrobeRef.current && !transitionRef.current) field.tick(combatant)
    if (clashing) targetRef.current = null
    if (clashing || modal || wardrobeRef.current || transitionRef.current || combatant?.cast || outOfPlay || (fighter?.stunUntil ?? 0) > performance.now()) { neighborhood.tick(dt, false, false); return }
    const current = roomFor(roomIdRef.current)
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

    // Attacking plants the feet; a click-to-move target is kept for afterwards.
    if (isRooted(myId ?? 'me')) { ix = 0; iy = 0 }

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy)
      ix /= len
      iy /= len
      const step = Math.min(PLAYER_SPEED * (fighterSlow.current > performance.now() ? .5 : fighterBoost.current > performance.now() ? 2.6 : 1) * dt, maxStep)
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
        if (gap < 115) audio.bell(220)
      }
      if (hunt.result) {
        clearInput()
        audio.bell(hunt.result === 'caught' ? 87 : 523)
        neighborhood.bump(hunt.result === 'caught' ? 'caught' : 'huntWins', hunt.result === 'dawn' ? 120 : 0)
        setPhase(hunt.result)
        return
      }
    }

    const marker = !hunt && !fighter ? neighborhood.nearby() : undefined
    const candidate = findInteractable(posRef.current, current)
    const found: Nearby | null = marker ? { kind: 'quest', id: marker.id, label: marker.action === 'shoot' && neighborhood.shot ? 'Shoot!' : marker.label } : candidate
    if (!sameNearby(nearbyRef.current, found)) {
      nearbyRef.current = found
      setNearby(found)
    }
  })

  const startHunt = () => { if (fighter) return; neighborhood.stopShot(); clearInput(); setPhase('intro') }

  const stats = <GameStats progress={neighborhood.progress} />
  const voiceSlot = status !== 'offline' && <div className="game-voice-slot">
    {status === 'online' ? <VoiceControls voice={voice} /> : <span className="chip chip-muted">Voice reconnecting…</span>}
  </div>
  const travel = (
    <select className="btn btn-small campus-travel" aria-label="Travel to campus location"
      disabled={phase !== 'free' || transitioning || !!fighter || !!wardrobe}
      value={roomId} onChange={e => { selectLocation(e.target.value); e.currentTarget.blur() }}>
      {Object.values(rooms).map(place => <option key={place.id} value={place.id}>{place.name.replace('UMTC · ', '')}</option>)}
    </select>
  )

  return (
    <div className={phone ? (hudHidden ? 'app game-app phone hud-hidden' : 'app game-app phone') : 'app game-app'}>
      {phone && <button type="button" className="hud-hide" aria-pressed={hudHidden} aria-label={hudHidden ? 'Show the top bar' : 'Hide the top bar'}
        onClick={() => setHudHidden(v => !v)}>{hudHidden ? '👁' : '🙈'}</button>}
      {!phone && <header className="app-header game-header">
        <h1><GuildLogo /></h1>
        {stats}
        {travel}
      </header>}

      <div className={`stage${phase === 'running' ? ' night' : ''}${danger && !modal ? ' danger' : ''}${phase === 'free' && neighborhood.eventDef.id === 'brownout' && !neighborhood.eventComplete ? ' brownout-event' : ''}`}>
        {phone && !modal && !wardrobe && !transitioning && <>
          {!fighter && phase === 'free' && <div className="phone-travel">{travel}</div>}
          <PhoneMenu live={voice.enabled && !voice.muted}>
            <GuildLogo />
            {stats}
            {voiceSlot}
          </PhoneMenu>
        </>}
        {phase === 'free' && !wardrobe && !fighter && !transitioning && <>
          <FieldBar profile={profile} field={field} open={()=>toggleOutfit(true)}/>
          {field.active && field.message && <div role="status" className="xp-flash">{field.message}</div>}
        </>}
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
                <small>Guild Bound · Solo hunt</small>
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
          audio={audio}
          key={roomId + (phase === 'running' ? ':hunt' : ':explore')}
          keeper={phase === 'running' ? keeper : undefined}
          room={room}
          activeEmotes={emotes.active}
          questMarkers={phase === 'free' && !fighter ? neighborhood.markers : []}
          arena={arena}
          outfit={outfit}
          hair={profile.hair} accessory={profile.accessory}
          mobs={field.active ? field.mobs : []}
          onTapMob={i=>{
            if(wardrobeRef.current || transitionRef.current) return
            const m=field.mobs.find(v=>v.i===i)
            if(!m) return
            const dist=Math.hypot(m.x-posRef.current.x,m.y-posRef.current.y)
            if(dist>Math.max(72,KITS[skin].slipper.range)) moveTo({x:m.x,y:m.y})
            else combatAction(dist<=KITS[skin].slap.range?'slap':'slipper')
          }}
          arenaEffects={field.active ? [...field.effects, ...arenaEffects] : arenaEffects}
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
        {phase === 'free' && isArena(roomId) && <ClashCutIn effects={arenaEffects} myId={myId} look={profile} peers={others}/>}
        {phase === 'free' && isArena(roomId) && !wardrobe && !transitioning && (
          <ArenaPanel key={skin} arena={arena} fighter={combatant} myId={myId} status={status} now={arenaNow} skin={skin} onJoin={enterArena} onLeave={exitArena} onMove={combatAction} look={profile} />
        )}
        {phase === 'free' && !wardrobe && !transitioning && !fighter && (
          <QuestBoard game={neighborhood} room={roomId} hidden={objectivesHidden} onToggleVisibility={toggleObjectives} onShoot={interact} onHunt={startHunt} onOpen={clearInput} />
        )}
        {!modal && !wardrobe && !transitioning && (
          <EmoteMenu audio={audio} onEmote={sendEmote} cooling={emotes.cooling} sound={emotes.sound} toggleSound={emotes.toggleSound} />
        )}
        {!modal && !wardrobe && !transitioning && !outOfPlay && <Joystick joyRef={joyRef} />}
        {!modal && !wardrobe && !transitioning && !outOfPlay && <InteractPrompt nearby={nearby} onInteract={interact} />}

        {wardrobe && <NameGate profile={profile} onCancel={()=>toggleOutfit(false)}
          onSubmit={next=>{save(next);toggleOutfit(false)}}/>}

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
