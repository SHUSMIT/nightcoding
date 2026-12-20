type XY = { x: number; y: number }
export type Placement<T extends XY> = XY & {
  point: T
  size: number
  // Only dense views group neighbours. Every member remains at its true
  // map coordinate so the group can be opened at exactly the right place.
  neighbours: T[]
}

type Options = {
  width: number
  height: number
  zoom: number
  mobile: boolean
  selected?: XY
}
const { min, max, sqrt } = Math

// Plan around the trains the user asked for, before allocating any label
// space. Markers are ~64% of their sprite's width, including the white rim.
export function placeMatches<T extends XY>(points: T[], options: Options): Placement<T>[] {
  const { width, height, zoom, mobile, selected } = options
  const scale = min(1, max(0, (zoom - 3) / 6))
  const small = min(1, max(0.7, 1 + (zoom - 3.1) * 0.33))
  const full = small * ((mobile ? 38 : 45) + 18 * scale)
  const tight = small * ((mobile ? 27 : 33) + 11 * scale)
  const dense = zoom < 13.9 && points.length > (mobile ? 80 : 120)
  const items: Placement<T>[] = []
  // Larger filters such as Express can have over a thousand matches at
  // once. Keep each cluster local and anchor it on one of its actual trains.
  if (dense) {
    const cell = (mobile ? 25 : 29) + 7 * scale
    const cells = new Map<number, Placement<T>[]>()
    const key = (x: number, y: number) => x * 65536 + y
    for (const p of points) {
      const x = Math.floor(p.x / cell),
        y = Math.floor(p.y / cell)
      let closest: Placement<T> | undefined,
        best = cell ** 2
      for (let i = x - 1; i <= x + 1; i++) {
        for (let j = y - 1; j <= y + 1; j++) {
          const bucket = cells.get(key(i, j))
          if (!bucket) continue
          for (const item of bucket) {
            const d = (item.x - p.x) ** 2 + (item.y - p.y) ** 2
            if (d < best) {
              best = d
              closest = item
            }
          }
        }
      }
      if (closest) {
        closest.neighbours.push(p)
        continue
      }
      const item: Placement<T> = { x: p.x, y: p.y, point: p, size: tight, neighbours: [] }
      const k = key(x, y)
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k)!.push(item)
      items.push(item)
    }
  } else {
    for (const p of points) {
      items.push({ x: p.x, y: p.y, point: p, size: full, neighbours: [] })
    }
    // A suburban filter late in the evening may be small nationally but
    // still have dozens of trains within a single marker of the same city.
    if (items.length > 15 && zoom < 13.9) {
      const limit = (tight * 0.52) ** 2
      for (let i = 0; i < items.length; i++) {
        const a = items[i]
        const near = items.filter(
          (b) => a !== b && !b.neighbours.length && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < limit,
        )
        if (near.length < 14) continue
        a.neighbours = near.map((b) => b.point)
        for (const b of near) {
          const pos = items.indexOf(b)
          items.splice(pos, 1)
          if (pos < i) i--
        }
      }
    }
  }
  // Use the full train silhouette in clear space, smaller near junctions.
  // A short set of local pair constraints keeps panning deterministic and
  // avoids moving a train back and forth when the pointer passes over it.
  const pairs: [number, number][] = []
  if (!dense)
    for (let i = 0; i < items.length; i++) {
      const a = items[i]
      for (let j = 0; j < i; j++) {
        const b = items[j]
        const dx = a.x - b.x,
          dy = a.y - b.y
        if (Math.abs(dx) > full * 2 || Math.abs(dy) > full * 2) continue
        const d = sqrt(dx * dx + dy * dy)
        if (d < full) {
          const size = tight + (full - tight) * max(0, (2 * d) / full - 1)
          a.size = min(a.size, size)
          b.size = min(b.size, size)
        }
        pairs.push([i, j])
      }
    }
  const iterations = dense ? 1 : 22
  for (let step = 0; step < iterations; step++) {
    let changed = false
    for (const [i, j] of pairs) {
      const a = items[i],
        b = items[j]
      const gap = (a.size + b.size) * 0.318 + 1
      const dx = a.x - b.x,
        dy = a.y - b.y
      const d2 = dx * dx + dy * dy
      if (d2 >= gap * gap - 0.001) continue
      changed = true
      const d = sqrt(d2),
        amount = (gap - d) / 2
      const x = amount * (d > 0.01 ? dx / d : Math.cos(i * 2.4))
      const y = amount * (d > 0.01 ? dy / d : Math.sin(i * 2.4))
      a.x += x
      a.y += y
      b.x -= x
      b.y -= y
    }
    for (const p of items) {
      if (step < 12 && !dense) {
        p.x += (p.point.x - p.x) * 0.16
        p.y += (p.point.y - p.y) * 0.16
      }
      if (selected) {
        const dx = p.x - selected.x,
          dy = p.y - selected.y
        const dist = sqrt(dx ** 2 + dy ** 2)
        const gap = 29 + p.size * 0.32
        if (dist < gap) {
          p.x = selected.x + gap * (dist ? dx / dist : 1)
          p.y = selected.y + gap * (dist ? dy / dist : 0)
          changed = true
        }
      }
      const r = p.size * 0.3
      p.x = max(r, min(width - r, p.x))
      p.y = max(r, min(height - r, p.y))
    }
    if (!changed && (step === 0 || step >= 12)) break
  }
  return items
}
