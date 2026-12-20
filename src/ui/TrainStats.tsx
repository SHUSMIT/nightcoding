import { useState, useMemo, useEffect } from 'react'
import {
  name,
  classes,
  performanceFor,
  asof,
  numberFormat,
  type Performance,
} from '../core/catalog'
import { type Run, run, traverse, speedText, maxSpeed } from '../core/motion'
import { route, heading, routeFacts, clamp } from '../core/geometry'
import { duration, MIN, delayLabel, dayLabel, start, today } from '../core/time'
import { Heading } from './common'
import { delayTone, readable, Facts } from './detailParts'

function SpeedCard({ r }: { r: Run }) {
  const [cursor, setCursor] = useState<number>()
  const trip = route(r.train)
  const data = useMemo(() => {
    const times = r.times,
      begin = times[1],
      span = times[times.length - 2] - begin
    const paths: string[] = []
    const xy = (minute: number, v: number) =>
      ((300 * (minute - begin)) / span).toFixed(2) + ',' + (79 - 72 * clamp(v / 165)).toFixed(2)
    for (const [i, l] of trip.legs.entries()) {
      if (!l.match || r.fix?.unresolvedStop === i || r.fix?.cancelled) continue
      const a = times[2 * i + 1],
        b = times[2 * i + 2]
      let path = ''
      for (const fraction of [0, 0.03, 0.09, 0.18, 0.28, 0.52, 0.74, 0.86, 0.95, 0.99, 1]) {
        const minute = a + fraction * (b - a)
        const speed = traverse(r.train, i, minute, l.total, times, r.fix?.anchor, r.fix?.calls)
        if (!speed.credible) {
          path = ''
          break
        }
        path += (fraction === 0 ? 'M' : 'L') + xy(minute, speed.v)
      }
      if (path) paths.push(path)
    }
    return { begin, span, path: paths.join('') }
  }, [r.train, r.times, r.fix, trip])
  const minute =
    cursor === undefined
      ? clamp(r.mins, data.begin, data.begin + data.span)
      : data.begin + cursor * data.span
  const sample = cursor === undefined ? r : run(r.train, r.day, start(r.day) + minute * MIN, r.fix)
  const selected = {
    minute,
    x: clamp((minute - data.begin) / data.span) * 300,
    y: 79 - (72 * sample.speed) / 165,
  }
  return (
    <div className="speed-card">
      <div className="split">
        <span>Speed profile</span>
        <strong>
          {readable(selected.minute)} ·{' '}
          {sample.speedKnown ? speedText(sample) + ' km/h' : 'Unavailable'}
        </strong>
      </div>
      <svg
        viewBox="0 0 300 84"
        className="speed-plot"
        aria-label="Speed along the journey"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setCursor(clamp((e.clientX - r.left) / r.width))
        }}
        onPointerLeave={() => setCursor(undefined)}
      >
        <defs>
          <linearGradient id="graphgradient" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".25" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
          </linearGradient>
        </defs>
        <path
          d="M0 9H300M0 44H300M0 79H300"
          stroke="var(--stroke)"
          fill="none"
          strokeDasharray="2 3"
        />
        <path d={data.path} fill="url(#graphgradient)" />
        <path
          d={data.path}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d={'M' + selected.x + ' 1V80'}
          stroke="currentColor"
          strokeDasharray="3 3"
          opacity=".7"
        />
        {sample.speedKnown && (
          <circle
            cx={selected.x}
            cy={selected.y}
            r="4"
            fill="currentColor"
            stroke="var(--surface)"
            strokeWidth="2"
          />
        )}
      </svg>
      <div className="split graph-labels">
        <span>{readable(data.begin)}</span>
        <span>{readable(data.begin + data.span)}</span>
      </div>
    </div>
  )
}
export function TrainStats({ r }: { r: Run }) {
  const t = r.train,
    trip = route(t),
    meta = useMemo(() => routeFacts(t), [t, trip])
  const [perf, setPerf] = useState<Performance>()
  useEffect(() => {
    let current = true
    if (!t.external)
      performanceFor(t.num)
        .then((data) => {
          if (current) setPerf(data)
        })
        .catch(() => {})
    return () => {
      current = false
    }
  }, [t])
  const final = perf?.stops.at(-1)
  const section = perf?.legs?.[r.index]
  const typical =
    section && trip.legs[r.index].match && section[0] > 0
      ? (trip.legs[r.index].total * 60) / section[0]
      : undefined
  const scheduled = t.stops.at(-1)![1] - t.stops[0][2]
  return (
    <>
      <SpeedCard r={r} />
      <p className="note">
        {r.fix?.unresolvedStop === r.index
          ? 'The latest report doesn’t confirm departure. Current speed is unavailable. '
          : ''}
        The curve models acceleration, running time and braking between stops.
      </p>
      {typical !== undefined && typical <= maxSpeed(t) && section && (
        <>
          <Heading title="Typical section speed" />
          <p className="note">
            {name(t.stops[r.index][0])} → {name(t.stops[r.index + 1][0])}
          </p>
          <Facts
            facts={[
              ['Section average', Math.round(typical) + ' km/h'],
              ['Median time', section[0] + ' min'],
              ['Reported journeys', section[2]],
            ]}
          />
        </>
      )}
      <Heading title="On this route" />
      <Facts
        facts={[
          ['Heading', heading(r.bearing) + ' · ' + Math.round((r.bearing + 360) % 360) + '°'],
          ['Location', r.position[1].toFixed(4) + '° N, ' + r.position[0].toFixed(4) + '° E'],
          ['Journey time', duration(scheduled)],
          ['Average speed', Math.round((trip.total * 60) / scheduled) + ' km/h'],
          ['Rail distance', numberFormat(trip.total) + ' km'],
          ['Service', classes[t.cat] || t.cat],
          ...(meta.bridges
            ? [['Bridge sections', numberFormat(meta.bridges)] as [string, string]]
            : []),
          ...(meta.tunnels
            ? [['Tunnel sections', numberFormat(meta.tunnels)] as [string, string]]
            : []),
          ...(meta.longest > 0.25
            ? [['Longest mapped tunnel', meta.longest.toFixed(1) + ' km'] as [string, string]]
            : []),
        ]}
      />
      <Heading title="Departure days" />
      <div className="days">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => (
          <span key={i} className={t.days & (1 << ((i + 1) % 7)) ? 'chosen' : ''}>
            {label}
          </span>
        ))}
      </div>
      {final && final[1] > 0 && (
        <>
          <Heading title="Recent punctuality" />
          <div className="reliability">
            <strong>{Math.round((100 * final[4]) / final[1])}%</strong>
            <span>arrived within 15 min of schedule or earlier at {t.to}</span>
          </div>
          <p className="note">
            {final[1]} reported arrivals through {dayLabel(today(Date.parse(asof)))}. Median arrival
            was {delayLabel(final[0] || 0).toLowerCase()}.
          </p>
          {!!perf?.history?.length && (
            <div className="history">
              {perf.history.slice(-7).map(([day, delay]) => (
                <div className="split" key={day}>
                  <span>{dayLabel(today(Date.parse(day)), true)}</span>
                  <b className={delayTone(delay)}>{delayLabel(delay)}</b>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {r.fix?.passed?.length ? (
        <>
          <Heading title="Passed stations" />
          <div className="history">
            {r.fix.passed
              .slice(-6)
              .reverse()
              .map(({ code, minute }, i) => (
                <div className="split" key={i}>
                  <span>{name(code)}</span>
                  <b>{readable(minute)}</b>
                </div>
              ))}
          </div>
        </>
      ) : null}
    </>
  )
}
