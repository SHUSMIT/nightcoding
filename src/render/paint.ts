import { PbfReader } from 'pbf'
import { VectorTile, classifyRings } from '@mapbox/vector-tile'
import type { Point } from '../core/catalog'
import { clamp } from '../core/geometry'
import { seed } from './random'
import { clipRail, type Span } from './linework'
import { extent, type Sheet, type Projection } from './geography'
type Painting = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const { min, max, abs, floor, sin } = Math
export const span = 2450
export type Footprint = {
  points: Point[]
  h: number
  low: number
  x: number
  y: number
  area: number
}
const colours: Record<string, string> = {
  farmland: '#c7bc6a50',
  farm: '#b5bf6680',
  orchard: '#718f40b0',
  vineyard: '#96a04999',
  wood: '#426f3e',
  forest: '#426f3e',
  scrub: '#71994d',
  grass: '#90ac58',
  park: '#75a060',
  residential: '#d6be9e',
  industrial: '#d0bba3',
  cemetery: '#85a866',
  sand: '#f1d8a8',
  commercial: '#dfc8b3',
  retail: '#d3b9a3',
  school: '#dcbb93',
  railway: '#baac9c',
  hospital: '#d8bcab',
  quarry: '#a39077',
  bare_rock: '#a79a84',
  aerodrome: '#b7af97',
  wetland: '#638968',
  pitch: '#68975b',
  university: '#bdae8c',
}
const sizes: Record<string, number> = {
  motorway: 19,
  trunk: 15,
  primary: 11,
  secondary: 9,
  tertiary: 7,
  service: 3,
  minor: 5,
  residential: 5,
  rail: 3.7,
  transit: 3.6,
  track: 2.4,
  path: 1.4,
}
type Stroke = { line: Path2D; width: number; colour: string; edge: string }
const brown = ['#bdad68', '#b4b665', '#9aa152', '#abaf62', '#c7b06e', '#9ca954', '#b1b55f']
const green = [
  '#b1b55c',
  '#95ae4e',
  '#739d45',
  '#85a849',
  '#9eb65d',
  '#7f9d58',
  '#99b366',
  '#649348',
]

// Cultivated patches form the illustrated base underneath mapped land uses.
// Anchor the pattern to the world grid so boundaries stay put during a ride.
function fields(ctx: Painting, axis: Projection, dry: boolean) {
  const lon = axis.origin.x,
    lat = axis.origin.y
  const ux = lon * 40075016,
    uy = (1 - lat) * 40075016,
    scale = 1 / (axis.units * 40075016)
  const size = 174
  const palette = dry ? brown : green
  ctx.fillStyle = dry ? '#bcab66' : '#98aa57'
  ctx.fillRect(-span / 2, -span / 2, span, span)
  for (
    let i = floor((ux - (span * 0.55) / scale) / size);
    i < (ux + (span * 0.55) / scale) / size;
    i++
  )
    for (
      let j = floor((uy - (span * 0.55) / scale) / size);
      j < (uy + (span * 0.55) / scale) / size;
      j++
    ) {
      const rng = seed(Math.imul(i, 192837) ^ Math.imul(j, 98761))
      const x = (i * size - ux) * scale,
        y = (j * size - uy) * scale
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      ctx.rotate(0.27 + 0.03 * sin(i * 0.32 + j * 0.23))
      const lanes = 2 + floor(rng() * 3)
      let left = -24
      for (let k = 0; k < lanes; k++) {
        const right = ((k + 1) / lanes) * size + 19
        let a = -49
        while (a < size) {
          const bottom = a + 54 + rng() * 140
          ctx.fillStyle = palette[floor(rng() * palette.length)]
          ctx.fillRect(left, a, right - left, bottom - a)
          ctx.fillStyle = '#17260820'
          ctx.fillRect(left, a, right - left, 1.4)
          ctx.fillRect(left, a, 2, bottom - a)
          ctx.fillStyle = '#f2ebb426'
          ctx.fillRect(left + 2, a, 1, bottom - a)
          a = bottom
        }
        left = right
      }
      ctx.restore()
    }
}

function drawSheet(
  ctx: Painting,
  axis: Projection,
  sheet: Sheet,
  footprints: Footprint[],
  railways: Span[],
) {
  const { left, top, metre } = extent(axis, sheet),
    layers = new VectorTile(new PbfReader(sheet.tile)).layers
  const roads: Stroke[] = []
  ctx.save()
  ctx.beginPath()
  ctx.rect(left - 0.5, top + 0.5, metre + 1, -metre - 1)
  ctx.clip()
  for (const layer of [
    'landuse',
    'landcover',
    'park',
    'water',
    'waterway',
    'transportation',
    'building',
  ]) {
    const data = layers[layer]
    if (!data) continue
    for (let i = 0; i < data.length; i++) {
      const feature = data.feature(i),
        p = feature.properties,
        key = String(p.class)
      if (p.brunnel === 'tunnel' || feature.type < 2) continue
      const width = sizes[key],
        building = layer === 'building'
      let colour =
        layer === 'water' || layer === 'waterway'
          ? '#419fa9'
          : layer === 'park'
            ? '#68975377'
            : building
              ? '#b49d8c'
              : colours[key]
      if (!colour && !(layer === 'transportation' && width)) continue
      const m = metre / feature.extent
      const [a, b, c, d] = feature.bbox()
      if (
        left + a * m > span / 2 ||
        left + c * m < -span / 2 ||
        top - b * m < -span / 2 ||
        top - d * m > span / 2
      )
        continue
      const path = new Path2D(),
        rings = feature.loadGeometry()
      if (!building)
        for (const points of rings) {
          for (let k = 0; k < points.length; k++) {
            const x = left + points[k].x * m,
              y = top - points[k].y * m
            if (k) path.lineTo(x, y)
            else path.moveTo(x, y)
          }
          if (feature.type === 3) path.closePath()
        }
      if (layer === 'transportation') {
        const rail = key === 'rail' || key === 'transit'
        // Only mapped, at-grade, heavy rail. Subway, elevated and tunnel
        // segments must not be draped across a street or a river.
        if (key === 'rail' && p.subclass === 'rail' && !p.brunnel && feature.type === 2) {
          for (const line of rings) {
            let last: Point | undefined
            for (const item of line) {
              const point: Point = [left + item.x * m, top - item.y * m]
              if (last) {
                const segment = clipRail(last, point, left, top, metre)
                if (segment) railways.push(segment)
              }
              last = point
            }
          }
        }
        if (width)
          roads.push({
            line: path,
            width,
            colour: rail ? '#978e80' : key === 'path' || key === 'track' ? '#caa573' : '#8e8982',
            edge: rail ? '#b4a899' : '#dbc5a6',
          })
      } else if (layer === 'waterway') {
        ctx.lineWidth = key === 'river' ? 16 : key === 'canal' ? 6 : 2.8
        ctx.strokeStyle = colour
        ctx.stroke(path)
      } else if (feature.type === 3) {
        ctx.fillStyle = colour
        if (!building) ctx.fill(path, 'evenodd')
        if (building) {
          // A feature can contain a whole neighbourhood of polygons with
          // identical height. Size and cull each individual exterior.
          for (const [outer] of classifyRings(rings)) {
            if (outer.length < 4 || outer.length > 156) continue
            let west = Infinity,
              east = -Infinity,
              north = -Infinity,
              south = Infinity
            const points: Point[] = []
            for (let i = 0; i < outer.length - 1; i++) {
              const u = left + outer[i].x * m,
                v = top - outer[i].y * m
              west = min(west, u)
              east = max(east, u)
              south = min(south, v)
              north = max(north, v)
              points.push([u, v])
            }
            const x = (west + east) / 2,
              y = (south + north) / 2,
              area = (east - west) * (north - south)
            if (
              x < left ||
              x > left + metre ||
              y > top ||
              y < top - metre ||
              abs(x) > 936 ||
              abs(y) > 936 ||
              area < 10
            )
              continue
            // Rasterise one footprint at a time. One huge even-odd
            // path for a dense city can take a very long time to fill.
            ctx.beginPath()
            ctx.moveTo(...points[0])
            for (let j = 1; j < points.length; j++) ctx.lineTo(...points[j])
            ctx.closePath()
            ctx.fill()
            const h = clamp(Number(p.render_height || p.height || 4), 2.7, 280)
            footprints.push({
              points,
              h,
              low: clamp(Number(p.render_min_height || 0), 0, h - 1),
              x,
              y,
              area,
            })
          }
        }
      }
    }
    if (layer === 'transportation') {
      for (const border of [true, false])
        for (const r of roads) {
          ctx.strokeStyle = border ? r.edge : r.colour
          ctx.lineWidth = r.width + (border ? 1.9 : 0)
          ctx.stroke(r.line)
        }
    }
  }
  ctx.restore()
}

export type Request = { axis: Projection; sheets: Sheet[]; compact: boolean; dry: boolean }
export type Raster = { footprints: Footprint[]; railways: Span[]; image: ImageData }
export function paintBase({ axis, sheets, compact, dry }: Request): Raster {
  const n = compact ? 1024 : 1536
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(n, n)
      : document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false }) as Painting
  const perMetre = n / span
  ctx.setTransform(perMetre, 0, 0, -perMetre, n / 2, n / 2)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  fields(ctx, axis, dry)
  const footprints: Footprint[] = []
  const railways: Span[] = []
  for (const sheet of sheets) drawSheet(ctx, axis, sheet, footprints, railways)
  return { footprints, railways, image: ctx.getImageData(0, 0, n, n) }
}
