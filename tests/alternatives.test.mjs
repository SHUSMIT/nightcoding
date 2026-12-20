import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './data.mjs'
import { trains } from '../src/core/catalog.ts'
import { betweenOnDay } from '../src/core/explore.ts'
import { today, weekday } from '../src/core/time.ts'

load()

test('direct alternatives on a selected day only include departures on that local date', () => {
  const daily = trains.find(
    (train) => train.days === 127 && train.group !== 5 && train.stops.length > 2,
  )
  assert(daily, 'expected a daily intercity train in the timetable')

  const day = 20_000
  const options = betweenOnDay(daily.stops[0][0], daily.stops.at(-1)[0], day, {})

  assert(options.some((option) => option.t.num === daily.num))
  assert(options.every((option) => today(option.until) === day))
})

test('a train not scheduled for the selected day is not shown from its following weekly run', () => {
  const weekly = trains.find(
    (train) =>
      train.group !== 5 &&
      train.days !== 0 &&
      (train.days & (train.days - 1)) === 0 &&
      train.stops.length > 2,
  )
  assert(weekly, 'expected a weekly intercity train in the timetable')

  const day = Array.from({ length: 7 }, (_, offset) => 20_000 + offset).find(
    (candidate) => !(weekly.days & (1 << weekday(candidate))),
  )
  assert.notEqual(day, undefined)
  const options = betweenOnDay(weekly.stops[0][0], weekly.stops.at(-1)[0], day, {})

  assert(!options.some((option) => option.t.num === weekly.num))
  assert(options.every((option) => today(option.until) === day))
})
