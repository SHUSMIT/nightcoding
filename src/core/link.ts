import type { Network } from './catalog.ts'
import type { Rails } from './geometry.ts'

// Keep long-distance services in smaller groups than short suburban ones.
// This is a download choice only. Every train still uses the same snapshot.
export const linkKey = (num: string) =>
  /^\d{5}[A-Z]?$/.test(num) ? num.slice(0, /^[0128]/.test(num) ? 4 : 3) : undefined

export type LinkData = { network: Network; rails: Rails; version: string }

export function mergeLink(preview: Network, link: Network): Network {
  const ids = new Set(preview.trains.map((t) => t[0]))
  return {
    ...preview,
    stations: { ...preview.stations, ...link.stations },
    trains: [...preview.trains, ...link.trains.filter((t) => !ids.has(t[0]))],
  }
}

// Each compact rail extract numbers its own polylines from one. Rebase
// signed references while keeping both train directions usable.
export function mergeRails(earlier: Rails | undefined, next: Rails): Rails {
  if (!earlier) return next
  const offset = earlier.lines.length
  const routes = { ...earlier.routes }
  for (const [pair, path] of Object.entries(next.routes)) {
    if (routes[pair]) continue
    routes[pair] = path.map((id) => (id > 0 ? id + offset : id - offset))
  }
  return {
    lines: earlier.lines.concat(next.lines),
    flags: earlier.flags.concat(next.flags),
    routes,
    boxes: { ...earlier.boxes, ...next.boxes },
  }
}
