import { useCallback, useEffect, useReducer } from 'react'
import type { GameEvent } from './events'
import { initialState, reducer } from './state'

/** Single entry point for game state. Also listens for iframe postMessage events. */
export function useGameState() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const send = useCallback((e: GameEvent) => dispatch(e), [])

  useEffect(() => {
    const onMessage = (m: MessageEvent) => {
      if (m.data?.source === 'ard' && m.data.event?.type) dispatch(m.data.event as GameEvent)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  return { state, dispatch: send }
}
