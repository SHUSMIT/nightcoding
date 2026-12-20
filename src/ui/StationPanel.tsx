import { useState, useMemo } from 'react'
import { LocateFixed, RefreshCw, Route } from 'lucide-react'
import { stations, point } from '../core/catalog'
import { relative, clock, MIN, delayLabel, dayLabel, today } from '../core/time'
import { stationEvents } from '../core/board'
import { DelayCard } from './Delays'
import { Story } from './Story'
import { StationSign } from './StationSign'
import { readBoard, request } from '../core/reports'
import { freshBoard } from '../core/boardReports'
import { Back, Heading, Hint, More, iconStyle } from './common'
import { useApp } from './controller'
import { enquiryUrl, delayTone, SourceLink } from './detailParts'

type BoardData = { at: number; data: ReturnType<typeof readBoard> }
const recentBoards = new Map<string, BoardData>()
export function StationPanel() {
  const a = useApp()
  const code = a.station!,
    station = stations[code]
  const label = station[2]
  const filter = a.page.kind === 'station' ? a.page.filter || 'all' : 'all'
  const comparison = a.page.kind === 'station' ? a.page.comparison : undefined
  const limit = a.page.kind === 'station' ? a.page.limit || 18 : 18
  const [data, setData] = useState<BoardData | undefined>(() => recentBoards.get(code))
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState(false)
  const report = a.clock.live && data && a.now - data.at < 15 * MIN ? data : undefined
  const slot = Math.floor(a.now / (MIN / 3))
  const trains = useMemo(
    () => stationEvents(code, a.now, a.fixes, filter, report?.data),
    [code, slot, filter, a.fixes, a.tracks, a.complete, report],
  )
  const withPlatform = trains.some((row) => !!row.platform)
  const hasUpdates = report?.data.some((row) => freshBoard(row.checked, a.now))
  async function check() {
    if (data && Date.now() - data.at < MIN) {
      a.notify('Checked less than a minute ago')
      return
    }
    setLoading(true)
    setErr(false)
    try {
      const raw = await request('station/live', { station: code, hrs: 3 })
      const entries = readBoard(raw, code)
      const matches = Object.fromEntries(
        entries.filter((d) => d.coaches).map((x) => [x.num, x.coaches!]),
      )
      a.setFormations((old) => ({ ...old, ...matches }))
      const board = { at: Date.now(), data: entries }
      if (recentBoards.size >= 15) recentBoards.delete(recentBoards.keys().next().value!)
      recentBoards.set(code, board)
      setData(board)
    } catch {
      setErr(true)
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <Back label="Back" id={'s:' + code} close />
      <StationSign code={code} />
      <div className="split station-buttons">
        <button
          className="secondary"
          onClick={() => a.navigate({ kind: 'between', a: code }, { snap: 'full' })}
        >
          <Route size={15} />
          Trains from here
        </button>
        <button className="secondary" onClick={() => a.pin(point(code), label)}>
          <LocateFixed size={15} />
          Nearby
        </button>
      </div>
      <DelayCard code={code} reports={report?.data} />
      <Story code={code} />
      <Heading title="Station board">
        {a.clock.live ? (
          <button className="text-btn" disabled={loading} onClick={() => void check()}>
            <RefreshCw className={loading ? 'spin' : ''} size={13} />{' '}
            {loading ? 'Checking…' : report ? 'Checked ' + clock(report.at) : 'Check reports'}
          </button>
        ) : (
          <span className="muted">{clock(a.now)} IST</span>
        )}
      </Heading>
      <div className="segmented full board-types">
        {(
          [
            ['all', 'All'],
            ['depart', 'Departures'],
            ['arrive', 'Arrivals'],
            ['pass', 'Passing'],
          ] as const
        ).map(([id, title]) => (
          <button
            key={id}
            aria-pressed={filter === id}
            className={filter === id ? 'chosen' : ''}
            onClick={() => {
              a.setPage({ kind: 'station', code, filter: id, comparison })
              if (a.small) a.setSnap('full')
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <p className="note">
        {filter === 'pass' ? 'Passing within 210 m without a scheduled halt. ' : ''}Last 15 min and
        next 3 hours · IST
        {err || (report && !hasUpdates) ? ' · No fresh station report' : ''}
        {trains.some((row) => row.actual)
          ? ' · ✓ Reported, other times estimated'
          : ' · Times estimated'}
      </p>
      {!trains.length && (
        <Hint
          title="No trains in this window"
          action={
            <button className="text-btn" onClick={() => a.show('clock')}>
              Change time
            </button>
          }
        >
          Try a different time or board filter.
        </Hint>
      )}
      {!!trains.length && (
        <div className={'departures' + (withPlatform ? ' with-pf' : '')}>
          <div className="board-header">
            <span>Time</span>
            <span>Train</span>
            {withPlatform && <span>PF</span>}
            <span>Status</span>
          </div>
          {trains.slice(0, limit).map((v) => {
            const { num, train, day, delay, at, platform } = v
            const late = delay !== undefined && delay > 0
            const changed = delay !== undefined && delay !== 0
            const date = today(at) !== a.day ? ' · ' + dayLabel(today(at)) : ''
            const relativeTime = relative((at - a.now) / MIN)
            return (
              <button
                className={'departure' + (v.cancelled ? ' cancelled' : '')}
                key={v.id}
                style={
                  train ? iconStyle(train) : ({ '--service': 'var(--blue)' } as React.CSSProperties)
                }
                onClick={() => (train ? a.select(train, day) : void a.missing(num, day))}
              >
                <span className="departure-clock">
                  <b>{clock(at)}</b>
                  {changed && v.scheduled !== undefined ? (
                    <s title="Scheduled time">{clock(v.scheduled)}</s>
                  ) : (
                    <small>
                      {v.event}
                      {date}
                    </small>
                  )}
                </span>
                <span className="body">
                  <strong title={v.title}>{v.title}</strong>
                  <span className="row-meta">
                    <b className="service">{num}</b>
                    <span title={v.route}>{v.route}</span>
                  </span>
                </span>
                {withPlatform && (
                  <span
                    title={
                      platform
                        ? (v.listed ? 'Listed platform ' : 'Platform ') + platform
                        : 'Platform unavailable'
                    }
                    className={'pf' + (v.listed ? ' listed' : '')}
                  >
                    {platform ? <b>{platform}</b> : '—'}
                  </span>
                )}
                <span className="board-status">
                  {v.cancelled ? (
                    <b className="late">Cancelled</b>
                  ) : delay !== undefined ? (
                    <>
                      <b className={late ? 'late' : delayTone(delay)}>
                        {v.actual ? '✓ ' : '≈'}
                        {delayLabel(delay, true)}
                      </b>
                      <small>{changed ? v.event + date : relativeTime}</small>
                    </>
                  ) : (
                    <b>{relativeTime}</b>
                  )}
                  {v.extra && <small>Report</small>}
                </span>
              </button>
            )
          })}
          <More
            count={trains.length - limit}
            onClick={() =>
              a.setPage({ kind: 'station', code, comparison, filter, limit: limit + 25 })
            }
          />
        </div>
      )}
      {withPlatform && (
        <p className="note">
          PF is the platform. Outlined numbers are timetable listings. Check the display at the
          station for changes.
        </p>
      )}
      <SourceLink href={enquiryUrl}>Verify station departures on NTES</SourceLink>
    </>
  )
}
