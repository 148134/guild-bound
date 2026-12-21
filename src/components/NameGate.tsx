import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { KITS } from '../game/arena'
import { SKINS, clampSkin, OUTFITS, outfitId } from '../game/skins'
import type { Outfit } from '../game/skins'
import { CatIcon } from './SkinShape'
import { GuildLogo } from './GuildLogo'

const MAX = 16
const clean = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, MAX)
const read = (key: string) => {
  try {
    return localStorage.getItem('guildbound:' + key)
  } catch {
    return null
  }
}

export interface Profile {
  hair?: number
  accessory?: number
  name: string
  skin: number
  outfit: Outfit
  // Keep the original quest save when changing the equipped avatar.
  saveSkin: number
}

export function loadProfile(): Profile | null {
  const name = clean(read('name') ?? '')
  const raw = read('skin')
  if (!name || raw === null) return null
  return {
    name,
    skin: clampSkin(Number(raw)),
    outfit: outfitId(Number(read('outfit'))),
    saveSkin: clampSkin(Number(read('saveSkin') ?? raw)),
  }
}

export function NameGate({
  profile,
  onSubmit,
  onCancel,
}: {
  profile?: Profile
  onSubmit: (p: Profile) => void
  onCancel?: () => void
}) {
  const [value, setValue] = useState(profile?.name ?? '')
  const [skin, setSkin] = useState(profile?.skin ?? 0)
  const [outfit, setOutfit] = useState<Outfit>(profile?.outfit ?? 1)
  const [turn, setTurn] = useState(0)
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setFrame((n) => (n % 8) + 1), 105)
    return () => window.clearInterval(timer)
  }, [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = clean(value)
    if (!name) return
    const next = { name, skin, outfit, saveSkin: profile?.saveSkin ?? skin }
    try {
      for (const [key, v] of Object.entries(next)) localStorage.setItem('guildbound:' + key, String(v))
    } catch {
      /* Continue with this session's choices. */
    }
    onSubmit(next)
  }
  const angle = (turn * Math.PI) / 4
  const kit = KITS[skin]
  return (
    <div className={profile ? 'wardrobe shade' : 'app name-gate wardrobe'}>
      <form className="outfitter" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="outfit-title">
        <section className="look">
          <GuildLogo />
          <div className="turntable">
            <button type="button" aria-label="Turn left" onClick={() => setTurn((t) => t - 1)}>
              ‹
            </button>
            <CatIcon skin={skin} outfit={outfit} hair={profile?.hair} accessory={profile?.accessory} dir={{ x: Math.sin(angle), y: Math.cos(angle) }} frame={frame} />
            <button type="button" aria-label="Turn right" onClick={() => setTurn((t) => t + 1)}>
              ›
            </button>
          </div>
          <strong>
            {SKINS[skin].label} <span style={{ color: kit.color }}>· {kit.role}</span>
          </strong>
          <small>{kit.ultimate.name}</small>
        </section>
        <section className="choices">
          <h1 id="outfit-title">{profile ? 'Cat wardrobe' : 'Create your cat'}</h1>
          {!profile && (
            <input
              aria-label="Player name"
              autoComplete="off"
              placeholder="Your name"
              value={value}
              maxLength={MAX}
              onChange={(e) => setValue(e.target.value)}
              required
            />
          )}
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
                <CatIcon skin={i} outfit={outfit} />
              </button>
            ))}
          </div>
          <div className="garments" role="group" aria-label="Outfit">
            {OUTFITS.map((label, i) => (
              <button key={i} type="button" aria-pressed={outfit === i} onClick={() => setOutfit(outfitId(i))}>
                {label}
              </button>
            ))}
          </div>
          <div className="save-look">
            {onCancel && (
              <button autoFocus type="button" onClick={onCancel}>
                Cancel
              </button>
            )}
            <button type="submit" disabled={!clean(value)}>
              {profile ? 'Save outfit' : 'Enter campus'} &nbsp; →
            </button>
          </div>
        </section>
      </form>
    </div>
  )
}
