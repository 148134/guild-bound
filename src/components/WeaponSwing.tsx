import { HeldShield, HeldWeapon } from './SkinShape'
import { Shield, SHIELD_COLOR, shieldFor, Weapon, WEAPON_COLOR, weaponFor } from '../game/weapons'
import { KITS } from '../game/arena'

// Angles run clockwise from straight up. The ink trails behind the blade: 150 degrees of arc.
const CRESCENT = 'M-23 39.8A46 46 0 0 1 0-46Q-36-14-23 39.8Z'
const SPIKE = 'M0-30 2.5-44 0-74-2.5-44Z'

/** The held item sweeping a big ink crescent, then back at rest. Remounts to replay. */
export function WeaponSwing({ cue, weapon, shield, skin }: { cue: number; weapon?: number; shield?: number; skin: number }) {
  const role = KITS[skin].role
  const blade = weaponFor(weapon, role), guard = shieldFor(shield, role)
  const color = blade >= 0 ? WEAPON_COLOR[blade] : SHIELD_COLOR[guard]
  // The cue is the effect's number, negative when the swing faces left.
  const id = Math.abs(cue), flip = Math.sign(cue)
  const back = id % 2 === 1
  return <g key={id} pointerEvents="none">
    <g className="swing-rest"><HeldWeapon choice={weapon} skin={skin}/><HeldShield choice={shield} skin={skin}/></g>
    <g className="swing-live" transform={`scale(${flip} 1) translate(4 -6)`}>
      <g className={back ? 'swing-arm back' : 'swing-arm'}>
        <g transform={back ? 'scale(-1 1)' : undefined}>
          <path d={CRESCENT} fill="#0d0a16" stroke={color} strokeWidth="3" transform="scale(1.3)"/>
          <path d={CRESCENT} fill={color} opacity=".85" transform="scale(1.02)"/>
        </g>
        <g transform="translate(0 -12) scale(1.35)">
          {blade >= 0 ? <Weapon id={blade}/> : <g transform="translate(0 -18) scale(1.2)"><Shield id={guard}/></g>}
        </g>
      </g>
      <g className="swing-spikes" fill="#0d0a16">
        {[25, 55, 80, 108, 140].map((a, i) => <path key={a} d={SPIKE} transform={`rotate(${a + id * 7 % 20}) scale(${i % 2 ? .8 : 1.1})`}/>)}
        {[35, 65, 95, 125].map((a, i) => <circle key={a} r={2 + i % 3} cy={-56 - (id + i * 5) % 16} transform={`rotate(${a})`}/>)}
      </g>
    </g>
  </g>
}
