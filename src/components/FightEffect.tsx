import { useEffect, useRef, useState } from 'react'
import { strip } from '../game/pixelFx'
import { motion, useReducedMotion } from 'framer-motion'
import type { ArenaEffect } from '../game/arena'
import { Detonation } from './Ultimate'
import { EarthStrike } from './EarthStrike'
import type { Outfit } from '../game/skins'
import { SkinShape } from './SkinShape'
import { BOSS_ID, brawls, casts, isBoss, KITS } from '../game/arena'
import type { Vec } from '../game/types'

// Baked using the original MIT-licensed PixelFX effect modules; see public/fx/NOTICE.txt.
const TILE = 96
const FRAMES = 18
const ATLAS_WIDTH = 1728
const ATLAS_HEIGHT = 3552
export const PIXEL_FX_ATLAS = `${import.meta.env.BASE_URL}fx/pixelfx-campus-atlas.webp`
const FX = {
  "claw-swipe": {
    "row": 0,
    "px": 28,
    "py": 73,
    "ms": 585
  },
  "double-slash": {
    "row": 1,
    "px": 27,
    "py": 69,
    "ms": 520
  },
  "uppercut": {
    "row": 2,
    "px": 35,
    "py": 79,
    "ms": 553
  },
  "spin-slash": {
    "row": 3,
    "px": 48,
    "py": 62,
    "ms": 520
  },
  "blunt-hit": {
    "row": 4,
    "px": 48,
    "py": 68,
    "ms": 585
  },
  "crit-hit": {
    "row": 5,
    "px": 38,
    "py": 64,
    "ms": 585
  },
  "hit-spark": {
    "row": 6,
    "px": 32,
    "py": 64,
    "ms": 420
  },
  "ground-slam": {
    "row": 7,
    "px": 48,
    "py": 67,
    "ms": 1150
  },
  "heavy-landing": {
    "row": 8,
    "px": 48,
    "py": 59,
    "ms": 1040
  },
  "parry": {
    "row": 9,
    "px": 48,
    "py": 67,
    "ms": 650
  },
  "ricochet": {
    "row": 10,
    "px": 27,
    "py": 55,
    "ms": 715
  },
  "shield-block": {
    "row": 11,
    "px": 27,
    "py": 70,
    "ms": 715
  },
  "cartoon-pow": {
    "row": 12,
    "px": 48,
    "py": 48,
    "ms": 683
  },
  "small-explosion": {
    "row": 13,
    "px": 48,
    "py": 71,
    "ms": 1150
  },
  "dirt-explosion": {
    "row": 14,
    "px": 48,
    "py": 78,
    "ms": 1150
  },
  "firework-burst": {
    "row": 15,
    "px": 48,
    "py": 39,
    "ms": 1150
  },
  "plasma-explosion": {
    "row": 16,
    "px": 48,
    "py": 48,
    "ms": 1105
  },
  "smoke-bomb": {
    "row": 17,
    "px": 48,
    "py": 72,
    "ms": 1150
  },
  "zap-hit": {
    "row": 18,
    "px": 51,
    "py": 48,
    "ms": 585
  },
  "spark-arc": {
    "row": 19,
    "px": 48,
    "py": 83,
    "ms": 1150
  },
  "charge-up": {
    "row": 20,
    "px": 44,
    "py": 67,
    "ms": 1150
  },
  "thunderclap": {
    "row": 21,
    "px": 48,
    "py": 63,
    "ms": 1150
  },
  "emp-blast": {
    "row": 22,
    "px": 48,
    "py": 64,
    "ms": 1150
  },
  "force-field": {
    "row": 23,
    "px": 40,
    "py": 64,
    "ms": 1150
  },
  "implosion": {
    "row": 24,
    "px": 48,
    "py": 48,
    "ms": 1073
  },
  "snowflake-burst": {
    "row": 25,
    "px": 48,
    "py": 78,
    "ms": 1150
  },
  "mana-burst": {
    "row": 26,
    "px": 48,
    "py": 70,
    "ms": 1150
  },
  "time-stop": {
    "row": 27,
    "px": 48,
    "py": 72,
    "ms": 1150
  },
  "poof": {
    "row": 28,
    "px": 48,
    "py": 76,
    "ms": 1040
  },
  "respawn-beam": {
    "row": 29,
    "px": 48,
    "py": 85,
    "ms": 1150
  },
  "coin-drop": {
    "row": 30,
    "px": 48,
    "py": 67,
    "ms": 1150
  },
  "divine-shield": {
    "row": 31,
    "px": 48,
    "py": 74,
    "ms": 1150
  },
  "frost-nova": {
    "row": 32,
    "px": 48,
    "py": 65,
    "ms": 1150
  },
  "stunned": {
    "row": 33,
    "px": 48,
    "py": 72,
    "ms": 1150
  },
  "confetti": {
    "row": 34,
    "px": 48,
    "py": 74,
    "ms": 1150
  },
  "achievement": {
    "row": 35,
    "px": 48,
    "py": 48,
    "ms": 1150
  },
  "exclamation": {
    "row": 36,
    "px": 48,
    "py": 83,
    "ms": 910
  }
} as const
type FxName = keyof typeof FX
type Burst = { name: FxName; at: Vec; size?: number; delay?: number; flip?: boolean; duration?: number }

function PixelBurst({ name, at, size = 112, delay = 0, flip = false, duration }: Burst) {
  const def = FX[name]
  const root = useRef<SVGGElement>(null)
  const img = useRef<SVGImageElement>(null)
  useEffect(() => {
    const started = performance.now() + delay
    const ms = duration ?? def.ms
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let last = -1
    const tick = (now: number) => {
      const elapsed = now - started
      if (elapsed > ms) { root.current?.setAttribute('visibility', 'hidden'); return }
      if (elapsed >= 0) {
        const t = Math.max(0, Math.min(1, elapsed / ms))
        const frame = reduced ? 5 : Math.min(FRAMES - 1, Math.floor(t * FRAMES))
        if (frame !== last) {
          img.current?.setAttribute('x', String(-frame * TILE))
          last = frame
        }
        root.current?.setAttribute('visibility', 'visible')
        root.current?.setAttribute('opacity', String(Math.min(1, (1 - t) * 5)))
      }
      raf = requestAnimationFrame(tick)
    }
    root.current?.setAttribute('visibility', 'hidden')
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [def, delay, duration])
  return <g ref={root} transform={`translate(${at.x} ${at.y}) scale(${flip ? -1 : 1} 1)`} visibility="hidden" pointerEvents="none" aria-hidden="true">
    <svg x={-def.px * size / TILE} y={-def.py * size / TILE} width={size} height={size} viewBox={`0 0 ${TILE} ${TILE}`} overflow="hidden">
      <image ref={img} href={PIXEL_FX_ATLAS} y={-def.row * TILE} x={0} width={ATLAS_WIDTH} height={ATLAS_HEIGHT} className="pixel-fx-atlas" />
    </svg>
  </g>
}

// Each press is the next hit of the combo; a pause starts it over.
const COMBO = [{ art: 'combo-1', ms: 320 }, { art: 'combo-2', ms: 360 }, { art: 'combo-3', ms: 460 }] as const
const COMBO_RESET_MS = 1200
const chains = new Map<string, { step: number; at: number }>()
const steps = new Map<number, number>()
function comboStep(e: ArenaEffect) {
  let step = steps.get(e.id)
  if (step === undefined) {
    const now = performance.now(), last = chains.get(e.attacker)
    step = last && now - last.at < COMBO_RESET_MS ? (last.step + 1) % COMBO.length : 0
    chains.set(e.attacker, { step, at: now })
    steps.set(e.id, step)
    if (steps.size > 100) steps.delete(steps.keys().next().value!)
  }
  return step
}

function ComboHit({ effect: e }: { effect: ArenaEffect }) {
  const reduced = useReducedMotion()
  const [{ art, ms }] = useState(() => COMBO[comboStep(e)])
  const [frame, setFrame] = useState(0)
  const { url, frames, w, h, px, py } = strip(art)
  useEffect(() => {
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const next = Math.floor((now - start) / ms * frames)
      setFrame(next)
      if (next < frames) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ms, frames])
  const shown = reduced ? 5 : frame
  if (shown >= frames) return null
  const flip = e.destination.x < e.origin.x ? -1 : 1
  return <g transform={`translate(${e.origin.x} ${e.origin.y + 12}) scale(${flip} 1)`}>
    <svg x={-px} y={-py} width={w} height={h} viewBox={`${shown * w} 0 ${w} ${h}`}>
      <image href={url} width={w * frames} height={h} style={{ imageRendering: 'pixelated' }}/>
    </svg>
  </g>
}

const choose = (ids: readonly FxName[], id: number) => ids[Math.abs(id) % ids.length]
const floor = (v: Vec) => ({ x: v.x, y: v.y + 12 })
const face = (v: Vec) => ({ x: v.x, y: v.y - 19 })

function BlinkTrail({effect: e,outfit}: {effect: ArenaEffect;outfit?:Outfit}) {
  const {origin: a, destination: b, skin = 0} = e
  const dx = b.x-a.x, dy = b.y-a.y
  const length = Math.hypot(dx, dy)
  if (length < 6) return null
  const angle = Math.atan2(dy,dx)*180/Math.PI
  const color = KITS[skin].color
  return <motion.g initial={{opacity:1}} animate={{opacity:0}} transition={{duration:.32,ease:'easeIn'}}>
    <g transform={`translate(${a.x} ${a.y-9}) rotate(${angle})`}>
      <path d={`M0 0L${length} -9V9Z`} fill={color} opacity=".36"/>
      {[-15,-7,0,6,14].map((y,i) =>
        <path key={y} d={`M${length*(i%3)*.12} ${y}l${length*.7} -1.3L${length} ${y}Z`}
          fill={i%2 ? color : 'white'}/>)}
    </g>
    {[0,.3,.6].map((t,i) => length*(1-t)>14 && (
      <g key={t} transform={`translate(${a.x+t*dx} ${a.y+t*dy})`} opacity={.28+i*.12}>
        <SkinShape outfit={outfit} skin={skin} dir={e.dir}/>
      </g>
    ))}
    <g transform={`translate(${b.x} ${b.y-9}) rotate(${angle})`}>
      <motion.ellipse rx={9} ry={24} fill="none" stroke={color} strokeWidth={2}
        initial={{scale:.55}} animate={{scale:1.6,opacity:0}} transition={{duration:.24}}/>
      <path d="M-8 -17L0 -19L2 -29L4 -19L12 -17L4 -15L2 -6L0 -15Z" fill="#fff"/>
    </g>
  </motion.g>
}

/** Cosmetic layers only; attack, damage, stun, and KO come from the existing server event. */
export function FightEffect({ effect: e,outfit }: { effect: ArenaEffect; outfit?:Outfit }) {
  const reduced = useReducedMotion()
  if (e.outcome === 'charge' || e.outcome === 'execute' || e.outcome === 'clash') return null
  const kit = e.skin == null ? undefined : KITS[e.skin]
  const release = e.outcome === 'release' || (e.move === 'blast' && !e.target)
  const bursts: Burst[] = []
  const origin = floor(e.origin), target = floor(e.destination), impact = face(e.destination)
  const flip = e.destination.x < e.origin.x
  // A Fighter's U and I. A duel's delayed hit must not replay the swing that wound it up.
  const brawler = !!kit && brawls(e.skin!) && (e.move === 'slap' || e.move === 'slipper')
  const combo = brawler && !e.slash && (!e.duel || e.outcome === 'windup' || e.outcome === 'miss')
  const add = (name: FxName, at: Vec, size = 112, delay = 0, directional = false, duration?: number) => {
    bursts.push({ name, at, size, delay, flip: directional && flip, duration })
  }
  if (e.outcome === 'breakthrough') {
    add('double-slash',origin,210,0,true,430)
    add('crit-hit',impact,185,45,true,440)
    add('plasma-explosion',target,225,90,false,620)
    add('thunderclap',target,190,125,false,650)
  } else if (e.outcome === 'recoil') {
    add('emp-blast',impact,190,0,false,520)
    add('smoke-bomb',impact,140,90,false,620)
  } else if (e.outcome === 'windup' && !brawler && (e.move !== 'slap' || (!!kit && casts(e.skin!))) && !e.duel) {
    add('charge-up',origin,72,0,true,270)
  } else if (e.outcome === 'heal') {
    add(e.heal ? 'respawn-beam' : 'divine-shield',target,110,0,false,780)
    add('spark-arc',impact,75,75,false,460)
  } else if (release) {
    if (e.move === 'blast') {
      add('ground-slam',origin,320,0,false,840)
      add('plasma-explosion',origin,275,40,false,800)
      add('thunderclap',origin,245,130,false,940)
    } else if (kit?.ultimate.kind === 'beam') {
      add('mana-burst',origin,125,0,false,530)
      add('plasma-explosion',target,148,50,false,720)
    } else if (kit?.ultimate.kind === 'heaven') {
      add('thunderclap',impact,240,0,false,700)
      add('spark-arc',impact,175,80,false,650)
      add('ground-slam',impact,220,120,false,770)
    } else if (kit?.ultimate.kind === 'meteor') {
      add(e.skin === 7 ? 'plasma-explosion' : 'ground-slam',target,176,0,false,630)
      add('small-explosion',target,200,10,false,670)
      add('firework-burst',target,230,110,false,800)
    } else if (kit?.ultimate.kind === 'bloom') {
      add('divine-shield',origin,195,0,false,920)
      add('mana-burst',impact,116,60,false,640)
    } else if (kit?.ultimate.kind === 'earth') {
      add('ground-slam',origin,140,0,false,575)
    }
  } else if (e.move === 'ultimate' || e.move === 'blast') {
    if (e.damage) add('crit-hit',impact,95,0,true,390)
    if (e.stun) add('stunned',target,90,70,false,820)
  } else if (e.attacker === BOSS_ID && !e.target) {
    // One visible cast per attack, independent of the number of players hit.
    add(e.move === 'slap' ? 'spin-slash' : 'charge-up',origin,220,0,false,690)
    add(e.move === 'slap' ? 'ground-slam' : 'thunderclap',origin,245,90,false,900)
  } else if (isBoss(e.attacker) && e.outcome === 'hit') {
    add(e.move === 'slap' ? 'crit-hit' : 'zap-hit',impact,112,0,true,380)
  } else if (e.move === 'block') {
    add(choose(['force-field','divine-shield'],e.id),origin,110,0,false,720)
    add('shield-block',origin,85,40,true,520)
  } else if (e.move === 'dodge') {
    add('poof',origin,82,0,false,310)
    add('heavy-landing',target,94,0,false,330)
  } else if (brawler) {
    if (e.outcome === 'hit') add(choose(['blunt-hit','crit-hit','hit-spark'],e.id),target,112,70,true)
  } else if (kit && casts(e.skin!) && e.move === 'slap') {
    add('spark-arc',origin,72,0,true,300)
    add(kit.role === 'Mage' ? 'zap-hit' : 'mana-burst',target,92,105,false,390)
  } else if (kit && e.move === 'slap') {
    // The weapon swing is the attack; only a landed hit adds a spark.
    if (e.outcome === 'hit') add(choose(['blunt-hit','crit-hit','hit-spark'],e.id),target,112,70,true)
  } else if (e.move === 'slap') {
    add(choose(['claw-swipe','double-slash','uppercut','spin-slash'],e.id),origin,115,0,true)
    if (e.outcome === 'hit') add(choose(['blunt-hit','crit-hit','hit-spark'],e.id),target,112,70,true)
  } else if (e.move === 'slipper') {
    add(kit?.role === 'Mage' ? 'charge-up' : 'ricochet',origin,95,0,true,450)
    if (e.outcome === 'hit') {
      if (kit) add(kit.role === 'Mage' ? 'plasma-explosion' : kit.role === 'Healer' ? 'mana-burst'
        : kit.role === 'Tank' ? 'ground-slam' : 'hit-spark',target,114,210,false,610)
      else add(choose(['small-explosion','dirt-explosion','ground-slam','heavy-landing'],e.id),target,128,260,false,780)
      if (!kit) add('cartoon-pow',impact,105,260)
    }
  } else if (e.move === 'meme') {
    add(choose(['mana-burst','charge-up','thunderclap','spark-arc'],e.id),origin,118,0,false,720)
    if (e.outcome === 'hit') {
      add(choose(['zap-hit','plasma-explosion','emp-blast','time-stop','frost-nova','snowflake-burst','implosion'],e.id),impact,125,100)
      add('stunned',target,94,155,false,920)
      if (e.id % 2 === 0) add('exclamation',target,74,180,false,650)
    }
  }
  if (e.outcome === 'blocked') {
    add(choose(['parry','shield-block'],e.id),target,112,100,true)
    add('hit-spark',target,85,100,true)
  } else if (e.outcome === 'shield') {
    add('force-field',target,108,90,false,720)
    add('respawn-beam',target,90,90,false,720)
  } else if (e.outcome === 'dodged') {
    add('poof',target,95,120,false,600)
  } else if (!release && e.outcome === 'miss' && e.move !== 'block' && e.move !== 'dodge') {
    add('poof',impact,75,160,false,470)
  }
  if (e.ko) {
    add('firework-burst',impact,155,175,false,950)
    add('confetti',origin,164,280,false,1100)
    add('coin-drop',origin,90,290,false,900)
    // A celebratory badge, not an extra damage or score mechanic.
    add('achievement',{x:origin.x,y:origin.y-76},100,360,false,950)
  }
  return <g pointerEvents="none" aria-hidden="true">
    {e.outcome === 'dash' && !reduced && <BlinkTrail effect={e} outfit={outfit}/>}
    {e.attacker === BOSS_ID && !e.target && e.move === 'slap' && (
      <g transform={`translate(${e.origin.x} ${e.origin.y-18})`} className="ruler-arc">
        <path fill="#ff7744" d="M-91 -38C-129 29 -48 72 51 44L101 12C43 46 -114 45 -91 -38Z" />
        <path fill="#fff6ce" d="M-90 -43C-128 34 -23 62 72 29L101 12C7 43 -103 32 -90 -43Z" />
      </g>
    )}
    {release && kit?.ultimate.kind !== 'earth' && (reduced || !kit || kit.ultimate.kind === 'heaven' || e.move === 'blast') && <Detonation effect={e} />}
    {release && kit?.ultimate.kind === 'earth' && (
      <EarthStrike at={e.destination} radius={kit.ultimate.radius} crystal={e.skin===4} />
    )}
    {combo && <ComboHit effect={e}/>}
    {bursts.map((b,i) => <PixelBurst key={i} {...b} />)}
    {!kit && !isBoss(e.attacker) && e.move === 'slipper' && <motion.g initial={{ x: e.origin.x, y: e.origin.y - 15, opacity: 1, rotate: 0 }} animate={{ x: e.destination.x, y: e.destination.y - 19, opacity: [1,1,0], rotate: flip ? -540 : 540 }} transition={{ duration: .33 }}><text textAnchor="middle" fontSize={21}>{'🩴'}</text></motion.g>}
    {!kit && !isBoss(e.attacker) && e.outcome !== 'heal' && e.move === 'meme' && <motion.g initial={{ x: e.origin.x, y: e.origin.y - 20, opacity: 1 }} animate={{ x: e.destination.x, y: e.destination.y - 25, opacity: [1,1,0] }} transition={{ duration: .35 }}><text textAnchor="middle" fontSize={20}>{'😹'}</text></motion.g>}
    {e.target && !['clash','windup'].includes(e.outcome) && <motion.g initial={{ x:e.destination.x,y:e.destination.y-52, opacity:1,scale:.8 }} animate={{ y:e.destination.y-88,opacity:[1,1,0],scale:[.8,1.25,1] }} transition={{duration:.95}}>
      <text textAnchor="middle" fontSize={e.ko?20:15} fontWeight={950} fill={e.outcome==='heal'?'#80ffd1':e.ko?'#ffe66d':e.damage?'#ff9ba2':'#a3edff'} stroke="#29354d" strokeWidth={3.2} paintOrder="stroke">
        {e.outcome==='heal' ? e.heal ? '+' + e.heal : 'WARD' : e.ko?(isBoss(e.target) ? 'CLEAR!' : 'KO!'):e.damage>0?(e.outcome==='blocked'?'BLOCK -':'-')+e.damage:e.outcome==='dodged'?'DODGE':'SAFE'}
      </text>
    </motion.g>}
  </g>
}
