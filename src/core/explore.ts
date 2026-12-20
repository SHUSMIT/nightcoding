import {
  name,
  normalize,
  stationList,
  stationTrains,
  trains,
  numbered,
  stations,
  point,
  type Train,
  type Point,
} from './catalog.ts'
import { km, leg, nearestOn, pair, boxes, along } from './geometry.ts'
import { enabled, passingMinute, runId, timesFor, type Run, type Fixes } from './motion.ts'
import { today, MIN, start } from './time.ts'

export function stationMatches(term: string, limit = 8) {
  const s = normalize(term)
  if (!s) return []
  const words = s.split(' ')
  const major: Record<string, string[]> = {
    bengaluru: ['SBC', 'SMVB', 'YPR', 'BNC'],
    bangalore: ['SBC', 'SMVB', 'YPR', 'BNC'],
    mumbai: ['CSMT', 'MMCT', 'CCG', 'LTT', 'BDTS'],
    delhi: ['NDLS', 'DLI', 'NZM', 'ANVT'],
    kolkata: ['HWH', 'SDAH', 'KOAA', 'SHM'],
    chennai: ['MAS', 'MS', 'MSB', 'MASS'],
    hyderabad: ['SC', 'HYB', 'KCG'],
    goa: ['MAO', 'VSG'],
  }
  const rank = (code: string, q: string) => {
    const pinned = major[s]?.indexOf(code)
    if (pinned !== undefined && pinned >= 0) return 0.25 + 0.1 * pinned
    if (code.toLowerCase() === s) return 0
    if (name(code).toLowerCase() === s) return 1
    if (name(code).toLowerCase().startsWith(s)) return 2
    if ((' ' + q).includes(' ' + s + ' ')) return 3
    if (code.toLowerCase().startsWith(s)) return 4
    return 5
  }
  return stationList
    .filter((row) => words.every((w) => row.query.includes(w)))
    .map((t) => ({ ...t, score: rank(t.code, t.query) }))
    .sort((a, b) => a.score - b.score || b.rank - a.rank)
    .slice(0, limit)
    .map((r) => r.code)
}
export function search(term: string, running: Set<string>, limit = 40) {
  const q = normalize(term),
    words = q.split(' ')
  if (!q) return []
  const numbers = /^[0-9]+[a-z]?$/.test(q)
  const score = (t: Train) => {
    if (t.num.toLowerCase() === q) return 0
    if (t.num.startsWith(q)) return 1
    if (t.name.toLowerCase().startsWith(q)) return 2
    if (t.stops[0][0].toLowerCase() === q || t.stops.at(-1)![0].toLowerCase() === q) return 3
    if (t.query.includes(' ' + q + ' ')) return 4
    return 5
  }
  const hits = trains.filter((t) =>
    numbers ? t.num.toLowerCase().includes(q) : words.every((w) => t.query.includes(w)),
  )
  return hits
    .map((t) => ({ t, rank: score(t) + (running.has(t.num) ? 0 : 5) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((x) => x.t)
}
export type Visit = {
  t: Train
  day: number
  index: number
  id: string
  at: number
  until: number
  through: boolean
  distance?: number
  point?: Point
  kind: 'origin' | 'destination' | 'stop' | 'pass'
}
function occurrences(
  t: Train,
  index: number,
  ts: number,
  early: number,
  late: number,
  fixes: Fixes,
  pass?: { at: number; distance: number; p: Point },
) {
  const out: Visit[] = []
  const now = ts,
    base = today(ts - (pass ? t.times[index * 2 + 1] : t.times[index * 2]) * MIN)
  const end = index === t.stops.length - 1
  for (let day = base - 1; day <= base + Math.ceil(late / 1440) + 1; day++) {
    const id = runId(t, day),
      fix = fixes[id]
    if ((!enabled(t, day) && !fix) || fix?.cancelled || (!pass && fix?.calls[index]?.skipped))
      continue
    const date = start(day)
    const times = timesFor(t, fix)
    // The entire segment must be outside this window to rule out a pass.
    // Avoid solving for the crossing minute on unrelated dates.
    if (
      pass &&
      (date + MIN * times[2 * index + 2] < now - early * MIN ||
        date + MIN * times[2 * index + 1] > now + late * MIN)
    )
      continue
    const at =
      date +
      MIN *
        (pass ? passingMinute(t, index, pass.at, times, fix?.anchor, fix?.calls) : times[2 * index])
    const until = pass ? at : date + times[2 * index + 1] * MIN
    if (until < now - early * MIN || at > now + late * MIN) continue
    out.push({
      t,
      day,
      index,
      id,
      at,
      until,
      through: !!pass,
      distance: pass?.distance,
      point: pass?.p,
      kind: pass ? 'pass' : index === 0 ? 'origin' : end ? 'destination' : 'stop',
    })
  }
  return out
}
export function board(code: string, ts: number, fixes: Fixes, early = 20, late = 240) {
  const all: Visit[] = []
  for (const t of stationTrains.get(code) || []) {
    for (let i = 0; i < t.stops.length; i++) {
      if (t.stops[i][0] === code) all.push(...occurrences(t, i, ts, early, late, fixes))
    }
  }
  return all.sort((a, b) => a.at - b.at)
}
export type StationTraffic = 'mainline' | 'suburban' | 'all'
export function stationActivity(day: number, services = trains) {
  const counts = new Map<
    string,
    { code: string; mainline: number; suburban: number; all: number }
  >()
  for (const t of services) {
    if (t.cat === 'PEXP') continue
    const type = t.group === 5 || t.motionClass === 'EMU' ? 'suburban' : 'mainline'
    // One scheduled call, counted on its local arrival date even if departure
    // is after midnight. Origins use the departure date.
    for (let i = 0; i < t.stops.length; i++) {
      const [code, arr, dep] = t.stops[i]
      if (!enabled(t, day - Math.floor((i === 0 ? dep : arr) / 1440))) continue
      let entry = counts.get(code)
      if (!entry) {
        entry = { code, mainline: 0, suburban: 0, all: 0 }
        counts.set(code, entry)
      }
      entry[type]++
      entry.all++
    }
  }
  return [...counts.values()]
}
export function busiestStations(day: number, traffic: StationTraffic = 'mainline') {
  return stationActivity(day)
    .filter((s) => s[traffic] > 0)
    .sort((a, b) => b[traffic] - a[traffic] || a.code.localeCompare(b.code))
    .slice(0, 25)
}

export function between(a: string, b: string, ts: number, fixes: Fixes) {
  type Connection = Visit & { arrive: number; last: number }
  const out: Connection[] = []
  for (const t of stationTrains.get(a) || []) {
    let best: Connection | undefined
    const end = t.stops.findLastIndex(([c]) => c === b)
    for (let first = 0; first < end; first++) {
      if (t.stops[first][0] !== a) continue
      for (const v of occurrences(t, first, ts, 0, 7 * 1440, fixes)) {
        if (best && v.until >= best.until) continue
        const fix = fixes[v.id]
        const last = t.stops.findIndex(([c], i) => i > first && c === b && !fix?.calls[i]?.skipped)
        if (last <= first) continue
        best = { ...v, arrive: start(v.day) + timesFor(t, fix)[last * 2] * MIN, last }
      }
    }
    if (best) out.push(best)
  }
  return out.sort((a, b) => a.until - b.until)
}
export function betweenOnDay(a: string, b: string, day: number, fixes: Fixes) {
  return between(a, b, start(day), fixes).filter((v) => today(v.until) === day)
}
export function nearestStations(p: Point, limit = 5) {
  const nearest: { code: string; distance: number }[] = []
  if (limit <= 0) return nearest
  for (const { code } of stationList) {
    const distance = km(p, point(code))
    if (nearest.length === limit && nearest[limit - 1].distance <= distance) continue
    nearest.push({ code, distance })
    nearest.sort((a, b) => a.distance - b.distance)
    if (nearest.length > limit) nearest.pop()
  }
  return nearest
}
let index: Record<string, number[]> | undefined
let indexed: Train[] | undefined
export function proximityIndex() {
  if (index && indexed === trains) return index
  indexed = trains
  const pairs: Record<string, number[]> = {}
  for (let k = 0; k < trains.length; k++) {
    const stops = trains[k].stops
    for (let i = 0; i + 1 < stops.length; i++) {
      const key = pair(stops[i][0], stops[i + 1][0])
      ;(pairs[key] ??= []).push(k, i)
    }
  }
  return (index = pairs)
}
export type Crossing = { key: string; at: number; place: Point; distance: number; length: number }
const crossings = new Map<string, Crossing[]>()
let currentBoxes: ReturnType<typeof boxes>
export function nearbyTracks(p: Point, radius: number) {
  const extents = boxes()
  if (!extents) return []
  if (currentBoxes !== extents) {
    crossings.clear()
    currentBoxes = extents
  }
  const cacheKey = p.join(',') + '-' + radius
  if (crossings.has(cacheKey)) return crossings.get(cacheKey)!
  const dx = radius / 88,
    dy = radius / 110
  const out: Crossing[] = []
  for (const key in extents) {
    const [west, south, east, north] = extents[key]
    if (
      west > (p[0] + dx) * 100 ||
      east < (p[0] - dx) * 100 ||
      south > (p[1] + dy) * 100 ||
      north < (p[1] - dy) * 100
    )
      continue
    const [a, b] = key.split('-')
    if (!stations[a] || !stations[b]) continue
    const line = leg(a, b)
    if (!line.match) continue
    const { at, distance } = nearestOn(line, p)
    if (distance > radius) continue
    out.push({ key, at, distance, place: along(line, at), length: line.total })
  }
  if (crossings.size >= 10) crossings.delete(crossings.keys().next().value!)
  crossings.set(cacheKey, out)
  return out
}
export function passages(
  p: Point,
  radius: number,
  ts: number,
  fixes: Fixes,
  early = 35,
  late = 80,
  station?: string,
): Visit[] {
  const seen = new Map<string, Visit>(),
    idx = proximityIndex()
  for (const { key, at, place, distance, length } of nearbyTracks(p, radius)) {
    const refs = idx[key] || []
    for (let k = 0; k < refs.length; k += 2) {
      const t = trains[refs[k]],
        i = refs[k + 1],
        a = t.stops[i][0],
        b = t.stops[i + 1][0]
      if (station && (a === station || b === station || t.stops.some((s) => s[0] === station)))
        continue
      const x = a < b ? at : length - at
      const end = x < 0.04 ? i : x > length - 0.04 ? i + 1 : -1
      const all =
        end >= 0
          ? occurrences(t, end, ts, early, late, fixes)
          : occurrences(t, i, ts, early, late, fixes, { at: x, distance, p: place })
      for (const v of all) {
        if (end >= 0) {
          v.distance = distance
          v.point = place
        }
        const prev = seen.get(v.id)
        if (
          !prev ||
          (prev.distance ?? Infinity) > distance + 0.001 ||
          (Math.abs((prev.distance || 0) - distance) < 0.001 &&
            Math.abs(v.at - ts) < Math.abs(prev.at - ts))
        )
          seen.set(v.id, v)
      }
    }
  }
  return [...seen.values()].sort((a, b) => a.at - b.at)
}
export function spottingScore(v: Visit, ts: number) {
  return Math.max(0, (ts - v.until) / MIN, (v.at - ts) / MIN) + (v.distance || 0) * 3
}
export const pickOfTheDay = [
  '20608',
  '20607',
  '22439',
  '22440',
  '22691',
  '22692',
  '12951',
  '12952',
  '12049',
  '12050',
  '12627',
  '12628',
  '27421',
  '27422',
  '11015',
  '11016',
  '12301',
  '12302',
  '12259',
  '12260',
  '12841',
  '12842',
  '22119',
  '22120',
  '12007',
  '12008',
  '20901',
  '20902',
  '22435',
  '22436',
  '12423',
  '12424',
]
export function highlights(runs: Run[]) {
  const chosen: Run[] = [],
    categories = new Set<string>(),
    nums = new Set<string>()
  const ranked = runs
    .filter((r) => r.train.group !== 5)
    .map((r) => {
      const i = pickOfTheDay.indexOf(r.train.num)
      const rank =
        (i >= 0 ? i : 100 + ((Number.parseInt(r.train.num) * 73) % 997)) + (r.halt ? 1000 : 0)
      return { r, rank }
    })
    .sort((a, b) => a.rank - b.rank)
  for (const { r } of ranked) {
    if (categories.has(r.train.cat)) continue
    chosen.push(r)
    categories.add(r.train.cat)
    nums.add(r.train.num)
    if (chosen.length === 9) return chosen
  }
  for (const r of runs) {
    if (nums.has(r.train.num)) continue
    chosen.push(r)
    nums.add(r.train.num)
    if (chosen.length === 9) break
  }
  return chosen
}
export const resolveTrain = (num: string) => numbered.get(num)
