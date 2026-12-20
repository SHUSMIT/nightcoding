import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { compact } from '../src/core/transfer.ts'
import { pickOfTheDay } from '../src/core/explore.ts'
import { adventures } from '../src/core/rides.ts'
const directory = process.argv[2] || 'public/data'
const src = (name) => readFileSync(directory + '/' + name + '.bin')
const dir = directory + '/map'
mkdirSync(dir, { recursive: true })
const pack = (v) => gzipSync(JSON.stringify(v), { level: 9, mtime: 0 })
const raw = src('services'),
  tracks = src('alignments')
const data = JSON.parse(gunzipSync(raw))
const digest = createHash('sha256')
  .update(raw)
  .update(tracks)
  .update('v1')
  .digest('hex')
  .slice(0, 12)
const take = new Set([...pickOfTheDay, ...adventures.map((v) => v.num)])
const first = data.trains.filter(
  ([num, , cat]) =>
    take.has(num) || ['RAJ', 'SHT', 'TEJ', 'VNDB', 'JSH', 'DRNT', 'PEXP'].includes(cat),
)
const needed = new Set([
  ...first.flatMap((t) => t[4].map((stop) => stop[0])),
  'NDLS',
  'AGC',
  'SCI',
  'CSMT',
  'HWH',
  'MYS',
  'BHNG',
  'CRLM',
  'TBM',
  'BVI',
])
const preview = {
  ...data,
  trains: first,
  stations: Object.fromEntries(Object.entries(data.stations).filter(([k]) => needed.has(k))),
}
const peek = pack(preview)
writeFileSync(dir + '/start.bin', peek)
const full = pack(compact(data))
// Split the two large transfers into independently retryable CDN requests.
// A hash in the URL keeps matching chunks together across a new deployment.
function split(bytes, id, length) {
  const parts = []
  for (let i = 0; i < bytes.length; i += length) {
    const part = bytes.subarray(i, i + length)
    writeFileSync(dir + '/' + id + parts.length + '.bin', part)
    parts.push(part.length)
  }
  return parts
}
const snapshot = JSON.parse(readFileSync(directory + '/snapshot.json'))
snapshot.version = digest
snapshot.coverage = first.length
snapshot.timetable = split(full, 't', 160 * 1024)
snapshot.tracks = split(tracks, 'r', 200 * 1024)
writeFileSync(directory + '/snapshot.json', JSON.stringify(snapshot))
console.log(
  'First map',
  first.length,
  'services in',
  peek.length,
  'bytes. Full timetable',
  full.length,
  'bytes.',
)
