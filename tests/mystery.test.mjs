import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { installNetwork, stations } from '../src/core/catalog.ts'
import { enabled } from '../src/core/motion.ts'
import { stationStory } from '../src/core/stories.ts'
import { stationImage, imagePath, photos } from '../src/core/photos.ts'
import { today, start, dayString, MIN, DAY } from '../src/core/time.ts'
import {
  apart,
  cycle,
  gameResult,
  nextCall,
  puzzleOn,
  puzzleLink,
  progressOn,
  saveProgress,
  sharedDay,
  shortlist,
  regionClue,
} from '../src/core/mystery.ts'
import { read } from './data.mjs'

installNetwork(read('services'))
const day = today(Date.parse('2026-12-17'))

test('the same date in India gives the same puzzle worldwide and resets at IST midnight', () => {
  assert.equal(today(Date.parse('2026-12-16T18:29:59Z')), day - 1)
  assert.equal(today(Date.parse('2026-12-16T18:30:00Z')), day)
  assert.equal(puzzleOn(day).code, 'CSMT')
  assert.notEqual(puzzleOn(day - 1).code, puzzleOn(day).code)
  assert.equal(puzzleOn(day - cycle).code, puzzleOn(day).code)
  const link = new URL(puzzleLink(day), 'https://example.test')
  assert.equal(link.origin, 'https://example.test')
  assert.equal(link.search, '?mystery=2026-12-17')
  assert.equal(sharedDay(link.searchParams.get('mystery'), day + 1), day)
  for (const invalid of [
    '2026-12-18',
    '2026-12-40',
    '2026-02-29',
    null,
    'today',
    'constructor',
    '12/15/2026',
    dayString(day - cycle),
  ])
    assert.equal(sharedDay(invalid, day), undefined)
})

test('each daily clue has a readable alternative, a credit and a fair four-station hint', () => {
  const images = new Set()
  for (let d = day; d < day + cycle; d++) {
    const puzzle = puzzleOn(d)
    const id = stationImage(puzzle.code)
    assert(id && stations[puzzle.code])
    assert(stationStory(puzzle.code)?.source?.url, 'Missing reveal source for ' + puzzle.code)
    assert(puzzle.alt.length >= 40 && !puzzle.alt.includes(stations[puzzle.code][2]))
    assert(photos[id].license && photos[id].author && photos[id].url)
    assert(!images.has(id))
    images.add(id)
    for (const small of [true, false])
      assert(existsSync(new URL('../public' + imagePath(id, small), import.meta.url)))
    assert(!['Indian Railways', ''].includes(regionClue(id)))
    const options = shortlist(d)
    assert.deepEqual(shortlist(d), options)
    assert.equal(new Set(options).size, 4)
    assert(options.includes(id))
    for (const code of options) assert(stations[code])
  }
  assert(images.size >= 28)
})

test('previous guesses are final, expire after one round and never need a location', () => {
  const unconfirmed = saveProgress([], { day, pick: 'HWH', hints: 1 }, day)
  assert.equal(progressOn(unconfirmed, day).pick, 'HWH')
  assert.equal(progressOn(unconfirmed, day).guess, undefined)
  const history = saveProgress(unconfirmed, { day, guess: 'CSMT', hints: 1 }, day)
  const again = saveProgress(history, { day, guess: 'NDLS', hints: 2 }, day)
  assert.equal(progressOn(again, day).guess, 'CSMT')
  assert.equal(progressOn(again, day).hints, 1)
  assert.equal(progressOn(again, day + 1).guess, undefined)
  assert.equal(progressOn(null, day).hints, 0)
  assert.equal(progressOn([{ day, guess: 'constructor', hints: -1 }], day).guess, undefined)
  assert.equal(saveProgress(again, { day: day + cycle, hints: 1 }, day + cycle).length, 1)
})

test('the reveal measures straight-line distance and picks a valid upcoming scheduled call', () => {
  assert.equal(gameResult('HWH', 'HWH'), 'Spot on!')
  assert(apart('NDLS', 'CSMT') > 1100 && apart('NDLS', 'CSMT') < 1250)
  assert.equal(apart('HWH', 'NDLS'), apart('NDLS', 'HWH'))
  for (let d = day; d < day + cycle; d++) {
    const now = start(d) + 1439 * MIN
    const code = puzzleOn(d).code
    const next = nextCall(code, now)
    assert(next && enabled(next.train, next.day), code)
    assert(next.at >= now && next.at <= now + 7 * DAY)
    assert(
      next.train.stops.some(
        ([station, a, b], i) => station === code && start(next.day) + (i ? a : b) * MIN === next.at,
      ),
    )
  }
})
