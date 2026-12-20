import type { Point } from './catalog.ts'

// Bounds of the published India outline, including the islands.
// MapLibre uses a 512 px world at zoom zero and Mercator vertical distances.
const west = 68.1775,
  east = 97.4129,
  south = 6.7528,
  north = 37.0881
const radians = Math.PI / 180
const latitude = (value: number) => Math.asinh(Math.tan(value * radians)) / radians
const top = latitude(north),
  bottom = latitude(south)
export function phoneOverview(width: number, height: number) {
  const gutter = Math.max(8, width * 0.024)
  const scale = Math.min((width - 2 * gutter) / (east - west), (height - 10) / (top - bottom))
  return {
    center: [
      (west + east) / 2,
      Math.atan(Math.sinh(((top + bottom) * radians) / 2)) / radians,
    ] as Point,
    zoom: Math.log2((Math.max(4, scale) * 360) / 512),
  }
}

export type Snap = 'mini' | 'half' | 'full'

// The sheet and the camera need the same visible map height on small screens.
export function sheetInset(
  height: number,
  snap: Snap,
  panel: {
    fullscreen?: boolean
    three?: boolean
    train?: boolean
    station?: boolean
    mystery?: boolean
    passport?: boolean
  } = {},
) {
  if (panel.fullscreen) return 0
  if (panel.three) return Math.min(187, height * 0.28)
  if (snap === 'mini') return panel.train ? 110 : 94
  if (snap === 'full') return Math.max(240, height - 80)
  if (panel.mystery || panel.passport) return Math.min(414, Math.round(height * 0.49))
  if (panel.train) return Math.min(346, Math.round(height * 0.46))
  if (panel.station) return Math.min(354, height * 0.48)
  return Math.min(298, Math.round(height * (height < 700 ? 0.34 : 0.36)))
}
