import { useState } from 'react'
import { SKINS } from '../game/skins'
import type { Seated } from './useClassroom'
import { EmoteBubble } from '../components/EmoteMenu'
import { SELF_EMOTE } from '../game/emotes'
import type { EmoteMap } from '../game/emotes'

// Chair centres and board bounds in the source artwork, in pixels.
const layouts = {
  west: {
    name: 'School Classroom', board: [536, 111, 602, 176], lecturer: [455, 425],
    seats: [[666, 657], [832, 657], [994, 657], [680, 444], [835, 444], [987, 444]],
  },
  east: {
    name: 'Barangay Hall', board: [651, 82, 320, 165], lecturer: [1155, 391],
    seats: [[647, 644], [834, 644], [1019, 644], [649, 438], [834, 438], [1018, 438]],
  },
}

function Cat({ skin, cx, bottom, h, back = false, dim = false }: { skin: number; cx: number; bottom: number; h: number; back?: boolean; dim?: boolean }) {
  const def = SKINS[skin] ?? SKINS[0]
  // Seated sprites share a 154 × 224 canvas. Standing skins vary in width.
  const w = h * (back ? 154 / 224 : def.aspect)
  return (
    <image
      href={back ? def.src.replace('skins/cat', 'skins/back/cat') : def.src}
      x={cx - w / 2}
      y={bottom - h}
      width={w}
      height={h}
      preserveAspectRatio="xMidYMax meet"
      opacity={dim ? 0.45 : 1}
      style={{ imageRendering: 'auto' }}
    />
  )
}

export function ClassroomView({
  initialRoom,
  board,
  lecturerName,
  lecturerOnline,
  lecturerSkin,
  students,
  meSeat,
  myId,
  activeEmotes,
}: {
  initialRoom: keyof typeof layouts
  board: string
  lecturerName: string
  lecturerOnline: boolean
  lecturerSkin: number
  students: Seated[]
  meSeat: number
  myId?: string
  activeEmotes: EmoteMap
}) {
  const [room, setRoom] = useState(initialRoom)
  const [expanded, setExpanded] = useState(false)
  const layout = layouts[room]
  const reaction = (id: string) => activeEmotes[id === myId ? SELF_EMOTE : id]
  const [x, y, w, h] = layout.board
  const [lx, ly] = layout.lecturer
  const longest = Math.max(6, ...board.split('\n').map(line => line.length))
  const font = Math.min(h / 4, w / (longest * 0.66))
  const position = (cx: number, bottom: number) => ({
    left: cx / 16.72 + '%', top: bottom / 9.41 + '%',
  })

  return (
    <section className="discussion">
      <div className="seg" role="group" aria-label="Classroom scenery">
        {(['west', 'east'] as const).map(key => (
          <button key={key} type="button" aria-pressed={room === key}
            className={room === key ? 'is-on' : ''} onClick={() => setRoom(key)}>
            {layouts[key].name}
          </button>
        ))}
      </div>
      <div className="class-map">
        <svg className="class-svg" viewBox="0 0 1672 941" role="img" aria-label={layout.name}>
          <image href={`${import.meta.env.BASE_URL}maps/neighborhood/${room}-chamber.webp`} width="1672" height="941" />
          <Cat skin={lecturerSkin} cx={lx} bottom={ly} h={142} dim={!lecturerOnline} />
          {students.map(student => {
            const seat = layout.seats[student.seat]
            return seat && <Cat key={student.id} skin={student.skin} cx={seat[0]} bottom={seat[1]} h={137} back />
          })}
          {lecturerOnline && <EmoteBubble emote={reaction('lecturer')} x={lx} y={ly - 151} scale={2.1} />}
          {students.map(student => {
            const seat = layout.seats[student.seat]
            return seat && <EmoteBubble key={student.id} emote={reaction(student.id)} x={seat[0] + 50} y={seat[1] - 118} scale={2} />
          })}
        </svg>
        <button className="class-board-text" type="button" onClick={() => setExpanded(!expanded)}
          aria-label="Show larger chalkboard" aria-expanded={expanded}
          style={{ ...position(x, y), width: w / 16.72 + '%', height: h / 9.41 + '%', fontSize: font / 16.72 + 'cqw' }}>
          {board}
        </button>
        <div className="class-tag class-tag-lecturer" style={position(lx, ly + 18)}>
          {lecturerName || 'Lecturer'}{!lecturerOnline && ' (away)'}
        </div>
        {students.map(student => {
          const seat = layout.seats[student.seat]
          return seat && (
            <div key={student.id} className={`class-tag${student.seat === meSeat ? ' is-me' : ''}`}
              style={position(seat[0], seat[1] + 16)} title={student.name}>{student.name}</div>
          )
        })}
      </div>
      <button type="button" className="btn btn-ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Hide enlarged chalkboard' : 'Enlarge chalkboard'}
      </button>
      {expanded && <div className="board-reader" aria-live="polite">{board || 'The board is blank.'}</div>}
    </section>
  )
}
