import type { Profile } from '../components/NameGate'
import { clampSkin, roleOutfit } from './skins'

export type Look = Profile & { gender: string; hair: number; accessory: number }

// This profile is local to this browser. Never look up a previous signed-in identity.
const prefix = 'guildbound:guest:'
export function save(value: Look) {
  try {
    localStorage.setItem(prefix + 'look', JSON.stringify(value))
  } catch {
    // Play can continue for this visit if the browser blocks storage.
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
