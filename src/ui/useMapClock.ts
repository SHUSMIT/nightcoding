import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { instant, realTime, simulation, type ClockState } from '../core/time'
import type { Ride } from '../core/rides'

export function useMapClock(three: boolean, journey: Ride | undefined, blocked: boolean) {
  const [now, setNow] = useState(Date.now)
  const [clock, setClock] = useState(realTime)

  function setTime(next: ClockState, at = instant(next)) {
    setClock(next)
    setNow(at)
  }

  useEffect(() => {
    const tick = () => {
      if (!document.hidden) setNow(instant(clock))
    }
    tick()
    const id = clock.rate
      ? window.setInterval(tick, three ? 250 : clock.rate > 1 ? 420 : 2000)
      : undefined
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [clock, three, journey])
  // Replays wait while the scene loads or someone compares a photograph.
  // A time jump, pause or exit while the overlay is open overrides resuming.
  // Live trains always stay on their own clock.
  const pausedByView = useRef<{ frozen: typeof clock; rate: number } | undefined>(undefined)
  useLayoutEffect(() => {
    if (!three || clock.live) {
      pausedByView.current = undefined
      return
    }
    if (blocked) {
      if (clock.rate > 0) {
        const frozen = simulation(instant(clock))
        pausedByView.current = { frozen, rate: clock.rate }
        setTime(frozen)
      }
      return
    }
    const pause = pausedByView.current
    pausedByView.current = undefined
    if (pause && pause.frozen === clock) setClock(simulation(clock.time, pause.rate))
  }, [three, clock, blocked])

  return { now, clock, setTime }
}
