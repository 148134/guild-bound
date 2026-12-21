import { useId, useLayoutEffect, useRef } from 'react'
import type { BossState } from '../game/arena'
import { guardianClock, advance, poseAt, transformJoint } from '../game/guardianMotion'
import { rigs } from '../game/guardianRigs'
import type { Joint } from '../game/guardianRigs'

/** One texture per guardian. Each pivot uses local artwork coordinates, so
 * turning the whole skeleton also turns its weapon, stride and follow-through. */
export function Guardian({ boss, hitId, size }: { boss: BossState; hitId?: number; size: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const rig = rigs[boss.art]
  const { width, height, rear, front, ink, trim } = rig
  const joints = [...rear, ...front]
  const scale = size / Math.max(width, height)
  const root = useRef<SVGGElement>(null)
  const current = useRef({ boss, hitId })
  useLayoutEffect(() => {
    current.current = { boss, hitId }
  }, [boss, hitId])
  useLayoutEffect(() => {
    const el = root.current!
    const trunk = el.querySelector<SVGGElement>('[data-trunk]')!
    const shadow = el.querySelector<SVGEllipseElement>('ellipse')!
    const parts = Array.from(el.querySelectorAll<SVGGElement>('[data-joint]'))
    const bones = [...rig.rear, ...rig.front]
    const center = rig.width / 2
    const pivot = rig.height * 0.56
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const clock = guardianClock(current.current.boss, performance.now(), current.current.hitId)
    let raf = 0
    let painted = -Infinity
    function frame(now: number) {
      const { boss, hitId } = current.current
      advance(clock, boss, now, hitId)
      if (reduced.matches) {
        el.style.opacity = boss.hp ? '1' : '0'
        return
      }
      const pose = poseAt(clock, boss, rig, now)
      // The server moves at 10 Hz. Run the sprite independently at up to 30 fps.
      if (now - painted >= 32 || pose.dying === 1) {
        painted = now
        el.style.opacity = String(1 - pose.dying)
        trunk.style.filter = pose.recoil > 0.05 ? `brightness(${1 + pose.recoil * 1.65})` : ''
        // Pivot at the feet and shift the body back over the server hit point.
        const dx = pose.shift + pose.fall * rig.height * .41
        const dy = -pose.rise + pose.fall * (rig.lift / scale - rig.height * .18)
        trunk.setAttribute(
          'transform',
          `translate(${dx} ${dy}) rotate(${-71 * pose.fall} ${center} ${rig.height}) rotate(${pose.lean} ${center} ${pivot})`,
        )
        parts.forEach((part, i) => part.setAttribute('transform', transformJoint(rig, bones[i], pose)))
        shadow.setAttribute('rx', String(size * (0.38 + .11 * pose.fall - pose.rise * 0.0018)))
        shadow.setAttribute('opacity', String(0.53 - rig.lift * 0.014 - pose.rise * 0.005))
      }
      if (pose.dying !== 1) raf = requestAnimationFrame(frame)
    }
    function restart() {
      cancelAnimationFrame(raf)
      painted = -Infinity
      trunk.removeAttribute('transform')
      trunk.style.filter = ''
      parts.forEach((p) => p.removeAttribute('transform'))
      frame(performance.now())
    }
    restart()
    reduced.addEventListener('change', restart)
    return () => {
      cancelAnimationFrame(raf)
      reduced.removeEventListener('change', restart)
    }
  }, [rig, size, boss.stage === 'cleared'])
  const paint = (joint: Joint) => (
    <g data-joint={joint.bone} key={joint.bone}>
      <use href={'#' + id + '-art'} clipPath={`url(#${id}-${joint.bone})`} />
    </g>
  )
  return (
    <g ref={root} className={'guardian ' + boss.stage}>
      <defs>
        <image
          id={id + '-art'}
          width={width}
          height={height}
          href={import.meta.env.BASE_URL + 'bosses/raid-' + boss.art + '.webp'}
        />
        {joints.map((j) => (
          <clipPath key={j.bone} id={id + '-' + j.bone}>
            <path d={j.path} />
          </clipPath>
        ))}
        <clipPath id={id + '-body'}>
          <path d={rig.body} />
        </clipPath>
      </defs>
      <ellipse rx={size * 0.38} ry={size * 0.1} fill="#110825" opacity=".53" />
      <g transform={`translate(0 ${4 - rig.lift}) scale(${scale}) translate(${-width / 2} ${-height})`}>
        <g data-trunk="">
          {joints.map((j) => (
            <circle key={j.bone} cx={j.x} cy={j.y} r={j.socket} fill={ink} stroke={trim} strokeWidth={2} />
          ))}
          {rear.map(paint)}
          <use href={'#' + id + '-art'} clipPath={`url(#${id}-body)`} />
          {front.map(paint)}
        </g>
      </g>
    </g>
  )
}
