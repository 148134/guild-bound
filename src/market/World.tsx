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

const places = {
  gate: { x: 380, y: 332, title: 'Enter the market' },
  shop: { x: 145, y: 320, title: 'Shop' },
  tailor: { x: 500, y: 320, title: 'Customize' },
  cashier: { x: 851, y: 320, title: 'Pay & orders' },
}
export type Place = keyof typeof places
type Target = { x: number; y: number; place?: Place; monster?: number }
const stalls = ['shop', 'tailor', 'cashier'] as const
const spawns = [
  [0, 245, 430],
  [1, 635, 465],
  [2, 785, 408],
]
const limit = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const keys = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']
const drift = (x: number, y: number) => Math.hypot(x, y)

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
}) {
  const garden = !look,
    w = garden ? 760 : 1000,
    h = garden ? 620 : 562.5
  const position = useRef(0)
  const scene = useRef<HTMLDivElement>(null)
  const sky = useRef<HTMLDivElement>(null)
  const [pose, setPose] = useState({ x: garden ? 380 : 500, y: garden ? 493 : 430, dx: 0, dy: 1, step: 0 })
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
  const { online, others } = usePresence(garden, self, account)
  const ids: readonly Place[] = garden ? ['gate'] : stalls
  const near = ids.find((id) => drift(places[id].x - pose.x, places[id].y - pose.y) < (garden ? 52 : 77))
  function walk(place: Place) {
    if (blocked) return
    if (near === place) {
      goal.current = null
      open(place)
    } else goal.current = { ...places[place], place }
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
    if (el && map) el.scrollLeft = position.current * map.offsetWidth - el.clientWidth / 2
  }
  useLayoutEffect(() => {
    position.current = pose.x / w
    center()
  }, [pose.x, w])
  useLayoutEffect(() => {
    const obs = new ResizeObserver(center)
    obs.observe(sky.current!)
    obs.observe(scene.current!)
    return () => obs.disconnect()
  }, [])
  useGameLoop((dt) => {
    if (!garden && !blocked && performance.now() - time > 65) setTime(performance.now())
    if (blocked) return
    const hit = (a: string, b: string) => Number(pressed.current.has(a) || pressed.current.has(b))
    let dx = hit('d', 'arrowright') - hit('a', 'arrowleft') + joy.current.x
    let dy = hit('s', 'arrowdown') - hit('w', 'arrowup') + joy.current.y
    if (dx || dy) goal.current = null
    const t = goal.current
    let move = dt * 215
    if (t) {
      dx = t.x - pose.x
      dy = t.y - pose.y
      const distance = drift(dx, dy)
      if (distance < (t.place ? 32 : t.monster != null ? 44 : 2)) {
        goal.current = null
        if (t.place) {
          audio.bell(660)
          open(t.place)
        }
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
      move = Math.min(move, distance)
    }
    const len = drift(dx, dy)
    if (!len) {
      if (pose.step) setPose({ ...pose, step: 0 })
      return
    }
    dx /= len
    dy /= len
    const y = limit(pose.y + dy * move, garden ? 324 : 302, garden ? 550 : 506)
    const side = garden ? Math.min(284, 112 + (550 - y) * 1.42) : cart ? 400 : 440
    const x = limit(pose.x + dx * move, w / 2 - side, w / 2 + side)
    const dist = drift(x - pose.x, y - pose.y)
    if (garden && !t && dy < 0 && Math.abs(x - places.gate.x) < 45 && y <= 340) {
      audio.bell(660)
      open('gate')
    }
    if (!dist) goal.current = null
    clock.current += dist
    setPose({ x, y, dx, dy, step: dist ? 1 + (Math.floor(clock.current / 9) % 8) : 0 })
  })
  function track(i: number) {
    const p = patrol(spawns[i], i, time)
    goal.current = { x: p.x, y: p.y, monster: i }
  }
  return (
    <div className={'gb-world ' + (garden ? 'garden' : 'bazaar')}>
      <header className="gb-top">
        <GuildLogo />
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
      {!garden && (
        <nav className="gb-routes" aria-label="Walk to a stall">
          {stalls.map((s) => (
            <button key={s} onClick={() => walk(s)}>
              {places[s].title}
            </button>
          ))}
        </nav>
      )}
      <main ref={sky} className="gb-sky">
        <div
          ref={scene}
          className="gb-scene"
          onPointerDown={(e) => {
            if (blocked || e.button !== 0 || (e.target as Element).closest('button,.critter')) return
            const r = e.currentTarget.getBoundingClientRect()
            const x = ((e.clientX - r.left) * w) / r.width,
              y = ((e.clientY - r.top) * h) / r.height
            if (!garden && y < 280) {
              walk(stalls[limit(Math.floor(x / 333.33), 0, 2)])
              return
            }
            goal.current = { x, y }
          }}
        >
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
              {stalls.map((s, i) => (
                <button
                  key={s}
                  className={'gb-sign' + (waypoint === s ? ' next' : '')}
                  style={{ left: places[s].x / 10 + '%' }}
                  onClick={() => walk(s)}
                >
                  <b>{i + 1}</b>
                  {places[s].title}
                </button>
              ))}
              <svg className="gb-critters" viewBox="0 0 1000 562.5">
                {spawns.map((p, i) =>
                  lastKO[i] && time - lastKO[i] < 8500 ? null : (
                    <Critter
                      key={i}
                      mob={{
                        ...patrol(p, i, time),
                        kind: i,
                        i,
                        hp: rules.species[i].hp,
                        spec: rules.species[i],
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
            <Walker key={p.id} w={w} h={h} player={p} step={p.step} />
          ))}
          <Walker w={w} h={h} self player={self} step={pose.step} />
          {toast && (
            <strong role="status" className="gb-reward">
              {toast}
            </strong>
          )}
        </div>
      </main>
      <footer className="gb-guide">
        {garden ? (
          <div className="gb-welcome">
            <small className="gb-overline">Guild Bound &nbsp; ✦ &nbsp; LDSeven Tailoring</small>
            <h1>
              {loading ? 'Checking your session…' : near ? 'Press E or tap to enter' : 'Walk to the magical door'}
            </h1>
            <p>
              Tap the door or move with <kbd>WASD</kbd> / <kbd>↑ ↓ ← →</kbd>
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
