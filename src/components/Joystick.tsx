import { useEffect, useRef, useState } from 'react'
import type { MutableRefObject, PointerEvent } from 'react'
import type { Vec } from '../game/types'

const RADIUS = 46 // knob travel in px
const DEADZONE = 0.25
const ROTATED_QUERY = '(orientation: portrait) and (max-width: 700px) and (pointer: coarse)'

/**
 * On-screen movement stick for touch devices. Writes a direction (-1..1 per axis) into `joyRef`,
 * which the game loop reads alongside the keyboard. Works while the game is CSS-rotated for
 * portrait-locked phones: pointer deltas are converted back into the game's own axes.
 */
export function Joystick({ joyRef, rotate = true }: { joyRef: MutableRefObject<Vec>; rotate?: boolean }) {
  const baseRef = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState<Vec>({ x: 0, y: 0 })
  const origin = useRef<Vec | null>(null)
  const pointerId = useRef<number | null>(null)
  useEffect(() => () => { joyRef.current = { x: 0, y: 0 } }, [joyRef])

  const update = (e: PointerEvent) => {
    const o = origin.current
    if (!o) return
    const sx = e.clientX - o.x
    const sy = e.clientY - o.y
    // Game rotated 90deg clockwise: its x axis points down the screen, its y axis points left.
    const rotated = rotate && window.matchMedia(ROTATED_QUERY).matches
    let lx = rotated ? sy : sx
    let ly = rotated ? -sx : sy
    const len = Math.hypot(lx, ly)
    if (len > RADIUS) {
      lx = (lx / len) * RADIUS
      ly = (ly / len) * RADIUS
    }
    setKnob({ x: lx, y: ly })
    const nx = lx / RADIUS
    const ny = ly / RADIUS
    joyRef.current = Math.hypot(nx, ny) < DEADZONE ? { x: 0, y: 0 } : { x: nx, y: ny }
  }

  const start = (e: PointerEvent) => {
    // Only the original finger owns movement. Other fingers can press attack buttons.
    if (pointerId.current !== null || e.button !== 0) return
    const r = baseRef.current?.getBoundingClientRect()
    if (!r) return
    e.preventDefault()
    e.stopPropagation()
    origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    pointerId.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    update(e)
  }

  const end = (e: PointerEvent) => {
    if (pointerId.current !== e.pointerId) return
    pointerId.current = null
    origin.current = null
    joyRef.current = { x: 0, y: 0 }
    setKnob({ x: 0, y: 0 })
  }

  return (
    <div
      ref={baseRef}
      className="joystick"
      onContextMenu={e => e.preventDefault()}
      onPointerDown={start}
      onPointerMove={(e) => pointerId.current === e.pointerId && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      aria-label="Move"
    >
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}
