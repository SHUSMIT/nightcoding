import test from 'node:test'
import assert from 'node:assert/strict'
import { placeMatches } from '../src/core/placement.ts'
import { active } from '../src/core/motion.ts'
import { groups } from '../src/core/catalog.ts'
import { phoneOverview } from '../src/core/framing.ts'
import { availableGroups, filterParams, parseFilters, toggleType } from '../src/core/filters.ts'
import { load } from './data.mjs'

test('the first tap isolates one type, multi-select adds more, clearing the last restores all', () => {
  assert.deepEqual(toggleType(availableGroups, 1), [1])
  assert.deepEqual(toggleType([1], 0), [1, 0])
  assert.deepEqual(toggleType([1, 0], 1), [0])
  assert.deepEqual(toggleType([0], 0), availableGroups)
  for (const params of [
    'type=rajdhani',
    'type=vande-bharat%2Cshatabdi&moving=1',
    'service=MEMU&speed=55',
    '',
  ]) {
    const state = parseFilters(new URLSearchParams(params))
    assert.equal(filterParams(state).toString(), params)
  }
  assert.deepEqual(
    parseFilters(new URLSearchParams('type=missing&service=constructor&speed=200')),
    {
      allowed: availableGroups,
      cat: '',
      onlyMoving: false,
      speed: 0,
    },
  )
})

const ordinate = (y) => (Math.asinh(Math.tan((y * Math.PI) / 180)) * 180) / Math.PI
test('nationwide filters preserve every run, including at major stations and at phone zoom', () => {
  load()
  for (const hour of ['05:30', '08:30', '12:00', '17:30', '19:45', '21:18', '23:58']) {
    const all = active(Date.parse('2026-12-15T' + hour + ':00+05:30'), {})
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [1440, 920],
    ]) {
      const mobile = width < 721
      const { zoom, center } = mobile
        ? phoneOverview(width, height - 70 - Math.round(Math.min(298, height * 0.34)))
        : { zoom: 4.01, center: [82.6, 22.9] }
      const scale = (512 * 2 ** zoom) / 360
      const options = { width, height, zoom, mobile }
      for (let group = 0; group < groups.length; group++) {
        const points = all
          .filter((r) => r.train.group === group)
          .map((r) => ({
            id: r.id,
            x: width / 2 + (r.position[0] - center[0]) * scale,
            y: height / 2 + (ordinate(center[1]) - ordinate(r.position[1])) * scale,
          }))
        const placements = placeMatches(points, options)
        const represented = placements.flatMap((p) => [p.point, ...p.neighbours])
        const label = hour + ' ' + width + ' ' + groups[group].name
        assert.equal(represented.length, points.length, label)
        assert.equal(new Set(represented).size, points.length, label)
        if (group < 3) assert.equal(placements.length, points.length, label)
        for (let i = 0; i < placements.length; i++) {
          const m = placements[i]
          assert.ok(Number.isFinite(m.x + m.y + m.size))
          if (group >= 3) continue
          for (let j = 0; j < i; j++)
            assert(Math.hypot(m.x - placements[j].x, m.y - placements[j].y) > 12, label)
        }
      }
    }
  }
})
test('coincident trains can be picked separately and a dense cluster separates with zoom', () => {
  const stack = Array.from({ length: 6 }, (_, id) => ({ x: 130, y: 155, id }))
  const opts = { width: 390, height: 844, zoom: 3, mobile: true }
  const result = placeMatches(stack, opts)
  assert.equal(result.length, 6)
  assert.deepEqual(result, placeMatches(stack, opts))
  for (const marker of result) {
    for (const other of result)
      if (other !== marker) assert(Math.hypot(marker.x - other.x, marker.y - other.y) > 14)
  }
  const busy = Array.from({ length: 70 }, (_, id) => ({
    x: 150 + (id % 10),
    y: 300 + Math.floor(id / 10),
    id,
  }))
  const compact = placeMatches(busy, opts)
  assert.equal(compact.length, 1)
  assert.equal(compact[0].neighbours.length, 69)
  assert.equal(
    placeMatches(
      busy.map((p) => ({ ...p, x: (p.x - 150) * 32 + 50, y: (p.y - 300) * 32 + 60 })),
      { ...opts, zoom: 10 },
    ).length,
    70,
  )
})
