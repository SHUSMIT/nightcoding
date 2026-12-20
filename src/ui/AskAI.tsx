import { useState } from 'react'
import { ChevronRight, Sparkles } from 'lucide-react'
import { name, type Train } from '../core/catalog'
import { Hint } from './common'

const MAX_QUESTION_LENGTH = 500

function isAskResponse(value: unknown): value is { answer?: unknown; error?: unknown } {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function failureMessage(code: unknown): string {
  switch (code) {
    case 'not_configured':
      return 'The Groq key is not configured. Add GROQ_API_KEY to this Vercel project’s server-side environment variables, then redeploy.'
    case 'rate_limited':
    case 'upstream_rate_limited':
      return 'Too many requests right now. Please wait a minute and try again.'
    case 'invalid_request':
      return 'This question is too long or could not be sent. Keep it under 500 characters and try again.'
    default:
      return 'The AI service is temporarily unavailable. Please try again shortly.'
  }
}

export function AskAI({ question, trains }: { question: string; trains: Train[] }) {
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function ask() {
    setLoading(true)
    setError('')
    setAnswer('')
    const candidateTrains = trains.slice(0, 8).map((train) => ({
      number: train.num,
      name: train.name,
      origin: name(train.stops[0][0]),
      destination: name(train.stops[train.stops.length - 1][0]),
      stops: train.stops.slice(0, 18).map(([code]) => name(code)),
      stopsTruncated: train.stops.length > 18,
    }))
    try {
      const response = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, trains: candidateTrains }),
      })
      const payload: unknown = await response.json()
      if (!isAskResponse(payload)) throw new Error('Invalid assistant response')
      const result = payload
      if (!response.ok) {
        setError(failureMessage(result.error))
      } else if (typeof result.answer === 'string' && result.answer.trim()) {
        setAnswer(result.answer.trim())
      } else {
        setError('The AI service returned no answer. Please try again.')
      }
    } catch {
      setError('Could not reach the AI service. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="ask-ai">
      <button
        className="wide-link"
        type="button"
        onClick={ask}
        disabled={loading || question.length > MAX_QUESTION_LENGTH}
      >
        <Sparkles size={17} />
        {loading ? 'Asking AI…' : answer || error ? 'Ask AI again' : 'Ask AI about this'}
        <ChevronRight size={16} />
      </button>
      <p className="note">
        Answers use timetable matches from this search, not live running status or ticket
        availability. For an AI comparison based on historical route delays, use Trains between
        stations. Your question and up to 8 matching train routes are sent to Groq; your saved data
        and device location are not sent.
      </p>
      {answer && (
        <div className="answer-detail" role="status" aria-live="polite">
          <strong>AI answer</strong>
          <p>{answer}</p>
        </div>
      )}
      {error && (
        <div role="status" aria-live="polite">
          <Hint title="AI assistant unavailable">{error}</Hint>
        </div>
      )}
    </section>
  )
}
