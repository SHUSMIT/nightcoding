import type { Map as GLMap } from 'maplibre-gl'

type CountryIndex = [number, number, string][]
type Caption = { label: string; x: number; y: number }

// Use the actual rendered national polygon to decide which side of a line a
// label belongs to. Screen-space placement keeps both names upright on bends.
export function borderLabels(map: GLMap, index: CountryIndex): Caption[] {
  if (map.getZoom() < 7 || !index.length) return []
  const { clientWidth: w, clientHeight: h } = map.getCanvas()
  const left = w > 720 ? 378 : 0,
    bottom = w > 720 ? h - 55 : h - 310
  const mx = (left + w) / 2,
    my = (75 + bottom) / 2
  const clip: [number, number][] = [
    [left, 72],
    [w, bottom],
  ]
  if (!map.queryRenderedFeatures([clip[0], clip[1]], { layers: ['india-outline'] }).length)
    return []
  const inside = (x: number, y: number) =>
    map.queryRenderedFeatures([x, y], { layers: ['india-base'] }).length > 0
  const candidates: { x: number; y: number; score: number; inner: boolean }[] = []
  for (let y = 89; y < bottom - 12; y += 44) {
    for (let x = left + 60; x < w - 60; x += 68) {
      const inner = inside(x, y)
      if (inside(x - 51, y) !== inner || inside(x + 51, y) !== inner) continue
      if (
        map.queryRenderedFeatures(
          [
            [x - 53, y - 12],
            [x + 53, y + 12],
          ],
          { layers: ['india-outline', 'places'] },
        ).length
      )
        continue
      candidates.push({ x, y, inner, score: Math.hypot(x - mx, y - my) })
    }
  }
  candidates.sort((a, b) => a.score - b.score)
  const origin = candidates.find((c) => c.inner)
  if (!origin) return []
  let closest = Infinity,
    pair: typeof candidates = []
  for (const a of candidates.filter((c) => c.inner)) {
    for (const b of candidates.filter((c) => !c.inner)) {
      const d = Math.hypot(b.x - a.x, b.y - a.y)
      const cost = d + Math.hypot((b.x + a.x) / 2 - mx, (b.y + a.y) / 2 - my) * 0.76
      if (cost < closest) {
        closest = cost
        pair = [a, b]
      }
    }
  }
  if (!pair.length) return []
  const [a, b] = pair
  // Binary search for the crossing, then identify the adjacent country.
  let lo = 0,
    hi = 1
  for (let i = 0; i < 10; i++) {
    const v = (lo + hi) / 2
    if (inside(a.x + (b.x - a.x) * v, a.y + (b.y - a.y) * v)) lo = v
    else hi = v
  }
  const ll = map.unproject([a.x + (b.x - a.x) * lo, a.y + (b.y - a.y) * lo])
  let dist = 0.02,
    neighbor = ''
  for (const [lon, lat, label] of index) {
    const d = Math.hypot(lon - ll.lng, lat - ll.lat)
    if (d < dist) {
      dist = d
      neighbor = label
    }
  }
  return neighbor
    ? [
        { ...a, label: 'INDIA' },
        { ...b, label: neighbor.toUpperCase() },
      ]
    : []
}
