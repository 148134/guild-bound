import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

// Keep the same landscape layout when a portrait-locked phone rotates via CSS.
const phone = window.matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 700px), (pointer: coarse) and (orientation: landscape) and (max-height: 550px)')
function subscribe(listener: () => void) {
  phone.addEventListener('change', listener)
  return () => phone.removeEventListener('change', listener)
}
export function usePhoneLayout() {
  return useSyncExternalStore(subscribe, () => phone.matches)
}

function FullscreenControl({ close }: { close: () => void }) {
  const [failed, setFailed] = useState(false)
  const [full, setFull] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  if (!full && window.matchMedia('(display-mode: standalone)').matches) return null
  if (failed || !document.fullscreenEnabled) {
    return <small>For more screen space, add the game to your Home Screen and open it from there.</small>
  }
  async function toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      close()
    } catch { setFailed(true) }
  }
  return <button type="button" className="btn" onClick={toggle}>{full ? 'Exit fullscreen' : 'Fullscreen'}</button>
}

export function PhoneMenu({ children, live }: { children: ReactNode; live: boolean }) {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])

  return <div className="phone-menu" ref={menu} onKeyDown={e => {
    if (e.key === 'Escape') setOpen(false)
    e.stopPropagation()
  }}>
    <button type="button" className="phone-toggle" aria-label="Game menu, progress and voice"
      aria-expanded={open} aria-controls="phone-panel" onClick={() => setOpen(value => !value)}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
        <path d={open ? 'M6 6L18 18M18 6L6 18' : 'M4 6H20M4 12H20M4 18H20'} />
      </svg>
      {live && <span aria-label="Microphone on" className="live-mic" />}
    </button>
    <section id="phone-panel" hidden={!open} aria-label="Game menu">
      {children}
      {open && <FullscreenControl close={() => setOpen(false)} />}
    </section>
  </div>
}
