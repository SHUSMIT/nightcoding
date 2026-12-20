import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { load, read } from './data.mjs'
import { numbered } from '../src/core/catalog.ts'
import { route, km, positionAt, trackFlags } from '../src/core/geometry.ts'
import { alongside, rightOfTrack } from '../src/core/alongside.ts'
import {
  landmarks,
  halls,
  sites,
  exampleTrains,
  viewingLead,
  firstView,
} from '../src/core/places.ts'
import { chapters, rideChapter, trackside } from '../src/core/sights.ts'
import { adventures } from '../src/core/rides.ts'
import { MIN, today } from '../src/core/time.ts'
import { tracksidePhotos, placeAlbum, photos } from '../src/core/photos.ts'
import waters from '../src/core/waters.json' with { type: 'json' }
import local from '../src/render/imagery.json' with { type: 'json' }

load()
const asset = (name) => new URL('../public/' + name, import.meta.url)
const katra = numbered.get('22440')
const trip = route(katra),
  points = chapters(katra)
const day = today(Date.parse('2026-12-16T14:55:00+05:30'))

test('geographic sides reverse on the return working and the actual landmark is in range', () => {
  const there = alongside(trip).views
  const back = alongside(route(numbered.get('22439'))).views
  const clock = there.find((v) => v.item.id === 'ghanta-ghar')
  assert(clock && !clock.right)
  assert(Math.abs(clock.distance - 193) < 5)
  for (const site of there) {
    assert.equal(site.right, rightOfTrack(trip, site.at, site.item.point))
    const reverse = back.find((v) => v.item.id === site.item.id)
    assert(reverse && reverse.right !== site.right)
    const d = km(positionAt(trip, site.at), site.item.point) * 1000
    assert(Math.abs(site.distance - d) < 3)
    assert(site.distance < site.item.range)
    assert.equal(trackFlags(trip, site.at) & 2, 0)
    assert.equal(trackside(katra, site.at)?.view?.item, site.item)
    const chapter = points.find((s) => s.view === site)
    const { enter, at } = rideChapter({ train: katra, times: katra.times, day }, chapter)
    assert(enter < at && at - enter <= 22000)
  }
})

test('tunnels hide nearby sights, and crossings require mapped rail bridges', () => {
  const fort = landmarks.find((p) => p.id === 'bahu')
  assert(km(positionAt(trip, 75.644), fort.point) < 0.2)
  assert(trackFlags(trip, 75.644) & 2)
  assert.equal(trackside(katra, 75.644).kind, 'tunnel')
  assert(!points.some((s) => s.view?.item.id === 'bahu'))
  const over = points.filter((s) => s.water)
  assert(over.some((s) => s.water === 'Sutlej'))
  assert(over.some((s) => s.water === 'Tawi'))
  for (const p of over) {
    assert.equal(p.kind, 'bridge')
    assert(p.end > p.at)
    assert(trackFlags(trip, (p.at + p.end) / 2) & 1)
    assert(Object.hasOwn(waters, p.water))
  }
})

test('nearby stations are passes and never become extra timetable calls', () => {
  const calls = points.filter((s) => s.kind === 'station')
  const pass = points.filter((s) => s.kind === 'pass')
  assert.deepEqual(
    calls.map((s) => s.code),
    katra.stops.map((s) => s[0]),
  )
  assert(pass.length > 60)
  for (const p of pass) {
    assert.equal(p.index, undefined)
    assert(calls.every((s) => Math.abs(s.at - p.at) > 0.38))
    assert(!(trackFlags(trip, p.at) & 2))
    const when = rideChapter({ train: katra, times: katra.times, day }, p)
    assert(Number.isFinite(when.at) && when.enter <= when.at && when.at - when.enter < MIN)
  }
  const first = pass.find((p) => p.code === 'CRWL')
  assert.equal(trackside(katra, first.at, points)?.kind, 'pass')
  assert.equal(trackside(katra, 0, points).code, 'SVDK')
  const missing = { ...trip, legs: trip.legs.map((l) => ({ ...l, match: false })) }
  const sketch = alongside(missing)
  assert.equal(sketch.stations.length, katra.stops.length)
  assert.equal(sketch.waters.length, 0)
  assert.equal(sketch.views.length, 0)
})

test('sample links use the correct train and side for the current timetable', () => {
  assert(Object.keys(exampleTrains).length >= 23)
  for (const [id, number] of Object.entries(exampleTrains)) {
    const train = numbered.get(number)
    const view = alongside(route(train)).views.find((p) => p.item.id === id)
    assert(view, number + ' ' + id)
    assert.equal(trackside(train, Math.max(0, view.at - viewingLead(id)))?.view?.item.id, id)
    const image = tracksidePhotos[id]
    if (!image) continue
    assert(photos[image]?.license)
    assert.equal(placeAlbum(id)[0]?.id, image)
  }
})

test('Delhi’s northern rampart leaves the rail corridor clear', () => {
  const fort = landmarks.find((s) => s.id === 'fort')
  const { walls, wallWays } = JSON.parse(readFileSync(asset('data/grounds.json'))).fort[0]
  assert(walls.length >= 18 && wallWays.length >= 3)
  assert.equal(firstView('fort'), 'aerial')
  assert.equal(firstView('ghanta-ghar'), 'window')
  const train = route(numbered.get(exampleTrains.fort))
  const where = alongside(train).views.find((s) => s.item === fort)
  const heading = (fort.heading * Math.PI) / 180
  const [mesh] = JSON.parse(gunzipSync(readFileSync(asset('models/sights/fort.bin'))))
  // Check the exported wall and tower positions, including the widest
  // parts at foundation level, against the actual westbound running line.
  const relevant = []
  for (let i = 0; i < mesh.length; i += 3) {
    if (mesh[i + 1] > 460000) relevant.push([mesh[i] / 1000, mesh[i + 1] / 1000])
  }
  assert(relevant.length > 10)
  let closest = Infinity
  for (let metres = -350; metres <= 350; metres += 2) {
    const [lng, lat] = positionAt(train, where.at + metres / 1000)
    const east = (lng - fort.point[0]) * 111195 * Math.cos((fort.point[1] * Math.PI) / 180)
    const north = (lat - fort.point[1]) * 111195
    const u = east * Math.cos(heading) + north * Math.sin(heading)
    const v = north * Math.cos(heading) - east * Math.sin(heading)
    for (const [x, y] of relevant) closest = Math.min(closest, (u - x) ** 2 + (v - y) ** 2)
  }
  assert(Math.sqrt(closest) > 4, 'clearance in metres ' + Math.sqrt(closest))
})

test('platform geometry is a compact, documented geographic database', () => {
  const atlas = read('platforms')
  let stationCount = 0,
    bridges = 0
  assert(Object.keys(atlas).length > 3000)
  for (const [code, [lon, lat, shapes]] of Object.entries(atlas)) {
    assert(lon >= 67 && lon <= 99 && lat >= 6 && lat <= 38, code)
    if (shapes.some(([shape]) => shape === 'platform' || shape === 'line')) stationCount++
    for (const [role, ...xy] of shapes) {
      assert(['platform', 'line', 'canopy', 'hall', 'footway'].includes(role), role)
      if (role === 'footway') bridges++
      assert(xy.length % 2 === 0 && xy.length >= (role === 'footway' ? 4 : 6))
      assert(
        xy.every((v) => Number.isInteger(v) && Math.abs(v) <= 30000),
        code,
      )
    }
  }
  assert(stationCount >= 3000)
  assert(bridges > 1100)
  const db = JSON.parse(readFileSync(asset('data/wayside.json')))
  assert.deepEqual(db.rivers, waters)
  assert.deepEqual(
    db.places.map((p) => p.point),
    sites.map((p) => p.point),
  )
  assert(db.license.includes('odbl'))
  assert(readFileSync(asset('data/wayside.txt'), 'utf-8').includes('OpenStreetMap'))
})

test('Blender landmark geometry has real local scale and complete indexed faces', () => {
  assert(halls.length >= 10 && landmarks.length >= 24)
  assert.equal(new Set(sites.map((s) => s.id)).size, sites.length)
  const pack = readFileSync(asset('models/railway.bin'))
  const models = JSON.parse(gunzipSync(pack))
  for (const name of ['luggage', 'backpack', 'reader', 'kurta']) {
    const z = models[name][0].filter((_, i) => i % 3 === 2)
    assert(Math.max(...z) > 1600 && Math.max(...z) < 1900)
  }
  for (const place of sites) {
    const file = readFileSync(asset('models/sights/' + place.id + '.bin'))
    assert(file.length < 250000, place.id)
    const [points, cells] = JSON.parse(gunzipSync(file))
    assert(
      points.length >= 12 &&
        points.length % 3 === 0 &&
        cells.length >= 12 &&
        cells.length % 4 === 0,
    )
    assert(points.every((p) => Number.isInteger(p) && Math.abs(p) < 1100000))
    for (let i = 0; i < cells.length; i += 4) {
      const [a, b, c, k] = cells.slice(i, i + 4)
      assert(a !== b && b !== c && a !== c)
      assert(Math.min(a, b, c) >= 0 && Math.max(a, b, c) < points.length / 3)
      assert(Math.abs(k) <= 0xffffff)
    }
  }
})

test('local 2025 optical imagery covers featured sites and each kilometre of the pilot routes', () => {
  const directory = asset('earth/25q4/')
  const ids = new Set(local)
  assert.equal(local.length, ids.size)
  assert.equal(readdirSync(directory).filter((f) => f.endsWith('.webp')).length, ids.size)
  const n = 4096
  const tile = ([lon, lat]) =>
    Math.floor(((lon + 180) * n) / 360) * n +
    Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * n) / 2)
  for (const id of ids) {
    const b = readFileSync(new URL(Math.floor(id / n) + '-' + (id % n) + '.webp', directory))
    assert.equal(b.toString('ascii', 0, 4), 'RIFF')
    assert.equal(b.toString('ascii', 8, 12), 'WEBP')
    assert(b.length > 2000 && b.length < 500000)
  }
  for (const site of [...adventures, ...sites]) assert(ids.has(tile(site.point)), site.title)
  for (const num of ['22440', '26401', '66586', '90007']) {
    const it = route(numbered.get(num))
    for (let d = 0; d < it.total; d++) assert(ids.has(tile(positionAt(it, d))), num + ' at ' + d)
  }
})
