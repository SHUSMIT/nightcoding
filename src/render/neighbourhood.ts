import * as T from 'three'
import { clamp } from '../core/geometry'
import { type Point } from '../core/catalog'
import { alongside } from '../core/alongside'
import { ground } from './ground'
import { type Field } from './geography'
import { railBuffer } from './linework'
import { Facades } from './facades'
import { yard } from './yard'
import { clearance, earthworks, trail, type Clearance } from './corridor'
import type { Raster } from './paint'
import { groundPlan, type Plan, type Footprint } from './surface'
import { installArchitecture, type Architecture } from './architecture'
import { stationPlans, stationGround, type PlatformAtlas, type SitePlan } from './stationData'
import { lining } from './tunnel'
import { platforms } from './platform'
import { Props, type Library } from './models'
import { normal, seed, type Vec } from './solid'
import { LocalTrack, buildTrack } from './track'
const { sin, cos, abs, floor, PI, hypot } = Math

type Land = (x: number, y: number) => number
const palette = [
  0xf4ddb8, 0xe5dbc8, 0xffeed2, 0xf7e3ce, 0xd9dfdc, 0xdcbd93, 0xc4d7db, 0xe7a674, 0x98c8bc,
]
const tops = [0xbda88e, 0x9a9186, 0xb7ad9e, 0xa55c44, 0x96806b, 0x87a6ad, 0xd9caba]
function building(s: Facades, plan: Plan, land: Land, foot: Footprint, high: boolean) {
  const { x, y, points, h, low, area } = foot,
    rng = seed(floor(area * 11 + h * 23))
  const paint = palette[floor(rng() * palette.length)],
    roof = tops[floor(rng() * tops.length)]
  const base = land(x, y),
    top = base + h
  const start = low ? base + low : base - 4.3
  const outline = points.map(([x, y]) => new T.Vector2(x, y))
  const face = (i: number): Vec => [points[i][0], points[i][1], top]
  const tris = T.ShapeUtils.triangulateShape(outline, [])
  for (const [a, b, c] of tris) s.face(roof, face(a), face(b), face(c), undefined, 1.11)
  const style = 0.1 + rng() * 0.9
  for (let i = 0; i < points.length; i++) {
    const [u, v] = points[i],
      [a, b] = points[(i + 1) % points.length]
    const length = hypot(a - u, b - v)
    if (length < 0.1) continue
    const xNormal = (v - b) / length,
      yNormal = (a - u) / length
    const light = 0.71 + 0.26 * (-xNormal * 0.7 + yNormal * 0.59)
    const pt = (amount: number, z: number, depth = 0): Vec => [
      u + (a - u) * amount + xNormal * depth,
      v + (b - v) * amount + yNormal * depth,
      z,
    ]
    if (length < 2.4) s.face(paint, pt(0, start), pt(1, start), pt(1, top), pt(0, top), light)
    else
      s.wall(paint, pt(0, start), pt(1, start), pt(1, top), pt(0, top), light, base, length, style)
    if (high && length > 2.6) s.beam(roof, pt(0, top), pt(1, top), 0.27, 0.37)
  }
  if (high && area > 63 && h < 72 && rng() < 0.56) {
    s.column(0x424748, x, y, top, 0.68, 1.47, 0.65)
    s.column(0x2c3540, x, y, top + 1.45, 0.69, 0.19, 0.36)
  }
  if (high || area > 55) {
    const radius = clamp(Math.sqrt(area) * 0.73, 4, 44)
    plan.shadow(x - h * 0.21, y - h * 0.13, radius + h * 0.31, radius)
  }
}
type Occupied = (x: number, y: number, pad?: number) => boolean
function buildingRows(
  plan: Plan,
  near: Clearance,
  s: Facades,
  land: Land,
  compact: boolean,
  occupied: Occupied,
  districts: SitePlan[],
) {
  // A covered platform can also be present in the building layer. Avoid
  // turning it into a solid block of flats that swallows the adjacent tracks.
  const roof = (x: number, y: number) =>
    districts.some((p) => {
      const dx = x - p.center[0],
        dy = y - p.center[1]
      return (
        Math.abs(dx * p.right[0] + dy * p.right[1]) < p.width + 4 &&
        Math.abs(dx * p.forward[0] + dy * p.forward[1]) < p.length + 4
      )
    })
  const choose = plan.footprints
    .map((b) => ({ b, score: hypot(b.x, b.y) - b.h * 0.94 - Math.sqrt(b.area) * 0.6 }))
    .sort((a, b) => a.score - b.score)
  let count = 0
  for (const { b, score } of choose) {
    if (count > (compact ? 551 : 935) || score > 926) break
    if (occupied(b.x, b.y, 4) || roof(b.x, b.y)) continue
    const clear = near(b.x, b.y)
    // The follow camera needs a clear view of the cab and the platforms.
    // A tall mapped station building can overlap them in a generalised tile.
    if (clear.distance < (clear.stop ? 25 : Math.min(44, 9 + b.h * 1.23))) continue
    if (
      b.points.some(([x, y]) => {
        if (occupied(x, y, 1) || roof(x, y)) return true
        const line = near(x, y)
        return line.distance < (line.stop ? 21 : Math.min(37, 7 + b.h * 1.03))
      })
    )
      continue
    building(s, plan, land, b, count < (compact ? 88 : 163) && score < 490)
    count++
  }
  return count
}

// Keep the decorative tree generator clear of the initial view of each
// landmark. Mapped buildings, platforms, hills and other real obstructions
// still come between the train and the sight. The cone spans the lead-in
// and closest approach on both directions of travel.
function viewsFromTrack(axis: LocalTrack, sites: Architecture) {
  if (!sites.length) return () => false
  const cones = alongside(axis.trip).views.flatMap(({ item, at }) => {
    const p = sites.find((s) => s.site.id === item.id)
    if (!p || Math.abs(at * 1000 - axis.anchor) > 1512) return []
    const [x, y] = axis.point(at * 1000 - 38)
    const dx = p.x - x,
      dy = p.y - y
    const distance = Math.max(1, hypot(dx, dy))
    const spread = Math.min(64, item.width * 0.33 + 5)
    return [{ x, y, dx: dx / distance, dy: dy / distance, distance, spread }]
  })
  return (x: number, y: number) =>
    cones.some((s) => {
      const u = x - s.x,
        v = y - s.y
      const along = (u * s.dx + v * s.dy) / s.distance
      return (
        along > 0 &&
        along < 1 &&
        Math.abs(u * s.dy - v * s.dx) < 60 * (1 - along) + s.spread * along
      )
    })
}

// Vary foliage by climate and mapped cover. Keep trunks off roofs, roads,
// waterways, station platforms and the railway itself.
function shadeTrees(
  axis: LocalTrack,
  props: Props,
  near: Clearance,
  plan: Plan,
  land: Land,
  compact: boolean,
  altitude: number,
  illustrated: boolean,
  occupied: Occupied,
  blocksView: (x: number, y: number) => boolean,
) {
  const pos = axis.origin.toLngLat(),
    alpine = altitude > 1430 || (pos.lat > 31.1 && pos.lng > 73 && altitude > 530)
  const rail = railBuffer(plan.railways)
  const palms = pos.lat < 18.8
  const ox = axis.origin.x * 40075016,
    oy = (1 - axis.origin.y) * 40075016,
    scale = 1 / (axis.units * 40075016)
  const extent = compact ? 692 : 865
  const cell = 17.9
  let houses = 0
  const foliage: Array<{
    x: number
    y: number
    z: number
    size: number
    tree: 'neem' | 'cedar' | 'palm'
    yaw: number
    tone: number
    rank: number
  }> = []
  const s = new Facades(props.night)
  for (let i = floor((ox - extent / scale) / cell); i * cell < ox + extent / scale; i++) {
    for (let j = floor((oy - extent / scale) / cell); j * cell < oy + extent / scale; j++) {
      const rng = seed(Math.imul(i, 574921) ^ Math.imul(j, 317141))
      const x = ((i + rng()) * cell - ox) * scale,
        y = ((j + rng()) * cell - oy) * scale
      const { distance: d, stop, flags } = near(x, y)
      if (d < (stop ? 22 : flags & 3 ? 19 : 9) || rail(x, y) || occupied(x, y, 4)) continue
      if (blocksView(x, y)) continue
      const kind = plan.kind(x, y)
      if (kind === 'rail' || kind === 'road' || kind === 'water' || kind === 'outside') continue
      const z = land(x, y)
      // Sparse mapping is common near the railway. Do not populate fields
      // or station yards with guessed buildings when a local map is present.
      if (illustrated && stop && d > 28 && rng() > 0.34 && houses < (compact ? 64 : 126)) {
        const h = 3.1 + floor(rng() * 4) * 3.25,
          l = 6 + 5 * rng(),
          width = 4 + 4 * rng()
        const points: Point[] = [
          [x - l, y - width],
          [x - l, y + width],
          [x + l, y + width],
          [x + l, y - width],
        ]
        building(s, plan, land, { x, y, h, low: 0, points, area: l * width * 4 }, d < 63)
        houses++
        continue
      }
      if (kind === 'stone') continue
      const grove = sin(i * 0.63 + j * 0.76) * cos(j * 0.24 - i * 0.17)
      if (d > 40 && rng() > (kind === 'wood' ? 0.91 : clamp(0.2 + 0.31 * grove, 0.063, 0.61)))
        continue
      if (abs(land(x + 3, y) - z) > 3) continue
      const size = 0.58 + rng() * 0.75
      const tree = alpine ? 'cedar' : palms && rng() > 0.69 ? 'palm' : 'neem'
      if (d < 24 || (d < 33 && rng() < 0.56)) continue
      const rank = hypot(x, y) * (0.66 + rng() * 0.7) + d * 2.75
      foliage.push({
        x,
        y,
        z,
        size: size * clamp((d - 14) / 42, 0.34, 1),
        tree,
        yaw: rng() * PI * 2,
        tone: 0.66 + 0.68 * rng(),
        rank,
      })
    }
  }
  for (const { x, y, z, size, yaw, tree, tone } of foliage
    .sort((a, b) => a.rank - b.rank)
    .slice(0, compact ? 560 : 990)) {
    props.add(tree, [x, y, z - 0.41], yaw, size, tone)
    plan.shadow(x - size * 2, y - size, 8 * size, 5.8 * size, 0.65)
  }
  // Low bushes and little white distance posts at the edge of the ballast.
  for (let p = axis.anchor - 1040; p < axis.anchor + 1040; p += 8) {
    if (p < axis.trackStart || p > axis.trackEnd) continue
    const seedAt = seed(Math.imul(p, 317141) ^ 46)
    if (axis.flags(p) & 3) continue
    const side = seedAt() > 0.5 ? 1 : -1,
      place = axis.frame(p)
    const [x, y] = place(side * (5.52 + seedAt() * 5), 0)
    const cover = plan.kind(x, y)
    if (rail(x, y) || near(x, y).stop || cover === 'water' || cover === 'rail' || cover === 'road')
      continue
    if (p % 200 === 0) {
      const [a, b, c] = place(4.1, -0.61)
      s.column(0xf7f1d9, a, b, c, 0.142, 0.93, 0.11, 6)
      s.column(0x282c35, a, b, c + 0.66, 0.127, 0.24, 0.116, 6)
    }
    if (seedAt() > 0.39) continue
    const z = land(x, y)
    const cluster = 1 + floor(seedAt() * 5)
    for (let j = 0; j < cluster; j++) {
      const u = x + seedAt() * 3 - 1.5,
        v = y + seedAt() * 3 - 1.5
      props.add(
        'bush',
        [u, v, z - 0.1],
        seedAt() * PI * 2,
        0.36 + seedAt() * 0.7,
        0.64 + seedAt() * 0.71,
      )
    }
    plan.shadow(x, y, 2.3, 1.3, 0.54)
  }
  return { mesh: s.mesh(), houses }
}

export function neighbourhood(
  axis: LocalTrack,
  field: Field,
  night: boolean,
  compact: boolean,
  models?: Library,
  raster?: Raster,
  atlas?: PlatformAtlas,
  architecture: Architecture = [],
) {
  if (field.height) axis = new LocalTrack(axis.trip.train, axis.anchor, field.height)
  const root = new T.Group(),
    near = clearance(axis)
  const altitude = field.height?.(0, 0) || 0
  const plan = groundPlan(axis, field, compact, raster)
  const heights = field.height
  // A city DEM also picks up roofs, flyovers and tall trees. A small
  // low-pass filter stops neighbouring yard lines undulating over them.
  const grade =
    heights && plan.footprints.length > 260
      ? (x: number, y: number) =>
          Math.max(abs(x), abs(y)) > 1500
            ? heights(x, y)
            : (4 * heights(x, y) +
                heights(x - 45, y) +
                heights(x + 45, y) +
                heights(x, y - 45) +
                heights(x, y + 45)) /
              8
      : heights
  const sites = stationPlans(axis, atlas)
  const terrain = stationGround(sites, earthworks(axis, plan, near, grade))
  const { land, occupied } = installArchitecture(root, architecture, sites, terrain, plan, night)
  const props = new Props(models, night),
    houses = new Facades(night)
  const count = buildingRows(plan, near, houses, land, compact, occupied, sites)
  const adjacent = yard(plan, near, land, night, compact)
  if (adjacent) root.add(adjacent.mesh)
  const scenery = shadeTrees(
    axis,
    props,
    near,
    plan,
    land,
    compact,
    altitude,
    !field.sheets.length,
    occupied,
    viewsFromTrack(axis, architecture),
  )
  root.add(scenery.mesh)
  if (houses.indices.length) {
    const buildings = houses.mesh()
    buildings.userData.cutaway = true
    root.add(buildings)
  }
  const from = Math.max(axis.trackStart, Math.floor((axis.anchor - 1344) / 48) * 48),
    to = Math.min(axis.trackEnd, axis.anchor + 1248)
  const trackBed = trail(axis, plan, night, from, to)
  const stops = platforms(axis, props, plan, sites, near, compact)
  root.add(trackBed, stops.group, props.build())
  const tunnel = lining(axis, from, to)
  if (tunnel) root.add(tunnel)
  const track = buildTrack(axis, night, from, to)
  track.layers.set(1)
  root.add(track)
  const nearCount = compact ? 83 : 107
  const rings = Array.from({ length: nearCount + 1 }, (_, i) => i * (716 / nearCount))
  for (let j = 0; j < 31; j++) rings.push(rings.at(-1)! + 10 * 1.117 ** j)
  const coords = [
    ...rings
      .slice(1)
      .reverse()
      .map((n) => -n),
    ...rings,
  ]
  const mesh = ground({
    coords,
    land,
    night,
    sun: normal([-0.6, 0.4, 0.77]),
    tile: plan,
    offset: [(axis.origin.x * 40075016) % 4000, -(axis.origin.y * 40075016) % 4000],
    strength: 0.7,
    tint(_x, _y, _z, nz, col) {
      col.setHex(nz < 0.76 ? 0xc5c5ba : 0xffffff)
    },
  })
  root.add(mesh)
  // Collect placements even if the small scenery pack is still in flight.
  // When it arrives, attach only the missing instances, preserving terrain.
  const decorate = !models
    ? (library: Library) => {
        props.library = library
        const details = props.build()
        root.add(details)
        return details
      }
    : undefined
  return {
    root,
    ground: mesh,
    axis,
    land,
    decorate,
    coverage: {
      elevation: !!field.height,
      streets: !!field.sheets.length,
      buildings: count,
      illustratedBuildings: scenery.houses,
      tracks: !!adjacent,
      landmarks: architecture.map((p) => p.site.title),
      platforms: stops.mapped,
      footbridges: stops.footbridges,
      illustratedPlatforms: stops.illustrated,
    },
  }
}
export type District = ReturnType<typeof neighbourhood> & {
  imagery: Promise<import('./optical').Overhead | undefined>
}
