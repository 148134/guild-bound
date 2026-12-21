import { useState } from 'react'
import { CatIcon } from '../components/SkinShape'
import { SKINS, OUTFITS, outfitId } from '../game/skins'
import { KITS } from '../game/arena'
import type { Look } from './api'
export const genders = ['Unspecified', 'Female', 'Male', 'Nonbinary']
export const haircuts = ['Natural', 'Copper fringe', 'Midnight curls', 'Lilac bob']
export const jewels = ['None', 'Round specs', 'Rose bow', 'Star pin']

export function Atelier({ value, done }: { value: Look; done: (l: Look) => void }) {
  const [cat, edit] = useState(value)
  const [angle, turn] = useState(0)
  const dir = { x: Math.sin((angle * Math.PI) / 2), y: Math.cos((angle * Math.PI) / 2) }
  return (
    <form
      className="gb-maker"
      onSubmit={(e) => {
        e.preventDefault()
        if (cat.name.trim()) done({ ...cat, name: cat.name.trim(), saveSkin: cat.saveSkin ?? cat.skin })
      }}
    >
      <div className="gb-model">
        <span className="gb-overline">Cat atelier</span>
        <div>
          <button type="button" aria-label="Turn left" onClick={() => turn(angle - 1)}>
            ‹
          </button>
          <CatIcon {...cat} dir={dir} />
          <button type="button" aria-label="Turn right" onClick={() => turn(angle + 1)}>
            ›
          </button>
        </div>
        <strong>
          {SKINS[cat.skin].label} · {KITS[cat.skin].role}
        </strong>
      </div>
      <div className="gb-details">
        <h2>Style your cat</h2>
        <div className="gb-pair">
          <label>
            Public nickname
            <input
              value={cat.name}
              required
              maxLength={16}
              placeholder="Pick a name"
              onChange={(e) => edit({ ...cat, name: e.target.value })}
            />
          </label>
          <label>
            Gender
            <select value={cat.gender} onChange={(e) => edit({ ...cat, gender: e.target.value })}>
              {genders.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="gb-furs">
          {SKINS.map((s, i) => (
            <button
              type="button"
              key={i}
              title={s.label}
              aria-label={s.label}
              aria-pressed={cat.skin === i}
              onClick={() => edit({ ...cat, skin: i })}
            >
              <CatIcon skin={i} outfit={cat.outfit} />
            </button>
          ))}
        </div>
        <label>
          Outfit
          <select value={cat.outfit} onChange={(e) => edit({ ...cat, outfit: outfitId(+e.target.value) })}>
            {OUTFITS.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <div className="gb-pair">
          <label>
            Hair
            <select value={cat.hair} onChange={(e) => edit({ ...cat, hair: +e.target.value })}>
              {haircuts.map((s, i) => (
                <option key={s} value={i}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            Accessory
            <select value={cat.accessory} onChange={(e) => edit({ ...cat, accessory: +e.target.value })}>
              {jewels.map((s, i) => (
                <option key={s} value={i}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="gb-main" disabled={!cat.name.trim()}>
          Save & enter market
        </button>
      </div>
    </form>
  )
}
