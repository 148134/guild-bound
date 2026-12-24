import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { MutableRefObject, ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { PLAYER_RADIUS, WORLD_H, WORLD_W } from '../game/constants'
import type { RemotePlayer } from '../game/useMultiplayer'
import type { Marker } from '../game/useNeighborhood'
import type { ArenaEffect, ArenaState, Fighter } from '../game/arena'
import { UltimateBackdrop } from './UltimateBackdrop'
import { AimMark, ChargePose, FallingStar } from './Ultimate'
import { KITS, brawls, casts as castsSpells } from '../game/arena'
import { paintSkills, startSkill } from '../game/skillFx'
import type { SkillFx } from '../game/skillFx'
import type { CastClock } from '../game/camera'
import { advanceShake, cameraSize, combatImpulse, REVEAL_MS, ultimatePortrait } from '../game/camera'
import { facingRow, frameBox, neck, NameLabel, SPRITE_H, SkinShape, HeldWeapon, HeldShield } from './SkinShape'
import { EmoteBubble } from './EmoteMenu'
import { FightEffect, PIXEL_FX_ATLAS } from './FightEffect'
import { posedFighters, WeaponClash } from './WeaponClash'
import { swingOf } from '../game/combo'
import { ComboSwing } from './ComboSwing'
import { WeaponSwing } from './WeaponSwing'
import { DuelFx, isBookCast, Trail } from './DuelFx'
import { savedShield, savedWeapon } from '../game/weapons'
import type { ClashLens } from '../game/clashMotion'
import type { Soundtrack } from '../game/sound'
import { BossLayer, BossWarning, GuardianOrbs, RaidPack } from './BossLayer'
import type { Monster } from '../game/field'
import { Critter, Plant, Shadows, plants } from './Meadow'
import { terrainLens } from '../game/tiltShift'
import { AfterDark } from './AfterDark'
import type { ActiveEmote, EmoteMap } from '../game/emotes'
import { ACTIVITY_SCORE } from '../game/state'
import type { GameState } from '../game/state'
import type { Outfit } from '../game/skins'
import { DEFAULT_TAG, nameTags } from '../game/skins'
import type { DoorDef, Nearby, PropDef, RoomDef, Vec } from '../game/types'

interface Props {
  audio: Soundtrack
  hair?: number
  accessory?: number
  mobs: Monster[]
  onTapMob: (i:number)=>void
  activeEmotes: EmoteMap
  questMarkers?: Marker[]
  arena?: ArenaState | null
  arenaEffects?: ArenaEffect[]
  arenaNow?: number
  keeper?: MutableRefObject<SVGGElement | null>
  room: RoomDef
  /** Live player position/direction. Read every frame; changing them does NOT re-render this component. */
  posRef: MutableRefObject<Vec>
  dirRef: MutableRefObject<Vec>
  /** Live (smoothed) remote players, keyed by id. Written by useMultiplayer every frame. */
  remotesRef: MutableRefObject<Map<string, RemotePlayer>>
  /** Remote players, updated on join/leave/rename and throttled otherwise. Used for structure only. */
  others?: RemotePlayer[]
  name?: string
  outfit: Outfit
  weapon?: number
  skin?: number
  myId?: string | null
  nearby: Nearby | null
  onMoveTo: (p: Vec) => void
  /** Latest game event (from useGameState). Drives screen shake and the floating +XP text. */
  lastEvent?: GameState['lastEvent']
  /** Treasure chests waiting to be opened. The courtyard chest glows while this is above 0. */
  chestsReady?: number
}

/** Higher = camera catches up to the player faster. */
const CAMERA_STIFFNESS = 8

// --- Walk animation ---------------------------------------------------------
/** Radians of walk-cycle phase per world px travelled (one hop every ~30px). */
const STRIDE = Math.PI / 34
/** Below this speed (px/s) a character counts as standing still. */
const WALK_MIN_SPEED = 8
/** A jump bigger than this in one frame is a teleport (door/spawn), not walking. */
const TELEPORT_PX = 60
/** Peak vertical lift of a hop, in world px. */
const BOB_PX = .35
const ME = 'me'

// --- Event feedback ---------------------------------------------------------
/** Floating "+XP" text lifetime. */
const POPUP_S = 1.2
const MAX_POPUPS = 5
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface Popup {
  id: number
  text: string
}

interface Anim {
  x: number
  y: number
  phase: number
  /** 0 = idle, 1 = fully walking; eased so starting/stopping blends smoothly. */
  amp: number
  face: number
}

type CombatPose = { push?: Vec; started: number; dir: number; hit: boolean }

interface Node {
  root: SVGGElement
  head: SVGGElement | null
  cell: SVGSVGElement | null
  sprite: SVGGElement | null
}

/**
 * Positions a character and applies its walk cycle straight to the DOM (no React render).
 * Walking = hop (lift) + squash/stretch + a slight sway; standing = a slow breathing wobble.
 */
function pose(nodes: Map<string, Node>, anims: Map<string, Anim>, id: string, p: Vec, dir: Vec, dt: number, now: number, reaction?: CombatPose, portrait?: ReturnType<typeof ultimatePortrait>) {
  const n = nodes.get(id)
  if (!n) return
  let a = anims.get(id)
  if (!a) {
    a = { x: p.x, y: p.y, phase: 0, amp: 0, face: 1 }
    anims.set(id, a)
  }
  const dist = Math.hypot(p.x - a.x, p.y - a.y)
  a.x = p.x
  a.y = p.y
  const teleported = dist > TELEPORT_PX
  const moving = !teleported && dt > 0 && dist / dt > WALK_MIN_SPEED
  if (dt > 0) a.amp += ((moving ? 1 : 0) - a.amp) * (1 - Math.exp(-14 * dt))
  if (!teleported) a.phase += dist * STRIDE
  // No walking hop or sway under a swing.
  if (n.root.querySelector('[data-swing]')) a.amp = 0
  const row = portrait ? 0 : facingRow(dir)
  a.face = row !== 0 && row !== 4 && dir.x < 0 ? -1 : 1
  const frame = a.amp > .25 && !portrait ? 1 + Math.floor(a.phase*4/Math.PI)%8 : 0
  // A combo swing swaps the cat's elements out and drives their facing itself.
  if (n.cell && !n.cell.isConnected) {
    n.head = n.root.querySelector<SVGGElement>('.cat-head')
    n.cell = n.root.querySelector<SVGSVGElement>('.cat-cell')
  }
  if (n.cell && !n.cell.closest('[data-swing]')) {
    const box = frameBox(Number(n.cell.dataset.base)+row, frame)
    if (n.cell.getAttribute('viewBox') !== box) {
      n.cell.setAttribute('viewBox', box)
      if (n.head) {
        n.head.dataset.facing = String(row)
        n.head.setAttribute('transform', neck(row, frame))
        n.head.querySelector('.mage-hat')?.setAttribute('viewBox', frameBox(row, 0))
      }
    }
  }

  const lift = Math.abs(Math.sin(a.phase)) // 0 = foot down, 1 = top of the hop
  const squash = a.amp * (.02 * lift - .01) + (1 - a.amp) * 0.015 * Math.sin(now / 400 + a.x * 0.05)
  const elapsed = reaction ? Math.max(0, now - reaction.started) : 400
  const pulse = reaction && elapsed < 220 ? Math.sin(Math.PI * elapsed / 220) : 0
  const sy = 1 + squash - pulse * (reaction?.hit ? .14 : .04)
  const sx = 1 - squash * 0.8 + pulse * (reaction?.hit ? .11 : .05)
  const sway = a.amp * Math.sin(a.phase) * 1.2 + pulse * (reaction?.dir ?? 0) * (reaction?.hit ? 13 : 8)
  const offset = pulse * (reaction?.dir ?? 0) * (reaction?.hit ? 7 : 8)

  const drag = reaction?.push ? Math.max(0, 1-elapsed/220) ** 2 : 0
  const x = p.x - drag*(reaction?.push?.x ?? 0)
  const y = p.y - drag*(reaction?.push?.y ?? 0) - (reaction?.push ? pulse*14 : 0)
  const framing = portrait ? ` translate(${portrait.x} ${portrait.y}) scale(${portrait.scale})` : ''
  n.root.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})${framing}`)
  // Pivot at the feet (local y = PLAYER_RADIUS) so squash/sway grow from the ground.
  n.sprite?.setAttribute(
    'transform',
    `translate(${offset.toFixed(2)} ${(PLAYER_RADIUS - a.amp * lift * BOB_PX).toFixed(2)}) rotate(${sway.toFixed(2)}) scale(${(a.face * sx).toFixed(3)} ${sy.toFixed(3)}) translate(0 ${-PLAYER_RADIUS})`,
  )
}

// --- Static shapes ----------------------------------------------------------


function PropShape({ prop, active = false, glow = false }: { prop: PropDef; active?: boolean; glow?: boolean }) {
  const { x, y, w, h } = prop.rect
  const highlight = active ? <rect x={x - 5} y={y - 5} width={w + 10} height={h + 10} rx={7} fill="none" stroke="#ffd166" strokeWidth={3} strokeDasharray="5 3" /> : null
  switch (prop.kind) {
    case 'scenery':
      return null
    case 'tree':
      return highlight
    case 'signboard':
      return (
        <g>
          {highlight}
          <rect x={x + w / 2 - 3} y={y + 20} width={6} height={h - 20} fill="#76502d" />
          <rect x={x} y={y} width={w} height={30} rx={4} fill="#9a6738" stroke="#59391f" strokeWidth={3} />
          <text x={x + w / 2} y={y + 19} textAnchor="middle" fontSize={10} fontWeight={700} fill="#fff1c7">INFO</text>
        </g>
      )
    case 'chest':
      return (
        <g>
          {glow && (
            <g style={{ pointerEvents: 'none' }}>
              <circle cx={x + w / 2} cy={y + h / 2} r={24} fill="#ffd166" opacity={0.3}>
                <animate attributeName="r" values="20;32;20" dur="1.4s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.4;0.1;0.4" dur="1.4s" repeatCount="indefinite" />
              </circle>
              {[0, 1, 2].map((i) => (
                <circle key={i} cx={x + 8 + i * ((w - 16) / 2)} cy={y + 4} r={2} fill="#fff1c7">
                  <animate attributeName="cy" values={`${y + 6};${y - 22}`} dur="1.6s" begin={`${i * 0.5}s`} repeatCount="indefinite" />
                  <animate attributeName="opacity" values="1;0" dur="1.6s" begin={`${i * 0.5}s`} repeatCount="indefinite" />
                </circle>
              ))}
            </g>
          )}
          {highlight}
          <rect x={x} y={y + 8} width={w} height={h - 8} rx={5} fill="#8a552d" stroke="#4e2f18" strokeWidth={3} />
          <path d={`M ${x + 2} ${y + 11} Q ${x + w / 2} ${y - 7} ${x + w - 2} ${y + 11} Z`} fill="#a96c38" stroke="#4e2f18" strokeWidth={3} />
          <rect x={x + w / 2 - 4} y={y + 12} width={8} height={11} rx={2} fill="#e9c46a" />
        </g>
      )
  }
}

function Door({ door, active }: { door: DoorDef; active: boolean }) {
  const { x, y, w, h } = door.rect
  const width = door.label.length * 5.1 + 18
  return (
    <g data-cx={x + w/2} data-cy={y + h - 12} data-half={width/2} className={active ? "campus-door active" : "campus-door"} transform={`translate(${x + w / 2} ${y + h - 12})`}>
      <rect x={-width / 2} y={-8} width={width} height={16} rx={4}
        fill={active ? "#ffe45a" : "#fff9df"} stroke="#283149" strokeWidth={active ? 2 : 1} />
      <text textAnchor="middle" y={3} fontSize={8.5} fontWeight={700} fill="#283149">
        {door.label}
      </text>
    </g>
  )
}

// These only re-render when their own props change (room data objects are module constants).
const MPropShape = memo(PropShape)
const MDoor = memo(Door)


interface MoverProps {
  hair?: number
  accessory?: number
  emote?: ActiveEmote
  fighter?: Fighter
  arenaNow?: number
  shotAspect?: number
  id: string
  outfit: Outfit
  weapon?: number
  shield?: number
  swing?: number
  skin: number
  name?: string
  color: string
  underline: boolean
  bold?: boolean
  register: (id: string, el: SVGGElement | null) => void
  /** Floating "+XP" texts, only passed for your own character. */
  popups?: Popup[]
  onPopupDone?: (id: number) => void
}

/**
 * A walking character (you or another player). Its position, flip and walk cycle are applied to the
 * DOM by RoomView's frame loop, so this only re-renders when skin / name / name colour change.
 */
const Mover = memo(function Mover({ id, skin, hair, accessory, outfit, weapon, shield, swing, name, color, underline, bold, register, popups, onPopupDone, emote, fighter, shotAspect, arenaNow = 0 }: MoverProps) {
  // Stable ref callback: re-rendering (e.g. a new popup) must not detach/re-attach the node and reset its walk cycle.
  const setRef = useCallback((el: SVGGElement | null) => register(id, el), [register, id])
  return (
    <g ref={setRef} data-cat={id}>
      {shotAspect && <UltimateBackdrop skin={fighter?.skin ?? skin} aspect={shotAspect} />}
      <ellipse cy={PLAYER_RADIUS - 2} rx={PLAYER_RADIUS} ry={5} fill="rgba(0,0,0,0.35)" />
      {fighter && (fighter.blockUntil > arenaNow || fighter.shieldUntil > arenaNow || fighter.dodgeUntil > arenaNow) && (
        <ellipse cy={-9} rx={22} ry={31} fill={fighter.blockUntil > arenaNow ? '#6de6ff22' : '#ffe66d22'} stroke={fighter.blockUntil > arenaNow ? '#6de6ff' : '#ffe66d'} strokeWidth={2} strokeDasharray="5 3" />
      )}
      <g className="sprite">
        <g transform={fighter?.hp === 0 ? 'rotate(82 0 7)' : undefined} opacity={fighter?.hp === 0 ? 0.65 : 1}>
          {swing && fighter?.hp !== 0 && brawls(fighter?.skin ?? skin)
            ? <ComboSwing cue={swing} weapon={weapon} shield={shield} skin={fighter?.skin ?? skin}
                cat={(dir, frame) => <SkinShape hair={hair} accessory={accessory} outfit={outfit} skin={fighter?.skin ?? skin} dir={dir} frame={frame} />}/>
            : <>
          <g transform={fighter?.cast ? 'translate(0 2) scale(1.06 .88)' : undefined}>
            <SkinShape hair={hair} accessory={accessory} outfit={outfit} skin={fighter?.skin ?? skin} />
          </g>
          {/* Inside the sprite so it turns and bobs with the cat. */}
          {fighter?.hp !== 0 && (swing
            ? <WeaponSwing cue={swing} weapon={weapon} shield={shield} skin={fighter?.skin ?? skin}/>
            : <><HeldWeapon choice={weapon} skin={fighter?.skin ?? skin}/><HeldShield choice={shield} skin={fighter?.skin ?? skin}/></>)}
          </>}
        </g>
      </g>
      {fighter?.cast && <ChargePose cinematic={!!shotAspect} cast={fighter.cast} skin={fighter.skin ?? skin} />}
      <g className={shotAspect ? 'ult-labels' : undefined}>
        {name && <NameLabel name={name} tag={{ color, underline }} bold={bold} />}
        {fighter && fighter.mode !== 'roam' && <g transform="translate(-20 -56)" pointerEvents="none">
          <rect width={40} height={6} rx={3} fill="#521e32" stroke="#29354d" strokeWidth={1} />
          <rect x={1} y={1} width={38 * fighter.hp / fighter.maxHp} height={4} rx={2} fill={fighter.hp > fighter.maxHp * .35 ? '#61e79c' : '#ff737d'} />
          {fighter.stunUntil > arenaNow && <text x={20} y={-4} textAnchor="middle" fontSize={13}>💫</text>}
          {fighter.hp === 0 && <text x={20} y={-4} textAnchor="middle" fontSize={13} fontWeight={900} fill="#ffde78" stroke="#29354d" strokeWidth={2} paintOrder="stroke">KO!</text>}
        </g>}
        <EmoteBubble emote={emote} y={PLAYER_RADIUS - SPRITE_H - (fighter ? 35 : 23)} />
      </g>
      {popups?.map((p) => (
        <motion.g
          key={p.id}
          initial={{ y: 0, opacity: 1 }}
          animate={{ y: -30, opacity: [1, 1, 0] }}
          transition={{ y: { duration: POPUP_S, ease: 'easeOut' }, opacity: { duration: POPUP_S, times: [0, 0.6, 1] } }}
          onAnimationComplete={() => onPopupDone?.(p.id)}
        >
          <text
            x={((p.id % 3) - 1) * 12}
            y={PLAYER_RADIUS - SPRITE_H - 16}
            textAnchor="middle"
            fontSize={12}
            fontWeight={800}
            fill="#ffd166"
            stroke="rgba(8,10,24,0.8)"
            strokeWidth={3}
            paintOrder="stroke"
            style={{ pointerEvents: 'none' }}
          >
            {p.text}
          </text>
        </motion.g>
      ))}
    </g>
  )
})

export function RoomView({ audio, hair, accessory, mobs, onTapMob, activeEmotes, questMarkers = [], arena = null, arenaEffects = [], arenaNow = 0, keeper, room, posRef, dirRef, remotesRef, name, outfit, skin = 0, myId = null, others = [], nearby, onMoveTo, lastEvent = null, chestsReady = 0 }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const sceneryRef = useRef<HTMLCanvasElement>(null)
  const mapScale = useRef(1)
  const terrain = `${import.meta.env.BASE_URL}maps/neighborhood/${room.id}.webp`
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<SVGSVGElement>(null)
  const skills = useRef<SkillFx[]>([])
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const [popups, setPopups] = useState<Popup[]>([])
  const shakeRef = useRef({ t: 0, dur: 1, amp: 0, ox: 0, oy: 0 })
  const handledSeq = useRef(lastEvent?.seq ?? 0)
  const onPopupDone = useCallback((id: number) => setPopups((list) => list.filter((p) => p.id !== id)), [])

  const outside = room.id === 'umtc-campus'
  const worldWidth = room.cameraBounds?.w ?? WORLD_W
  const worldHeight = room.cameraBounds?.h ?? WORLD_H
  const foliage = useMemo(()=>plants(room.id),[room.id])
  const selfFighter = myId ? arena?.fighters[myId] : undefined
  const raiding = selfFighter?.mode === 'raid' && !selfFighter.raidResult
  const watching = raiding && selfFighter.hp === 0
    ? Object.entries(arena?.fighters ?? {}).find(([, f]) => f.mode === 'raid' && !f.raidResult && f.hp > 0)?.[0]
    : undefined
  const reduced = useReducedMotion()
  const localCast = reduced ? undefined : selfFighter?.cast
  const castClock = useRef<CastClock | null>(null)
  const zoomRef = useRef(1)
  const clashLens = useRef<ClashLens | null>(null)
  useLayoutEffect(() => {
    if (!localCast) {
      castClock.current = null
      svgRef.current?.style.removeProperty('--ult-focus')
      if (reduced) zoomRef.current = 1
      return
    }
    // Keep the first timestamp across server snapshots. A delayed packet
    // cannot rewind the animation or restart the zoom after the reveal.
    const now = performance.now()
    const clock = castClock.current
    if (!clock) castClock.current = {start:now, total:localCast.remainingMs}
    else clock.total = Math.min(clock.total, now - clock.start + localCast.remainingMs)
  }, [localCast, reduced])
  const seenCombat = useRef(new WeakSet<ArenaEffect>())
  const combatPoses = useRef(new Map<string, CombatPose>())
  useEffect(() => {
    const sources = [PIXEL_FX_ATLAS]
    for (const src of sources) { const image = new Image(); image.src = src }
  }, [room.id])
  useEffect(() => {
    for (const event of arenaEffects) {
      if (seenCombat.current.has(event)) continue
      seenCombat.current.add(event)
      if (prefersReducedMotion()) continue
      const direction = Math.sign(event.destination.x - event.origin.x) || 1
      const started = performance.now()
      const fx = startSkill(event, started)
      if (fx) {
        const active = skills.current
        active.push(fx)
        // Bound simultaneous spells in crowded rooms, keeping signature moves longest.
        if (active.length > 12) {
          const basic = active.findIndex(f => f.event.move !== 'ultimate')
          active.splice(Math.max(0,basic),1)
        }
      }
      if (event.outcome !== 'charge' && event.outcome !== 'heal' && event.move !== 'block' && event.move !== 'dodge') combatPoses.current.set(event.attacker === myId ? ME : event.attacker, { started, dir: direction, hit: false })
      if (event.target && event.damage) combatPoses.current.set(event.target === myId ? ME : event.target, {
        started, dir: direction, hit: true,
        push: event.push && event.target === myId
          ? { x:event.push.x-event.destination.x, y:event.push.y-event.destination.y } : undefined,
      })
      const distance = Math.hypot(event.origin.x - posRef.current.x, event.origin.y - posRef.current.y)
      const kick = combatImpulse(event, myId ?? ME, raiding, distance)
      const shake = shakeRef.current
      // A simultaneous smaller hit must not cancel a heavy impact.
      if (kick && kick.amp >= shake.amp * (shake.t / shake.dur) ** 1.5) {
        Object.assign(shake, kick, { t: kick.dur })
      }
    }
  }, [arenaEffects, myId, raiding, posRef])

  // React to game events: shake the camera, float the XP gained above your cat.
  useEffect(() => {
    if (!lastEvent) {
      handledSeq.current = 0 // game was reset
      return
    }
    if (lastEvent.seq === handledSeq.current) return
    handledSeq.current = lastEvent.seq
    const e = lastEvent.event
    const shake = (amp: number, dur: number) => {
      if (prefersReducedMotion()) return
      shakeRef.current = { ...shakeRef.current, t: dur, dur, amp }
    }
    if (e.type === 'boss_hit') {
      shake(Math.min(2 + e.damage / 20, 6), 0.2) // bigger hits shake harder, capped
    } else if (e.type === 'chest_unlock') {
      shake(3.5, 0.28)
    } else if (e.type === 'activity') {
      const gained = Math.round(ACTIVITY_SCORE[e.activity].xp * (e.amount ?? 1))
      setPopups((list) => [...list, { id: lastEvent.seq, text: `+${gained} XP` }].slice(-MAX_POPUPS))
    }
  }, [lastEvent])

  // Camera follows the player, smoothed and clamped so it never shows outside the room.
  const cameraLift = raiding ? 32 : (room.cameraLift ?? 12)
  const [{ viewW, viewH }, setView] = useState(() => cameraSize(WORLD_W, WORLD_H))
  useLayoutEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    // Use local layout dimensions, which stay in game axes even when CSS rotates a phone.
    const measure = () => {
      const w = svg.clientWidth, h = svg.clientHeight
      const size = cameraSize(w, h)
      mapScale.current = Math.min(w / size.viewW, h / size.viewH)
      const canvas = canvasRef.current
      if (canvas && w && h) {
        const ratio = Math.min(window.devicePixelRatio || 1, 1440/w, 900/h)
        canvas.width = Math.round(w*ratio)
        canvas.height = Math.round(h*ratio)
      }
      setView(prev => prev.viewW === size.viewW && prev.viewH === size.viewH ? prev : size)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(svg)
    return () => observer.disconnect()
  }, [outside])
  const camRef = useRef({ x: posRef.current.x, y: posRef.current.y - cameraLift, roomId: room.id })

  const nodes = useRef(new Map<string, Node>())
  const anims = useRef(new Map<string, Anim>())
  const othersRef = useRef(others)
  othersRef.current = others

  /** Live position + facing for 'me' or a remote id. */
  const lookup = useCallback(
    (id: string): { x: number; y: number; dir: Vec } | undefined => {
      if (id === ME) return { x: posRef.current.x, y: posRef.current.y, dir: dirRef.current }
      return remotesRef.current.get(id) ?? othersRef.current.find((o) => o.id === id)
    },
    [posRef, dirRef, remotesRef],
  )

  const register = useCallback(
    (id: string, el: SVGGElement | null) => {
      if (!el) {
        nodes.current.delete(id)
        anims.current.delete(id)
        return
      }
      nodes.current.set(id, { root: el, head: el.querySelector<SVGGElement>('.cat-head'), cell: el.querySelector<SVGSVGElement>('.cat-cell'), sprite: el.querySelector<SVGGElement>('.sprite') })
      const e = lookup(id)
      if (e) pose(nodes.current, anims.current, id, e, e.dir, 0, performance.now()) // place before first paint
    },
    [lookup],
  )

  // Depth order of everything standing on the floor. Statics never move; the movers' y is read live.
  const statics = useMemo(
    () => [
      ...room.props.filter((p) => p.solid && p.kind !== 'scenery').map((p) => ({ key: `p:${p.id}`, y: p.rect.y + p.rect.h })),
    ],
    [room],
  )
  const computeOrder = () => {
    const list = [...statics]
    for (const p of foliage) list.push({key:p.key,y:p.y})
    for (const m of mobs) list.push({key:'mob'+m.i,y:m.y+9})
    if (arena?.boss) list.push({ key: arena.boss.id, y: arena.boss.y + 10 })
    for (const o of othersRef.current) list.push({ key: o.id, y: (lookup(o.id) ?? o).y + PLAYER_RADIUS })
    // On a shared spawn point your own outfit should be visible.
    list.push({ key:ME, y:posRef.current.y+PLAYER_RADIUS })
    return list.sort((a, b) => a.y - b.y).map((e) => e.key)
  }
  const computeOrderRef = useRef(computeOrder)
  computeOrderRef.current = computeOrder
  const renderedOrder = useRef('')

  useLayoutEffect(() => {
    const labels = svgRef.current?.getElementsByClassName('campus-door')
    const footprints = svgRef.current?.querySelectorAll<SVGGElement>('.step-dust')
    const recent: {x:number;y:number;at:number}[]=[]
    let prev = {...posRef.current}
    const trees = svgRef.current?.querySelectorAll<SVGGElement>('.tree-layer,.grain-layer,.tree-shadow')
    const scenery = sceneryRef.current
    if (!scenery) return
    const paintTerrain = terrainLens(scenery, terrain, worldWidth, worldHeight)
    let lastPosition = ''
    let held = { plane: camRef.current.y, vh: viewH }
    const apply = () => {
      const c = camRef.current
      const s = shakeRef.current
      const lens = clashLens.current
      const z = zoomRef.current * (lens?.zoom ?? 1)
      const vw = viewW / z, vh = viewH / z
      const limits = room.cameraBounds ?? { x: 0, y: 0, w: WORLD_W, h: WORLD_H }
      const edgeX = Math.max(limits.x, limits.x + limits.w - vw)
      const edgeY = Math.max(limits.y, limits.y + limits.h - vh)
      const baseX = Math.min(Math.max(c.x - vw / 2, limits.x), edgeX)
      const baseY = Math.min(Math.max(c.y - vh / 2, limits.y), edgeY)
      const x = Math.min(edgeX, Math.max(limits.x, baseX + (lens?.kickX ?? s.ox)))
      const y = Math.min(edgeY, Math.max(limits.y, baseY + (lens?.kickY ?? s.oy)))
      // Match the SVG's xMidYMid meet camera in local (pre-phone-rotation) pixels.
      // Keep the softened image on its own layer so movement only changes its transform.
      const position = `scale(${mapScale.current * z}) translate(${-x - vw / 2}px, ${-y - vh / 2}px)`
      if (position !== lastPosition) {
        scenery.style.transform = position
        lastPosition = position
      }
      // Follow the smoothed subject as the camera clamps at either end of the map.
      const focus = Math.max(.25, Math.min(.76, (c.y + cameraLift - 10 - baseY) / vh))
      const plane = baseY + focus * vh
      // Repainting the map and re-blurring trees on every zoom step costs frames,
      // so both hold still while the clash camera is in charge.
      if (!lens) held = { plane, vh }
      paintTerrain(held.plane, held.vh)
      // Fade the entire sign as it scrolls out instead of leaving a sliver at the edge.
      if (labels) for (let i = 0; i < labels.length; i++) {
        const label = labels[i] as SVGGElement
        const cx = Number(label.dataset.cx), cy = Number(label.dataset.cy)
        const margin = Math.min(cx - x, x + vw - cx) - Number(label.dataset.half)
        const height = svgRef.current?.clientHeight ?? 0
        const headroom = height ? (height<=550 ? 52 : cx-x<vw*.26 ? 123 : 0)*vh/height : 0
        const vertical = Math.min(cy - y - headroom, y + vh - cy) - 10
        const opacity = String(Math.min(1, Math.max(0, Math.min(margin, vertical) / 6)))
        if (label.style.opacity !== opacity) label.style.opacity = opacity
      }
      if (!lens) trees?.forEach(tree=>{
        const ty = Number(tree.dataset.y)
        const width = Number(tree.dataset.w ?? 0)
        const tx = Number(tree.dataset.x)
        const isTree=tree.classList.contains('tree-layer')
        // Skip parallax and blur updates for distant parts of the meadow.
        if (ty < y - 40 || ty > y + vh + width + 40 || tx < x - width || tx > x + vw + width) return
        // Use the visual center of foliage and the ground level of each shadow.
        const depth = Math.abs(ty - width * (isTree ? .54 : .27) - plane) / vh
        const blur = depth > .37 ? 'far' : depth > .23 ? 'soft' : 'sharp'
        if (tree.dataset.focus !== blur) tree.dataset.focus = blur
        if (tree.classList.contains('tree-shadow')) return
        const dx = tx - posRef.current.x, dy = ty - posRef.current.y
        const behind=dy>12 && dy<(isTree?width+21:width*.25+10) && Math.abs(dx)<width*.48
        const opacity=behind?(isTree?'.33':'.44'):'1'
        if(tree.style.opacity!==opacity) tree.style.opacity=opacity
        if(!isTree) return
        if(!reduced) tree.setAttribute('transform',`translate(${(tx-x-vw/2)*.047} ${(ty-y-vh/2)*.034})`)
      })
      const box = `${x} ${y} ${vw} ${vh}`
      svgRef.current?.setAttribute('viewBox', box)
      overlayRef.current?.setAttribute('viewBox', box)
      return {x, y, w:vw, h:vh}
    }
    if (camRef.current.roomId !== room.id) {
      camRef.current = { x: posRef.current.x, y: posRef.current.y - cameraLift, roomId: room.id } // snap on room change
    }
    apply()
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now

      const k = 1 - Math.exp(-CAMERA_STIFFNESS * dt)
      const c = camRef.current
      const target = (watching && lookup(watching)) || posRef.current
      const lens = clashLens.current
      c.x += ((lens?.x ?? target.x) - c.x) * k
      c.y += ((lens?.y ?? (target.y - cameraLift)) - c.y) * k

      const clock = castClock.current
      const left = clock ? clock.total - (now - clock.start) : 0
      const closeUp = clock && left > REVEAL_MS && !reduced
      const zk = 1 - Math.exp(-(closeUp ? 6 : 14) * dt)
      zoomRef.current += ((closeUp ? 1.45 : 1) - zoomRef.current) * zk

      const s = shakeRef.current
      if (s.t > 0) advanceShake(s, dt)
      const view = apply()
      const portrait = clock && closeUp ? ultimatePortrait(clock, now, view, target) : undefined
      const focus = portrait?.focus ?? 0
      if (clock) svgRef.current?.style.setProperty('--ult-focus', String(focus))
      if (overlayRef.current) overlayRef.current.style.opacity = String(1-focus)
      if (canvasRef.current) paintSkills(canvasRef.current, skills.current, view, now, reduced ? 1 : focus)

      for (const id of nodes.current.keys()) {
        const e = lookup(id)
        const reaction = combatPoses.current.get(id)
        if (reaction && now - reaction.started >= 220) combatPoses.current.delete(id)
        if (e) pose(nodes.current, anims.current, id, e, e.dir, dt, now, reaction, id === ME ? portrait : undefined)
      }

      if (outside && !reduced && footprints) {
        const p=posRef.current, gap=Math.hypot(p.x-prev.x,p.y-prev.y)
        if(gap>16) {
          if(gap<36) {
            recent.unshift({x:prev.x,y:prev.y+11,at:now})
            if(recent.length>4) recent.pop()
          }
          prev={...p}
        }
        footprints.forEach((el,i)=>{
          const mark=recent[i]
          const age=mark?(now-mark.at)/420:1
          if(age>=1) {
            if(el.style.opacity!=='0')el.style.opacity='0'
            return
          }
          el.style.opacity=String(.75*(1-age))
          el.setAttribute('transform',`translate(${mark.x-age*3} ${mark.y-age*7}) scale(${.7+age*.6})`)
        })
      }
      // Only re-render React when the draw order actually changes (someone walks past a prop or player).
      if (computeOrderRef.current().join('|') !== renderedOrder.current) rerender()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [room.id, terrain, room.cameraBounds, worldWidth, worldHeight, viewW, viewH, cameraLift, posRef, lookup, reduced, watching, outside])

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = e.currentTarget
    // getScreenCTM ignores the CSS quarter-turn on portrait phones (iOS Safari),
    // so map the tap from the on-screen box ourselves, as the market does.
    const r = svg.getBoundingClientRect()
    const view = svg.viewBox.baseVal
    const rotated = matchMedia('(orientation:portrait) and (max-width:700px) and (pointer:coarse)').matches
    const width = rotated ? r.height : r.width
    const height = rotated ? r.width : r.height
    const scale = Math.min(width / view.width, height / view.height)
    if (!scale) return
    const sx = rotated ? e.clientY - r.top : e.clientX - r.left
    const sy = rotated ? r.right - e.clientX : e.clientY - r.top
    const p = {
      x: view.x + (sx - (width - view.width * scale) / 2) / scale,
      y: view.y + (sy - (height - view.height * scale) / 2) / scale,
    }
    onMoveTo({ x: p.x, y: p.y })
  }

  // Players sharing a skin get distinct colored, underlined names.
  const tags = nameTags([{ id: myId ?? '~me', skin: (myId ? arena?.fighters[myId]?.skin : undefined) ?? skin },
    ...others.map(o => ({ id:o.id, skin:arena?.fighters[o.id]?.skin ?? o.skin }))])
  const byKey = new Map<string, ReactNode>()
  for (const p of room.props) {
    if (p.solid && p.kind !== 'scenery') byKey.set(`p:${p.id}`, <MPropShape key={p.id} prop={p} glow={p.kind === 'chest' && chestsReady > 0} />)
  }
  for (const {key,...p} of foliage) byKey.set(key,<Plant key={key} {...p}/>)
  for (const m of mobs) byKey.set('mob'+m.i,<Critter key={'mob'+m.i} mob={m} onTap={onTapMob}/>)
  const myTag = tags.get(myId ?? '~me') ?? DEFAULT_TAG
  /** The latest U press by this cat. A duel's delayed hit must not replay it. */
  const swingFor = (id: string) => {
    const duelling = arena?.fighters[id]?.mode === 'pvp'
    const e = [...arenaEffects].reverse().find(e => e.attacker === id && (e.move === 'slap' || (e.move === 'slipper' && brawls(e.skin ?? 0))) && !e.slash
      && e.outcome !== 'clash' && !castsSpells(e.skin ?? 0) && (!duelling || e.outcome === 'windup' || e.outcome === 'miss'))
    // Registered here so the cat and its slash share one combo step and clock.
    if (e && brawls(e.skin ?? 0)) swingOf(e)
    return e && (e.id + 1) * (e.destination.x < e.origin.x ? -1 : 1)
  }
  byKey.set(ME, <Mover swing={swingFor(myId ?? ME)} hair={hair} accessory={accessory} shotAspect={localCast ? viewW/viewH : undefined} fighter={selfFighter} arenaNow={selfFighter ? arenaNow : undefined} key={ME} id={ME} weapon={savedWeapon()} shield={savedShield()} outfit={outfit} skin={skin} name={name} color={myTag.color} underline={myTag.underline} bold register={register} popups={popups} onPopupDone={onPopupDone} emote={activeEmotes[ME]} />)
  for (const o of others) {
    const t = tags.get(o.id) ?? DEFAULT_TAG
    const fighter = arena?.fighters[o.id]
    byKey.set(o.id, <Mover swing={swingFor(o.id)} fighter={fighter} arenaNow={fighter ? arenaNow : undefined} key={o.id} id={o.id} weapon={o.weapon} shield={o.shield} outfit={o.outfit} skin={o.skin} name={o.name} color={t.color} underline={t.underline} register={register} emote={activeEmotes[o.id]} />)
  }

  const casts = Object.entries(arena?.fighters ?? {}).flatMap(([key, f]) =>
    f.cast ? [{key, cast:f.cast, skin:f.skin ?? 0}] : [])
  const boss = raiding ? arena?.boss : null
  const bossHit = boss ? [...arenaEffects].reverse().find(e => e.target === boss.id && e.damage > 0)?.id : undefined
  if (boss) byKey.set(boss.id, <BossLayer key={boss.id} boss={boss} hitId={bossHit} />)
  // The prompt takes over from the sign at close range so neither covers the other.
  const doors = outside && nearby?.kind === 'door' ? room.doors.filter(d => d.id !== nearby.id) : room.doors
  const order = computeOrder()
  renderedOrder.current = order.join('|')
  // Keep the same keyed Mover and its live pose on top of the scene while charging.
  const drawOrder = localCast ? [...order.filter(key => key !== ME), ME] : order
  const posed = posedFighters(arena, !!boss)

  const layer = {position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'} as const
  const raidActive = boss && boss.stage !== 'cleared'
  return <>
    <canvas aria-hidden="true" ref={sceneryRef} style={{ width: worldWidth, height: worldHeight }}
      className={raidActive ? 'campus-map raid-active' : 'campus-map'} />
    <svg
      ref={svgRef}
      className={raidActive ? 'room-svg raid-active' : 'room-svg'}
      viewBox={`0 0 ${viewW} ${viewH}`}
      preserveAspectRatio="xMidYMid meet"
      onPointerDown={handlePointerDown}
      role="img"
      aria-label={`${room.name}. Click or tap the floor to walk.`}
    >
      <AfterDark room={room.id} width={worldWidth} height={worldHeight} />
      <Shadows room={room.id}/>
      {outside && !reduced && [0,1,2,3].map(i=><g key={'dust'+i} className="step-dust" style={{opacity:0}} pointerEvents="none">
        <path d="M-4 0h3v2h-3z M2 -3h2v2H2z M6 0h1v1H6z" fill="#fff2b0"/>
      </g>)}
      {mobs.map(m=>m.warn>.65 && <g key={m.i} transform={`translate(${m.x} ${m.y+6})`} pointerEvents="none">
        <circle r={m.spec.radius} fill="#a60d362a" stroke="#ff2858" strokeWidth={1.6}/>
        <circle r={m.spec.radius*(m.warn-.65)/.35} fill="#ff21595a" stroke="#fff5be" strokeWidth={1}/>
      </g>)}
      {casts.map(({key,cast,skin}) => <AimMark key={key} cast={cast} skin={skin} />)}

      {doors.filter(d => (!selfFighter || selfFighter.mode === 'roam' || (nearby?.kind === 'door' && nearby.id === d.id))).map((d) => (
        <MDoor key={d.id} door={d} active={nearby?.kind === 'door' && nearby.id === d.id} />
      ))}

      {questMarkers.map(m => (
        <g key={(m.shared ? 'event-' : 'quest-') + m.id} transform={`translate(${m.x} ${m.y})`} pointerEvents="none" className="quest-marker">
          <ellipse rx={16} ry={7} fill={m.shared ? '#a78bfa' : '#ffe66d'} opacity={0.6} />
          <g className="quest-marker-bob">
            <path d="M -5 -14 L 0 -4 L 5 -14" fill={m.shared ? '#8b5cf6' : '#ffc845'} stroke="#29354d" strokeWidth={1.3} />
            <circle cy={-26} r={14} fill={m.shared ? '#c4b5fd' : '#ffe66d'} stroke="#29354d" strokeWidth={2} />
            <text y={-20.5} fontSize={17} textAnchor="middle">{m.emoji}</text>
          </g>
        </g>
      ))}
      {boss && <BossWarning boss={boss} />}
      {raiding && arena && <RaidPack mobs={arena.mobs} />}
        {Object.entries(arena?.fighters ?? {}).map(([id, f]) => f.mode === 'pvp' && (f.boostUntil ?? 0) > arenaNow &&
          <Trail key={'trail'+id} id={id === myId ? ME : id} from={f.stunUntil} until={f.boostUntil!} color={id < (f.rival ?? '') ? '#2fb8ff' : '#ff8a1f'}/>)}
      {drawOrder.map((k) => posed.has(k === ME ? myId ?? ME : k) ? null : byKey.get(k))}
      {keeper && (
        <g ref={keeper} transform="translate(-100 -100)" pointerEvents="none">
          <ellipse cy={11} rx={20} ry={6} fill="#280513" opacity={0.7} />
          <image className="bellkeeper" href={`${import.meta.env.BASE_URL}aling-belen.webp`} x={-29} y={-55} width={58} height={70} />
        </g>
      )}
    </svg>
    <>
      <canvas ref={canvasRef} style={layer} aria-hidden="true" />
      <svg ref={overlayRef} style={layer} aria-hidden="true" viewBox={`0 0 ${viewW} ${viewH}`}>
        {arena?.clashes.map(clash=>{
          const a=clash.a===(myId??ME)?lookup(ME):clash.a===boss?.id?boss:lookup(clash.a)
          const b=clash.b===(myId??ME)?lookup(ME):clash.b===boss?.id?boss:lookup(clash.b)
          if(!a||!b)return boss && clash.b===boss.id ? <BossLayer key={boss.id} boss={boss} hitId={bossHit}/> : null
          return <WeaponClash key={clash.id} clash={clash} a={a} b={b} fighters={arena.fighters}
            myId={myId} look={{hair, accessory}} lens={clashLens} audio={audio} boss={boss} bossHit={bossHit} width={worldWidth} height={worldHeight} />
        })}
        {casts.map(({key,cast,skin}) => KITS[skin].ultimate.kind === 'meteor' &&
          <FallingStar key={key} cast={cast} skin={skin} />)}
        {arenaEffects.map(e => (e.duel || e.slash || e.move === 'block' || e.move === 'meme' || e.outcome === 'heal' || isBookCast(e)) &&
          <DuelFx key={'duel'+e.id} effect={e} myId={myId} lens={clashLens}
            gear={id => id === myId ? { weapon: savedWeapon(), shield: savedShield() } : others.find(o => o.id === id) ?? {}}/>)}
        {arenaEffects.map(e => <FightEffect key={e.id} effect={e} outfit={e.attacker===(myId??ME)?outfit:others.find(o=>o.id===e.attacker)?.outfit}/>)}
        {boss && <GuardianOrbs boss={boss} />}
      </svg>
    </>
  </>
}
