import { useEffect, useState, type ReactNode, type CSSProperties } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Info,
  Monitor,
  Moon,
  Pause,
  RotateCcw,
  Sun,
  TrainFront,
} from 'lucide-react'
import { classes, groups, numberFormat } from '../core/catalog'
import { clock, dayLabel, today, MIN, start, DAY } from '../core/time'
import { useApp } from './controller'
import { Heading } from './common'

function Switch({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: () => void
  children: ReactNode
}) {
  return (
    <button className="switch-row" role="switch" aria-checked={checked} onClick={onChange}>
      {children}
      <i />
    </button>
  )
}
export function MapLayers() {
  const a = useApp()
  return (
    <>
      <div className="theme-pick">
        {(
          [
            ['light', 'Light', Sun],
            ['dark', 'Dark', Moon],
            ['system', 'System', Monitor],
          ] as const
        ).map(([mode, label, Icon]) => (
          <button
            key={mode}
            aria-pressed={a.settings.mode === mode}
            onClick={() => a.updateMap({ mode })}
          >
            <Icon size={20} />
            {label}
          </button>
        ))}
      </div>
      <Heading title="Map layers" />
      <Switch
        checked={!!a.delays.pins}
        onChange={() => {
          a.show(undefined)
          if (a.delays.pins) a.home()
          else a.showDelays()
        }}
      >
        Station delays
      </Switch>
      {(
        [
          ['rail', 'Rail network'],
          ['stations', 'Railway stations'],
          ['labels', 'Place names'],
          ['relief', 'Terrain shading'],
          ['buildings', '3D buildings'],
        ] as const
      ).map(([key, label]) => (
        <Switch
          key={key}
          checked={a.settings[key]}
          onChange={() => a.updateMap({ [key]: !a.settings[key] })}
        >
          {label}
        </Switch>
      ))}
      <Heading title="Map key" />
      <div className="map-key">
        <div>
          <i className="key-route" />
          Rail route
        </div>
        <div>
          <i className="key-complete" />
          Travelled
        </div>
        <div>
          <i className="key-gap" />
          Track unknown
        </div>
        <div>
          <i className="key-state" />
          State border
        </div>
        <div>
          <i className="key-border" />
          Country border
        </div>
        <div>
          <i className="key-station" />
          Station
        </div>
        <div>
          <i className="key-station junction" />
          Junction
        </div>
        <div>
          <i className="key-station terminal" />
          Terminal
        </div>
        <div>
          <i className="key-station halt" />
          Halt
        </div>
        <div>
          <i className="key-station busy" />
          Major station
        </div>
      </div>
      <p className="note">
        Major stations appear first. Larger symbols mark stations with more scheduled services or a
        higher railway grade. Zoom in for smaller stops.
      </p>
      <button className="wide-link" onClick={() => a.show('about')}>
        <Info size={16} />
        About this map <ChevronRight size={16} />
      </button>
    </>
  )
}

export function Filters() {
  const a = useApp()
  const counts = groups.map((_, i) => a.all.filter((r) => r.train.group === i).length)
  const all = a.allowed.length === groups.length
  const chosen = (i: number) => !all && a.allowed.includes(i)
  return (
    <>
      <div className="split filter-heading">
        <span>
          {all
            ? 'All train types'
            : a.allowed.length === 1
              ? '1 type selected'
              : a.allowed.length + ' types selected'}
        </span>
        <button className="text-btn" onClick={a.clearFilters}>
          Reset all
        </button>
      </div>
      <div className="filter-groups">
        {groups.map((g, i) => (
          <button
            key={i}
            aria-pressed={chosen(i)}
            onClick={() => a.toggleGroup(i)}
            style={{ '--service': g.color } as CSSProperties}
          >
            <i>{chosen(i) ? <Check size={12} /> : null}</i>
            <span>{g.name}</span>
            <small>{counts[i]}</small>
          </button>
        ))}
      </div>
      <div className="line-select">
        <label htmlFor="service-kind">Service</label>
        <select
          id="service-kind"
          value={a.cat}
          onChange={(e) => {
            const v = e.target.value
            a.clearFilters()
            a.setCat(v)
          }}
        >
          <option value="">All types</option>
          {Object.entries(classes).map(([code, label]) => (
            <option value={code} key={code}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <Switch checked={a.onlyMoving} onChange={() => a.setOnlyMoving(!a.onlyMoving)}>
        Moving trains only
      </Switch>
      <label className="speed-slider">
        <span className="split">
          Minimum speed <b>{a.speed} km/h</b>
        </span>
        <input
          aria-label="Minimum speed"
          type="range"
          min="0"
          max="160"
          step="5"
          value={a.speed}
          onChange={(e) => a.setSpeed(+e.target.value)}
        />
      </label>
      <p className="note">
        Pick one or more train types to filter the map. Tap a numbered circle to see the trains in
        that area.
      </p>
      <button className="primary wide" onClick={() => a.show(undefined)}>
        Show {numberFormat(a.runs.length)} trains
      </button>
    </>
  )
}
export function Counts() {
  const a = useApp()
  const list = groups
    .map((g, i) => ({ ...g, i, n: a.all.filter((r) => r.train.group === i).length }))
    .sort((x, y) => y.n - x.n)
  return (
    <>
      <p className="big-number">{numberFormat(a.all.length)}</p>
      <p className="lead">
        Estimated runs at {clock(a.now)} IST on {dayLabel(a.day)}, including halts. Two departures
        of the same train can overlap. Unreported cancellations can still appear.
      </p>
      {(a.scope || a.filtered) && (
        <p className="note">
          {numberFormat(a.runs.length)} match your current {a.scope ? 'search' : 'filters'}.
        </p>
      )}
      <div className="counts-bars">
        {list.map((x) => (
          <button
            key={x.i}
            onClick={() => {
              a.clearFilters()
              a.setOnly(x.i)
              a.show(undefined)
            }}
          >
            <i style={{ background: x.color }} />
            {x.name}
            <span>
              <i style={{ width: (100 * x.n) / (list[0]?.n || 1) + '%', background: x.color }} />
            </span>
            <b>{numberFormat(x.n)}</b>
          </button>
        ))}
      </div>
      <p className="note">
        This is a timetable-based count for the services we cover. The map hides overlapping markers
        as you zoom out. A train may have multiple departures on the move at once.
      </p>
      <button className="wide-link" onClick={() => a.navigate({ kind: 'rank', sort: 'parcel' })}>
        <TrainFront size={16} />
        Explore parcel services <ChevronRight size={16} />
      </button>
      <button className="wide-link" onClick={() => a.show('about')}>
        <Info size={16} />
        Data and coverage <ChevronRight size={16} />
      </button>
    </>
  )
}
const speeds = [0, 1, 10, 60, 300]
export function TimeControls() {
  const a = useApp()
  const day = a.day
  const [date, setDate] = useState(day)
  useEffect(() => {
    setDate(day)
  }, [day])
  const set = (v: number) => {
    setDate(today(v))
    a.changeTime(v)
  }
  const minute = Math.min(1439, Math.max(0, Math.floor((a.now - start(date)) / MIN)))
  return (
    <>
      <div className="clock-page">
        <div className="split">
          <button className="icon" aria-label="Previous day" onClick={() => set(a.now - DAY)}>
            <ArrowLeft size={17} />
          </button>
          <div>
            <strong>
              {clock(a.now)} <small>IST</small>
            </strong>
            <span>{dayLabel(day, true)}</span>
          </div>
          <button className="icon" aria-label="Next day" onClick={() => set(a.now + DAY)}>
            <ArrowRight size={17} />
          </button>
        </div>
        <input
          aria-label="Map time of day"
          type="range"
          min="0"
          max="1439"
          step="1"
          value={minute}
          onChange={(e) => a.changeTime(start(date) + Number(e.target.value) * MIN)}
        />
        <div className="split">
          <span>00:00</span>
          <span>12:00</span>
          <span>23:59</span>
        </div>
      </div>
      <Heading title="Playback speed" />
      <div className="segmented full">
        {speeds.map((n) => (
          <button
            key={n}
            className={!a.clock.live && a.clock.rate === n ? 'chosen' : ''}
            aria-label={n ? 'Play at ' + n + 'x' : 'Pause'}
            onClick={() => a.changeRate(n)}
          >
            {!n ? <Pause size={15} /> : n + '×'}
          </button>
        ))}
      </div>
      <p className="note">
        Preview scheduled journeys at any time of day. Past times show a simulation of the
        timetable.
      </p>
      <button
        className="primary wide"
        onClick={() => {
          a.goNow()
          a.show(undefined)
        }}
      >
        <RotateCcw size={15} />
        Back to now
      </button>
    </>
  )
}
