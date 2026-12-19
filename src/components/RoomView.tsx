import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { PLAYER_RADIUS, WORLD_H, WORLD_W } from '../game/constants'
import type { RemotePlayer } from '../game/useMultiplayer'
import { RemotePlayerShape } from './RemotePlayerShape'
import type { DoorDef, Nearby, NpcDef, PlayerState, PropDef, RoomDef, Vec } from '../game/types'

interface Props {
  room: RoomDef
  player: PlayerState
  others?: RemotePlayer[]
  name?: string
  nearby: Nearby | null
  onMoveTo: (p: Vec) => void
}

/** Camera zoom: 1 = whole room visible, 2 = half the room visible. */
const CAMERA_ZOOM = 1.8
/** On phone-width screens show the whole room (no cropping, no need to rotate the phone). */
const MOBILE_QUERY = '(max-width: 700px)'

function useIsMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches)
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY)
    const on = () => setMobile(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return mobile
}
/** Higher = camera catches up to the player faster. */
const CAMERA_STIFFNESS = 8

const WALL_SIDE = 30
const WALL_TOP = 90

function PropShape({ prop, active = false }: { prop: PropDef; active?: boolean }) {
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

function Player({ player, name }: { player: PlayerState; name?: string }) {
  const R = PLAYER_RADIUS
  return (
    <g transform={`translate(${player.x} ${player.y})`}>
      <ellipse cy={R - 2} rx={R} ry={5} fill="rgba(0,0,0,0.35)" />
      <circle r={R} fill="#4cc9f0" stroke="#0b3954" strokeWidth={2} />
      <circle cx={player.dir.x * 6} cy={player.dir.y * 6 - 1} r={3.5} fill="#fff" />
      {name && (
        <text y={-R - 6} textAnchor="middle" fontSize={10} fontWeight={700} fill="#bdf0ff" style={{ pointerEvents: 'none' }}>
          {name}
        </text>
      )}
    </g>
  )
}

export function RoomView({ room, player, name, others = [], nearby, onMoveTo }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const patternId = `tiles-${room.id}`

  // Camera follows the player, smoothed and clamped so it never shows outside the room.
  const zoom = useIsMobile() ? 1 : CAMERA_ZOOM
  const viewW = WORLD_W / zoom
  const viewH = WORLD_H / zoom
  const targetRef = useRef({ x: player.x, y: player.y })
  targetRef.current = { x: player.x, y: player.y }
  const camRef = useRef({ x: player.x, y: player.y, roomId: room.id })

  useEffect(() => {
    const apply = () => {
      const c = camRef.current
      const x = Math.min(Math.max(c.x - viewW / 2, 0), WORLD_W - viewW)
      const y = Math.min(Math.max(c.y - viewH / 2, 0), WORLD_H - viewH)
      svgRef.current?.setAttribute('viewBox', `${x} ${y} ${viewW} ${viewH}`)
    }
    if (camRef.current.roomId !== room.id) {
      camRef.current = { ...targetRef.current, roomId: room.id } // snap on room change
    }
    apply()
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      const k = 1 - Math.exp(-CAMERA_STIFFNESS * dt)
      const c = camRef.current
      c.x += (targetRef.current.x - c.x) * k
      c.y += (targetRef.current.y - c.y) * k
      apply()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [room.id, viewW, viewH])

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

  const rugs = room.props.filter((p) => p.kind === 'rug' || p.kind === 'path')
  const wallDecor = room.props.filter((p) => p.kind === 'banner' || p.kind === 'shelf' || p.kind === 'torch')
  const solids = room.props.filter((p) => p.solid)

  // Depth-sort everything that stands on the floor by its bottom edge.
  const entities: { y: number; node: ReactNode }[] = [
    ...solids.map((p) => ({ y: p.rect.y + p.rect.h, node: <PropShape key={p.id} prop={p} active={nearby?.kind === 'prop' && nearby.id === p.id} /> })),
    ...room.npcs.map((n) => ({
      y: n.pos.y + n.radius,
      node: <Npc key={n.id} npc={n} active={nearby?.kind === 'npc' && nearby.id === n.id} />,
    })),
    ...others.map((o) => ({ y: o.y + PLAYER_RADIUS, node: <RemotePlayerShape key={o.id} player={o} /> })),
    { y: player.y + PLAYER_RADIUS, node: <Player key="player" player={player} name={name} /> },
  ].sort((a, b) => a.y - b.y)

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
        <PropShape key={p.id} prop={p} />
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
        <PropShape key={p.id} prop={p} />
      ))}

      {room.doors.map((d) => (
        <Door key={d.id} door={d} active={nearby?.kind === 'door' && nearby.id === d.id} />
      ))}

      {entities.map((e) => e.node)}
    </svg>
  )
}
