import { useEffect, useRef } from 'react'

/** Calls `callback` every animation frame with the elapsed seconds (capped to avoid huge jumps). */
export function useGameLoop(callback: (dt: number) => void) {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    let id = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      callbackRef.current(dt)
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [])
}
