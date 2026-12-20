// The Survey of India outline is separate from the software. Keep setup explicit,
// reproducible and outside npm's install lifecycle. See docs/map-data.md.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { geoJSONToTile } from '@maplibre/geojson-vt'
import { decodeShape } from '../src/core/outline.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const hashes = {
  'boundaries.bin': 'de01d008034c9ba90d97aabcb603dac5833cd602ddbbdd5c8ffff79c4006ef5f',
  'neighbours.bin': 'ba4b1c9caefeb6696bf017aa7ca407aed5166f92c6d6f7f7ef8bcff26c3537b2',
}
const layers = { land: 12, india: 5.5, states: 6.5, borders: 9 }
const required = [
  ...Object.keys(hashes).map((file) => 'public/data/' + file),
  ...Object.keys(layers).map((name) => 'public/data/' + name + '.geojson'),
  'public/data/neighbours.json',
  'src/overview.json',
]

export function verifyPack(file, bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== hashes[file]) {
    throw new Error('Unexpected checksum for ' + file + '. Check the map release before updating.')
  }
  return JSON.parse(gunzipSync(bytes))
}

// The raw lines are split at many intermediate vertices. Join only shared
// endpoints with two incident lines, so state and international junctions
// stay separate. Tiny isolated fragments remain in the detailed overlay.
function joinedLines(lines) {
  const ends = new Map()
  for (const line of lines) {
    for (const pt of [line[0], line.at(-1)]) {
      const key = pt.join(',')
      if (!ends.has(key)) ends.set(key, [])
      ends.get(key).push(line)
    }
  }
  const used = new Set()
  const joined = []
  function extend(line) {
    while (true) {
      const key = line.at(-1).join(',')
      const exits = ends.get(key)
      if (exits.length !== 2) return
      const next = exits.find((other) => !used.has(other))
      if (!next) return
      used.add(next)
      const segment = next[0].join(',') === key ? next : next.toReversed()
      line.push(...segment.slice(1))
    }
  }
  for (const path of lines) {
    if (used.has(path)) continue
    used.add(path)
    const line = [...path]
    extend(line)
    extend(line.reverse())
    // Restore the input direction after walking backwards from its first point.
    line.reverse()
    const length = line.reduce(
      (n, [x, y], i) => (i ? n + Math.hypot(line[i - 1][0] - x, line[i - 1][1] - y) : 0),
      0,
    )
    if (length > 0.35) joined.push(line)
  }
  return joined
}

// A small Mercator preview for first paint and the 2D fallback. Fit the region
// around India in one tile, then express positions as hundredths of a degree
// relative to the origin used in flatMap.ts. Full-resolution packs stay intact.
function project(coords) {
  if (typeof coords[0] !== 'number') return coords.map(project)
  const [lon, lat] = coords
  const north = (Math.asinh(Math.tan((lat * Math.PI) / 180)) * 180) / Math.PI
  return [(lon - 21) / 125, (75 - north) / 125]
}

export function previewShape(shape, tolerance) {
  const lines =
    shape.type === 'MultiLineString' ? joinedLines(shape.coordinates) : shape.coordinates
  const tile = geoJSONToTile({ type: shape.type, coordinates: project(lines) }, 0, 0, 0, {
    coordinates: 'unitSquare',
    extent: 12500,
    clip: true,
    buffer: 0,
    tolerance,
  })
  return tile.features.flatMap(({ geometry }) =>
    geometry.map((line) => line.flatMap(([x, y]) => [x - 5900, 5100 - y])),
  )
}

async function readPack(file, local) {
  if (local) return readFileSync(join(local, file))
  const origin = process.env.FINDTRAINREALTIME_DATA_ORIGIN || 'https://trainradar.co.in'
  const response = await fetch(new URL('/data/' + file, origin), {
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) throw new Error(file + ' returned HTTP ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}

export async function setup(folder, args) {
  const missing = required.filter((file) => !existsSync(join(folder, file)))
  if (!missing.length) return
  if (args[0] === '--check') {
    throw new Error('Map files missing. Read docs/map-data.md and run npm run setup:map first.')
  }
  if (args.length && (args.length !== 2 || args[0] !== '--from')) {
    throw new Error('Usage: npm run setup:map [-- --from folder]')
  }
  console.log('Setting up the non-commercial map layer. See docs/map-data.md for terms.')
  const files = {}
  const packs = {}
  // Verify both inputs before writing anything. Reuse a previously downloaded
  // pack and never overwrite locally rebuilt files.
  for (const file of Object.keys(hashes)) {
    const path = 'public/data/' + file
    const local = join(folder, path)
    const bytes = existsSync(local) ? readFileSync(local) : await readPack(file, args[1])
    packs[file] = verifyPack(file, bytes)
    files[path] = bytes
  }
  const overview = {}
  for (const [name, tolerance] of Object.entries(layers)) {
    const shape = decodeShape(packs['boundaries.bin'][name === 'borders' ? 'world' : name])
    files['public/data/' + name + '.geojson'] = JSON.stringify(shape)
    overview[name] = previewShape(shape, tolerance)
  }
  files['public/data/neighbours.json'] = JSON.stringify(packs['neighbours.bin'])
  files['src/overview.json'] = JSON.stringify(overview)
  for (const path of missing) writeFileSync(join(folder, path), files[path], { flag: 'wx' })
  console.log('Map ready.')
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  setup(root, process.argv.slice(2)).catch((error) => {
    console.error(error.message, error.cause?.message || '')
    process.exitCode = 1
  })
}
