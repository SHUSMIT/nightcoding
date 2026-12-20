import photos from './mystery.json' with { type: 'json' }
import { point, stationTrains, stations, type Train } from './catalog.ts'
import { enabled } from './motion.ts'
import { dayString, MIN, start, today } from './time.ts'

export type Puzzle = (typeof photos)[number]
export type MysteryProgress = { day: number; hints: number; guess?: string; pick?: string }
export type MysteryMarks = { pick?: string; solution?: string; options: string[] }
const first = today(Date.parse('2026-12-17'))
export const cycle = photos.length
export function puzzleOn(day: number) {
  return photos[(((day - first) % cycle) + cycle) % cycle]
}
export function puzzleLink(day: number) {
  return '/?mystery=' + dayString(day)
}
export function hintLabel(count: number) {
  return count === 0 ? 'No hints' : count === 1 ? '1 hint' : '2 hints'
}
export function sharedDay(value: string | null, current: number) {
  if (!value || !/^\d{4}-\d\d-\d\d$/.test(value)) return
  const day = today(Date.parse(value))
  if (day <= current && day > current - cycle && dayString(day) === value) return day
}

// The browser only needs the most recent round of puzzles. Keep unsubmitted
// selections separate from a final guess, including when a sheet is closed.
export function progressOn(history: MysteryProgress[], day: number): MysteryProgress {
  const row = Array.isArray(history) && history.find((item) => item?.day === day)
  if (!row) return { day, hints: 0 }
  const valid = (code?: string) => (code && Object.hasOwn(stations, code) ? code : undefined)
  return {
    day,
    hints: [1, 2].includes(row.hints) ? row.hints : 0,
    pick: valid(row.pick),
    guess: valid(row.guess),
  }
}

export function saveProgress(history: MysteryProgress[], next: MysteryProgress, current: number) {
  const rows = Array.isArray(history)
    ? history.filter((row) => row?.day <= current && row.day > current - cycle)
    : []
  if (progressOn(rows, next.day).guess) return rows
  return [next, ...rows.filter((item) => item.day !== next.day)].slice(0, cycle)
}

// Earth-surface distance between stations. A rail route may be much longer.
export function apart(a: string, b: string) {
  const [lng, lat] = point(a),
    [x, y] = point(b)
  const rad = Math.PI / 180
  const h =
    Math.sin(((lat - y) * rad) / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(y * rad) * Math.sin(((lng - x) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}
export function gameResult(guess: string, code: string) {
  if (guess === code) return 'Spot on!'
  const d = apart(guess, code)
  return (d < 1 ? 'Under 1' : Math.round(d).toLocaleString('en-IN')) + ' km away'
}

const zones: Record<string, string> = {
  NR: 'Northern',
  NCR: 'North Central',
  NFR: 'Northeast Frontier',
  CR: 'Central',
  ECOR: 'East Coast',
  ER: 'Eastern',
  SR: 'Southern',
  SWR: 'South Western',
  SCR: 'South Central',
  WR: 'Western',
  WCR: 'West Central',
}
export function regionClue(code: string) {
  const zone = stations[code]?.[3] || (['SA', 'ERN', 'TCR'].includes(code) ? 'SR' : '')
  return zones[zone] ? zones[zone] + ' Railway' : stations[code]?.[5] || 'Indian Railways'
}

// A second hint narrows the map to four stations. Deterministic across devices,
// with some same-zone alternatives and enough space to distinguish the pins.
export function shortlist(day: number) {
  const { code } = puzzleOn(day)
  let seed = day * 1234567
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const answerZone = regionClue(code)
  const candidates = photos
    .map((p) => ({ code: p.code, rank: rand() + (regionClue(p.code) === answerZone ? 0 : 1) }))
    .sort((a, b) => a.rank - b.rank)
  const options = [code]
  for (const gap of [410, 175, 0])
    for (const { code: c } of candidates) {
      if (options.length === 4) break
      if (stations[c] && options.every((s) => apart(c, s) > gap)) options.push(c)
    }
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[options[i], options[j]] = [options[j], options[i]]
  }
  return options
}

// The reveal always points to the real-world timetable, even during a replay.
// Look ahead a week so rural stations can show their next weekly service.
export function nextCall(code: string, now: number) {
  let best: { train: Train; day: number; at: number; arrival: boolean } | undefined
  for (const t of stationTrains.get(code) || []) {
    if (t.group === 7) continue
    for (let i = 0; i < t.stops.length; i++) {
      const [station, a, d] = t.stops[i]
      if (station !== code) continue
      const due = i === 0 ? d : a
      const first = today(now - due * MIN)
      for (let origin = first; origin <= first + 7; origin++) {
        const at = start(origin) + due * MIN
        if (best && at >= best.at) break
        if (at < now || !enabled(t, origin)) continue
        best = { train: t, day: origin, at, arrival: i > 0 }
        break
      }
    }
  }
  return best
}
