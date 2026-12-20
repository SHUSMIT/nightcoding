import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { asof, name, performanceFor } from '../core/catalog'
import { between } from '../core/explore'
import { clock, dayString, MIN, duration, today } from '../core/time'
import { Hint } from './common'
import { useApp } from './controller'

type RouteOption = ReturnType<typeof between>[number]
type RouteCandidate = {
  number: string
  name: string
  departureDate: string
  departureTime: string
  arrivalDate: string
  arrivalTime: string
  scheduledMinutes: number
  calls: {
    station: string
    medianArrivalDelayMinutes: number | null
    p80ArrivalDelayMinutes: number | null
    arrivalSamples: number
    within15Minutes: number
  }[]
  callsTruncated: boolean
  legs: {
    from: string
    to: string
    scheduledMinutes: number
    medianRunningMinutes: number | null
    lower20RunningMinutes: number | null
    samples: number
  }[]
  legsTruncated: boolean
  historyAsOf: string
}
type Recommendation = {
  summary: string
  recommendations: { number: string; reason: string; confidence: 'low' | 'medium' | 'high' }[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isRecommendation(value: unknown): value is Recommendation {
  return (
    isRecord(value) &&
    typeof value.summary === 'string' &&
    Array.isArray(value.recommendations) &&
    value.recommendations.every(
      (row) =>
        isRecord(row) &&
        typeof row.number === 'string' &&
        typeof row.reason === 'string' &&
        (row.confidence === 'low' || row.confidence === 'medium' || row.confidence === 'high'),
    )
  )
}

function failureMessage(code: unknown) {
  switch (code) {
    case 'not_configured':
      return 'AI ranking is not enabled. Add GROQ_API_KEY to Vercel’s server-side environment variables, then redeploy.'
    case 'rate_limited':
    case 'upstream_rate_limited':
      return 'Too many AI requests right now. Wait a minute and try again.'
    case 'invalid_request':
      return 'The route comparison could not be prepared. Try selecting the stations again.'
    default:
      return 'The AI comparison is temporarily unavailable. No automatic ranking was substituted.'
  }
}

function candidateFor(
  option: RouteOption,
  stats: Awaited<ReturnType<typeof performanceFor>>,
): RouteCandidate {
  const calls = []
  for (let i = option.index + 1; i <= option.last; i++) {
    const [median, arrivals, , , within15, p80] = stats?.stops[i] ?? []
    calls.push({
      station: name(option.t.stops[i][0]),
      medianArrivalDelayMinutes: median ?? null,
      p80ArrivalDelayMinutes: p80 ?? null,
      arrivalSamples: arrivals ?? 0,
      within15Minutes: within15 ?? 0,
    })
  }
  const legs = []
  for (let i = option.index; i < option.last; i++) {
    const interval = stats?.legs?.[i]
    legs.push({
      from: name(option.t.stops[i][0]),
      to: name(option.t.stops[i + 1][0]),
      scheduledMinutes: Math.max(
        1,
        Math.round(option.t.times[2 * i + 2] - option.t.times[2 * i + 1]),
      ),
      medianRunningMinutes: interval?.[0] ?? null,
      lower20RunningMinutes: interval?.[1] ?? null,
      samples: interval?.[2] ?? 0,
    })
  }
  return {
    number: option.t.num,
    name: option.t.name,
    departureDate: dayString(today(option.until)),
    departureTime: clock(option.until),
    arrivalDate: dayString(today(option.arrive)),
    arrivalTime: clock(option.arrive),
    scheduledMinutes: Math.max(1, Math.round((option.arrive - option.until) / MIN)),
    calls: calls.slice(0, 18),
    callsTruncated: calls.length > 18,
    legs: legs.slice(0, 18),
    legsTruncated: legs.length > 18,
    historyAsOf: asof,
  }
}

export function AIAlternatives({
  origin,
  destination,
  travelDate,
  options,
}: {
  origin: string
  destination: string
  travelDate: 'upcoming' | 'tomorrow'
  options: RouteOption[]
}) {
  const a = useApp()
  const [result, setResult] = useState<Recommendation>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const candidates = options.slice(0, 8)

  async function compare() {
    setLoading(true)
    setError('')
    setResult(undefined)
    try {
      const inputs = await Promise.all(
        candidates.map(async (option) => candidateFor(option, await performanceFor(option.t.num))),
      )
      const response = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'route-alternatives',
          origin: name(origin),
          destination: name(destination),
          travelDate,
          candidates: inputs,
        }),
      })
      const payload: unknown = await response.json()
      if (!isRecord(payload)) throw new Error('Invalid AI response')
      if (!response.ok) {
        setError(failureMessage(payload.error))
      } else if (isRecommendation(payload)) {
        setResult(payload)
      } else {
        setError('The AI returned an invalid comparison. No automatic ranking was substituted.')
      }
    } catch {
      setError(
        'Could not load route history or reach the AI service. No automatic ranking was substituted.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="ai-alternatives" aria-busy={loading}>
      <button className="wide-link" type="button" onClick={compare} disabled={loading}>
        <Sparkles size={17} />
        {loading ? 'Comparing route history…' : 'Ask AI to rank these alternatives'}
      </button>
      <p className="note">
        AI compares up to {candidates.length} scheduled services using historical arrival delays and
        typical segment times. Confidence is qualitative evidence strength, not a probability. It
        does not predict seats or guarantee future delays.
      </p>
      {result && (
        <div className="answer-detail ai-alternatives-result" role="status" aria-live="polite">
          <strong>AI reliability estimate</strong>
          <p>{result.summary}</p>
          {result.recommendations.length ? (
            <ol>
              {result.recommendations.map((recommendation) => {
                const option = candidates.find(
                  (candidate) => candidate.t.num === recommendation.number,
                )
                return (
                  <li key={recommendation.number}>
                    <button
                      type="button"
                      disabled={!option}
                      onClick={() => option && a.select(option.t, option.day)}
                    >
                      <strong>
                        {recommendation.number} · {option?.t.name ?? 'Train'} ·{' '}
                        {recommendation.confidence} evidence confidence
                      </strong>
                      {option && (
                        <small>
                          {clock(option.until)} → {clock(option.arrive)} ·{' '}
                          {duration((option.arrive - option.until) / MIN)}
                        </small>
                      )}
                      <span>{recommendation.reason}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          ) : null}
        </div>
      )}
      {error && (
        <div role="status" aria-live="polite">
          <Hint title="AI comparison unavailable">{error}</Hint>
        </div>
      )}
    </section>
  )
}
