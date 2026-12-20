import { railGrade } from './grade'
import { trackSection } from './sections'
import { MercatorCoordinate } from 'maplibre-gl'
import { route, positionAt, trackFlags, clamp } from '../core/geometry'
import { alongside, type Passage } from '../core/alongside'
import { stations, type Train, type Point } from '../core/catalog'
import { Solid, normal, delta, add, scaled, type Vec } from './solid'

export class LocalTrack {
  trip: ReturnType<typeof route>
  origin: MercatorCoordinate
  units: number
  anchor: number
  section: ReturnType<typeof trackSection>
  stations: Passage[]
  bufferStart: boolean
  bufferEnd: boolean
  trackStart: number
  trackEnd: number
  grade?: ReturnType<typeof railGrade>
  constructor(train: Train, at: number, height?: (x: number, y: number) => number) {
    this.trip = route(train)
    this.section = trackSection(this.trip, at)
    // Allow enough railway for a long train at a platform. Do not draw
    // the extrapolated tangent across the rest of the neighbourhood.
    this.bufferStart = this.section.start === 0 && stations[train.stops[0][0]]?.[7] === 'T'
    this.bufferEnd =
      this.section.end === this.trip.total * 1000 && stations[train.stops.at(-1)![0]]?.[7] === 'T'
    this.trackStart = this.section.start - (this.bufferStart ? 24 : this.section.turns ? 360 : 632)
    this.trackEnd = this.section.end + (this.bufferEnd ? 24 : 360)
    this.anchor = at
    this.stations = alongside(this.trip)
      .stations.filter((p) => Math.abs(p.at * 1000 - at) < 2580 && this.contains(p.at * 1000))
      .map((p) => ({ ...p, at: p.at * 1000 }))
    this.origin = MercatorCoordinate.fromLngLat(positionAt(this.trip, at / 1000))
    this.units = this.origin.meterInMercatorCoordinateUnits()
    if (height) {
      const stops = this.stations.map((p) => p.at)
      this.grade = railGrade(at, stops, (d) => {
        if (!this.contains(d) || this.flags(d) & 3) return
        const [x, y] = this.point(d)
        return height(x, y)
      })
    }
  }
  contains(at: number) {
    return at >= this.section.start && at <= this.section.end
  }
  project(p: Point): Point {
    const coords = MercatorCoordinate.fromLngLat(p)
    return [(coords.x - this.origin.x) / this.units, (this.origin.y - coords.y) / this.units]
  }
  point(at: number): Vec {
    // Extend the station approach along the last observed tangent so
    // coaches behind a departing train never pile up at kilometre zero.
    const { start, end } = this.section
    if (end > start && !this.contains(at)) {
      const boundary = clamp(at, start, end)
      const inside = at < start ? Math.min(start + 32, end) : Math.max(start, end - 32)
      const p = this.point(boundary)
      return add(p, scaled(normal(delta(p, this.point(inside))), Math.abs(at - boundary)))
    }
    const coords = MercatorCoordinate.fromLngLat(positionAt(this.trip, at * 0.001))
    return [
      (coords.x - this.origin.x) / this.units,
      (this.origin.y - coords.y) / this.units,
      this.grade?.at(at) ?? 0,
    ]
  }
  tangent(at: number, span = 5) {
    return normal(delta(this.point(at + span), this.point(at - span)))
  }
  frame(at: number) {
    const v = this.tangent(at)
    const p = this.point(at),
      side: Vec = [v[1], -v[0], 0]
    return (x: number, z: number, y = 0): Vec =>
      add(add(p, scaled(side, x)), [v[0] * y, v[1] * y, z])
  }
  flags(at: number) {
    const { start, end } = this.section
    const flags = trackFlags(this.trip, clamp(at, start + 0.001, end - 0.001) / 1000) || 0
    return this.contains(at) ? flags : flags & 12
  }
}

export function buildTrack(
  axis: LocalTrack,
  night: boolean,
  from: number,
  to: number,
  scenic = false,
) {
  const s = new Solid(night)
  const upper = to
  let lastPole: Vec | undefined
  // Path-relative sleepers and railheads, each strip follows the centreline.
  for (let d = from; d < upper; d += 4) {
    const a = axis.frame(d),
      b = axis.frame(Math.min(upper, d + 4))
    const flags = axis.flags(d)
    const bridge = !!(flags & 1)
    function ribbon(col: number, x1: number, x2: number, z1: number, z2 = z1) {
      s.face(col, a(x1, z1), a(x2, z2), b(x2, z2), b(x1, z1))
    }
    ribbon(bridge ? 0x6c7d87 : 0x796f6a, -2.26, 2.26, -0.31)
    for (const side of [-1, 1]) {
      ribbon(0x989590, side * 2.26, side * 2.72, -0.31, -0.57)
      ribbon(0x473e36, side * 0.912, side * 0.766, -0.146)
      ribbon(0xcbd6da, side * 0.897, side * 0.78, -0.007)
      ribbon(0x8c8274, side * 0.897, side * 0.897, -0.146, -0.005)
      if (bridge) {
        ribbon(0x4c6174, side * 3.01, side * 3.01, -1.95, -0.45)
        ribbon(0xc7c6bf, side * 2.33, side * 3.1, -0.37)
        for (const z of [0.15, 0.74]) s.beam(0xbfc8c7, a(side * 2.94, z), b(side * 2.94, z), 0.061)
        s.beam(0x8b9998, a(side * 2.94, -0.36), a(side * 2.94, 0.78), 0.073)
        s.beam(0x91a0b1, a(side * 3, -1.78), b(side * 3, -0.51), 0.14)
        s.beam(0x8091a0, a(side * 3, -0.51), b(side * 3, -1.78), 0.14)
        if (d % 32 === 0 && !scenic)
          s.beam(0x8e9fa2, a(side * 1.51, -8), a(side * 1.51, -1.92), 1.45)
      }
    }
    for (let k = 0; k < 6; k++) {
      const y = (k * 4) / 6
      s.face(
        k % 3 ? 0xb4a999 : 0xbcaea0,
        a(-1.45, -0.18, y),
        a(1.45, -0.18, y),
        a(1.45, -0.18, y + 0.24),
        a(-1.45, -0.18, y + 0.24),
      )
    }
    if ((flags & 4 || bridge) && d % 48 === 0) {
      s.beam(0x67717a, a(3.18, -0.46), a(3.18, 7.3), 0.17)
      s.beam(0x4f5d69, a(3.18, 6.93), a(-0.55, 6.25), 0.09)
      s.beam(0x69757d, a(3.18, 5.3), a(0.42, 6.38), 0.08)
      s.beam(0x77513c, a(2.6, 5.52), a(2.2, 5.68), 0.16)
      s.beam(0x495c68, a(0, 6.35), a(0, 5.73), 0.055)
      const next = a(0, 5.73)
      if (lastPole) {
        s.beam(0x514636, lastPole, next, 0.024)
        const mid = add(scaled(add(lastPole, next), 0.5), [0, 0, 0.12])
        s.beam(0x52666a, add(lastPole, [0, 0, 0.64]), mid, 0.02)
        s.beam(0x52666a, mid, add(next, [0, 0, 0.64]), 0.02)
      }
      lastPole = next
    } else if (!(flags & 4 || bridge)) lastPole = undefined
  }
  // End the track at a buffer stop at terminal halls. Never extend the
  // departure tangent through the building or beyond the bank of a river.
  for (const location of [
    axis.bufferStart ? axis.trackStart : undefined,
    axis.bufferEnd ? axis.trackEnd : undefined,
  ]) {
    if (location === undefined || location < from || location > to) continue
    const p = axis.frame(location)
    s.beam(0xb64430, p(-1.57, 1.03), p(1.57, 1.03), 0.35, 0.32)
    for (const hand of [-1, 1]) s.beam(0x41454c, p(hand * 0.86, -0.2), p(hand * 0.86, 1.1), 0.26)
  }
  return s.mesh()
}
