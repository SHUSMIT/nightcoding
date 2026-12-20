import { numbered, type Point } from './catalog.ts'
import { indexAt, nearestOn, route } from './geometry.ts'
import { closestDay, passingMinute } from './motion.ts'
import { start, MIN } from './time.ts'

// Captured from the district on screen. Neighbouring prefetched windows
// never publish coverage until the train reaches them.
export type Scenery = {
  elevation: boolean
  streets: boolean
  buildings: number
  illustratedBuildings: number
  tracks: boolean
  platforms?: number
  illustratedPlatforms?: number
  footbridges?: number
  landmarks?: string[]
  satellite?: 2016 | 2025
}

// The points mark the central spans. Distances either side are in metres.
// Each scenic ride uses the same railway curve and service clock as the map.
export const adventures = [
  {
    slug: 'chenab',
    num: '26401',
    title: 'Above the Chenab',
    place: 'Jammu & Kashmir',
    caption: 'The arch bridge over the Chenab',
    kind: 'alpine',
    point: [74.882722, 33.150945],
    from: -410,
    to: 445,
    pace: 1,
  },
  {
    slug: 'pamban',
    num: '22661',
    title: 'Over the sea',
    place: 'Pamban, Tamil Nadu',
    caption: 'The sea crossing to Rameswaram',
    kind: 'ocean',
    point: [79.205271, 9.28341],
    from: -330,
    to: 305,
    pace: 1,
  },
  {
    slug: 'mandovi',
    num: '22119',
    title: 'The Konkan coast',
    place: 'Karmali, Goa',
    caption: 'Across the Mandovi backwaters',
    kind: 'palm',
    point: [73.922597, 15.522498],
    from: -320,
    to: 360,
    pace: 1,
  },
  {
    slug: 'vasai',
    num: '90007',
    title: 'Mumbai in motion',
    place: 'Vasai Creek, Mumbai',
    caption: 'A Western line local over Vasai Creek',
    kind: 'city',
    point: [72.851987, 19.32466],
    from: -445,
    to: 520,
    pace: 1,
  },
  {
    slug: 'kaveri',
    num: '20608',
    title: 'Beyond Mysuru',
    place: 'Karnataka',
    caption: 'Through the Kaveri valley',
    kind: 'valley',
    point: [76.674099, 12.421815],
    from: -224,
    to: 197,
    pace: 1,
  },
] as const
export type Adventure = (typeof adventures)[number]
export type SceneName = Adventure['kind']
export function rideAt(view: Adventure, now: number) {
  const train = numbered.get(view.num)
  if (!train) return
  const { legs, starts } = route(train)
  const best = legs
    .map((part, index) => ({ ...nearestOn(part, [...view.point] as Point), index }))
    .sort((a, b) => a.distance - b.distance)[0]
  if (!best || best.distance > 0.15) return
  const day = closestDay(train, now)
  const anchor = (starts[best.index] + best.at) * 1000
  const timeAt = (metres: number) => {
    const d = (anchor + metres) / 1000,
      i = indexAt(starts, d)
    return start(day) + MIN * passingMinute(train, i, d - starts[i], train.times)
  }
  return { train, day, anchor, ts: timeAt(view.from), end: timeAt(view.to), view }
}
export type Ride = NonNullable<ReturnType<typeof rideAt>>
