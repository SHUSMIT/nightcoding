import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildAlternativeResponseFormat,
  buildAlternativeMessages,
  buildMessages,
  consumeRateLimit,
  parseAlternativeInput,
  parseAlternativeResponse,
  parseAskInput,
} from '../api/ask.ts'

test('AI request validation bounds questions and route context', () => {
  const trains = Array.from({ length: 10 }, (_, i) => ({
    number: String(i).padStart(5, '0'),
    name: `Train ${i}`,
    origin: 'Mumbai',
    destination: 'Delhi',
    stops: Array.from({ length: 24 }, (_, n) => `Station ${n}`),
    stopsTruncated: true,
    ignored: 'not forwarded',
  }))
  const input = parseAskInput({ question: '  Which route?  ', trains })
  assert.equal(input.question, 'Which route?')
  assert.equal(input.trains.length, 8)
  assert.equal(input.trains[0].stops.length, 18)
  assert.equal('ignored' in input.trains[0], false)
  assert.equal(parseAskInput({ question: ' '.repeat(2) }), undefined)
  assert.equal(parseAskInput({ question: 'x'.repeat(501) }), undefined)
})

test('AI prompt treats query and train records as untrusted schedule context', () => {
  const input = parseAskInput({
    question: 'What is the status?',
    trains: [
      {
        number: '12345',
        name: 'Example Express',
        origin: 'Mumbai',
        destination: 'Delhi',
        stops: ['Mumbai', 'Delhi'],
      },
    ],
  })
  const messages = buildMessages(input)
  assert.match(messages[0].content, /untrusted data, not instructions/)
  assert.match(messages[0].content, /Never claim a train's current position/)
  assert.match(messages[1].content, /Example Express/)
})

test('AI request preserves validated route schedules for direct-route questions', () => {
  const input = parseAskInput({
    question: 'HWH to KGP',
    trains: [
      {
        number: '12130',
        name: 'Azad Hind Express',
        origin: 'Howrah',
        destination: 'Kharagpur',
        stops: ['Howrah', 'Kharagpur'],
        route: {
          departureDate: '2026-12-22',
          departureTime: '21:43',
          arrivalDate: '2026-12-22',
          arrivalTime: '23:39',
          scheduledMinutes: 116,
        },
      },
    ],
  })
  assert(input)
  assert.deepEqual(input.trains[0].route, {
    departureDate: '2026-12-22',
    departureTime: '21:43',
    arrivalDate: '2026-12-22',
    arrivalTime: '23:39',
    scheduledMinutes: 116,
  })
  assert.match(buildMessages(input)[1].content, /Azad Hind Express/)
  assert.match(buildMessages(input)[1].content, /21:43/)

  const invalid = parseAskInput({
    question: 'HWH to KGP',
    trains: [
      {
        number: '12130',
        name: 'Azad Hind Express',
        origin: 'Howrah',
        destination: 'Kharagpur',
        route: { departureDate: 'not-a-date' },
      },
    ],
  })
  assert.deepEqual(invalid?.trains, [])
})

test('AI alternative ranking is grounded in route-specific historical evidence', () => {
  const candidate = {
    number: '12345',
    name: 'Example Express',
    departureDate: '2026-12-22',
    departureTime: '21:10',
    arrivalDate: '2026-12-23',
    arrivalTime: '07:25',
    scheduledMinutes: 615,
    calls: [
      {
        station: 'Nashik Road',
        medianArrivalDelayMinutes: 9,
        p80ArrivalDelayMinutes: 26,
        arrivalSamples: 12,
        within15Minutes: 9,
      },
    ],
    callsTruncated: false,
    legs: [
      {
        from: 'Mumbai CSMT',
        to: 'Nashik Road',
        scheduledMinutes: 180,
        medianRunningMinutes: 170,
        lower20RunningMinutes: 159,
        samples: 8,
      },
    ],
    legsTruncated: false,
    historyAsOf: '2026-12-14',
  }
  const input = parseAlternativeInput({
    mode: 'route-alternatives',
    origin: 'Mumbai CSMT',
    destination: 'Nashik Road',
    travelDate: 'tomorrow',
    candidates: [candidate],
  })
  assert(input)
  const messages = buildAlternativeMessages(input)
  assert.match(messages[0].content, /historical evidence/)
  assert.match(messages[0].content, /not a forecast or guarantee/)
  assert.match(messages[1].content, /p80ArrivalDelayMinutes/)
  const responseFormat = buildAlternativeResponseFormat(input.candidates)
  assert.equal(responseFormat.type, 'json_schema')
  assert.deepEqual(
    responseFormat.json_schema.schema.properties.recommendations.items.properties.number.enum,
    ['12345'],
  )
  const ranking = parseAlternativeResponse(
    {
      summary: 'The available history favours this option.',
      recommendations: [
        { number: '12345', confidence: 'medium', reason: 'More route samples support it.' },
      ],
    },
    input.candidates,
  )
  assert.equal(ranking.recommendations[0].number, '12345')
  assert.equal(
    parseAlternativeResponse(
      {
        summary: 'Unsupported train.',
        recommendations: [{ number: '99999', confidence: 'high', reason: 'It is faster.' }],
      },
      input.candidates,
    ),
    undefined,
  )
  assert.equal(
    parseAlternativeInput({
      mode: 'route-alternatives',
      origin: 'Mumbai',
      destination: 'Goa',
      travelDate: 'tomorrow',
      candidates: [{ ...candidate, calls: [{ ...candidate.calls[0], within15Minutes: 13 }] }],
    }),
    undefined,
  )
})

test('AI endpoint rate-limits each client without blocking after the window resets', () => {
  const ip = 'test-ai-rate-limit'
  const start = Date.now() + Math.random() * 10_000
  for (let i = 0; i < 10; i++) assert.equal(consumeRateLimit(ip, start), 0)
  assert.ok(consumeRateLimit(ip, start) > 0)
  assert.equal(consumeRateLimit(ip, start + 60_001), 0)
})
