import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { GuildLogo } from '../components/GuildLogo'
import { CatIcon } from '../components/SkinShape'
import { Joystick } from '../components/Joystick'
import { Critter } from '../components/Meadow'
import { useGameLoop } from '../game/useGameLoop'
import { patrol, rank } from '../game/field'
import rules from '../../backend/app/field.json'
import type { Soundtrack } from '../game/sound'
import type { Look } from './api'
import { saved, save } from './api'
import { usePresence } from './Presence'
import type { Actor } from './Presence'
import {
  distance,
  gardenFloor,
  island,
  marketFloor,
  marketStops,
  moveOnFloor,
  onFloor,
  places,
  plaza,
  projection,
  route,
  stalls,
} from './playfield'
import type { Floor, Place } from './playfield'

type Target = { x: number; y: number; place?: Place; monster?: number }
const spawns = [
  [0, 628, 525],
  [1, 960, 624],
  [2, 1160, 470],
  [0, 254, 490],
  [1, 384, 730],
  [2, 752, 750],
  [1, 1300, 716],
  [0, 1426, 542],
]
const keys = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']

function Trolley({ full, flip, walking }: { full: boolean; flip: boolean; walking: boolean }) {
  return (
    <svg
      className={'gb-wagon' + (flip ? ' left' : '') + (walking ? ' rolling' : '')}
      viewBox="0 0 60 48"
      aria-label={full ? 'Cart with products' : 'Empty cart'}
    >
      <ellipse cx="33" cy="44" rx="24" ry="3" fill="#45221d55" />
      <g fill="#503022" stroke="#241c23" strokeWidth="2">
        <circle cx="21" cy="40" r="6" />
        <circle cx="48" cy="40" r="6" />
      </g>
      <g fill="#ffd38b">
        <circle cx="21" cy="40" r="2" />
        <circle cx="48" cy="40" r="2" />
      </g>
      <path d="M1 13H10L17 36H54" stroke="#3b2330" strokeWidth="4" fill="none" />
      <path d="M12 16h45l-5 17H17Z" stroke="#492631" strokeWidth="2" fill="#a25b2f" />
      {full && (
        <g stroke="#452937" strokeWidth="1.6">
          <path d="M17 22V7h16v15" fill="#e45b46" />
          <path d="M23 7v15" stroke="#ffd485" strokeWidth="4" />
          <path d="M33 22V11h19v11" fill="#3cb0a2" />
          <path d="M33 11h19V7H33Z" fill="#94e6bf" />
          <path d="M36 7V3h12v4" fill="#eec962" />
        </g>
      )}
      <path d="M13 18h44l-1 6H15ZM16 26h39l-2 6H18Z" fill="#edac56" stroke="#643522" strokeWidth="1.6" />
      <path d="M22 20v10M48 20v10" stroke="#864329" strokeWidth="3" />
    </svg>
  )
}
function Walker({
  player: p,
  step,
  self,
  w,
  h,
}: {
  player: Actor
  step: number
  self?: boolean
  w: number
  h: number
}) {
  return (
    <div
      className={'gb-walker' + (self ? ' local' : '')}
      style={{ left: (p.x * 100) / w + '%', top: (p.y * 100) / h + '%', zIndex: Math.round(p.y) + (self ? 1 : 0) }}
    >
      <span>{self ? 'You' : p.name}</span>
      <CatIcon
        skin={p.skin}
        outfit={p.outfit}
        hair={p.hair}
        accessory={p.accessory}
        dir={{ x: p.dx, y: p.dy }}
        frame={step}
      />
      {!!p.cart && <Trolley full={p.cart === 2} flip={p.dx < 0} walking={step > 0} />}
    </div>
  )
}

export function World({
  look,
  blocked,
  open,
  cart,
  count,
  waypoint,
  hint,
  account,
  audio,
  loading,
  returning,
}: {
  look: Look | null
  blocked: boolean
  open: (s: Place | 'profile' | 'help' | 'cat') => void
  cart: number
  count: number
  waypoint: Place
  hint: string
  account: number
  audio: Soundtrack
  loading?: boolean
  returning?: boolean
}) {
  const garden = !look
  const { w, h } = garden ? island : plaza
  const [viewport, resize] = useState<Floor>({
    left: 0,
    right: island.w,
    top: 0,
    edge: island.h,
    bottom: island.h,
    lane: () => 0,
  })
  const floor = garden ? viewport : marketFloor(cart)
  const wire = projection(garden, floor)
  const title = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const sky = useRef<HTMLDivElement>(null)
  const [pose, setPose] = useState({
    x: garden ? 380 : returning ? places.portal.x : 800,
    y: garden ? 493 : returning ? 472 : 536,
    dx: 0,
    dy: 1,
    step: 0,
  })
  const position = useRef(pose)
  const [time, setTime] = useState(0)
  const [lastKO, ko] = useState<number[]>([])
  const [toast, say] = useState('')
  const [score, setScore] = useState(() => saved<number>('stars:' + account, 0))
  const [music, setMusic] = useState(audio.volumes.music > 0)
  const joy = useRef({ x: 0, y: 0 })
  const pressed = useRef(new Set<string>())
  const goal = useRef<Target | null>(null)
  const clock = useRef(0)
  const self: Actor = {
    x: pose.x,
    y: pose.y,
    dx: pose.dx,
    dy: pose.dy,
    skin: look?.skin ?? 0,
    outfit: look?.outfit ?? 0,
    name: look?.name || 'Visitor',
    hair: look?.hair ?? 0,
    accessory: look?.accessory ?? 0,
    cart,
  }
  const { online, others } = usePresence(garden, { ...self, ...wire.send(pose) }, account)
  const ids: readonly Place[] = garden ? ['gate'] : marketStops
  const near = ids.find((id) => distance(places[id], pose) < (garden ? 56 : 86))
  const campus = pose.y > 670 && distance(places.south, pose) < distance(places.portal, pose) ? 'south' : 'portal'
  const target = goal.current?.place
  function arrive(place: Place) {
    goal.current = null
    audio.bell(place === 'portal' || place === 'south' ? 880 : 660)
    open(place)
  }
  function walk(place: Place) {
    if (blocked) return
    joy.current = { x: 0, y: 0 }
    pressed.current.clear()
    if (near === place) arrive(place)
    else goal.current = { ...places[place], place }
  }
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => say(''), 1700)
    return () => clearTimeout(id)
  }, [toast])
  useEffect(() => {
    const clear = () => {
      pressed.current.clear()
      goal.current = null
      joy.current = { x: 0, y: 0 }
    }
    if (blocked) {
      clear()
      return
    }
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return
      const key = e.key.toLowerCase()
      if (keys.includes(key)) {
        e.preventDefault()
        pressed.current.add(key)
        goal.current = null
      }
      if (!e.repeat && (key === 'e' || (key === 'enter' && !(e.target instanceof HTMLButtonElement)))) {
        e.preventDefault()
        walk(near ?? waypoint)
      }
    }
    const up = (e: KeyboardEvent) => pressed.current.delete(e.key.toLowerCase())
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [blocked, near, waypoint])
  function center() {
    const el = sky.current,
      map = scene.current
    if (garden || !el || !map) return
    // Give the portal a little more space on wide screens. On phones, keep the
    // cat centered horizontally and the stalls in view above its head.
    const scale = map.offsetWidth / w
    const width = el.clientWidth / scale
    const height = el.clientHeight / scale
    const offset = Math.min(132, Math.max(0, (width - 800) / 2))
    el.scrollLeft = (position.current.x + offset) * scale - el.clientWidth / 2
    const headroom = Math.max(height * 0.69, Math.min(height * 0.78, 420))
    el.scrollTop = (position.current.y - headroom) * scale
  }
  useLayoutEffect(() => {
    position.current = pose
    center()
  }, [pose])
  useLayoutEffect(() => {
    const el = sky.current!,
      map = scene.current!
    function measure() {
      if (!garden) {
        center()
        return
      }
      const rect = map.getBoundingClientRect()
      if (rect.width > 0 && title.current)
        resize(
          gardenFloor(
            rect,
            el.getBoundingClientRect(),
            title.current.getBoundingClientRect(),
            el.parentElement!.getBoundingClientRect().bottom,
          ),
        )
    }
    measure()
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    obs.observe(map)
    if (title.current) obs.observe(title.current)
    return () => obs.disconnect()
  }, [garden])
  useLayoutEffect(() => {
    setPose((p) => {
      const next = onFloor(p, floor)
      return next.x === p.x && next.y === p.y ? p : { ...p, ...next }
    })
  }, [viewport, cart])
  useGameLoop((dt) => {
    if (!garden && !blocked && performance.now() - time > 65) setTime(performance.now())
    if (blocked) return
    const hit = (a: string, b: string) => Number(pressed.current.has(a) || pressed.current.has(b))
    let dx = hit('d', 'arrowright') - hit('a', 'arrowleft') + joy.current.x
    let dy = hit('s', 'arrowdown') - hit('w', 'arrowup') + joy.current.y
    if (dx || dy) goal.current = null
    const t = goal.current
    let move = dt * (garden ? 325 : 285)
    if (t) {
      const end = onFloor(t, floor)
      const next = route(pose, end, floor)
      dx = next.x - pose.x
      dy = next.y - pose.y
      if (distance(pose, end) < (t.place ? 26 : t.monster != null ? 44 : 2)) {
        goal.current = null
        if (t.place) arrive(t.place)
        if (t.monster != null && (!lastKO[t.monster] || time - lastKO[t.monster] > 8500)) {
          const updated = lastKO.slice()
          updated[t.monster] = time
          ko(updated)
          setScore(score + 10)
          save('stars:' + account, score + 10)
          say('+10 market XP')
          audio.bell(880)
        }
        return
      }
      move = Math.min(move, Math.hypot(dx, dy))
    }
    const len = Math.hypot(dx, dy)
    if (!len) {
      if (pose.step) setPose({ ...pose, step: 0 })
      return
    }
    dx /= len
    dy /= len
    const { x, y } = moveOnFloor(pose, dx * move, dy * move, floor)
    const dist = Math.hypot(x - pose.x, y - pose.y)
    if (!t && dist) {
      if (garden && distance({ x, y }, places.gate) <= 32 && distance(pose, places.gate) > 32) arrive('gate')
      if (!garden && dy < 0 && y < 356 && Math.abs(x - places.portal.x) < 65) arrive('portal')
      if (!garden && dy > 0 && y >= 950) arrive('south')
    }
    if (!dist) {
      goal.current = null
      if (pose.step) setPose({ ...pose, step: 0 })
      return
    }
    clock.current += dist
    setPose({ x, y, dx, dy, step: 1 + (Math.floor(clock.current / 9) % 8) })
  })
  function track(i: number) {
    const p = patrol(spawns[i], i, time)
    goal.current = { x: p.x, y: p.y, monster: i }
  }
  function point(e: React.PointerEvent<HTMLDivElement>) {
    if (blocked || e.button !== 0 || (e.target as Element).closest('button,.critter,.joystick') || !scene.current)
      return
    const r = scene.current.getBoundingClientRect()
    const x = ((e.clientX - r.left) * w) / r.width,
      y = ((e.clientY - r.top) * h) / r.height
    if (!garden && y < 330) {
      const stop = [...stalls, 'portal' as const].find((s) => Math.abs(x - places[s].x) < 115)
      if (stop) {
        walk(stop)
        return
      }
    }
    if (!garden && y > 830 && Math.abs(x - places.south.x) < 118) {
      walk('south')
      return
    }
    goal.current = onFloor({ x, y }, floor)
  }
  return (
    <div
      className={'gb-world ' + (garden ? 'garden' : 'bazaar')}
      onPointerDown={(e) => {
        if (garden || sky.current?.contains(e.target as Node)) point(e)
      }}
    >
      <header className="gb-top">
        <GuildLogo />
        {!garden && (
          <nav className="gb-routes" aria-label="Walk to a destination">
            {stalls.map((s) => (
              <button key={s} onClick={() => walk(s)}>
                {places[s].title}
              </button>
            ))}
            <button className="gb-campus" onClick={() => walk(campus)}>
              Campus Commons
            </button>
          </nav>
        )}
        <div className="gb-actions">
          <span className="gb-online" title={online ? 'In this world' : 'Waiting for the multiplayer server'}>
            {online ? others.length + 1 + ' here' : 'Connecting…'}
          </span>
          <button
            className="gb-round"
            aria-label={music ? 'Mute music' : 'Play music'}
            aria-pressed={music}
            onClick={() => {
              audio.setLevel('music', music ? 0 : 0.48)
              setMusic(!music)
            }}
          >
            {music ? '♫' : '♩̸'}
          </button>
          {garden ? (
            <>
              <button className="gb-round" aria-label="How to play" onClick={() => open('help')}>
                ?
              </button>
              <button className="gb-main" onClick={() => walk('gate')}>
                Sign in
              </button>
            </>
          ) : (
            <>
              <button className="gb-outline" onClick={() => walk('cashier')}>
                Cart · {count}
              </button>
              <button className="gb-profile" onClick={() => open('profile')} aria-label="Profile and campus">
                <CatIcon {...look} />
                <span>{look.name}</span> ☰
              </button>
            </>
          )}
        </div>
      </header>
      <main ref={sky} className="gb-sky">
        <div ref={scene} className="gb-scene">
          {garden ? (
            <>
              <div className="gb-light" />
              <button
                className={'gb-door' + (near ? ' awake' : '')}
                aria-label="Enter the magical door"
                onClick={() => walk('gate')}
              >
                <span aria-hidden="true">◆</span>
              </button>
              {Array.from({ length: 14 }, (_, i) => (
                <i
                  className="gb-spark"
                  key={i}
                  style={{
                    left: 29 + ((i * 31) % 43) + '%',
                    top: 14 + ((i * 13) % 44) + '%',
                    animationDelay: -0.75 * i + 's',
                  }}
                />
              ))}
            </>
          ) : (
            <>
              {marketStops.map((s, i) => (
                <button
                  key={s}
                  data-place={s}
                  className={
                    'gb-sign' +
                    (s === 'portal' || s === 'south' ? ' gb-exit' : '') +
                    ((target ?? waypoint) === s ? ' next' : '')
                  }
                  style={{ left: (places[s].x * 100) / w + '%' }}
                  onClick={() => walk(s)}
                >
                  {i < stalls.length ? (
                    <b>{i + 1}</b>
                  ) : (
                    <span aria-hidden="true">{s === 'portal' ? '✦' : '↓'}</span>
                  )}
                  {places[s].title}
                </button>
              ))}
              <div className="gb-portal-light" aria-hidden="true" />
              <svg className="gb-critters" viewBox={`0 0 ${w} ${h}`}>
                {spawns.map((p, i) =>
                  lastKO[i] && time - lastKO[i] < 8500 ? null : (
                    <Critter
                      key={i}
                      mob={{
                        ...patrol(p, i, time),
                        kind: p[0],
                        i,
                        hp: rules.species[p[0]].hp,
                        spec: rules.species[p[0]],
                        warn: 0,
                      }}
                      onTap={track}
                    />
                  ),
                )}
              </svg>
            </>
          )}
          {others.map((p) => (
            <Walker key={p.id} w={w} h={h} player={{ ...p, ...wire.receive(p) }} step={p.step} />
          ))}
          <Walker w={w} h={h} self player={self} step={pose.step} />
        </div>
      </main>
      {toast && (
        <strong role="status" className="gb-reward">
          {toast}
        </strong>
      )}
      <footer className="gb-guide">
        {garden ? (
          <div className="gb-welcome" ref={title}>
            <small className="gb-overline">Guild Bound &nbsp; ✦ &nbsp; LDSeven Tailoring</small>
            <h1>
              {loading ? 'Checking your session…' : near ? 'Press E or tap to enter' : 'Walk to the magical door'}
            </h1>
            <p>
              Tap anywhere to walk or use <kbd>WASD</kbd> / <kbd>↑ ↓ ← →</kbd>
            </p>
            <button className="gb-main" onClick={() => walk('gate')}>
              {near ? 'Enter' : 'Walk to door'} <span>→</span>
            </button>
          </div>
        ) : (
          <>
            <div className="gb-progress">
              <button onClick={() => open('cat')}>Edit cat</button>
              <span>
                Lv {rank(score).level} · {score} XP
              </span>
            </div>
            <button className="gb-task" onClick={() => walk(waypoint)}>
              <small>Next step</small> {hint} <b>→</b>
            </button>
            {near && near !== waypoint && (
              <button className="gb-near" onClick={() => walk(near)}>
                {places[near].title} · E
              </button>
            )}
          </>
        )}
      </footer>
      {!blocked && <Joystick joyRef={joy} rotate={false} />}
    </div>
  )
}
