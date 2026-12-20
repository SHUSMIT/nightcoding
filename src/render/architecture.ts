import * as T from 'three'
import { sites, type Landmark } from '../core/places'
import type { Piece } from '../core/modelPacks'
import { clamp } from '../core/geometry'
import type { LocalTrack } from './track'
import { surface } from './models'
import type { Plan } from './surface'
import type { SitePlan } from './stationData'

const library = new Map<string, Promise<Piece | undefined>>()
function piece(id: string) {
  const hit = library.get(id)
  if (hit) return hit
  const task = fetch('/models/sights/' + id + '.bin?v=1', { signal: AbortSignal.timeout(3800) })
    .then(async (response) => {
      if (!response.ok || !response.body) throw Error('No model')
      const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
      const data = await new Response(stream).json()
      if (
        !Array.isArray(data) ||
        data.length !== 2 ||
        !data[0]?.length ||
        !data[1]?.length ||
        data[0].length % 3 ||
        data[1].length % 4
      )
        throw Error('Invalid model')
      return data as Piece
    })
    .catch(() => {
      library.delete(id)
      return undefined
    })
  if (library.size >= 8) library.delete(library.keys().next().value!)
  library.set(id, task)
  return task
}

type Physical = {
  site: Landmark
  distance: (x: number, y: number) => number
  x: number
  y: number
  angle: number
  mesh: Piece
}
export type Architecture = Physical[]

export async function loadArchitecture(axis: LocalTrack) {
  const nearby: Architecture = []
  await Promise.all(
    sites.map(async (site) => {
      const [x, y] = axis.project(site.point)
      if (Math.hypot(x, y) > Math.max(1290, site.range + 512)) return
      const mesh = await piece(site.id)
      if (!mesh) return
      const angle = (site.heading * Math.PI) / 180
      const ca = Math.cos(angle),
        sa = Math.sin(angle)
      function distance(a: number, b: number) {
        const dx = a - x,
          dy = b - y
        const u = dx * ca + dy * sa,
          v = dy * ca - dx * sa
        // Include the southern gardens and the pools around the lotus in
        // foundation clearance. Keep water and paths out of generic buildings.
        if (site.id === 'taj') return Math.max(Math.abs(u + 7) - 163, Math.abs(v + 168) - 224)
        if (site.id === 'lotus') return Math.hypot(u, v) - 62
        return Math.max(Math.abs(u) - site.width / 2, Math.abs(v) - site.depth / 2)
      }
      nearby.push({ site, distance, x, y, angle, mesh })
    }),
  )
  return nearby
}

type Ground = (x: number, y: number) => number
// Average the building footprint before laying foundations. A rooftop
// in a low-resolution elevation grid must not become a hill underneath it.
export function installArchitecture(
  root: T.Group,
  layout: Architecture,
  stations: SitePlan[],
  base: Ground,
  plan: Plan,
  night: boolean,
) {
  const prepared = layout.map(({ site, distance, mesh, x, y, angle }) => {
    const building = surface(mesh, night)
    building.name = site.id
    const adjacent = site.code && stations.find((p) => p.code === site.code)
    const bridge = site.id === 'howrah-bridge'
    const ground = adjacent ? adjacent.center[2] : base(x, y)
    const radius = Math.min(site.width * 0.87, site.depth * 1.1, 132)
    const heights = Array.from({ length: 8 }, (_, i) =>
      base(x + radius * Math.cos((i * Math.PI) / 4), y + radius * Math.sin((i * Math.PI) / 4)),
    ).sort((a, b) => a - b)
    const datum = bridge ? ground - 0.7 : adjacent ? ground - 0.25 : (heights[3] + heights[4]) * 0.5
    building.position.set(x, y, datum)
    building.rotation.z = angle
    building.layers.set(1)
    root.add(building)
    if (!bridge && site.width < 310)
      plan.shadow(
        x - site.height * 0.14,
        y - site.height * 0.13,
        site.width * 0.72,
        site.depth * 0.91,
        0.64,
      )
    return { distance, datum, bridge, site }
  })
  const land = (x: number, y: number) => {
    const z = base(x, y)
    for (const { distance, datum, bridge, site } of prepared) {
      if (bridge || site.width > 360) continue
      const d = distance(x, y)
      const apron = ['lotus', 'taj', 'sanchi', 'meenakshi', 'akshardham'].includes(site.id)
        ? 96
        : 20
      if (d >= apron) continue
      const f = clamp(d / apron)
      const level = datum - (site.code ? 0.37 : 0.14)
      return level + (z - level) * (f * f * (3 - 2 * f))
    }
    return z
  }
  const occupied = (x: number, y: number, pad = 2) => layout.some((p) => p.distance(x, y) < pad)
  return { land: layout.length ? land : base, occupied }
}
