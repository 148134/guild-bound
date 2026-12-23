import { Shield, SHIELDS, Weapon, WEAPONS } from '../game/weapons'

export function WeaponPicker({ value, onPick }: { value: number; onPick: (id: number) => void }) {
  return <div className="weapon-picker" role="group" aria-label="Weapon">
    {WEAPONS.map((name, i) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={i === value} onClick={() => onPick(i)}>
      <svg viewBox="-20 -44 40 56" width="28" height="39"><g transform="rotate(25 0 -14)"><Weapon id={i}/></g></svg>
    </button>)}
  </div>
}

export function ShieldPicker({ value, onPick }: { value: number; onPick: (id: number) => void }) {
  return <div className="weapon-picker" role="group" aria-label="Shield">
    {['No shield', ...SHIELDS].map((name, i) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={i - 1 === value} onClick={() => onPick(i - 1)}>
      {i ? <svg viewBox="-14 -16 28 32" width="28" height="32"><Shield id={i - 1}/></svg> : '✕'}
    </button>)}
  </div>
}
