import records from './stories.json' with { type: 'json' }
import { name, numbered, stations, stationTrains, type Train } from './catalog.ts'
import { enabled } from './motion.ts'
import { regionNames } from './questions.ts'
import { dayLabel, duration, fmt } from './time.ts'

export type Story = {
  text: string
  source?: { publisher: string; url: string }
  train?: string
  station?: string
  ride?: string
  departures?: number[]
  midnights?: { day: number; where: string; station: string }[]
  note?: string
}

type RecordStory = (typeof records.stories)[number]
function reviewed(record: RecordStory): Story {
  return {
    text: record.text,
    source: records.sources[record.source as keyof typeof records.sources],
    train: record.train,
    station: record.station,
    ride: record.ride,
  }
}
const byStation = new Map<string, Story>()
const byNumber = new Map<string, RecordStory>()
const stretches: RecordStory[] = []
for (const story of records.stories) {
  if (story.stations) for (const code of story.stations) byStation.set(code, reviewed(story))
  else if (story.trains) for (const num of story.trains) byNumber.set(num, story)
  else if (story.via?.length) stretches.push(story)
}

// Only match a stretch if the stops still occur in order (in either direction).
// A train number can be reassigned when the timetable changes.
function traverses(t: Train, row: RecordStory) {
  if (row.local && t.group !== 5) return false
  if (!row.via?.length) return true
  const stops = t.stops.map(([code]) => code)
  const inOrder = (codes: string[]) => {
    let i = 0
    for (const code of codes) if (code === row.via?.[i]) i++
    return i === row.via?.length
  }
  return inOrder(stops) || inOrder(stops.reverse())
}

// Only these reviewed pairs use the same corridor in both directions.
// A timetable overlap is a possibility, never an observed encounter.
const reverse: Record<string, string> = { '22691': '22692', '22692': '22691' }
function crossings(t: Train, day: number): Story | undefined {
  const other = numbered.get(reverse[t.num])
  if (
    !other ||
    !enabled(t, day) ||
    t.stops.length !== other.stops.length ||
    !t.stops.every(([code], i) => other.stops.at(-i - 1)?.[0] === code)
  )
    return
  const depart = t.stops[0][2],
    finish = t.stops.at(-1)![1]
  const leave = other.stops[0][2],
    end = other.stops.at(-1)![1]
  const departures: number[] = []
  for (let i = Math.floor((depart - end) / 1440) + 1; i * 1440 + leave < finish; i++) {
    if (enabled(other, day + i)) departures.push(day + i)
  }
  if (departures.length < 2) return
  return {
    text:
      'You could pass ' +
      departures.length +
      ' different trains numbered ' +
      other.num +
      ' during this one journey.',
    train: other.num,
    departures,
    note:
      'All these departures from ' +
      other.from +
      ' run the route in reverse and overlap your trip on the timetable. Actual crossings depend on delays.',
  }
}

// Compare an actual pair of departures, using only slower services that visit
// the same stops in the same order. Sharing two endpoints alone is insufficient.
function localComparison(t: Train, day: number): Story | undefined {
  if (!t.regional?.[3] || !enabled(t, day)) return
  const first = t.stops[0],
    last = t.stops.at(-1)!
  const trip = last[1] - first[2]
  let best: { other: Train; time: number; apart: number } | undefined
  for (const other of stationTrains.get(first[0]) || []) {
    const start = other.stops[0],
      end = other.stops.at(-1)!
    if (
      other.regional?.[0] !== t.regional[0] ||
      other.regional[3] ||
      start[0] !== first[0] ||
      end[0] !== last[0] ||
      !enabled(other, day) ||
      other.stops.length < t.stops.length + 4
    )
      continue
    const time = end[1] - start[2],
      apart = Math.abs(start[2] - first[2])
    if (time - trip < 7 || apart > 90 || (best && apart >= best.apart)) continue
    let i = 0
    for (const [code] of other.stops) if (t.stops[i]?.[0] === code) i++
    if (i === t.stops.length) best = { other, time, apart }
  }
  if (!best) return
  const { other, time } = best
  return {
    text:
      'This fast local makes ' +
      (other.stops.length - t.stops.length) +
      ' fewer stops than ' +
      other.num +
      ' and takes ' +
      duration(time - trip) +
      ' less from ' +
      t.from +
      ' to ' +
      t.to +
      '.',
    note:
      fmt(first[2]) +
      ' fast local · ' +
      duration(trip) +
      '. ' +
      fmt(other.stops[0][2]) +
      ' local · ' +
      duration(time) +
      '. Both leave ' +
      t.from +
      ' on ' +
      dayLabel(day) +
      '.',
    station: last[0],
    train: other.num,
    departures: [day],
  }
}

// An overnight journey can include several different midnight locations. Use
// the origin day's timetable so a station after 24:00 gets the right date.
function overnight(t: Train, day: number): Story | undefined {
  const last = t.stops.at(-1)![1]
  if (last <= 1440 || !enabled(t, day)) return
  const midnights: NonNullable<Story['midnights']> = []
  for (let n = 1; n * 1440 < last; n++) {
    const idx = t.stops.findIndex(([, a, d]) => Math.max(a, d) >= n * 1440)
    if (idx < 1) return
    const [code, arrive, depart] = t.stops[idx]
    if (arrive < n * 1440 && depart > n * 1440)
      return {
        text:
          'The date changes while this train is stopped at ' +
          name(code) +
          '. It arrives at ' +
          fmt(arrive) +
          ' and leaves at ' +
          fmt(depart) +
          '.',
        station: code,
        note:
          'Scheduled halt of ' +
          duration(depart - arrive) +
          ' from ' +
          dayLabel(day + n - 1) +
          ' into ' +
          dayLabel(day + n) +
          '.',
      }
    const previous = t.stops[idx - 1]
    const where =
      arrive <= n * 1440
        ? 'at ' + name(code)
        : 'between ' + name(previous[0]) + ' and ' + name(code)
    midnights.push({ day: day + n, where, station: code })
  }
  if (midnights.length >= 2)
    return {
      text:
        'Where is this train at midnight? The date changes ' +
        (midnights.length === 2 ? 'twice' : midnights.length + ' times') +
        ' between ' +
        t.from +
        ' and ' +
        t.to +
        '.',
      midnights,
      note: 'Each date shows the scheduled position at 00:00 IST. Tap to open the next stop.',
    }
}

// Count only places with a scheduled call. Skip incomplete state data instead
// of inferring where a route crosses administrative borders.
const territories = new Set([
  'Delhi',
  'Chandigarh',
  'Jammu and Kashmir',
  'Puducherry',
  'Ladakh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Andaman and Nicobar',
  'Lakshadweep',
])
function regions(t: Train): Story | undefined {
  const places = new Map<string, string>()
  for (const [code] of t.stops) {
    const place = stations[code]?.[5]
    const area = place === 'Delhi NCT' ? 'Delhi' : place
    if (!area || !regionNames.includes(area)) return
    if (!places.has(area)) places.set(area, code)
  }
  if (places.size < 5) return
  const names = Array.from(places.keys())
  const ut = names.filter((p) => territories.has(p)).length
  const span =
    names.length -
    ut +
    ' states' +
    (ut ? ' and ' + ut + ' union ' + (ut === 1 ? 'territory' : 'territories') : '')
  return {
    text: 'This train makes scheduled stops in ' + span + '.',
    station: places.get(names[1]),
    note: 'In order of first stop · ' + names.join(', ') + '.',
  }
}

export function trainStory(t: Train, day: number): Story | undefined {
  if (t.external || t.group === 7 || t.stops.length < 2) return
  const own = byNumber.get(t.num)
  if (own && traverses(t, own)) return reviewed(own)
  if (reverse[t.num]) {
    const story = crossings(t, day)
    if (story) return story
  }
  const routeStory = stretches.find((row) => traverses(t, row))
  if (routeStory) return reviewed(routeStory)

  const highlight = localComparison(t, day) || overnight(t, day) || regions(t)
  if (highlight) return highlight
  const stops = t.stops
  let longest = 1
  const gap = (i: number) => stops[i][1] - stops[i - 1][2]
  for (let i = 2; i < stops.length; i++) if (gap(i) > gap(longest)) longest = i
  const [to, arrive] = stops[longest],
    [from, , depart] = stops[longest - 1]
  const halt = stops
    .slice(1, -1)
    .reduce((best, s) => (s[2] - s[1] > best[2] - best[1] ? s : best), [
      '',
      0,
      0,
    ] as (typeof stops)[number])
  const dwell = stops.slice(1, -1).reduce((sum, [, a, d]) => sum + d - a, 0)
  if (dwell >= 90 && halt[2] - halt[1] >= 10)
    return {
      text:
        'Add up the stops along the way and this train spends ' +
        duration(dwell) +
        ' standing still at stations.',
      station: halt[0],
      note:
        'The longest scheduled break is ' +
        duration(halt[2] - halt[1]) +
        ' at ' +
        name(halt[0]) +
        ', from ' +
        fmt(halt[1]) +
        ' to ' +
        fmt(halt[2]) +
        ' IST.',
    }
  if (halt[2] - halt[1] >= 20 && gap(longest) < 90)
    return {
      text:
        'The longest stop is at ' +
        name(halt[0]) +
        '. The timetable leaves ' +
        duration(halt[2] - halt[1]) +
        ' before the train sets off again.',
      station: halt[0],
      note: 'Scheduled arrival at ' + fmt(halt[1]) + ' and departure at ' + fmt(halt[2]) + ' IST.',
    }
  if (gap(longest) >= 25 && from !== to)
    return {
      text:
        (stops.length === 2 ? 'Nonstop for ' : 'The longest stretch between stops is ') +
        duration(gap(longest)) +
        ', from ' +
        name(from) +
        ' to ' +
        name(to) +
        '.',
      station: to,
      note:
        'Scheduled to leave ' +
        name(from) +
        ' at ' +
        fmt(depart) +
        ' and reach ' +
        name(to) +
        ' at ' +
        fmt(arrive) +
        ' IST.',
    }
  const total = stops.at(-1)![1] - stops[0][2]
  if (total > 0 && stops.length >= 6)
    return {
      text:
        'This train calls at ' +
        stops.length +
        ' stations in ' +
        duration(total) +
        ', including both ends of the trip.',
      station: to,
      note:
        'The longest gap between scheduled stops is ' +
        duration(gap(longest)) +
        ', from ' +
        name(from) +
        ' to ' +
        name(to) +
        '.',
    }
}

export function stationStory(code: string): Story | undefined {
  const written = byStation.get(code)
  if (written) return written
  let best: { train: Train; minutes: number; outgoing: boolean; time: number } | undefined
  for (const train of stationTrains.get(code) || []) {
    if (train.external || [6, 7].includes(train.group)) continue
    const stops = train.stops
    const first = stops[0],
      last = stops.at(-1)!
    for (const [station, arr, dep] of stops) {
      if (station !== code) continue
      const away = last[1] - dep,
        here = arr - first[2]
      if (last[0] !== code && away >= 60 && (!best?.outgoing || away > best.minutes))
        best = { train, minutes: away, outgoing: true, time: dep }
      if (first[0] !== code && here >= 60 && !best?.outgoing && here > (best?.minutes || 0))
        best = { train, minutes: here, outgoing: false, time: arr }
    }
  }
  if (!best) return
  const { train, minutes, outgoing, time } = best
  return {
    text: outgoing
      ? 'You can ride from here to ' +
        train.to +
        ' without changing trains. The trip takes ' +
        duration(minutes) +
        ' on ' +
        train.num +
        '.'
      : 'Train ' +
        train.num +
        ' reaches this station ' +
        duration(minutes) +
        ' after leaving ' +
        train.from +
        '.',
    train: train.num,
    note:
      train.name +
      ' · Scheduled ' +
      (outgoing ? 'departure from ' : 'arrival at ') +
      name(code) +
      ' at ' +
      fmt(time) +
      ' IST.',
  }
}
