import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { load } from './data.mjs'
import {
  stationList,
  stationPriority,
  stations,
  stationRole,
  numbered,
  point,
  trains,
  asof,
} from '../src/core/catalog.ts'
import { active } from '../src/core/motion.ts'
import { MIN, today, clock, weekday, start } from '../src/core/time.ts'
import { stationMatches, busiestStations, stationActivity } from '../src/core/explore.ts'
import {
  answer,
  parseQuestion,
  numberQuery,
  parseRoutePair,
  regionIndex,
} from '../src/core/questions.ts'
import { firstView } from '../src/core/places.ts'
import { sights, timeAt, chapters, rideChapter } from '../src/core/sights.ts'
import { adventures, rideAt } from '../src/core/rides.ts'
import {
  photos,
  imagePath,
  trainAlbum,
  stationAlbum,
  coachAlbum,
  crossingPhotos,
} from '../src/core/photos.ts'
import { readBoard } from '../src/core/reports.ts'
import { stationEvents } from '../src/core/board.ts'

load()
const at = Date.parse('2026-12-15T19:59:55+05:30'),
  day = today(at)
const publicFile = (path) => new URL('../public/' + path, import.meta.url)
const polygons = JSON.parse(gunzipSync(readFileSync(publicFile('data/regions.bin'))))

test('major stations appear before quieter halts and can be found in their native scripts', () => {
  assert.equal(stationRole('HWH'), 'Terminal')
  assert.equal(stationRole('SBC'), 'Junction')
  assert(stationList.length === stationPriority.length && stationList.length > 8000)
  assert(stationPriority.slice(0, 50).some((v) => v.code === 'NDLS'))
  assert(stationPriority.every((v, i) => i === 0 || v.weight <= stationPriority[i - 1].weight))
  assert(stationPriority.filter((v) => stationRole(v.code) === 'Halt').length > 500)
  assert.equal(stationMatches('ಮೈಸೂರು')[0], 'MYS')
  assert.equal(stationMatches('হাওড়া')[0], 'HWH')
  assert.equal(stationMatches('ಹೊಸದಿಲ್ಲಿ').includes('MYS'), false)
})

test('rankings split suburban services from intercity calls, using the date of the stop', () => {
  const testService = {
    days: 1 << weekday(day - 1),
    cat: 'MEX',
    group: 3,
    motionClass: 'MEX',
    stops: [
      ['A', 1438, 1438],
      ['B', 1445, 1446],
      ['C', 1462, 1462],
    ],
  }
  const services = [
    testService,
    { ...testService, group: 5, cat: 'SUB' },
    { ...testService, motionClass: 'EMU' },
    { ...testService, cat: 'PEXP' },
  ]
  const result = stationActivity(day, services)
  assert.deepEqual(
    result.map((s) => s.code),
    ['B', 'C'],
  )
  assert.deepEqual(result[0], { code: 'B', mainline: 1, suburban: 2, all: 3 })
  assert.deepEqual(
    stationActivity(day - 1, services).map((s) => s.code),
    ['A'],
  )
  const main = busiestStations(day),
    local = busiestStations(day, 'suburban')
  assert.equal(main.length, 25)
  assert(main.every((v, i) => !i || main[i - 1].mainline >= v.mainline))
  assert(new Set(main.slice(0, 10).map((s) => stations[s.code][5])).size > 3)
  assert(local[0].suburban > main[0].mainline)
})

test('live map questions respect state boundaries, active filters and unavailable speeds', () => {
  const goa = parseQuestion('Show me the fastest train passing through Goa right now?')
  assert.equal(goa.mode, 'fastest')
  assert.equal(goa.area.state, 'Goa')
  const inside = regionIndex(polygons.Goa).contains
  assert(inside(point('MAO')) && !inside(point('KAWR')) && !inside(point('SBC')))
  const all = active(at, {})
  const here = answer(goa, all, polygons)
  assert(here.every((r) => inside(r.position) && r.speedKnown && r.match && !r.halt))
  assert(here.every((r, i) => !i || here[i - 1].speed >= r.speed))
  if (asof === '2026-12-14')
    assert.deepEqual(
      here.slice(0, 2).map((r) => r.train.num),
      ['70101', '20112'],
    )
  const sample = all[0]
  const fake = {
    ...sample,
    position: point('MAO'),
    match: true,
    halt: false,
    speed: 42,
    speedKnown: true,
  }
  const shuffled = [
    { ...fake, speedKnown: false, speed: 110 },
    { ...fake, position: point('KAWR') },
    { ...fake, match: false },
    fake,
    { ...fake, halt: true },
  ]
  assert.deepEqual(answer(goa, shuffled, polygons), [fake])
  assert.equal(answer(goa, all).length, 0)
  assert.equal(answer(goa, [], polygons).length, 0)
  assert.equal(parseQuestion('How many trains are near Bangalore?').area.label, 'Bengaluru')
  assert.deepEqual(parseQuestion('Vande Bharat trains in Maharashtra').categories, ['VNDB', 'VNDS'])
  assert.equal(parseQuestion('longest routes tomorrow'), undefined)
  assert.equal(parseQuestion('fastest train from Goa to Mumbai'), undefined)
  assert.equal(parseQuestion('fastest train in Neverland').area, undefined)
  assert.equal(parseQuestion('nearest trains to me').area.me, true)
  assert.equal(parseQuestion('Karnataka Express'), undefined)
  assert.equal(numberQuery('Where is train 66586?'), '66586')
  assert.equal(numberQuery('66586 tomorrow'), '66586 tomorrow')
  assert.deepEqual(parseRoutePair('HWH to KGP'), ['hwh', 'kgp'])
  assert.deepEqual(parseRoutePair('trains from Howrah to Kharagpur?'), ['howrah', 'kharagpur'])
  assert.deepEqual(parseRoutePair('fastest train from HWH to KGP'), ['hwh', 'kgp'])
  assert.deepEqual(parseRoutePair('How do I get from Howrah to Kharagpur?'), [
    'howrah',
    'kharagpur',
  ])
  assert.equal(parseRoutePair('HWH to HWH'), undefined)
})

test('a board report is tied to a dated stop, deduplicated, and sorted by the updated time', () => {
  const ts = Date.parse('2026-12-15T19:55:00+05:30')
  const stamp = '2026-12-15T19:53:23+05:30'
  const row = {
    number: '66560',
    from_stop: { stn_code: 'SBC', arr_time: 1190, platform: '0' },
    live_data: {
      actArr: '22:11, 15 Dec',
      arrived: false,
      delay_in_arrival: '01:41',
      destination_station: 'SBC',
      source_station: 'ATP',
      last_update_isodate: stamp,
      platform: '1',
      scheduled_arrival: '2026-12-15T20:30:00+05:30',
      startDate: '15 Dec 2026',
      train_no: '66560',
    },
  }
  const extra = {
    ...row,
    number: '00000',
    from_stop: { stn_code: 'SBC', arr_time: 1230 },
    live_data: { ...row.live_data, train_no: '00000', platform: '7' },
  }
  const other = { ...extra, from_stop: { stn_code: 'MYS', arr_time: 1230 } }
  const stale = {
    ...row,
    live_data: {
      ...row.live_data,
      last_update_isodate: '2026-12-12T19:45:00+05:30',
      platform: '5',
    },
  }
  const data = readBoard(
    { station: { code: 'SBC' }, trains: [stale, row, row, extra, other] },
    'SBC',
    ts,
  )
  assert.equal(data.length, 2)
  assert.equal(data[0].checked, Date.parse(stamp))
  assert.equal(data[0].platform, '1')
  assert.equal(clock(data[0].eta), '22:11')
  assert.equal((data[0].eta - data[0].arr) / MIN, 101)
  assert.throws(() => readBoard([other], 'SBC', ts))
  assert.throws(() => readBoard([extra], 'SBC', ts + 2 * 60 * MIN))
  const arr = stationEvents('SBC', ts, {}, 'arrive', data)
  assert(arr.every((e, i) => !i || e.at >= arr[i - 1].at))
  assert.equal(arr.filter((e) => e.num === '00000' && e.extra && e.platform === '7').length, 1)
  if (asof === '2026-12-14') {
    assert.equal(arr.filter((e) => e.num === '66560').length, 1)
    assert.equal(arr.find((e) => e.num === '66560')?.delay, 101)
  }
  assert(!stationEvents('SBC', ts, {}, 'depart', data).some((e) => e.num === '00000'))
})

test('the released overnight services have chronological midnight stops', () => {
  for (const t of trains) {
    assert(
      t.stops.every(([, a, b], i) => a <= b && (!i || a >= t.stops[i - 1][2])),
      t.num,
    )
  }
  if (asof === '2026-12-14') {
    assert.deepEqual(
      numbered.get('17290').stops.find((s) => s[0] === 'DMM'),
      ['DMM', 1438, 1443],
    )
    assert.deepEqual(
      numbered.get('22503').stops.find((s) => s[0] === 'VSKP'),
      ['VSKP', 2870, 2890],
    )
  }
})

test('the five curated crossings are also reachable from the corresponding regular trip', () => {
  for (const view of adventures) {
    const ride = rideAt(view, at)
    assert(ride)
    const items = sights(ride.train)
    const sight = items.find((x) => x.scene === view.slug)
    assert(sight && sight.at < sight.end, view.slug)
    assert(items.every((x, i) => !i || x.at >= items[i - 1].at))
    assert.equal(items.filter((x) => x.kind === 'station').length, ride.train.stops.length - 1)
    const r = { day: ride.day, train: ride.train, times: ride.train.times }
    assert(Math.abs(timeAt(r, ride.anchor / 1000 + view.from / 1000) - ride.ts) < 100)
    assert(crossingPhotos[view.slug].every((id) => photos[id]))
  }
})

test('gallery assets have full and thumbnail versions, credits and a distinction between service and type', () => {
  const credits = readFileSync(publicFile('photos/credits.html'), 'utf8')
  assert(Object.keys(photos).length >= 250)
  for (const [id, p] of Object.entries(photos)) {
    for (const small of [true, false])
      assert(existsSync(publicFile(imagePath(id, small).slice(1))), id)
    assert(
      p.author &&
        p.caption &&
        p.license &&
        p.url.startsWith('https://commons.wikimedia.org/wiki/File:'),
    )
    assert.notEqual(p.thumbnail, '')
    assert(credits.includes(p.url.replaceAll('&', '&amp;')), id)
  }
  assert.equal(trainAlbum(numbered.get('66586'))[0]?.subject, 'Train type')
  assert.equal(trainAlbum(numbered.get('20112'))[0]?.id, 'kanya')
  assert.equal(stationAlbum('SBC')[0]?.id, 'SBC')
  assert.equal(stationAlbum('__proto__').length, 0)
  assert.equal(coachAlbum('H1')[0].id, 'ac1')
  assert.equal(coachAlbum('A1').length, 0)
})

test('the photo archive links to current services, station boards and real crossings', () => {
  const html = readFileSync(publicFile('photos/credits.html'), 'utf8')
  assert.equal((html.match(/<article id="/g) ?? []).length, Object.keys(photos).length)
  assert(!html.includes('{{'))
  for (const id of Object.keys(photos)) {
    assert(html.includes('<article id="' + id + '"'))
  }
  const mapLinks = [...html.matchAll(/href="\/\?(station|train|ride)=([^"]+)"/g)]
  assert(mapLinks.length > 210)
  let seats = 0
  for (const [, kind, tail] of mapLinks) {
    const params = new URLSearchParams(kind + '=' + tail.replaceAll('&amp;', '&'))
    const id = params.get(kind)
    if (params.has('sight')) {
      assert.equal(kind, 'train')
      assert.equal(params.get('camera'), firstView(params.get('sight')))
      assert.equal(params.get('view'), '3d')
      const site = params.get('sight')
      assert(
        sights(numbered.get(id)).some((s) => s.view?.item.id === site),
        site,
      )
      seats++
    }
    if (kind === 'station') assert(Object.hasOwn(stations, id), id)
    if (kind === 'train') assert(numbered.has(id), id)
    if (kind === 'ride')
      assert(
        adventures.some((v) => v.slug === id),
        id,
      )
  }
  assert(seats >= 22, 'missing window links in the archive')
  assert(html.includes('/?station=MYS'))
  assert(html.includes('/?train=12627'))
  assert(html.includes('/?ride=pamban'))
})

test('ride chapters keep the actual stop order and seek just before arrivals', () => {
  for (const num of ['66586', '12627', '90007', '22503', ...adventures.map((v) => v.num)]) {
    const train = numbered.get(num)
    assert(train)
    const timed = { train, times: train.times, day }
    const points = chapters(train)
    const calls = points.filter((p) => p.kind === 'station')
    assert.deepEqual(
      calls.map((p) => p.code),
      train.stops.map((s) => s[0]),
    )
    const origin = start(day) + train.times[1] * MIN
    assert.equal(rideChapter(timed, points[0]).enter, origin)
    for (const s of points) {
      const { at, enter } = rideChapter(timed, s)
      if (s.code && s.index) assert.equal(at, start(day) + MIN * train.times[s.index * 2])
      assert(at - enter >= 0 && at - enter <= 22000 && enter >= origin)
    }
  }
})
test('all five relief grids are centred on their advertised crossings', () => {
  for (const v of adventures) {
    const field = JSON.parse(
      gunzipSync(readFileSync(publicFile('data/elevation/' + v.kind + '.bin'))),
    )
    assert.deepEqual(field.origin, [...v.point])
    assert.equal(field.height.length, field.size ** 2)
    assert.equal(field.size % 2, 1)
    assert(field.step <= 40)
    assert(field.height.every(Number.isFinite))
  }
})
test('Blender pack has complete indexed triangles, lights and metre scale geometry', () => {
  const data = readFileSync(publicFile('models/railway.bin'))
  assert(data.byteLength < 135000)
  const library = JSON.parse(gunzipSync(data))
  for (const asset of [
    'bench',
    'planter',
    'shelter',
    'chai',
    'footway',
    'lamp',
    'tank',
    'auto',
    'neem',
    'bush',
    'cedar',
    'palm',
    'lighthouse',
    'trawler',
  ]) {
    const [points, faces] = library[asset]
    assert(
      points.length >= 12 &&
        points.length % 3 === 0 &&
        faces.length >= 12 &&
        faces.length % 4 === 0,
      asset,
    )
    assert(points.every((v) => Number.isInteger(v) && Math.abs(v) <= 30000))
    for (let i = 0; i < faces.length; i += 4) {
      const tri = faces.slice(i, i + 3)
      assert.equal(new Set(tri).size, 3)
      assert(tri.every((k) => Number.isInteger(k) && k >= 0 && k < points.length / 3))
      assert(Math.abs(faces[i + 3]) <= 0xffffff)
    }
  }
  assert(library.lamp[1].some((k) => k < 0))
})

test('each Blender train family is self-contained and uses the same track and wire height', () => {
  for (const [name, keys] of [
    ['vande', ['vande', 'vandeCoach', 'panto']],
    ['electric', ['wap5', 'wap7', 'lhb']],
    ['suburban', ['local', 'memu', 'localCoach', 'panto']],
  ]) {
    const data = readFileSync(publicFile('models/' + name + '.bin'))
    assert(data.byteLength < 190000)
    const library = JSON.parse(gunzipSync(data))
    assert.deepEqual(Object.keys(library).sort(), keys.sort())
    for (const [part, [coords, faces]] of Object.entries(library)) {
      assert(coords.length && coords.length % 3 === 0)
      assert(faces.length && faces.length % 4 === 0)
      const y = coords.filter((_, i) => i % 3 === 1)
      const z = coords.filter((_, i) => i % 3 === 2)
      assert(coords.every((v) => Number.isInteger(v) && Math.abs(v) < 13000))
      if (part !== 'panto') {
        assert(Math.min(...z) < 100 && Math.min(...z) > -70, part + ' wheels must meet the rails')
        const length = Math.max(...y) - Math.min(...y)
        assert(length > 18500 && length < 24900, part + ' length')
      }
      if (part === 'panto' || part.startsWith('wap'))
        assert(Math.abs(Math.max(...z) - 5730) < 20, part + ' wire')
      for (let i = 0; i < faces.length; i += 4) {
        const tri = faces.slice(i, i + 3)
        assert.equal(new Set(tri).size, 3, part)
        assert(
          tri.every((n) => Number.isInteger(n) && n >= 0 && n < coords.length / 3),
          part,
        )
        assert(Math.abs(faces[i + 3]) <= 0xffffff)
      }
    }
  }
})
