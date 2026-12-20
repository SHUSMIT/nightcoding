import { useState, useMemo } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Map as MapIcon,
  Search,
  X,
} from 'lucide-react'
import { name, numbered, numberFormat } from '../core/catalog'
import {
  compareDelays,
  recentDelays,
  delayLabels,
  type DelayLevel,
  type DelayRow,
} from '../core/delays'
import { stationMatches } from '../core/explore'
import type { BoardReport } from '../core/reports'
import { dayLabel, duration, fmt, today, MIN } from '../core/time'
import { Back, Heading, More } from './common'
import { useApp } from './controller'

const dateName = (date: string) => dayLabel(today(Date.parse(date)))
const direction = { high: ArrowUpRight, low: ArrowDownRight, usual: ArrowRight, sparse: Activity }
function Trend({ level }: { level: DelayLevel }) {
  const Icon = direction[level]
  return (
    <span className={'trend ' + level} aria-hidden="true">
      <Icon size={15} strokeWidth={2.6} />
    </span>
  )
}
export function DelayKey() {
  return (
    <div className="surface legend delay-key" aria-label="Arrival delay comparison">
      <span>
        <Trend level="low" /> Fewer delays
      </span>
      <span>
        <Trend level="usual" /> Usual
      </span>
      <span>
        <Trend level="high" /> More delays
      </span>
    </div>
  )
}
export function DelayMapTools() {
  const {
    delays: { archive, index },
    back,
  } = useApp()
  return (
    <div className="map-top delay-map-top">
      <div className="surface delay-mode">
        <Activity size={18} />
        <b>Station delays</b>
        {archive && (
          <span>
            {dateName(archive.dates[index])} {archive.dates[index].slice(0, 4)}
          </span>
        )}
      </div>
      <button className="surface exit-delay" onClick={back} aria-label="Close delay map">
        <X size={17} /> Close
      </button>
    </div>
  )
}
function ArchiveStatus() {
  const {
    delays: { failed, retry },
  } = useApp()
  return (
    <div className="delay-status" role="status">
      {failed ? (
        <>
          Arrival history unavailable{' '}
          <button className="text-btn" onClick={retry}>
            Retry
          </button>
        </>
      ) : (
        <>Loading arrival history…</>
      )}
    </div>
  )
}

function Days({
  index,
  choose,
  week,
}: {
  index: number
  choose: (day: number) => void
  week?: DelayRow[]
}) {
  const {
    delays: { archive },
  } = useApp()
  return (
    <div className={'delay-days' + (week ? ' chart' : '')} role="group" aria-label="Recorded dates">
      {archive?.dates.map((date, i) => {
        const day = new Date(date).toLocaleDateString('en-IN', {
          weekday: 'short',
          timeZone: 'UTC',
        })
        const score = week && compareDelays(week[i])
        const text =
          day +
          ', ' +
          dateName(date) +
          (score
            ? score.rate === undefined
              ? ', no arrivals reported'
              : ', ' + score.rate + '% late, ' + delayLabels[score.level]
            : '')
        return (
          <button
            key={date}
            aria-pressed={i === index}
            aria-label={text}
            title={text}
            onClick={() => choose(i)}
          >
            {score ? (
              <>
                <b>{score.rate === undefined ? '–' : score.rate + '%'}</b>
                <i
                  className={score.level}
                  style={{ height: (score.rate === undefined ? 0 : Math.max(2, score.rate)) + '%' }}
                />
              </>
            ) : (
              <span>{day}</span>
            )}
            <span>{date.slice(-2)}</span>
          </button>
        )
      })}
    </div>
  )
}
function Method() {
  const {
    delays: { archive },
  } = useApp()
  if (!archive) return null
  return (
    <details className="delay-method">
      <summary>How the comparison works</summary>
      <p>
        Late means arriving more than 15 minutes after schedule. We compare each service at this
        stop with its own reports from {dateName(archive.fromDate)} to{' '}
        {dateName(archive.throughDate)}. Each train counts once. A gap of 15 percentage points
        changes the rating.
      </p>
      <p>
        We need at least 10 comparable calls and 70% coverage. Each needs three earlier
        observations. Cancellations are separate. We exclude trains starting here, suburban and EMU
        services, and parcels.
      </p>
      <p>
        Dates follow scheduled arrivals in IST. The seven days use{' '}
        <a
          target="_blank"
          rel="noreferrer"
          href="https://huggingface.co/datasets/pjay-in/indian-railways-delays"
        >
          archived NTES reports
        </a>{' '}
        through {dateName(archive.sourceDate)}. Upcoming predictions never count as arrivals.
      </p>
    </details>
  )
}
function Details({ row, code, date }: { row: DelayRow; code: string; date?: string }) {
  const a = useApp()
  const s = compareDelays(row)
  const pending = s.scheduled - s.cancelled - s.reported
  return (
    <>
      <div className="delay-result" aria-live="polite">
        <div>
          <b>{s.rate === undefined ? '—' : s.rate + '%'}</b>
          <span>Over 15 min late</span>
        </div>
        <div>
          <b>{s.usual === undefined ? '—' : s.usual + '%'}</b>
          <span>Usual share</span>
        </div>
        <div>
          <b>{s.cancelled}</b>
          <span>Cancelled</span>
        </div>
      </div>
      <p className="delay-coverage">
        {s.total ? (
          <>
            {s.late} late out of {s.total} {s.level === 'sparse' ? 'reported' : 'comparable'}{' '}
            {s.total === 1 ? 'arrival' : 'arrivals'}.{' '}
          </>
        ) : s.scheduled ? (
          'No confirmed arrivals. '
        ) : (
          'No eligible arrivals scheduled. '
        )}
        {!!s.scheduled && (
          <>
            {s.scheduled} scheduled · {s.reported} reported
            {pending ? ' · ' + pending + ' unconfirmed' : ''}.
          </>
        )}
        {s.level === 'sparse' && !!s.scheduled && ' Too few reports for a comparison.'}
      </p>
      {!!s.examples?.length && (
        <div className="delay-examples">
          <b>Longest recorded delays</b>
          {s.examples.map(([num, due, delay]) => {
            const train = numbered.get(num)
            if (!train) return null
            const index = train.stops.findIndex(([stop, t]) => stop === code && due === t)
            const from = index > 0 ? name(train.stops[index - 1][0]) : train.from
            const origin = date
              ? today(Date.parse(date)) - Math.floor(due / 1440)
              : today(a.now - due * MIN)
            return (
              <button
                key={num + '-' + due}
                title={'Open train ' + num + ' · scheduled ' + fmt(due)}
                onClick={() => a.select(train, origin)}
              >
                <b>{num}</b>
                <span>From {from}</span>
                <strong>+{duration(delay)}</strong>
                <ChevronRight size={13} />
              </button>
            )
          })}
        </div>
      )}
      <Method />
    </>
  )
}

export function DelayCard({ code, reports }: { code: string; reports?: BoardReport[] }) {
  const a = useApp()
  const { archive } = a.delays
  const selection = a.page.kind === 'station' ? a.page.comparison : undefined
  const { expanded = false, index = 6, recent = false } = selection || {}
  function update(change: Partial<NonNullable<typeof selection>>) {
    if (a.page.kind === 'station')
      a.setPage({ ...a.page, comparison: { expanded, index, recent, ...change } })
  }
  const week = archive?.stations[code]
  const minute = Math.floor(a.now / 60000)
  const actual = useMemo(
    () =>
      reports && archive && a.clock.live && a.complete
        ? recentDelays(code, a.now, reports, archive.profiles)
        : undefined,
    [reports, archive, a.clock.live, minute, code, a.complete],
  )
  if (!archive) return <ArchiveStatus />
  if (!week) return null
  const useRecent = !!actual && (recent || (!selection && compareDelays(actual).level !== 'sparse'))
  const row = useRecent ? actual : week[index]
  const summary = compareDelays(row)
  const date = useRecent ? 'Last 2 hours' : dateName(archive.dates[index])
  return (
    <section className="delay-card" aria-label="Station delay comparison">
      <button
        className="delay-toggle"
        aria-expanded={expanded}
        onClick={() => {
          update({ expanded: !expanded, recent: useRecent })
          if (!expanded && a.small) a.setSnap('full')
        }}
      >
        <Trend level={summary.level} />
        <span>
          <b>{summary.scheduled ? delayLabels[summary.level] : 'No scheduled arrivals'}</b>
          <small>
            {date}
            {summary.rate !== undefined ? ' · ' + summary.rate + '% late' : ''}
            {summary.usual !== undefined ? ' · usually ' + summary.usual + '%' : ''}
          </small>
        </span>
        {!expanded && (
          <span className="delay-spark" aria-hidden="true">
            {week.map((d, i) => {
              const s = compareDelays(d)
              return (
                <i
                  key={i}
                  className={s.level}
                  style={{ height: Math.max(3, (s.rate || 0) * 0.32) }}
                />
              )
            })}
          </span>
        )}
        <ChevronDown size={16} />
      </button>
      {expanded && (
        <div className="delay-content">
          {actual && (
            <div className="segmented full delay-tabs">
              <button
                className={!useRecent ? 'chosen' : ''}
                aria-pressed={!useRecent}
                onClick={() => update({ recent: false })}
              >
                Recorded week
              </button>
              <button
                className={useRecent ? 'chosen' : ''}
                aria-pressed={useRecent}
                onClick={() => update({ recent: true })}
              >
                Last 2 hours
              </button>
            </div>
          )}
          {!useRecent && <Days week={week} index={index} choose={(i) => update({ index: i })} />}
          {useRecent && (
            <p className="delay-coverage">
              Scheduled in the last two hours. Only reports updated within 15 minutes count.
            </p>
          )}
          <Details row={row} code={code} date={useRecent ? undefined : archive.dates[index]} />
          {!actual && a.clock.live && (
            <p className="delay-coverage">
              For the last two hours, use <b>Check reports</b> on the station board below.
            </p>
          )}
          <button className="delay-map-link" onClick={() => a.showDelays(index)}>
            <MapIcon size={15} /> See {dateName(archive.dates[index])} on the map{' '}
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </section>
  )
}

export function DelayPanel() {
  const a = useApp()
  const { archive, index, pins = [] } = a.delays
  const term = a.page.kind === 'delays' ? a.page.query || '' : ''
  const [limit, setLimit] = useState(20)
  const filter = a.page.kind === 'delays' ? a.page.filter || 'all' : 'all'
  const rows = useMemo(() => {
    if (term.trim()) {
      const byCode = new Map(pins.map((pin) => [pin.code, pin]))
      return stationMatches(term, 100).flatMap((code) => byCode.get(code) || [])
    }
    return pins
  }, [term, pins])
  return (
    <>
      <Back label="Back" close />
      <div className="delay-title">
        <Activity size={22} />
        <h1>Station delays</h1>
      </div>
      {archive ? (
        <>
          <p className="delay-caption">
            Share of arrivals over 15 minutes late, compared with the same trains on earlier days.
          </p>
          <Days
            index={index}
            choose={(i) => {
              a.setPage({ kind: 'delays', index: i, filter, query: term })
              setLimit(20)
            }}
          />
          <div className="delay-filters">
            {(['all', 'high', 'low'] as const).map((mode) => (
              <button
                key={mode}
                aria-pressed={filter === mode}
                onClick={() => {
                  a.setPage({ kind: 'delays', index, filter: mode, query: term })
                  setLimit(20)
                }}
              >
                {mode !== 'all' && <Trend level={mode} />}
                {mode === 'all' ? 'All stations' : mode === 'high' ? 'More delays' : 'Fewer delays'}
              </button>
            ))}
          </div>
          <div className="delay-search">
            <Search size={16} />
            <input
              type="search"
              aria-label="Find a station on the delay map"
              value={term}
              onChange={(e) => {
                a.setPage({ kind: 'delays', index, filter, query: e.target.value })
                setLimit(20)
              }}
              onFocus={() => a.small && a.setSnap('full')}
              placeholder="Station name or code"
            />
          </div>
          <Heading
            title={
              dateName(archive.dates[index]) +
              ' · ' +
              numberFormat(rows.length) +
              (rows.length === 1 ? ' station' : ' stations')
            }
          >
            <span className="muted">Late / usual</span>
          </Heading>
          {rows.length === 0 && (
            <p className="note">
              No matching stations with enough reports for this date and filter.
            </p>
          )}
          <div className="delay-list">
            {rows.slice(0, limit).map(({ code, level, rate }) => (
              <button key={code} onClick={() => a.openStation(code)}>
                <Trend level={level} />
                <span>
                  <strong>{name(code)}</strong>
                  <small>
                    {code} · {delayLabels[level]}
                  </small>
                </span>
                <b>
                  {rate}% <small>/ {compareDelays(archive.stations[code][index]).usual}%</small>
                </b>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
          <More count={rows.length - limit} onClick={() => setLimit((n) => n + 30)} />
          <Method />
        </>
      ) : (
        <ArchiveStatus />
      )}
    </>
  )
}
