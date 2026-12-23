import { Shield, SHIELDS, Weapon, WEAPONS, weaponsFor } from '../game/weapons'

export function WeaponPicker({ role, value, onPick }: { role: string; value: number; onPick: (id: number) => void }) {
  const allowed = weaponsFor(role)
  if (!allowed.length) return null
  return <div className="weapon-picker" role="group" aria-label="Weapon">
    {allowed.map(i => { const name = WEAPONS[i]; return <button key={name} type="button" title={name} aria-label={name} aria-pressed={i === value} onClick={() => onPick(i)}>
      <svg viewBox="-20 -44 40 56" width="28" height="39"><g transform="rotate(25 0 -14)"><Weapon id={i}/></g></svg>
    </button> })}
  </div>
}

export function ShieldPicker({ value, onPick }: { value: number; onPick: (id: number) => void }) {
  return <div className="weapon-picker" role="group" aria-label="Shield">
    {SHIELDS.map((name, i) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={i === value} onClick={() => onPick(i)}>
      <svg viewBox="-14 -16 28 32" width="28" height="32"><Shield id={i}/></svg>
    </button>)}
  </div>
}
