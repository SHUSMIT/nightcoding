import { useState, useEffect, useMemo } from 'react'
import { stations } from '../core/catalog'
import { start, today } from '../core/time'
import {
  progressOn,
  saveProgress,
  puzzleOn,
  shortlist,
  type MysteryProgress,
  type MysteryMarks,
} from '../core/mystery'
import { useStored } from './preferences'

// This clock intentionally ignores map replays and the device's time zone.
export function useMystery(active: boolean, requested?: number) {
  const [current, setCurrent] = useState(() => today(Date.now()))
  const [history, save] = useStored<MysteryProgress[]>('mystery', [], true)
  const day = requested ?? current
  const puzzle = puzzleOn(day)
  const progress = progressOn(history, day)
  const { guess, pick, hints } = progress
  useEffect(() => {
    const update = () => setCurrent(today(Date.now()))
    const timer = window.setTimeout(update, Math.max(25, start(current + 1) - Date.now() + 25))
    document.addEventListener('visibilitychange', update)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [current])
  const marks = useMemo<MysteryMarks | undefined>(
    () =>
      active && stations[puzzle.code]
        ? {
            pick: guess || pick,
            solution: guess ? puzzle.code : undefined,
            options: guess || hints !== 2 ? [] : shortlist(day),
          }
        : undefined,
    [active, day, guess, pick, hints, puzzle, stations],
  )
  function record(change: Partial<MysteryProgress>) {
    if (!active || guess) return
    save((prev) => saveProgress(prev, { ...progress, ...change }, current))
  }
  function choose(code?: string) {
    if (!code || Object.hasOwn(stations, code)) record({ pick: code })
  }
  return {
    progress,
    puzzle,
    day,
    current,
    active,
    marks,
    choose,
    hint: () => record({ hints: Math.min(2, hints + 1) }),
    submit: () => {
      if (pick && Object.hasOwn(stations, pick)) record({ guess: pick, pick: undefined })
    },
  }
}
