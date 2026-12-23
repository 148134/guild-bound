import { Weapon, WEAPONS } from '../game/weapons'

export function WeaponPicker({ value, onPick }: { value: number; onPick: (id: number) => void }) {
  return <div className="weapon-picker" role="group" aria-label="Weapon">
    {WEAPONS.map((name, i) => <button key={name} type="button" title={name} aria-label={name} aria-pressed={i === value} onClick={() => onPick(i)}>
      <svg viewBox="-20 -44 40 56" width="28" height="39"><g transform="rotate(25 0 -14)"><Weapon id={i}/></g></svg>
    </button>)}
  </div>
}
