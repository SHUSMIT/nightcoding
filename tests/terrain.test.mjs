import test from 'node:test'
import assert from 'node:assert/strict'
import { railGrade } from '../src/render/grade.ts'
import { clipRail, railBuffer } from '../src/render/linework.ts'
import { sceneWindow, trackSection } from '../src/render/sections.ts'

test('a reversing station splits the terrain window while a through station keeps one axis', () => {
  const rail = (x, y) => ({
    xy: [
      [x, 14],
      [y, 14],
    ],
    ds: [0, 1],
    total: 1,
  })
  const trip = { starts: [0, 1, 2], legs: [rail(75, 75.01), rail(75.01, 75)], total: 2 }
  const before = sceneWindow(trip, 999.9)
  const after = sceneWindow(trip, 1000)
  assert.equal(before.until, 1000)
  assert.equal(before.section.end, after.section.start)
  assert(before.anchor < 1000 && after.anchor > 1000)
  assert.deepEqual(trackSection(trip, after.anchor), after.section)
  assert.deepEqual(trackSection(trip, before.anchor), before.section)
  const straight = { ...trip, legs: [trip.legs[0], rail(75.01, 75.02)] }
  assert.deepEqual(sceneWindow(straight, 999.9), sceneWindow(straight, 1000))
  assert.equal(trackSection(straight, 1000).turns, false)
})

test('rail elevations hold stations level, avoid tunnel ground and follow a gentle climb', () => {
  const read = (at) => (Math.abs(at - 500) < 166 ? undefined : 412 + at * 0.011)
  const grade = railGrade(0, [0], read)
  assert(Math.abs(grade.datum - 412) < 0.001)
  assert.equal(grade.at(224), 0)
  assert.equal(grade.at(-325), 0)
  assert(Math.abs(grade.at(800) - grade.at(400) - 4.4) < 0.001)
  assert.equal(
    railGrade(10, [], () => undefined),
    undefined,
  )
  assert.equal(
    railGrade(10, [], () => NaN),
    undefined,
  )
})
test('successive districts agree on the slope even across a mountain or a bad height', () => {
  const sample = (d) => 832 + Math.sin(d / 110) * 67 + (d === 96 ? 400 : 0)
  const a = railGrade(0, [], sample),
    b = railGrade(816, [], sample)
  for (let i = -800; i <= 1430; i += 8) {
    const rise = a.at(i + 8) - a.at(i)
    assert(Math.abs(rise) < 0.193)
    if (i >= -640) assert(Math.abs(rise - (b.at(i + 8) - b.at(i))) < 1e-6)
  }
})

test('mapped sidings are clipped at vector tile seams and never doubled', () => {
  assert.deepEqual(clipRail([-4, 1], [12, 1], 0, 10, 10), [
    [0, 1],
    [10, 1],
  ])
  assert.deepEqual(clipRail([-4, 1], [12, 1], 10, 10, 10), [
    [10, 1],
    [12, 1],
  ])
  assert.equal(clipRail([10, 5], [10, 4], 0, 10, 10), undefined)
  assert.deepEqual(clipRail([10, 5], [10, 4], 10, 10, 10), [
    [10, 5],
    [10, 4],
  ])
  assert.equal(clipRail([-3, 1], [-1, 1], 0, 10, 10), undefined)
  assert.equal(clipRail([3, 1], [3, 1], 0, 10, 10), undefined)
  assert.deepEqual(clipRail([4, 12], [4, -4], 0, 10, 10), [
    [4, 10],
    [4, 0],
  ])
})

test('the foliage mask follows mapped sidings and leaves the surrounding land clear', () => {
  const rail = railBuffer([
    [
      [0, -215],
      [0, 530],
    ],
    [
      [-10, 212],
      [610, -408],
    ],
  ])
  assert(rail(1, 310))
  assert(rail(-3, 10))
  assert(rail(400, -198))
  assert(!rail(-13, 20))
  assert(!rail(0, 610))
  assert(!rail(2400, -630))
})
