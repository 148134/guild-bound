// All lengths are world units, time is relative to the server's last impact.
// The same sample drives the cat, its floor shadow and the participant camera.
const unit = (v: number) => Math.max(0, Math.min(1, v))
const ease = (v: number) => {
  const k = unit(v)
  return k*k*(3-2*k)
}
export const RETURN_MS = 550
export const RUSH_MS = 390
export const DUEL_CYCLE = 2080
export const BOSS_CYCLE = 1540
export type ClashLens = { x: number; y: number; zoom: number; kickX: number; kickY: number }

export function clashMotion(elapsed: number, duel: boolean, firstSide: number, round: number) {
  const cycle = duel ? DUEL_CYCLE : BOSS_CYCLE
  const clock = Math.max(0, elapsed)
  const beat = Math.floor(clock / cycle)
  const t = clock % cycle
  // Alternate the counter during a stalemate. Actual hits always start with
  // the server's target. Guardians stay planted and launch the raiding cat.
  const side = duel && beat % 2 ? -firstSide : firstSide
  const variant = (beat + round - 1) % 3
  const arc = unit((t - 52) / 284)
  const rush = unit((t - RUSH_MS) / (RETURN_MS - RUSH_MS))
  const landing = ease((t - 298) / 65) * (1 - ease((t - 369) / 65))
  const separation = (1 - (1-arc)**2) * (1-rush*rush)
  const distance = separation * ((duel ? 103 : 77) + 8 * variant)
  const height = (34 + variant * 6) * 4 * arc * (1-arc) + 10 * 4 * rush * (1-rush)
  const angle = 46 * (ease(arc) - ease((arc-.48)/.52))
  const airborne = ease((t-52)/76) * (1-ease((t-289)/60))
  const contact = 1 - ease(separation * 3.1)
  const since = t < RETURN_MS ? t : t - RETURN_MS
  const burst = unit(since / (t < RETURN_MS ? 255 : 405))
  const ring = 1-(1-burst)**3
  const kick = (1-unit(since/235))**2 * (t < RETURN_MS ? 4 : 6)
  const zoom = 1 + .165 * (1-ease(t / 240))
    + .29 * ease((t-482)/75) * (1-ease((t-629)/396))
  return {
    beat, t, side, distance, height, landing, airborne, rush, contact, burst, ring, zoom,
    spin: variant === 2 ? ease(arc)*360 : angle + 11*airborne,
    brace: Math.sin(Math.PI*arc) - .68*landing + Math.sin(Math.PI*rush),
    trail: Math.max(airborne*.65, Math.sin(Math.PI*rush)),
    kickX: Math.cos(since * .091) * kick * side,
    kickY: Math.sin(since * .115) * kick * .62,
  }
}
export type ClashMotion = ReturnType<typeof clashMotion>
