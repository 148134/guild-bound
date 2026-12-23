import { isBoss, KITS } from './arena'
import type { ArenaEffect } from './arena'

type Ink = CanvasRenderingContext2D
type Palette = { edge: string; hot: string; light: string }
type View = { x: number; y: number; w: number; h: number }
export type SkillFx = { event: ArenaEffect; start: number; life: number }

const colors = KITS.map(({color}, i) => ({
  edge: ['#3244ff','#ff4215','#ed1244','#0094a3','#3435cb','#ff6310','#843cff','#6913ef'][i],
  hot: color,
  light: ['#c0ffff','#fff99a','#ffdf47','#fff8a1','#8cfbff','#fffac1','#ffdbfa','#ff86e6'][i],
}))
const tau = Math.PI * 2
const isLowFx = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900)
let lowFx = false
let hadActive = false
const clamp = (t: number) => Math.min(1, Math.max(t, 0))
const out = (t: number) => 1 - (1 - clamp(t)) ** 3
const noise = (i: number) => (Math.sin(i * 74.73 + 8.3) * 413.3 + 414) % 1

// One cast can produce dozens of target messages. Only its release drives the spectacle.
export function startSkill(event: ArenaEffect, start: number): SkillFx | undefined {
  if (event.skin == null || isBoss(event.attacker) || event.outcome === 'clash') return
  const life = event.move === 'ultimate' && event.outcome === 'release' ? 1270
    : event.move === 'meme' ? 870 : event.move === 'slipper' ? 710 : event.move === 'slap' ? 410 : 0
  if (life) return {event, start, life}
}

function glow(c: Ink, x: number, y: number, r: number, color: string) {
  if (lowFx) {
    c.save()
    c.globalAlpha *= 0.24
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fill()
    c.globalAlpha *= 1.5
    c.beginPath()
    c.arc(x, y, r * 0.48, 0, tau)
    c.fill()
    c.restore()
    return
  }
  const g = c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0, color)
  g.addColorStop(.4, color + '88')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x-r,y-r,2*r,2*r)
}

function flare(c: Ink, size: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.moveTo(0,-size)
  c.lineTo(size*.14,-size*.14)
  c.lineTo(size*.77,0)
  c.lineTo(size*.14,size*.14)
  c.lineTo(0,size)
  c.lineTo(-size*.14,size*.14)
  c.lineTo(-size*.77,0)
  c.lineTo(-size*.14,-size*.14)
  c.fill()
}

// A tapered, serrated brush stroke with a white-hot leading edge.
function sweep(c: Ink, p: Palette, angle: number, radius: number, span: number, width: number, seed: number) {
  c.save()
  c.rotate(angle)
  const layers = lowFx ? [p.hot, '#ffffff'] : [p.edge,p.hot,p.light,'#ffffff']
  const steps = lowFx ? 10 : 22
  const widths = lowFx ? [1, .3] : [1,.73,.39,.11]
  for (let k=0; k<layers.length; k++) {
    c.beginPath()
    const thickness = width * widths[k]
    for (let i=0; i<=steps; i++) {
      const u = i/steps, a = -u*span*(1-k*.09)
      const tooth = i%4 ? 0 : noise(i+seed)*.58
      const r = radius*(1-u*.095) + thickness*Math.sin(u*Math.PI)**.72*(.4+tooth)
      c.lineTo(Math.cos(a)*r,Math.sin(a)*r)
    }
    for (let i=steps-1; i>=0; i--) {
      const u = i/steps, a = -u*span*(1-k*.09)
      const r = radius*(1-u*.095) - thickness*Math.sin(u*Math.PI)**.62*(1.1+noise(i+seed)*.27)
      c.lineTo(Math.cos(a)*r,Math.sin(a)*r)
    }
    c.fillStyle = layers[k]
    c.fill()
  }
  c.restore()
}

function sparks(c: Ink, p: Palette, t: number, range: number, count: number, seed: number) {
  const n = lowFx ? Math.max(4, Math.round(count * 0.38)) : count
  for (let i=0; i<n; i++) {
    const u = clamp((t-noise(i+11)*.18)*1.28)
    if (!u || u===1) continue
    const a = i*2.4 + seed, r = range*(.32+.92*noise(i+seed))*out(u)
    const size = (.6+noise(i+7)*1.8)*(1-u)
    c.save()
    c.translate(Math.cos(a)*r, Math.sin(a)*r + u*u*range*.26)
    c.rotate(a)
    if (i%4===0) flare(c, size*5, '#fff')
    else {
      c.fillStyle = i%2 ? p.light : p.hot
      c.beginPath()
      c.moveTo(size*5,0)
      c.lineTo(0,size)
      c.lineTo(-size*(3+range*.09),0)
      c.lineTo(-size,-size)
      c.fill()
    }
    c.restore()
  }
}

function vortex(c: Ink, p: Palette, t: number, r: number, n: number, weight = 1) {
  const radius = r*(.22+.78*out(t*3))
  const w = (.31-.25*t)*radius*weight
  c.save()
  c.globalAlpha *= clamp((1-t)*2.4)
  c.globalAlpha *= .82
  glow(c,0,0,radius*1.4,p.edge)
  for (let i=0; i<n; i++) {
    const a = i*tau/n + t*8.5
    sweep(c,p,a,radius,tau/n*1.06,w,i)
    c.beginPath()
    c.arc(0,0,radius*1.1,a-1.5,a-.35)
    c.strokeStyle = p.light
    c.lineWidth = .9
    c.stroke()
    sweep(c,p,-a*1.36,radius*.72,tau/n*.96,w*.63,i+5)
  }
  c.restore()
}

function satellites(c: Ink, p: Palette, t: number, radius: number, healing: boolean) {
  const r = radius*out(t*4)*(.95+.13*Math.sin(t*6))
  const s = Math.min(17, radius*.25)*Math.sin(Math.PI*t)**.5
  for (let i=0; i<6; i++) {
    const angle = i*tau/6+t*4.4
    c.save()
    c.rotate(angle)
    sweep(c,p,0,r,.85,s*.44,i)
    c.translate(r,0)
    glow(c,0,0,s*2.3,p.hot)
    c.beginPath()
    c.arc(0,0,s,0,tau)
    c.fillStyle = p.edge
    c.fill()
    c.strokeStyle = p.light
    c.lineWidth = 1.5
    c.stroke()
    c.rotate(-angle)
    glow(c,-s*.3,-s*.3,s*1.2,p.light)
    if (healing) {
      c.fillStyle = 'white'
      c.fillRect(-s*.65,-s*.19,s*1.3,s*.38)
      c.fillRect(-s*.19,-s*.65,s*.38,s*1.3)
    } else flare(c,s*.91,'#fff')
    c.restore()
  }
}

function impact(c: Ink, p: Palette, t: number, r: number, seed: number) {
  if (t<=0 || t>=1) return
  c.save()
  c.globalAlpha *= clamp((1-t)*2)
  c.globalAlpha *= .82
  glow(c,0,0,r*(1-t*.7),p.hot)
  const pulse = r*clamp(1-t*2.1)
  if (pulse) {
    c.save()
    c.rotate(seed)
    flare(c,pulse,p.light)
    c.rotate(.73)
    flare(c,pulse*.72,'white')
    c.restore()
  }
  c.beginPath()
  c.arc(0,0,out(t*1.6)*r*.81,0,tau)
  c.lineWidth = 3*(1-t)
  c.strokeStyle = p.light
  c.stroke()
  sparks(c,p,t,r*1.3,r>60 ? 42 : 17,seed)
  c.restore()
}

// The core follows the locked segment. Two counter-wound ribbons travel along it.
function beam(c: Ink, p: Palette, t: number, length: number, r: number) {
  const end = length*out(t*10)
  const width = r*(.93+.07*Math.sin(t*32))*clamp((.82-t)*4)
  if (width>0) {
    c.save()
    c.lineCap = 'round'
    const bands = [p.edge+'55',p.edge,p.hot,p.light,'#fff']
    for (let i=0; i<bands.length; i++) {
      c.strokeStyle = bands[i]
      c.lineWidth = width*[3.6,2.25,1.85,1.23,.7][i]
      c.beginPath()
      c.moveTo(0,0)
      c.lineTo(end,0)
      c.stroke()
    }
    for (let side=0; side<2; side++) {
      c.beginPath()
      for (let i=0; i<=70; i++) {
        const x = i*end/70
        const y = Math.sin(x*.062-t*25+side*Math.PI)*width*1.25
        c.lineTo(x,y)
      }
      c.strokeStyle = side ? p.light : '#fff'
      c.lineWidth = 2
      c.stroke()
    }
    for (const side of [-1,1]) {
      c.beginPath()
      for (let i=0; i<=25; i++) {
        const offset = noise(i+Math.floor(t*20))-.5
        c.lineTo(end*i/25,side*width*(1.2+offset))
      }
      c.strokeStyle = p.light
      c.lineWidth = 1.4
      c.stroke()
    }
    for (let i=0; i<30; i++) {
      const x = (noise(i)+t*2.7)%1*end, y = (noise(i+22)-.5)*width*4
      c.fillStyle = i%2 ? p.hot : 'white'
      c.fillRect(x,y,Math.min(x,28*noise(i+5))*-1,1.4)
    }
    c.restore()
    glow(c,0,0,width*3,p.hot)
    flare(c,width*2.4,'#fff')
    c.save()
    c.scale(.47,1)
    vortex(c,p,t,width*2.2,3)
    c.restore()
  }
  c.translate(end,0)
  vortex(c,p,t,r*2.6,3)
  impact(c,p,t,r*3,1)
}

function spires(c: Ink, p: Palette, t: number, radius: number) {
  for (let i=0; i<16; i++) {
    const u = clamp((t-.18*noise(i))*1.3)
    if (!u || u===1) continue
    const h = (i%2 ? .79 : 1)*radius*out(u*3.6)
    const w = 15*(1-u)
    c.save()
    c.rotate(i*tau/16)
    c.translate(0,-h)
    c.beginPath()
    c.moveTo(0,0)
    c.lineTo(w,h*.32)
    c.lineTo(0,h*.83)
    c.lineTo(-w,h*.35)
    c.closePath()
    c.fillStyle = p.edge
    c.fill()
    c.strokeStyle = p.hot
    c.lineWidth = 2
    c.stroke()
    c.beginPath()
    c.moveTo(0,0)
    c.lineTo(w,h*.32)
    c.lineTo(0,h*.7)
    c.fillStyle = p.light
    c.fill()
    flare(c,w*.94,'white')
    c.restore()
  }
}

function ultimate(c: Ink, p: Palette, t: number, e: ArenaEffect, skin: number) {
  const {kind,radius} = KITS[skin].ultimate
  const a = e.origin, b = e.destination
  if (kind==='beam') {
    c.translate(a.x,a.y-9)
    c.rotate(Math.atan2(b.y-a.y,b.x-a.x))
    beam(c,p,t,Math.hypot(b.y-a.y,b.x-a.x),radius)
    return
  }
  c.translate(b.x,b.y)
  if (kind==='heaven') {
    // Shafts of light converge on the locked point, then lift off in golden sparks.
    vortex(c,p,t,radius,5,.36)
    for (let i=-3;i<=3;i++) {
      const age=clamp(t*1.7-Math.abs(i)*.08)
      const x=i*radius*.28, y=-190*(1-out(age*3))
      c.save()
      c.translate(x,y)
      c.globalAlpha *= (1-age)
      glow(c,0,0,38,p.hot)
      c.fillStyle='#ffde6b99'
      c.fillRect(-8,-245,16,245)
      c.fillStyle='#fffde3'
      c.fillRect(-2,-245,4,245)
      flare(c,18+8*Math.sin(age*4),'#fff')
      c.restore()
    }
  } else if (kind==='bloom') {
    vortex(c,p,t,radius,5,.24)
    satellites(c,p,t,radius*.62,true)
    for (let i=0; i<30; i++) {
      const y = ((t*1.3+noise(i))%1-.5)*radius*1.55*(skin===6 ? 1 : -1)
      const x = (noise(i+23)-.5)*radius*1.7
      if (x*x+y*y>radius*radius) continue
      c.save()
      c.translate(x,y)
      c.fillStyle = p.hot+'66'
      c.fillRect(-1,0,2,skin===6 ? -23 : 23)
      flare(c,4+noise(i+4)*8,i%2 ? p.light : '#fff')
      c.restore()
    }
  } else if (kind==='earth') {
    // The three pillars are drawn in the shared SVG effects layer.
    vortex(c,p,t,radius*.78,3,.35)
  } else {
    // The impact ignites a second, reverse-spinning wave of fire or stars.
    vortex(c,p,t,radius,3)
    if (skin===7) satellites(c,p,t,radius*1.32,false)
    else {
      for (let i=0; i<12; i++) {
        c.save()
        c.rotate(i*tau/12+t*3)
        const h = radius*(.48+noise(i)*.85)*out(t*5)*(1-t)
        c.translate(radius*.41,0)
        c.beginPath()
        c.moveTo(-h*.28,-h*.18)
        c.quadraticCurveTo(h*.6,-h*.24,h,-h)
        c.quadraticCurveTo(h*.73,h*.19,0,h*.22)
        c.fillStyle = i%2 ? '#ff501bcc' : '#ffcf38cc'
        c.fill()
        c.restore()
      }
    }
    c.save()
    c.scale(-1,1)
    if (t>.17) vortex(c,p,(t-.17)/.83,radius*.73,3)
    c.restore()
  }
  impact(c,p,t,Math.min(radius,97),skin)
  sparks(c,p,t,radius*1.26,42,4)
}

function attack(c: Ink, p: Palette, t: number, e: ArenaEffect, skin: number) {
  const a = e.origin, b = e.destination
  const angle = Math.atan2(b.y-a.y,b.x-a.x)
  const length = Math.hypot(b.x-a.x,b.y-a.y)
  const primary = e.move==='slap'
  const skill = e.move==='meme'
  const role = KITS[skin].role
  const melee = primary && (role==='Fighter' || role==='Tank')
  const arrival = melee ? .17 : primary ? .26 : skill ? .15 : .30
  const u = clamp(t/arrival)
  c.save()
  c.translate(a.x,a.y-12)
  c.rotate(angle)
  if (melee) {
    c.scale(1,e.id%2 ? 1 : -1)
    const swing = out(t*1.45)
    const r = Math.min(58,Math.max(32,length*.88))
    sweep(c,p,-1.2+3.7*swing,r,2.65,15*(1-t),e.id)
    sweep(c,p,-1.65+3.7*swing,r*.77,2.23,6*(1-t),e.id+1)
  } else if (length>0 && t<arrival+.26) {
    const size = primary ? 7 : 13
    const x = length*u
    c.globalAlpha *= clamp(1-(t-arrival)/.26)
    const tail = Math.min(x, size*7)
    for (let i=0; i<3; i++) {
      const w = size*(1.15-i*.34)
      c.fillStyle = [p.edge,p.hot,p.light][i]
      c.beginPath()
      c.moveTo(x,-w)
      for (let j=0; j<10; j++) {
        c.lineTo(x-tail*(.34+.66*noise(j+Math.floor(t*15))), w*(j/5-1))
        c.lineTo(x-tail*.18,w*(j/5-1))
      }
      c.lineTo(x,w)
      c.fill()
    }
    c.translate(x,0)
    glow(c,0,0,size*2.7,p.hot)
    flare(c,size*1.55,'white')
    sweep(c,p,t*19,size*1.1,4,size*.46,skin)
  }
  c.restore()
  if (t<arrival) return
  const v = (t-arrival)/(1-arrival)
  c.translate(b.x,b.y-12)
  const miss = e.outcome==='miss' || e.outcome==='dodged'
  if (miss) c.globalAlpha *= .5
  const r = primary ? 34 : skill ? 57 : 49
  if (skill) {
    if (role==='Tank') spires(c,p,v,r)
    else if (role==='Fighter') {
      for (let i=0; i<3; i++) sweep(c,p,v*7+i*tau/3,r*.92,2.7,(1-v)*19,i)
    } else satellites(c,p,v,r,role==='Healer')
  } else if (!primary) {
    if (role==='Fighter') {
      c.rotate(angle)
      c.scale(.55,1)
    }
    vortex(c,p,v,r,3,role==='Mage' ? 1 : .57)
  }
  impact(c,p,v,miss ? r*.56 : r,e.id)
}

export function drawSkill(c: Ink, fx: SkillFx, now: number) {
  const t = (now-fx.start)/fx.life
  if (t<0 || t>=1) return
  const e = fx.event, skin = e.skin ?? 0
  c.save()
  c.globalAlpha *= clamp((1-t)*4)
  if (e.move==='ultimate') ultimate(c,colors[skin],t,e,skin)
  else attack(c,colors[skin],t,e,skin)
  c.restore()
}

// Called by RoomView's camera loop. The canvas follows shake and zoom in game
// axes, including the rotated portrait layout. Never allocate a canvas per hit.
export function paintSkills(canvas: HTMLCanvasElement, active: SkillFx[], view: View, now: number, focus: number) {
  if (!active.length) {
    if (hadActive) {
      hadActive = false
      const c = canvas.getContext('2d')
      if (c) {
        c.resetTransform()
        c.clearRect(0,0,canvas.width,canvas.height)
      }
    }
    return
  }
  const c = canvas.getContext('2d')
  if (!c) return
  lowFx = isLowFx()
  hadActive = true
  c.resetTransform()
  c.clearRect(0,0,canvas.width,canvas.height)
  const scale = Math.min(canvas.width/view.w,canvas.height/view.h)
  c.setTransform(scale,0,0,scale,(canvas.width-view.w*scale)/2-view.x*scale,(canvas.height-view.h*scale)/2-view.y*scale)
  c.globalAlpha = 1-focus
  for (let i=0; i<active.length;) {
    const fx = active[i]
    if (now>=fx.start+fx.life) active.splice(i,1)
    else {
      if (focus<1) drawSkill(c,fx,now)
      i++
    }
  }
}
