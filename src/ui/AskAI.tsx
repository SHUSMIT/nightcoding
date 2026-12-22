import { useState, type ReactNode } from 'react'
import { ChevronRight, Sparkles } from 'lucide-react'
import { name, type Train } from '../core/catalog'
import { dayString, today, clock, MIN } from '../core/time'
import { Hint } from './common'

const MAX_QUESTION_LENGTH = 500
type RouteOption = { t: Train; index: number; last: number; until: number; arrive: number }

function renderInline(text: string): ReactNode[] {
  const output: ReactNode[] = []
  const pattern =
    /(\[([^\]]+)\]\((https:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`|\*([^*]+)\*|_([^_]+)_)/g
  let start = 0
  for (const match of text.matchAll(pattern)) {
    const index = match.index
    if (index > start) output.push(text.slice(start, index))
    if (match[2] && match[3]) {
      output.push(
        <a key={index} href={match[3]} target="_blank" rel="noreferrer">
          {match[2]}
        </a>,
      )
    } else if (match[4] || match[5]) {
      output.push(<strong key={index}>{match[4] ?? match[5]}</strong>)
    } else if (match[6]) {
      output.push(<code key={index}>{match[6]}</code>)
    } else {
      output.push(<em key={index}>{match[7] ?? match[8]}</em>)
    }
    start = index + match[0].length
  }
  if (start < text.length) output.push(text.slice(start))
  return output
}

export function MarkdownAnswer({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | undefined
  let table: { headers: string[]; rows: string[][] } | undefined
  let quote: string[] = []
  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push(<p key={`p-${blocks.length}`}>{renderInline(paragraph.join(' '))}</p>)
      paragraph = []
    }
  }
  const flushList = () => {
    if (list) {
      const List = list.ordered ? 'ol' : 'ul'
      blocks.push(
        <List key={`list-${blocks.length}`}>
          {list.items.map((item, index) => (
            <li key={index}>{renderInline(item)}</li>
          ))}
        </List>,
      )
      list = undefined
    }
  }

  const flushTable = () => {
    if (table) {
      blocks.push(
        <div className="answer-table" key={`table-${blocks.length}`}>
          <table>
            <thead>
              <tr>
                {table.headers.map((cell, index) => (
                  <th key={index} scope="col">
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, index) => (
                    <td key={index}>{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      table = undefined
    }
  }
  const flushQuote = () => {
    if (quote.length) {
      blocks.push(
        <blockquote key={`quote-${blocks.length}`}>
          <p>{renderInline(quote.join(' '))}</p>
        </blockquote>,
      )
      quote = []
    }
  }
  const lines = text.split(/\r?\n/)
  const cellsIn = (line: string) => {
    if (!line.includes('|')) return
    return line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (table) {
      const cells = cellsIn(line)
      if (cells?.length && cells.length === table.headers.length) {
        table.rows.push(cells)
        continue
      }
      flushTable()
    }
    const cells = cellsIn(line)
    const separators = cellsIn(lines[index + 1] ?? '')
    if (
      cells &&
      cells.length >= 2 &&
      separators?.length === cells.length &&
      separators.every((cell) => /^:?-{3,}:?$/.test(cell))
    ) {
      flushParagraph()
      flushList()
      table = { headers: cells, rows: [] }
      index++
      continue
    }
    const quoted = line.match(/^\s*>\s?(.*)$/)
    if (quoted) {
      flushParagraph()
      flushList()
      quote.push(quoted[1])
      continue
    }
    flushQuote()
    const heading = line.match(/^#{1,3}\s+(.+)$/)
    const item = line.match(/^\s*(?:(-|\*)\s+|(\d+)[.)]\s+)(.+)$/)
    if (!line.trim()) {
      flushParagraph()
      flushList()
    } else if (heading) {
      flushParagraph()
      flushList()
      blocks.push(<h3 key={`h-${blocks.length}`}>{renderInline(heading[1])}</h3>)
    } else if (item) {
      flushParagraph()
      const ordered = Boolean(item[2])
      if (list && list.ordered !== ordered) flushList()
      list ??= { ordered, items: [] }
      list.items.push(item[3])
    } else {
      flushList()
      paragraph.push(line.trim())
    }
  }
  flushParagraph()
  flushList()
  flushTable()
  flushQuote()
  return <div className="answer-content">{blocks}</div>
}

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

export function AskAI({
  question,
  trains,
  route,
}: {
  question: string
  trains: Train[]
  route?: { origin: string; destination: string; options: RouteOption[] }
}) {
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function ask() {
    setLoading(true)
    setError('')
    setAnswer('')
    const candidateTrains = route?.options.length
      ? route.options.slice(0, 8).map((option) => {
          const stops = option.t.stops
            .slice(option.index, option.last + 1)
            .map(([code]) => name(code))
          return {
            number: option.t.num,
            name: option.t.name,
            origin: route.origin,
            destination: route.destination,
            stops: stops.slice(0, 18),
            stopsTruncated: stops.length > 18,
            route: {
              departureDate: dayString(today(option.until)),
              departureTime: clock(option.until),
              arrivalDate: dayString(today(option.arrive)),
              arrivalTime: clock(option.arrive),
              scheduledMinutes: Math.round((option.arrive - option.until) / MIN),
            },
          }
        })
      : trains.slice(0, 8).map((train) => ({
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
        Route questions use matching scheduled services from the loaded timetable. Answers are not
        live running status or ticket availability. Your question and up to 8 matching train routes
        are sent to Groq; your saved data and device location are not sent.
      </p>
      {answer && (
        <div className="answer-detail" role="status" aria-live="polite">
          <strong>AI answer</strong>
          <MarkdownAnswer text={answer} />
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
