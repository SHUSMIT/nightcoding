// A ground sample may sit on a tree, a roof, or a hill above a tunnel.
// Estimate a gentle vertical profile for the illustration. These are not
// surveyed track levels. Keep the sampling grid fixed between windows.
export function railGrade(
  anchor: number,
  stops: number[],
  sample: (at: number) => number | undefined,
) {
  const step = 48,
    half = 45
  const start = anchor - step * half
  const heights = Array.from({ length: half * 2 + 1 }, (_, i) => sample(start + i * step))
  const first = heights.findIndex((h) => h !== undefined && Number.isFinite(h))
  if (first < 0) return
  const ground = new Float64Array(heights.length)
  // Join bridge and tunnel portals. Never follow the floor of a ravine.
  ground.fill(heights[first]!)
  let last = first
  for (let i = first + 1; i < heights.length; i++) {
    const next = heights[i]
    if (next === undefined || !Number.isFinite(next)) continue
    for (let j = last + 1; j <= i; j++)
      ground[j] = ground[last] + ((next - ground[last]) * (j - last)) / (i - last)
    last = i
  }
  ground.fill(ground[last], last + 1)
  const limit = (n: number) => Math.max(0, Math.min(ground.length - 1, n))
  const median = ground.map(
    (_, i) => [ground[limit(i - 1)], ground[i], ground[limit(i + 1)]].sort((a, b) => a - b)[1],
  )
  const smooth = median.map((_, i) => {
    let sum = 0
    for (let k = -5; k <= 5; k++) sum += median[limit(i + k)] * (6 - Math.abs(k))
    return sum / 36
  })
  // Limit the illustrative grade and hold platforms level. Work with
  // differences so that overlapping windows give the same local slope.
  const levels = new Float64Array(ground.length)
  for (let i = 1; i < levels.length; i++) {
    const at = start + (i - 0.5) * step
    const flat = stops.some((s) => at > s - 370 && at < s + 296)
    const slope = flat ? 0 : Math.min(0.024, Math.max(-0.024, (smooth[i] - smooth[i - 1]) / step))
    levels[i] = levels[i - 1] + slope * step
  }
  const datum = smooth[half]
  return {
    datum,
    at(distance: number) {
      const i = limit((distance - start) / step)
      const j = Math.floor(i)
      return levels[j] + (levels[limit(j + 1)] - levels[j]) * (i - j) - levels[half]
    },
  }
}
