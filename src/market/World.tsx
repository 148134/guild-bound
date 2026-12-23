import { savedShield, savedWeapon } from '../game/weapons'
import { ArenaPanel } from '../components/ArenaPanel'
import { RaidPack, BossLayer, BossWarning, GuardianOrbs } from '../components/BossLayer'
import { FightEffect } from '../components/FightEffect'
import { posedFighters, WeaponClash } from '../components/WeaponClash'
import type { ClashLens } from '../game/clashMotion'
import { paintSkills, startSkill } from '../game/skillFx'
import type { SkillFx } from '../game/skillFx'
import { AimMark, ChargePose, FallingStar } from '../components/Ultimate'
import { activeClash, clashAction, sentMove, ARENA_KEYS, KITS } from '../game/arena'
import type { ArenaMove, ArenaEffect } from '../game/arena'
import { cameraSize } from '../game/camera'
import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { GuildLogo } from '../components/GuildLogo'
import { UltimateBackdrop } from '../components/UltimateBackdrop'
import { CatIcon, SkinShape } from '../components/SkinShape'
import { Joystick } from '../components/Joystick'
import { Critter } from '../components/Meadow'
import { useGameLoop } from '../game/useGameLoop'
import { patrol, rank } from '../game/field'
import rules from '../../backend/app/field.json'
import type { Soundtrack } from '../game/sound'
import type { Look } from './guest'
import { marketXP, save } from './guest'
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
import type { Place } from './playfield'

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

function Walker({
  player: p,
  step,
  self,
  stacked,
  w,
  h,
  hp,
}: {
  player: Actor
  step: number
  self?: boolean
  stacked?: boolean
  w: number
  h: number
  hp?: number
}) {
  return (
    <div
      className={'gb-walker' + (self ? ' local' : '')}
      style={{ left: (p.x * 100) / w + '%', top: (p.y * 100) / h + '%', zIndex: Math.round(p.y) + (self ? 1 : 0) }}
    >
      {!stacked && (
        <span>
          {self ? 'You' : p.name}
          {hp != null && ' · ' + hp + ' HP'}
        </span>
      )}
      <CatIcon
        skin={p.skin}
        outfit={p.outfit}
        hair={p.hair}
        accessory={p.accessory}
        weapon={p.weapon ?? -1}
        shield={p.shield}
        dir={{ x: p.dx, y: p.dy }}
        frame={step}
      />
    </div>
  )
}

export function World({
  look,
  garden,
  blocked,
  open,
  audio,
  returning,
}: {
  look: Look
  garden: boolean
  blocked: boolean
  open: (s: Place | 'help') => void
  audio: Soundtrack
  returning: boolean
}) {
  const { w, h } = garden ? island : plaza
  const floor = garden ? gardenFloor() : marketFloor()
  const wire = projection(garden)
  const scene = useRef<HTMLDivElement>(null)
  const sky = useRef<HTMLDivElement>(null)
  const [pose, setPose] = useState({
    x: garden ? places.gate.x : returning ? places.portal.x : 800,
    y: garden ? 766 : returning ? 472 : 476,
    dx: 0,
    dy: 1,
    step: 0,
  })
  const position = useRef(pose)
  const [time, setTime] = useState(0)
  const [lastKO, ko] = useState<number[]>([])
  const [toast, say] = useState('')
  const [score, setScore] = useState(marketXP)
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
    skin: look.skin,
    outfit: look.outfit,
    name: garden ? 'Visitor' : look.name,
    hair: look.hair,
    accessory: look.accessory,
    weapon: savedWeapon(),
    shield: savedShield(),
  }
  const {
    online,
    others,
    arena,
    myId,
    effects,
    join,
    move: skill,
  } = usePresence(garden, { ...self, ...wire.send(pose) }, (p) => {
    goal.current = null
    setPose((old) => ({ ...old, ...onFloor(wire.receive(p), floor) }))
  })
  const fighter = myId ? arena?.fighters[myId] : undefined
  const clash = activeClash(arena, myId)
  const clashLens = useRef<ClashLens | null>(null)
  const fighting = !!fighter && fighter.mode !== 'roam'
  const raiding = fighter?.mode === 'raid' && !fighter.raidResult
  const boss = raiding ? arena?.boss : null
  const posed = posedFighters(arena, !!boss)
  const bossHit = boss ? [...effects].reverse().find(e => e.target === boss.id && e.damage > 0)?.id : undefined
  const watching =
    raiding && !fighter.hp
      ? others.find((p) => {
          const f = arena?.fighters[p.id]
          return f?.mode === 'raid' && f.hp && !f.raidResult
        })
      : undefined
  const act = (move: ArenaMove) => {
    if (garden || blocked || (clash && clashAction(clash, myId) !== move)) return
    if (move === 'dodge') goal.current = null
    const origin = wire.send(pose)
    let aimAt
    if (!fighting && move !== 'dodge' && move !== 'block') {
      const reach = KITS[self.skin][move].range
      aimAt = spawns
        .flatMap((p, i) => (lastKO[i] && time - lastKO[i] < 8500 ? [] : [wire.send(patrol(p, i, time))]))
        .filter((p) => distance(p, origin) <= reach)
        .sort((a, b) => distance(a, origin) - distance(b, origin))[0]
    }
    skill(sentMove(clash, move), move === 'dodge' ? { x: pose.dx, y: pose.dy } : undefined, aimAt)
  }
  const action = useRef(act)
  action.current = act
  const canvas = useRef<HTMLCanvasElement>(null)
  const flashes = useRef<SkillFx[]>([])
  const seen = useRef(new WeakSet<ArenaEffect>())
  useEffect(() => {
    audio.setScene(raiding, false)
  }, [audio, raiding])
  useEffect(() => {
    for (const e of effects) {
      if (seen.current.has(e)) continue
      seen.current.add(e)
      const fx = startSkill(e, performance.now())
      if (fx && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
        flashes.current.push(fx)
        if (flashes.current.length > 14) flashes.current.shift()
      }
      const local = e.attacker === myId || e.target === myId
      audio.play(e, local, distance(wire.send(pose), e.origin))
      if (
        local &&
        (e.damage || e.outcome === 'release' || e.outcome === 'recoil') &&
        !matchMedia('(prefers-reduced-motion:reduce)').matches
      ) {
        sky.current?.animate(
          [{ translate: '0' }, { translate: '4px -3px' }, { translate: '-3px 2px' }, { translate: '0' }],
          160,
        )
      }
      if (
        !garden &&
        !fighting &&
        e.attacker === myId &&
        e.skin != null &&
        (e.outcome === 'release' ||
          (e.outcome === 'miss' && (e.move === 'slap' || e.move === 'slipper' || e.move === 'meme')))
      ) {
        const kit = KITS[e.skin]
        const special = e.outcome === 'release'
        const targets = spawns
          .map((p, i) => ({ i, pos: wire.send(patrol(p, i, time)) }))
          .filter(({ i, pos }) => {
            if (lastKO[i] && time - lastKO[i] < 8500) return false
            if (!special) return distance(pos, e.destination) < 23
            if (kit.ultimate.kind !== 'beam') return distance(pos, e.destination) <= kit.ultimate.radius
            const dx = e.destination.x - e.origin.x,
              dy = e.destination.y - e.origin.y
            const t = Math.max(
              0,
              Math.min(1, ((pos.x - e.origin.x) * dx + (pos.y - e.origin.y) * dy) / (dx * dx + dy * dy || 1)),
            )
            return distance(pos, { x: e.origin.x + t * dx, y: e.origin.y + t * dy }) <= kit.ultimate.radius
          })
          .sort((a, b) => distance(a.pos, e.origin) - distance(b.pos, e.origin))
        const defeated = targets.slice(0, special ? targets.length : 1)
        if (defeated.length) {
          const updated = lastKO.slice()
          defeated.forEach(({ i }) => (updated[i] = time))
          ko(updated)
          const xp = defeated.length * 10
          setScore(score + xp)
          save('xp', score + xp)
          say('+' + xp + ' market XP')
        }
      }
    }
  }, [effects, audio, myId, garden, fighting, pose, time, lastKO, score, wire])
  const ids: readonly Place[] = garden ? ['gate'] : marketStops
  const near = fighting ? undefined : ids.find((id) => distance(places[id], pose) < (garden ? 56 : 86))
  const campus = pose.y > 670 && distance(places.south, pose) < distance(places.portal, pose) ? 'south' : 'portal'
  const waypoint = garden ? 'gate' : campus
  const target = goal.current?.place
  function arrive(place: Place) {
    goal.current = null
    audio.bell(place === 'portal' || place === 'south' ? 880 : 660)
    open(place)
  }
  function walk(place: Place) {
    if (blocked || fighting || fighter?.cast) return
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
      const move = garden ? undefined : ARENA_KEYS[key]
      if (move && !(key === ' ' && e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (!e.repeat || move === 'slap') action.current(move)
        return
      }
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
  }, [garden, blocked, near, waypoint, fighting, !!fighter?.cast])
  function center() {
    const el = sky.current,
      map = scene.current
    if (!el || !map || !el.clientWidth) return
    const { viewW } = cameraSize(el.clientWidth, el.clientHeight)
    const scale = (el.clientWidth * 800) / (w * viewW)
    const size = w * scale + 'px'
    if (map.style.width !== size) map.style.width = size
    const focus = watching ? wire.receive(watching) : position.current
    // Keep the ground in focus at the cat, even when the camera hits a map edge.
    // The garden art scales about the gate, so use the gate as its local origin.
    const subject = (focus.y - (garden ? places.gate.y + 92 : 43)) * scale
    map.style.setProperty('--subject', Math.round(subject) + 'px')
    map.style.setProperty('--band', Math.round(el.clientHeight * (garden ? 0.45 : 0.46)) + 'px')
    map.style.setProperty('--softness', Math.min(6, el.clientHeight * 0.008) + 'px')
    el.scrollLeft = focus.x * scale - el.clientWidth / 2
    el.scrollTop = focus.y * scale - el.clientHeight * (fighting ? 0.58 : garden ? 0.7 : 0.61)
  }
  useLayoutEffect(() => {
    position.current = pose
    center()
  }, [pose, fighting, watching])
  useLayoutEffect(() => {
    const el = sky.current!,
      map = scene.current!
    function measure() {
      center()
    }
    measure()
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    obs.observe(map)
    return () => obs.disconnect()
  }, [garden, fighting])
  useGameLoop((dt) => {
    const lens = clashLens.current
    const view = sky.current
    if (view && scene.current && lens) {
      // Transform the clipped world, leaving the HUD and touch targets stationary.
      const px = scene.current.clientWidth / 800
      // Pan with the duel rather than following the stationary network position.
      const follow = 1 - Math.exp(-dt * 14)
      view.scrollLeft += (lens.x * px - view.clientWidth * .5 - view.scrollLeft) * follow
      view.scrollTop += (lens.y * px - view.clientHeight * .54 - view.scrollTop) * follow
      const x = lens.x * px - view.scrollLeft
      const y = lens.y * px - view.scrollTop
      view.style.transformOrigin = x + 'px ' + y + 'px'
      view.style.transform = `translate(${-lens.kickX*px}px,${-lens.kickY*px}px) scale(${lens.zoom})`
    } else if (view?.style.transform) {
      view.style.removeProperty('transform')
      view.style.removeProperty('transform-origin')
      center()
    }
    if (canvas.current)
      paintSkills(canvas.current, flashes.current, { x: 0, y: 0, w: 800, h: 500 }, performance.now(), 0)
    if (!garden && !blocked && performance.now() - time > 65) setTime(performance.now())
    if (clash) {
      goal.current = null
      return
    }
    if (
      blocked ||
      fighter?.cast ||
      fighter?.hp === 0 ||
      fighter?.raidResult ||
      (fighter?.stunUntil ?? 0) > performance.now()
    )
      return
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
          save('xp', score + 10)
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
    if (garden && dist && distance({ x, y }, places.gate) <= 32 && distance(pose, places.gate) > 32) {
      arrive('gate')
      return
    }
    if (!t && dist && !fighting) {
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
    const rotated = matchMedia('(orientation:portrait) and (max-width:700px) and (pointer:coarse)').matches
    const x = rotated ? ((e.clientY - r.top) * w) / r.height : ((e.clientX - r.left) * w) / r.width
    const y = rotated ? ((r.right - e.clientX) * h) / r.width : ((e.clientY - r.top) * h) / r.height
    if (fighting) {
      goal.current = onFloor({ x, y }, floor)
      return
    }
    if (garden && distance({ x, y }, places.gate) <= 45) {
      walk('gate')
      return
    }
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
      className={'gb-world ' + (garden ? 'garden' : 'bazaar') + (fighting ? ' in-combat' : '')}
      onPointerDown={(e) => {
        if (garden || sky.current?.contains(e.target as Node)) point(e)
      }}
    >
      {!fighting && (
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
              <button className="gb-round" aria-label="How to play" onClick={() => open('help')}>
                ?
              </button>
            ) : (
              <button className="gb-profile" onClick={() => open('wardrobe')} aria-label="Edit cat">
                <CatIcon {...look} />
                <span>{look.name}</span> ✎
              </button>
            )}
          </div>
        </header>
      )}
      <main ref={sky} className="gb-sky">
        <div ref={scene} className="gb-scene">
          {garden ? (
            <>
              <div className="gb-isle">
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
              </div>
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
          {!garden && (
            <>
              <canvas className="plaza-battle" width={1600} height={1000} ref={canvas} aria-hidden="true" />
              <svg className="plaza-battle" viewBox="0 0 800 500">
                {arena?.clashes.map((clash) => {
                  const a = clash.a === myId ? wire.send(pose) : clash.a === boss?.id ? boss : others.find(p => p.id === clash.a)
                  const b = clash.b === myId ? wire.send(pose) : clash.b === boss?.id ? boss : others.find(p => p.id === clash.b)
                  if (!a || !b) return boss && clash.b === boss.id ? <BossLayer key={boss.id} boss={boss} hitId={bossHit}/> : null
                  return <WeaponClash key={clash.id} clash={clash} a={a} b={b} fighters={arena.fighters}
                    myId={myId} look={self} peers={others} lens={clashLens} audio={audio} boss={boss} bossHit={bossHit} width={800} height={500} />
                })}
                {raiding && arena && <RaidPack mobs={arena.mobs} />}
                {boss && (
                  <>
                    <BossWarning boss={boss} />
                    {!posed.has(boss.id) && <BossLayer boss={boss} hitId={bossHit} />}
                    <GuardianOrbs boss={boss} />
                  </>
                )}
                {Object.entries(arena?.fighters ?? {}).map(
                  ([id, f]) =>
                    f.cast && (
                      <g key={id}>
                        <AimMark cast={f.cast} skin={f.skin ?? 0} />
                        <g transform={`translate(${f.cast.origin.x} ${f.cast.origin.y})`}>
                          <ChargePose cast={f.cast} skin={f.skin ?? 0} />
                        </g>
                        {KITS[f.skin ?? 0].ultimate.kind === 'meteor' && (
                          <FallingStar cast={f.cast} skin={f.skin ?? 0} />
                        )}
                      </g>
                    ),
                )}
                {effects.map((e) => (
                  <FightEffect key={e.id} effect={e} />
                ))}
              </svg>
            </>
          )}
          {others.filter(p => !posed.has(p.id)).map((p) => (
            <Walker
              key={p.id}
              w={w}
              h={h}
              player={{ ...p, ...wire.receive(p) }}
              step={p.step}
              stacked={!fighting && distance(p, wire.send(pose)) < 23}
              hp={
                fighting && arena?.fighters[p.id]?.mode === fighter?.mode ? arena?.fighters[p.id]?.hp : undefined
              }
            />
          ))}
          {!posed.has(myId ?? '') && <Walker w={w} h={h} self player={self} step={pose.step} hp={fighting ? fighter?.hp : undefined} />}
        </div>
      </main>
      {!garden && fighter?.cast && !blocked && (
        <svg
          className="plaza-cast"
          viewBox="0 0 120 62"
          style={{ animationDuration: KITS[self.skin].ultimate.wind - 0.35 + 's' }}
          aria-hidden="true"
        >
          <g transform="translate(42 42)">
            <UltimateBackdrop skin={self.skin} aspect={120 / 62} />
            <SkinShape skin={self.skin} hair={self.hair} accessory={self.accessory} />
            <ChargePose cast={fighter.cast} skin={self.skin} cinematic />
          </g>
        </svg>
      )}
      {toast && (
        <strong role="status" className="gb-reward">
          {toast}
        </strong>
      )}
      {!garden && !blocked && (
        <ArenaPanel
          look={self}
          peers={others}
          arena={arena}
          fighter={fighter}
          myId={myId}
          status={online ? 'online' : 'connecting'}
          now={performance.now()}
          skin={self.skin}
          onMove={act}
          onLeave={() => join()}
          onJoin={(mode) => {
            goal.current = null
            join(mode)
          }}
        />
      )}
      {!fighting && (
        <footer className="gb-guide">
          {garden ? (
            <div className="gb-welcome">
              <h1>{near ? 'The door is open' : 'Walk to the magical door'}</h1>
              <button className="gb-main" onClick={() => walk('gate')}>
                Enter Guild Market <span aria-hidden="true">→</span>
              </button>
            </div>
          ) : (
            <div className="market-location">
              {near ? (
                <button className="gb-main" onClick={() => walk(near)}>
                  {places[near].title} · E
                </button>
              ) : (
                <>
                  <strong>Guild Market</strong>
                  <span>
                    Lv {rank(score).level} · {score} XP
                  </span>
                </>
              )}
            </div>
          )}
        </footer>
      )}
      {!blocked && fighter?.hp !== 0 && !fighter?.raidResult && <Joystick joyRef={joy} />}
    </div>
  )
}
