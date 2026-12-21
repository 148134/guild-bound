import { memo, useEffect, useMemo, useRef } from 'react'

// A fixed pool of windblown exam sheets, leaves and cinders in world coordinates.
// Integrate with a capped time step so a backgrounded tab never creates a burst.
const particles = (w: number, h: number) => Array.from({length: w > 800 ? 80 : 38}, (_, i) => ({
  x: (i*113+22)%(w+20), y: (i*47+55)%(h-47), vx: 22+i%6*6, vy: 0, phase: i*2.31,
  kind: i%11 === 0 ? 'exam' : i%4 === 0 ? 'leaf' : 'ember',
}))
const eyes: Record<string, number[][]> = {
  'umtc-campus': [[149,148],[452,137],[621,144],[992,142],[1210,147],[1472,143]],
  'volcano': [[261,174],[650,152],[414,115]],
  'ice': [[384,162],[645,172],[168,148]],
  'underground': [[186,157],[591,158],[398,158]],
}

export const AfterDark = memo(function AfterDark({room, width, height}: {room: string; width: number; height: number}) {
  const pieces = useMemo(() => particles(width, height), [width, height])
  const wind = useRef<SVGGElement>(null)
  useEffect(() => {
    const nodes = wind.current?.children
    if (!nodes) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const state = pieces.map(p => ({...p}))
    let raf = 0, last = performance.now()
    function tick(now: number) {
      if (reduce.matches) return
      raf = requestAnimationFrame(tick)
      if (now-last < 32) return
      const dt = Math.min(.07,(now-last)/1000), t = now/1000
      last = now
      const gust = Math.pow(Math.max(0,Math.sin(t*1.3)+.25*Math.sin(t*2.6)),3)
      for (const [i,p] of state.entries()) {
        const ember = p.kind === 'ember'
        const wave = Math.sin(p.phase+t*2.4)
        p.vx += (30+gust*56+wave*11+i%7*3-p.vx)*dt*1.9
        p.vy += ((ember ? -11 : 17) + wave*19 - gust*15 - p.vy)*dt*2
        p.x += p.vx*dt
        p.y += p.vy*dt
        if (p.x > width+15 || p.y < -10 || p.y > height+10) {
          p.x = -14
          p.y = 55+((p.phase*132 + t*13)%(height-102))
        }
        nodes?.[i]?.setAttribute('transform', `translate(${Math.round(p.x)} ${Math.round(p.y)}) rotate(${ember ? 0 : wave*42+t*48})`)
      }
    }
    const reset = () => {
      cancelAnimationFrame(raf)
      if (!reduce.matches) raf = requestAnimationFrame(tick)
    }
    reset()
    reduce.addEventListener('change',reset)
    return () => { cancelAnimationFrame(raf); reduce.removeEventListener('change',reset) }
  }, [pieces, width, height])
  return <g pointerEvents="none" aria-hidden="true">
    <defs>
      <radialGradient id="dusk-shade" r=".68">
        <stop offset=".35" stopColor="#0c0922" stopOpacity="0" />
        <stop offset="1" stopColor="#08051c" stopOpacity=".65" />
      </radialGradient>
    </defs>
    <rect width={width} height={height} fill="url(#dusk-shade)" />
    {eyes[room]?.map(([x,y],i) => <g key={i} transform={`translate(${x} ${y})`}>
      <g className="lurker" style={{animationDelay: -i*2.4+'s'}}>
        <path fill="#110b23" d="M-10 4v-12l6 4h8l6-4V4Z" />
        <path fill="#e5ff83" d="M-7 -1h5v3h-5z M2 -1h5v3H2z" />
        <path fill="#21132c" d="M-5 -1h1v3h-1z M4 -1h1v3H4z" />
      </g>
    </g>)}
    <g ref={wind} className="campus-gust">
      {pieces.map((p,i) => <g key={i} opacity={p.kind === 'ember' ? .87 : .52} transform={`translate(${p.x} ${p.y})`}>
        {room === 'ice' ? <path d="M-2 0H2M0 -2V2" stroke="#dcfbff" strokeWidth="1.3"/> :
         room === 'underground' ? <rect width={2+i%3} height={2} fill={i%2?'#53ffdf':'#be7dff'}/> :
         room === 'volcano' || p.kind === 'ember' ? <rect width={i%3+1} height={2} fill={i%2 ? '#ff9657' : '#ffd779'} /> :
         p.kind === 'leaf' ? <path d="M-6 0l4 -3h5v2h3L0 3h-4Z" fill="#f6a041" /> :
         <><path d="M-5 -7h8l3 3v11h-11Z" fill="#e2d3bb" /><path d="M-3 3h6m-6 2h5" stroke="#433149" />
           <path d="M-2 1v-6h4m-4 3h3" stroke="#b62a50" fill="none" strokeWidth="1.5" /></>}
      </g>)}
    </g>
  </g>
})
