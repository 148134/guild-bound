import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { MutableRefObject, ReactNode } from 'react'
import { motion } from 'framer-motion'
import { PLAYER_RADIUS, WORLD_H, WORLD_W } from '../game/constants'
import type { RemotePlayer } from '../game/useMultiplayer'
import { NameLabel, SPRITE_H, SkinShape } from './SkinShape'
import { ACTIVITY_SCORE } from '../game/state'
import type { GameState } from '../game/state'
import { DEFAULT_TAG, nameTags } from '../game/skins'
import type { DoorDef, Nearby, NpcDef, PropDef, RoomDef, Vec } from '../game/types'

interface Props {
  room: RoomDef
  /** Live player position/direction. Read every frame; changing them does NOT re-render this component. */
  posRef: MutableRefObject<Vec>
  dirRef: MutableRefObject<Vec>
  /** Live (smoothed) remote players, keyed by id. Written by useMultiplayer every frame. */
  remotesRef: MutableRefObject<Map<string, RemotePlayer>>
  /** Remote players, updated on join/leave/rename and throttled otherwise. Used for structure only. */
  others?: RemotePlayer[]
  name?: string
  skin?: number
  myId?: string | null
  nearby: Nearby | null
  onMoveTo: (p: Vec) => void
  /** Latest game event (from useGameState). Drives screen shake and the floating +XP text. */
  lastEvent?: GameState['lastEvent']
  /** Treasure chests waiting to be opened. The courtyard chest glows while this is above 0. */
  chestsReady?: number
}

/** Camera zoom: 1 = whole room visible, 2 = half the room visible. */
const CAMERA_ZOOM = 1.8
/** Higher = camera catches up to the player faster. */
const CAMERA_STIFFNESS = 8

const WALL_SIDE = 30
const WALL_TOP = 90

// --- Walk animation ---------------------------------------------------------
/** Radians of walk-cycle phase per world px travelled (one hop every ~30px). */
const STRIDE = Math.PI / 30
/** Below this speed (px/s) a character counts as standing still. */
const WALK_MIN_SPEED = 8
/** A jump bigger than this in one frame is a teleport (door/spawn), not walking. */
const TELEPORT_PX = 60
/** Peak vertical lift of a hop, in world px. */
const BOB_PX = 2.5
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

interface Node {
  root: SVGGElement
  sprite: SVGGElement | null
}

/**
 * Positions a character and applies its walk cycle straight to the DOM (no React render).
 * Walking = hop (lift) + squash/stretch + a slight sway; standing = a slow breathing wobble.
 */
function pose(nodes: Map<string, Node>, anims: Map<string, Anim>, id: string, p: Vec, dir: Vec, dt: number, now: number) {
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
  if (dir.x < -0.3) a.face = -1
  else if (dir.x > 0.3) a.face = 1 // between the thresholds keep facing, so vertical walking doesn't flip the cat

  const lift = Math.abs(Math.sin(a.phase)) // 0 = foot down, 1 = top of the hop
  const squash = a.amp * (0.1 * lift - 0.06) + (1 - a.amp) * 0.015 * Math.sin(now / 400 + a.x * 0.05)
  const sy = 1 + squash
  const sx = 1 - squash * 0.8
  const sway = a.amp * Math.sin(a.phase) * 3

  n.root.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`)
  // Pivot at the feet (local y = PLAYER_RADIUS) so squash/sway grow from the ground.
  n.sprite?.setAttribute(
    'transform',
    `translate(0 ${(PLAYER_RADIUS - a.amp * lift * BOB_PX).toFixed(2)}) rotate(${sway.toFixed(2)}) scale(${(a.face * sx).toFixed(3)} ${sy.toFixed(3)}) translate(0 ${-PLAYER_RADIUS})`,
  )
}

// --- Static shapes ----------------------------------------------------------

function PropShape({ prop, active = false, glow = false }: { prop: PropDef; active?: boolean; glow?: boolean }) {
  const { x, y, w, h } = prop.rect
  const highlight = active ? <rect x={x - 5} y={y - 5} width={w + 10} height={h + 10} rx={7} fill="none" stroke="#ffd166" strokeWidth={3} strokeDasharray="5 3" /> : null
  switch (prop.kind) {
    case 'rug':
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={8} fill={prop.color ?? '#8e2a3f'} />
          <rect
            x={x + 8}
            y={y + 8}
            width={w - 16}
            height={h - 16}
            rx={4}
            fill="none"
            stroke="#e9c46a"
            strokeWidth={2}
            strokeDasharray="8 6"
            opacity={0.7}
          />
        </g>
      )
    case 'pillar':
      return (
        <g>
          <ellipse cx={x + w / 2} cy={y + h} rx={w / 2 + 4} ry={6} fill="rgba(0,0,0,0.35)" />
          <rect x={x} y={y} width={w} height={h} rx={5} fill="#8b8fa8" stroke="#5a5e78" strokeWidth={2} />
          <rect x={x + 4} y={y + 4} width={w - 8} height={8} rx={3} fill="#b4b8cf" />
        </g>
      )
    case 'table':
      return (
        <g>
          <rect x={x + 4} y={y + h - 4} width={w - 8} height={8} rx={4} fill="rgba(0,0,0,0.3)" />
          <rect x={x} y={y} width={w} height={h} rx={8} fill="#7a4b2a" stroke="#4e2f18" strokeWidth={3} />
          <rect x={x + 6} y={y + 6} width={w - 12} height={10} rx={4} fill="#9a6a44" opacity={0.7} />
        </g>
      )
    case 'banner':
      return (
        <g>
          <polygon
            points={`${x},${y} ${x + w},${y} ${x + w},${y + h} ${x + w / 2},${y + h - 14} ${x},${y + h}`}
            fill={prop.color ?? '#c0392b'}
            stroke="#7b241c"
            strokeWidth={2}
          />
          <circle cx={x + w / 2} cy={y + h / 2 - 6} r={11} fill="#f1c40f" opacity={0.9} />
        </g>
      )
    case 'shelf':
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={4} fill="#5b3a22" stroke="#3a2414" strokeWidth={2} />
          <rect x={x + 6} y={y + 30} width={w - 12} height={4} fill="#3a2414" />
          <rect x={x + 6} y={y + h - 10} width={w - 12} height={4} fill="#3a2414" />
          {Array.from({ length: 12 }).map((_, i) => (
            <rect
              key={i}
              x={x + 10 + i * ((w - 20) / 12)}
              y={y + 8 + (i % 3) * 2}
              width={(w - 20) / 12 - 3}
              height={22 - (i % 3) * 2}
              fill={['#c0392b', '#2980b9', '#27ae60', '#f39c12'][i % 4]}
            />
          ))}
        </g>
      )
    case 'torch':
      return (
        <g>
          <rect x={x + 2} y={y + 8} width={6} height={h - 8} fill="#5b3a22" />
          <circle cx={x + w / 2} cy={y + 6} r={8} fill="#ff9f1c" opacity={0.35}>
            <animate attributeName="r" values="8;12;8" dur="1.1s" repeatCount="indefinite" />
          </circle>
          <circle cx={x + w / 2} cy={y + 6} r={5} fill="#ffbf69">
            <animate attributeName="r" values="4;6;4" dur="0.8s" repeatCount="indefinite" />
          </circle>
        </g>
      )
    case 'path':
      return (
        <g>
          <rect x={x} y={y} width={w} height={h} rx={8} fill={prop.color ?? '#b9a27a'} />
          <path d={w > h ? `M ${x} ${y + h / 2} H ${x + w}` : `M ${x + w / 2} ${y} V ${y + h}`} stroke="#d8c49e" strokeWidth={3} strokeDasharray="10 12" opacity={0.8} />
        </g>
      )
    case 'tree':
      return (
        <g>
          {highlight}
          <ellipse cx={x + w / 2} cy={y + h - 2} rx={w / 2 + 5} ry={7} fill="rgba(0,0,0,0.25)" />
          <rect x={x + w / 2 - 5} y={y + h / 2} width={10} height={h / 2} rx={3} fill="#76502d" />
          <circle cx={x + w / 2} cy={y + 20} r={w / 2} fill="#245b37" />
          <circle cx={x + 13} cy={y + 30} r={w / 3} fill="#347a42" />
          <circle cx={x + w - 13} cy={y + 30} r={w / 3} fill="#3f8a49" />
          <circle cx={x + w / 2 - 8} cy={y + 12} r={6} fill="#70a85a" opacity={0.7} />
        </g>
      )
    case 'bush':
      return (
        <g>
          <ellipse cx={x + w / 2} cy={y + h - 1} rx={w / 2} ry={5} fill="rgba(0,0,0,0.2)" />
          <circle cx={x + 12} cy={y + h / 2} r={12} fill="#347a42" />
          <circle cx={x + w / 2} cy={y + 9} r={14} fill="#438e4c" />
          <circle cx={x + w - 12} cy={y + h / 2} r={12} fill="#2d693b" />
        </g>
      )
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
    case 'rock':
      return (
        <g>
          {highlight}
          <ellipse cx={x + w / 2} cy={y + h - 1} rx={w / 2} ry={4} fill="rgba(0,0,0,0.2)" />
          <path d={`M ${x + 2} ${y + h} L ${x + 5} ${y + 9} L ${x + w / 2} ${y + 1} L ${x + w - 3} ${y + 8} L ${x + w - 1} ${y + h} Z`} fill="#8d9691" stroke="#626d68" strokeWidth={2} />
          <path d={`M ${x + 8} ${y + 10} L ${x + w / 2} ${y + 4}`} stroke="#c5ccc6" strokeWidth={2} opacity={0.7} />
        </g>
      )
  }
}

function Door({ door, active }: { door: DoorDef; active: boolean }) {
  const { x, y, w, h } = door.rect
  const arch = 24
  const path = `M ${x} ${y + h} V ${y + arch} A ${w / 2} ${arch} 0 0 1 ${x + w} ${y + arch} V ${y + h} Z`
  return (
    <g>
      <path
        d={path}
        fill="#2a1a10"
        stroke={active ? '#ffd166' : '#c8a15a'}
        strokeWidth={active ? 4 : 3}
        style={active ? { filter: 'drop-shadow(0 0 8px #ffd166)' } : undefined}
      />
      <circle cx={x + w - 14} cy={y + h / 2 + 8} r={3} fill="#e9c46a" />
      <text
        x={x + w / 2}
        y={y + h + 16}
        textAnchor="middle"
        fontSize={11}
        fill="#e8ebff"
        opacity={0.8}
        style={{ pointerEvents: 'none' }}
      >
        {door.label}
      </text>
    </g>
  )
}

function Npc({ npc, active }: { npc: NpcDef; active: boolean }) {
  const r = npc.radius
  return (
    <g transform={`translate(${npc.pos.x} ${npc.pos.y})`}>
      <ellipse cy={r - 2} rx={r} ry={5} fill="rgba(0,0,0,0.35)" />
      {active && <circle r={r + 6} fill="none" stroke="#ffd166" strokeWidth={2} strokeDasharray="4 3" />}
      <circle r={r} fill={npc.color} stroke="#4a2c7a" strokeWidth={2} />
      <polygon points={`${-r + 2},${-r + 6} 0,${-r - 18} ${r - 2},${-r + 6}`} fill="#5a2d9c" stroke="#3b1d66" strokeWidth={2} />
      <circle cx={-5} cy={0} r={2.5} fill="#fff" />
      <circle cx={5} cy={0} r={2.5} fill="#fff" />
      <motion.g
        animate={{ y: [0, -4, 0] }}
        transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
      >
        <text y={-r - 24} textAnchor="middle" fontSize={16} fontWeight={700} fill="#ffd166">
          !
        </text>
      </motion.g>
      <text y={r + 16} textAnchor="middle" fontSize={11} fill="#e8ebff" style={{ pointerEvents: 'none' }}>
        {npc.name}
      </text>
    </g>
  )
}

// These only re-render when their own props change (room data objects are module constants).
const MPropShape = memo(PropShape)
const MDoor = memo(Door)
const MNpc = memo(Npc)

interface MoverProps {
  id: string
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
const Mover = memo(function Mover({ id, skin, name, color, underline, bold, register, popups, onPopupDone }: MoverProps) {
  // Stable ref callback: re-rendering (e.g. a new popup) must not detach/re-attach the node and reset its walk cycle.
  const setRef = useCallback((el: SVGGElement | null) => register(id, el), [register, id])
  return (
    <g ref={setRef}>
      <ellipse cy={PLAYER_RADIUS - 2} rx={PLAYER_RADIUS} ry={5} fill="rgba(0,0,0,0.35)" />
      <g className="sprite">
        <SkinShape skin={skin} />
      </g>
      {name && <NameLabel name={name} tag={{ color, underline }} bold={bold} />}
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

export function RoomView({ room, posRef, dirRef, remotesRef, name, skin = 0, myId = null, others = [], nearby, onMoveTo, lastEvent = null, chestsReady = 0 }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const patternId = `tiles-${room.id}`
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const [popups, setPopups] = useState<Popup[]>([])
  const shakeRef = useRef({ t: 0, dur: 1, amp: 0, ox: 0, oy: 0 })
  const handledSeq = useRef(lastEvent?.seq ?? 0)
  const onPopupDone = useCallback((id: number) => setPopups((list) => list.filter((p) => p.id !== id)), [])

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
  const zoom = CAMERA_ZOOM
  const viewW = WORLD_W / zoom
  const viewH = WORLD_H / zoom
  const camRef = useRef({ x: posRef.current.x, y: posRef.current.y, roomId: room.id })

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
      nodes.current.set(id, { root: el, sprite: el.querySelector<SVGGElement>('.sprite') })
      const e = lookup(id)
      if (e) pose(nodes.current, anims.current, id, e, e.dir, 0, performance.now()) // place before first paint
    },
    [lookup],
  )

  // Depth order of everything standing on the floor. Statics never move; the movers' y is read live.
  const statics = useMemo(
    () => [
      ...room.props.filter((p) => p.solid).map((p) => ({ key: `p:${p.id}`, y: p.rect.y + p.rect.h })),
      ...room.npcs.map((n) => ({ key: `n:${n.id}`, y: n.pos.y + n.radius })),
    ],
    [room],
  )
  const computeOrder = () => {
    const list = [...statics, { key: ME, y: posRef.current.y + PLAYER_RADIUS }]
    for (const o of othersRef.current) list.push({ key: o.id, y: (lookup(o.id) ?? o).y + PLAYER_RADIUS })
    return list.sort((a, b) => a.y - b.y).map((e) => e.key)
  }
  const computeOrderRef = useRef(computeOrder)
  computeOrderRef.current = computeOrder
  const renderedOrder = useRef('')

  useEffect(() => {
    const apply = () => {
      const c = camRef.current
      const s = shakeRef.current
      const x = Math.min(Math.max(c.x - viewW / 2, 0), WORLD_W - viewW) + s.ox
      const y = Math.min(Math.max(c.y - viewH / 2, 0), WORLD_H - viewH) + s.oy
      svgRef.current?.setAttribute('viewBox', `${x} ${y} ${viewW} ${viewH}`)
    }
    if (camRef.current.roomId !== room.id) {
      camRef.current = { x: posRef.current.x, y: posRef.current.y, roomId: room.id } // snap on room change
    }
    apply()
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now

      const k = 1 - Math.exp(-CAMERA_STIFFNESS * dt)
      const c = camRef.current
      const target = posRef.current
      c.x += (target.x - c.x) * k
      c.y += (target.y - c.y) * k

      // Screen shake: random offset that decays quadratically to nothing.
      const s = shakeRef.current
      if (s.t > 0) {
        s.t = Math.max(0, s.t - dt)
        const m = s.amp * (s.t / s.dur) ** 2
        s.ox = (Math.random() * 2 - 1) * m
        s.oy = (Math.random() * 2 - 1) * m
      } else {
        s.ox = 0
        s.oy = 0
      }
      apply()

      for (const id of nodes.current.keys()) {
        const e = lookup(id)
        if (e) pose(nodes.current, anims.current, id, e, e.dir, dt, now)
      }

      // Only re-render React when the draw order actually changes (someone walks past a prop or player).
      if (computeOrderRef.current().join('|') !== renderedOrder.current) rerender()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [room.id, viewW, viewH, posRef, lookup])

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(ctm.inverse())
    onMoveTo({ x: p.x, y: p.y })
  }

  // Players sharing a skin get distinct colored, underlined names.
  const tags = nameTags([{ id: myId ?? '~me', skin }, ...others.map((o) => ({ id: o.id, skin: o.skin }))])
  const rugs = room.props.filter((p) => p.kind === 'rug' || p.kind === 'path')
  const wallDecor = room.props.filter((p) => p.kind === 'banner' || p.kind === 'shelf' || p.kind === 'torch')

  const byKey = new Map<string, ReactNode>()
  for (const p of room.props) {
    if (p.solid) byKey.set(`p:${p.id}`, <MPropShape key={p.id} prop={p} active={nearby?.kind === 'prop' && nearby.id === p.id} glow={p.kind === 'chest' && chestsReady > 0} />)
  }
  for (const n of room.npcs) {
    byKey.set(`n:${n.id}`, <MNpc key={n.id} npc={n} active={nearby?.kind === 'npc' && nearby.id === n.id} />)
  }
  const myTag = tags.get(myId ?? '~me') ?? DEFAULT_TAG
  byKey.set(ME, <Mover key={ME} id={ME} skin={skin} name={name} color={myTag.color} underline={myTag.underline} bold register={register} popups={popups} onPopupDone={onPopupDone} />)
  for (const o of others) {
    const t = tags.get(o.id) ?? DEFAULT_TAG
    byKey.set(o.id, <Mover key={o.id} id={o.id} skin={o.skin} name={o.name} color={t.color} underline={t.underline} register={register} />)
  }

  const order = computeOrder()
  renderedOrder.current = order.join('|')

  return (
    <svg
      ref={svgRef}
      className="room-svg"
      viewBox={`0 0 ${viewW} ${viewH}`}
      preserveAspectRatio="xMidYMid meet"
      onPointerDown={handlePointerDown}
      role="img"
      aria-label={`${room.name}. Click or tap the floor to walk.`}
    >
      <defs>
        <pattern id={patternId} width={40} height={40} patternUnits="userSpaceOnUse">
          <rect width={40} height={40} fill={room.floorColor} />
          <path d="M0 0H40V40" fill="none" stroke={room.floorLine} strokeWidth={1} />
        </pattern>
        <radialGradient id={`pad-${room.id}`}>
          <stop offset="0%" stopColor="#4cc9f0" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#4cc9f0" stopOpacity={0} />
        </radialGradient>
      </defs>

      <rect width={WORLD_W} height={WORLD_H} fill={`url(#${patternId})`} />

      {rugs.map((p) => (
        <MPropShape key={p.id} prop={p} />
      ))}

      {room.showSpawnPad && (
        <g>
          <circle cx={room.spawn.x} cy={room.spawn.y} r={34} fill={`url(#pad-${room.id})`} />
          <circle
            cx={room.spawn.x}
            cy={room.spawn.y}
            r={24}
            fill="none"
            stroke="#4cc9f0"
            strokeWidth={2}
            strokeDasharray="5 4"
          />
        </g>
      )}

      {/* Indoor rooms have castle walls; the courtyard is open to the sky. */}
      {!room.outside && (
        <g>
          <rect x={0} y={0} width={WORLD_W} height={WALL_TOP} fill={room.wallColor} />
          <rect x={0} y={WALL_TOP - 6} width={WORLD_W} height={6} fill="rgba(0,0,0,0.35)" />
          <rect x={0} y={0} width={WALL_SIDE} height={WORLD_H} fill={room.wallColor} />
          <rect x={WORLD_W - WALL_SIDE} y={0} width={WALL_SIDE} height={WORLD_H} fill={room.wallColor} />
          <rect x={0} y={WORLD_H - WALL_SIDE} width={WORLD_W} height={WALL_SIDE} fill={room.wallColor} />
        </g>
      )}

      {wallDecor.map((p) => (
        <MPropShape key={p.id} prop={p} />
      ))}

      {room.doors.map((d) => (
        <MDoor key={d.id} door={d} active={nearby?.kind === 'door' && nearby.id === d.id} />
      ))}

      {order.map((k) => byKey.get(k))}
    </svg>
  )
}
