import { ShieldPicker, WeaponPicker } from './WeaponPicker'
import { savedShield, saveShield, savedWeapon, saveWeapon, weaponFor, shieldFor } from '../game/weapons'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { KITS } from '../game/arena'
import { SKINS, loadout, roleOutfit } from '../game/skins'
import type { Outfit } from '../game/skins'
import { CatIcon } from './SkinShape'
import { GuildLogo } from './GuildLogo'

export interface Profile {
  hair?: number
  accessory?: number
  name: string
  skin: number
  outfit: Outfit
  // Keep the original quest save when changing the equipped avatar.
  saveSkin: number
}

export function NameGate({
  profile,
  onSubmit,
  onCancel,
}: {
  profile: Profile
  onSubmit: (p: Profile) => void
  onCancel?: () => void
}) {
  const [skin, setSkin] = useState(profile.skin)
  const [name, setName] = useState(profile.name)
  const outfit = roleOutfit(skin)
  const [weapon, setWeapon] = useState(savedWeapon)
  const [shield, setShield] = useState(savedShield)
  const [turn, setTurn] = useState(0)
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setFrame((n) => (n % 8) + 1), 105)
    return () => window.clearInterval(timer)
  }, [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    saveWeapon(weapon)
    saveShield(shield)
    const trimmed = name.trim().slice(0, 16) || profile.name
    onSubmit({ ...profile, name: trimmed, skin, outfit })
  }
  const angle = (turn * Math.PI) / 4
  const kit = KITS[skin]
  return (
    <div className="wardrobe shade">
      <form className="outfitter" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="outfit-title">
        <section className="look">
          <GuildLogo />
          <div className="turntable">
            <button type="button" aria-label="Turn left" onClick={() => setTurn((t) => t - 1)}>
              ‹
            </button>
            <CatIcon
              skin={skin}
              outfit={outfit}
              hair={profile.hair}
              accessory={profile.accessory}
              dir={{ x: Math.sin(angle), y: Math.cos(angle) }}
              frame={frame}
              weapon={weapon} shield={shield}
            />
            <button type="button" aria-label="Turn right" onClick={() => setTurn((t) => t + 1)}>
              ›
            </button>
          </div>
          <strong>
            {SKINS[skin].label} <span style={{ color: kit.color }}>· {kit.role} · {kit.hp ?? 100} HP</span>
          </strong>
          <small>{kit.ultimate.name}</small>
        </section>
        <section className="choices">
          <h1 id="outfit-title">Cat wardrobe</h1>
          <label className="wardrobe-name" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 13 }}>
            <span>Name</span>
            <input
              type="text"
              value={name}
              maxLength={16}
              onChange={(e) => setName(e.target.value)}
              style={{ flex: 1, minWidth: 0, padding: '6px 10px', borderRadius: 6, border: '1px solid #6a5a80', background: '#1c152e', color: '#fff', font: 'inherit' }}
            />
          </label>
          <div className="fur-grid" role="group" aria-label="Cat and class">
            {SKINS.map((s, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={skin === i}
                aria-label={s.label + ' · ' + KITS[i].role}
                title={s.label + ' · ' + KITS[i].role}
                onClick={() => setSkin(i)}
              >
                <CatIcon skin={i} outfit={roleOutfit(i)} />
              </button>
            ))}
          </div>
          <div className="equipment">{loadout(skin)}</div>
          <WeaponPicker role={kit.role} value={weaponFor(weapon, kit.role)} onPick={setWeapon}/>
          {kit.role === 'Tank' && <ShieldPicker value={shieldFor(shield, kit.role)} onPick={setShield}/>}
          <div className="save-look">
            {onCancel && (
              <button autoFocus type="button" onClick={onCancel}>
                Cancel
              </button>
            )}
            <button type="submit">Save outfit &nbsp; →</button>
          </div>
        </section>
      </form>
    </div>
  )
}
