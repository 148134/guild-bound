import type { Profile } from '../components/NameGate'
import { clampSkin, roleOutfit } from '../game/skins'

export type Look = Profile & { gender: string; hair: number; accessory: number }

// This profile is local to this browser. Never look up a previous signed-in identity.
const prefix = 'guildbound:guest:'
export function save(key: 'look' | 'xp', value: Look | number) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value))
  } catch {
    // Play can continue for this visit if the browser blocks storage.
  }
}

export function marketXP() {
  try {
    const xp = Number(localStorage.getItem(prefix + 'xp'))
    return Number.isSafeInteger(xp) && xp >= 0 && xp <= 1e9 ? xp : 0
  } catch {
    return 0
  }
}

export function guestLook(): Look {
  let saved: Partial<Look> | null = null
  try {
    saved = JSON.parse(localStorage.getItem(prefix + 'look') ?? 'null')
  } catch {
    // A fresh cat can still enter immediately.
  }
  const skin = clampSkin(saved?.skin)
  const style = (v = 0) => (Number.isInteger(v) && v >= 0 && v <= 3 ? v : 0)
  return {
    name:
      (typeof saved?.name === 'string' && saved.name.trim().slice(0, 16)) ||
      'Guest ' + Math.floor(1000 + Math.random() * 9000),
    skin,
    outfit: roleOutfit(skin),
    saveSkin: clampSkin(saved?.saveSkin ?? skin),
    hair: style(saved?.hair),
    accessory: style(saved?.accessory),
    gender: typeof saved?.gender === 'string' ? saved.gender : 'Unspecified',
  }
}
