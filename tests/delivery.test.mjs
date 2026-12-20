import test from 'node:test'
import assert from 'node:assert/strict'
import { file, dir, read as bundle } from './data.mjs'
import { linkIndex } from '../scripts/links.mjs'
import { fileURLToPath } from 'node:url'
import { mergeLink, mergeRails, linkKey } from '../src/core/link.ts'
import { pair } from '../src/core/geometry.ts'
import { gunzipSync } from 'node:zlib'
import { expand } from '../src/core/transfer.ts'
import { adventures } from '../src/core/rides.ts'

const meta = JSON.parse(file('snapshot.json'))
const unpack = (data) => JSON.parse(gunzipSync(data))
const read = (sizes, type) =>
  Buffer.concat(
    sizes.map((length, i) => {
      const buffer = file('map/' + type + i + '.bin')
      assert.equal(length, buffer.length)
      return buffer
    }),
  )
test('the compact download round-trips all schedules and rail points without loss', () => {
  const full = unpack(file('services.bin'))
  const packed = unpack(read(meta.timetable, 't'))
  assert.deepEqual(expand(packed), full)
  assert.deepEqual(read(meta.tracks, 'r'), file('alignments.bin'))
})
test('first paint includes full routes for its sample and every featured journey', () => {
  const data = unpack(file('map/start.bin'))
  assert.equal(data.asof, meta.asof)
  assert.equal(data.trains.length, meta.coverage)
  for (const v of adventures) assert(data.trains.some((t) => t[0] === v.num))
  for (const t of data.trains) for (const [code] of t[4]) assert(data.stations[code])
})

test('every shared train uses identical times, coordinates, track order and flags', () => {
  const links = linkIndex(fileURLToPath(dir))
  const { stations, trains } = bundle('services')
  const byID = new Map(trains.map((t) => [t[0], t]))
  const all = bundle('alignments')
  for (const key of links.keys) {
    const { network: part, rails, version } = links.subset(key)
    assert.equal(version, meta.version)
    assert.equal(part.asof, meta.asof)
    for (const t of part.trains) {
      assert.equal(linkKey(t[0]), key)
      assert.deepEqual(t, byID.get(t[0]))
      byID.delete(t[0])
      for (const [code] of t[4]) assert.deepEqual(part.stations[code], stations[code])
    }
    for (const t of part.trains)
      for (let j = 1; j < t[4].length; j++) {
        const leg = pair(t[4][j - 1][0], t[4][j][0])
        assert.equal(rails.routes[leg]?.length, all.routes[leg]?.length)
      }
    for (const [edge, indices] of Object.entries(rails.routes)) {
      const full = all.routes[edge]
      for (let i = 0; i < indices.length; i++) {
        assert.equal(Math.sign(indices[i]), Math.sign(full[i]))
        const a = Math.abs(indices[i]) - 1,
          b = Math.abs(full[i]) - 1
        assert.equal(rails.lines[a], all.lines[b])
        assert.equal(rails.flags[a], all.flags[b])
      }
    }
  }
  assert.equal(byID.size, 0)
  const first = bundle('map/start')
  for (const num of ['66586', '90007A', ...adventures.map((v) => v.num)]) {
    const { network } = unpack(links.packed(linkKey(num)))
    const merged = mergeLink(first, network)
    assert.equal(merged.trains.filter((t) => t[0] === num).length, 1)
    for (const t of merged.trains) for (const [code] of t[4]) assert(merged.stations[code])
  }
  for (const id of ['../', '1234', '12.34', '12345?', '123456', 'a1234', '88123/'])
    assert.equal(linkKey(id), undefined)
})

test('switching selected services while loading keeps both rail extracts intact', () => {
  const links = linkIndex(fileURLToPath(dir))
  const a = links.subset('2244').rails
  const b = links.subset('2247').rails
  const combined = mergeRails(mergeRails(undefined, a), b)
  const unpackPath = (rails, key) =>
    rails.routes[key].map((i) => [
      Math.sign(i),
      rails.lines[Math.abs(i) - 1],
      rails.flags[Math.abs(i) - 1],
    ])
  for (const original of [a, b])
    for (const key of Object.keys(original.routes))
      assert.deepEqual(unpackPath(combined, key), unpackPath(original, key), key)
})
