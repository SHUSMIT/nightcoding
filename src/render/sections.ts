import { along, bearing, indexAt, type Route } from '../core/geometry.ts'

const chunk = 816
const cache = new WeakMap<Route, number[]>()

// A train can arrive and depart along the same tracks. Split at the
// change of direction so no carriage ever has to bend around the pin.
// Use a long enough baseline to ignore ordinary differences in platforms.
function boundaries(trip: Route) {
  const cached = cache.get(trip)
  if (cached) return cached
  const stops = [0]
  for (let i = 1; i < trip.legs.length; i++) {
    const before = trip.legs[i - 1],
      after = trip.legs[i]
    const incoming = bearing(along(before, before.total - 0.15), before.xy.at(-1)!)
    const outgoing = bearing(after.xy[0], along(after, 0.15))
    if (Math.abs(((outgoing - incoming + 540) % 360) - 180) > 120) stops.push(trip.starts[i] * 1000)
  }
  stops.push(trip.total * 1000)
  cache.set(trip, stops)
  return stops
}

export function trackSection(trip: Route, metres: number) {
  const ends = boundaries(trip)
  const i = indexAt(ends, metres)
  return { start: ends[i], end: ends[i + 1], turns: ends.length > 2 }
}

// Split the normal 816 m scenery window at a reversal. Keep different
// camera axes before and after the stop, even if the ground is the same.
export function sceneWindow(trip: Route, metres: number) {
  const section = trackSection(trip, metres)
  const middle = Math.round(metres / chunk) * chunk
  const left = Math.max(middle - chunk / 2, section.start === 0 ? -Infinity : section.start)
  const right = Math.min(
    middle + chunk / 2,
    section.end === trip.total * 1000 ? Infinity : section.end,
  )
  return { anchor: (left + right) / 2, until: right, section }
}
