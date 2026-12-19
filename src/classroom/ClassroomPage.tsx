import { SKINS } from '../game/skins'
import { SEATS } from './config'
import type { Seated } from './useClassroom'

/**
 * Square (1:1) pixel classroom, same composition as the reference art:
 * brick wall, chalkboard top-right, lecturer standing left pointing at the board,
 * students seen from behind at their desks bottom-right.
 * Drawn on an 80x80 grid, 1 unit = 1 "pixel block".
 */

const C = {
  wall: '#e8b84a',
  mortar: '#b9852a',
  floor: '#6b3b17',
  floorDark: '#4a2810',
  frame: '#6b3a14',
  frameDark: '#4a2608',
  board: '#1e5a3c',
  boardDark: '#16452e',
  chalk: '#f2c14e',
  skin: '#f2b27a',
  skinShade: '#d98b4e',
  hair: '#7a4a24',
  sweater: '#6b3a14',
  sweaterDark: '#52290d',
  jeans: '#1f4a7a',
  jeansDark: '#163a63',
  glasses: '#141414',
  lens: '#f6efc9',
}

// [centre x, head top y, scale] per seat: first 3 are the front row (like the art), last 3 sit behind.
const SEAT_POS: [number, number, number][] = [
  [41, 54, 1],
  [57, 54, 1],
  [72, 54, 1],
  [33, 47, 0.78],
  [49, 47, 0.78],
  [64.5, 47, 0.78],
]

const r = (x: number, y: number, w: number, h: number, fill: string, k?: string) => (
  <rect key={k ?? `${x}-${y}-${w}-${h}-${fill}`} x={x} y={y} width={w} height={h} fill={fill} />
)

function Wall() {
  const out = []
  out.push(r(0, 0, 80, 66, C.mortar, 'wall'))
  for (let row = 0, y = 0; y < 66; row++, y += 4.4) {
    const off = row % 2 ? 6 : 0
    for (let x = -10 + off; x < 80; x += 12) {
      out.push(r(Math.max(0, x), y + 0.5, Math.min(11, 80 - Math.max(0, x)) - (x < 0 ? -x : 0), 3.6, C.wall, `b${row}-${x}`))
    }
  }
  return <>{out}</>
}

function Cat({ skin, cx, bottom, h, back = false, dim = false }: { skin: number; cx: number; bottom: number; h: number; back?: boolean; dim?: boolean }) {
  const def = SKINS[skin] ?? SKINS[0]
  const w = h * def.aspect
  return (
    <image
      href={back ? def.src.replace('skins/cat', 'skins/back/cat') : def.src}
      x={cx - w / 2}
      y={bottom - h}
      width={w}
      height={h}
      preserveAspectRatio="xMidYMax meet"
      opacity={dim ? 0.45 : 1}
      style={{ imageRendering: 'pixelated' }}
    />
  )
}

function Lecturer({ skin, online }: { skin: number; online: boolean }) {
  return (
    <g>
      {r(3, 70, 28, 2, C.floorDark)}
      <Cat skin={skin} cx={16} bottom={71} h={50} dim={!online} />
      {/* pointer held out toward the board */}
      {r(24, 44, 2, 2, '#9a6a34')}
      {r(26, 42, 2, 2, '#9a6a34')}
      {r(28, 40, 2, 2, '#9a6a34')}
      {r(30, 38, 2, 2, '#9a6a34')}
      {r(32, 36, 2, 2, '#9a6a34')}
      {r(34, 34, 2, 2, '#9a6a34')}
      {r(36, 32, 2, 2, '#9a6a34')}
    </g>
  )
}

function Student({ seat, skin }: { seat: number; skin: number }) {
  const [cx, top, s] = SEAT_POS[seat]
  // Seen from behind (facing the board); the cat stands behind its desk; the desk hides the legs.
  return <Cat skin={skin} cx={cx} bottom={top + 21 * s + 3} h={22 * s + 8} back />
}

function Desk({ seat }: { seat: number }) {
  const [cx, top, s] = SEAT_POS[seat]
  const y = top + 21 * s
  const w = 20 * s
  return (
    <g>
      {r(cx - w / 2, y, w, 7 * s, '#7a4519')}
      {r(cx - w / 2, y, w, 1.6 * s, '#9a5d28')}
    </g>
  )
}

export function ClassroomView({
  board,
  lecturerName,
  lecturerOnline,
  lecturerSkin,
  students,
  meSeat,
}: {
  board: string
  lecturerName: string
  lecturerOnline: boolean
  lecturerSkin: number
  students: Seated[]
  meSeat: number
}) {
  const bySeat = new Map(students.map((s) => [s.seat, s]))
  const lines = board.split('\n').filter(Boolean)
  const longest = Math.max(6, ...lines.map((l) => l.length))
  // Scale the chalk text so the longest line always fits the board.
  const fontCqw = Math.min(9.5, 54 / (longest * 0.62)) / (lines.length > 1 ? 1.25 : 1)

  return (
    <div className="class-square">
      <svg className="class-svg" viewBox="0 0 80 80" shapeRendering="crispEdges" role="img" aria-label="Classroom">
        <Wall />
        {/* floor */}
        {r(0, 66, 80, 14, C.floor)}
        {r(0, 66, 80, 1.5, C.floorDark)}
        {/* chalkboard */}
        {r(15, 8, 63, 40, C.frame)}
        {r(15, 8, 63, 1.5, C.frameDark)}
        {r(18, 11, 57, 33, C.board)}
        {r(18, 11, 57, 1.5, C.boardDark)}
        {r(14, 44, 65, 3, C.frame)}
        {r(14, 46, 65, 1, C.frameDark)}
        {r(50, 41, 4, 2, '#6b3a14')}
        {r(58, 42, 6, 1, '#f4ecd0')}
        {r(67, 42, 4, 1, '#f4ecd0')}

        <Lecturer skin={lecturerSkin} online={lecturerOnline} />

        {[[3, 4, 5], [0, 1, 2]].map((row) => (
          <g key={row[0]}>
            {row.map((seat) => bySeat.get(seat) && <Student key={seat} seat={seat} skin={bySeat.get(seat)!.skin} />)}
            {row.map((seat) => (
              <Desk key={`d${seat}`} seat={seat} />
            ))}
          </g>
        ))}
        {/* front row desk edge + chair backs */}
        {r(30, 74, 52, 6, '#7a4519')}
        {r(30, 74, 52, 1.5, '#9a5d28')}
      </svg>

      <div className="class-board-text" style={{ fontSize: `${fontCqw}cqw` }}>
        {lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>

      <div className="class-tag class-tag-lecturer">
        {lecturerName || 'Lecturer'}
        {!lecturerOnline && ' (away)'}
      </div>

      {Array.from({ length: SEATS }, (_, seat) => {
        const st = bySeat.get(seat)
        if (!st) return null
        const [cx, top, s] = SEAT_POS[seat]
        return (
          <div
            key={st.id}
            className={`class-tag${seat === meSeat ? ' is-me' : ''}`}
            style={{ left: `${(cx / 80) * 100}%`, top: `${((top + 20 * s) / 80) * 100}%` }}
          >
            {st.name}
          </div>
        )
      })}
    </div>
  )
}
