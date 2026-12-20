import { readBundle, type Point } from '../core/catalog'
import type { LocalTrack } from './track'
import { clamp } from '../core/geometry'
import type { Vec } from './solid'

type Role = 'platform' | 'line' | 'canopy' | 'hall' | 'footway'
type Layout = [lon: number, lat: number, shapes: [Role, ...number[]][]]
export type PlatformAtlas = Record<string, Layout>
let loading: Promise<PlatformAtlas | undefined> | undefined
export function loadPlatforms() {
  // Requested once, only on entering an ordinary 3D ride. Do not block
  // playback for the optional atlas on slow or offline connections.
  loading ??= readBundle<PlatformAtlas>('platforms', '1').catch(() => {
    loading = undefined
    return undefined
  })
  return Promise.race([
    loading,
    new Promise<undefined>((resolve) => window.setTimeout(resolve, 2800)),
  ])
}

export type LayoutShape = { role: Role; points: Point[] }
export type SitePlan = {
  code: string
  here: number
  passing: boolean
  shapes: LayoutShape[]
  center: Vec
  right: Point
  forward: Point
  width: number
  length: number
}
export function stationPlans(axis: LocalTrack, data?: PlatformAtlas): SitePlan[] {
  return axis.stations
    .filter((p) => Math.abs(p.at - axis.anchor) < 1260)
    .map(({ at: here, code, passing }) => {
      const center = axis.point(here)
      const direction = axis.tangent(here, 75)
      const right: Point = [direction[1], -direction[0]]
      const forward: Point = [direction[0], direction[1]]
      const shapes: LayoutShape[] = []
      let width = 20,
        length = 205
      const raw = data?.[code]
      if (raw) {
        const [lng, lat, parts] = raw
        for (const [role, ...coords] of parts) {
          const points: Point[] = []
          for (let i = 0; i < coords.length; i += 2) {
            const [x, y] = axis.project([lng + coords[i] / 1e6, lat + coords[i + 1] / 1e6])
            points.push([x, y])
          }
          const dx = points[0][0] - center[0],
            dy = points[0][1] - center[1]
          if (Math.hypot(dx, dy) > 890) continue
          shapes.push({ role, points })
          if (role === 'platform' || role === 'line') {
            for (const [x, y] of points) {
              width = Math.max(
                width,
                Math.abs((x - center[0]) * right[0] + (y - center[1]) * right[1]) + 6,
              )
              length = Math.max(
                length,
                Math.abs((x - center[0]) * forward[0] + (y - center[1]) * forward[1]) + 9,
              )
            }
          }
        }
      }
      return {
        code,
        here,
        center,
        shapes,
        right,
        forward,
        passing,
        width: Math.min(184, width),
        length: Math.min(586, length),
      }
    })
}

// Keep the detailed platform polygons level with the train. Elevation tiles
// alone also pick up roofs, overpasses and trees. Blend back to natural
// terrain outside the yard and leave cuttings at small halts intact.
export function stationGround(plans: SitePlan[], base: (x: number, y: number) => number) {
  const detailed = plans.filter((p) => p.width > 20)
  if (!detailed.length) return base
  return (x: number, y: number) => {
    const ground = base(x, y)
    for (const p of detailed) {
      const dx = x - p.center[0],
        dy = y - p.center[1]
      const u = Math.abs(dx * p.right[0] + dy * p.right[1]) - p.width
      if (u > 55) continue
      const v = Math.abs(dx * p.forward[0] + dy * p.forward[1]) - p.length
      if (v > 55) continue
      const f = clamp(Math.max(u, v) / 55)
      const flat = p.center[2] - 0.62
      return flat + (ground - flat) * f * f * (3 - 2 * f)
    }
    return ground
  }
}
