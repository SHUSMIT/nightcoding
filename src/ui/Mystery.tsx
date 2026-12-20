import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Camera,
  Check,
  ChevronRight,
  CircleHelp,
  MapPin,
  Maximize2,
  Search,
  Sun,
  TrainFront,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { name, stations } from '../core/catalog'
import { stationMatches } from '../core/explore'
import { imagePath, photos, licensePath, stationImage, stationAlbum } from '../core/photos'
import { gameResult, hintLabel, nextCall, regionClue, type Puzzle } from '../core/mystery'
import { dayLabel, clock, today, MIN } from '../core/time'
import { useApp } from './controller'
import { Nameboard } from './StationSign'
import { Story } from './Story'
import { ShareResult } from './ShareResult'

function Clue({ puzzle, small = false }: { puzzle: Puzzle; small?: boolean }) {
  const [failed, fail] = useState(false)
  const id = stationImage(puzzle.code)
  const focus = puzzle.focus || 'center'
  if (!id || failed) return small ? <Camera size={22} /> : <p className="clue-alt">{puzzle.alt}</p>
  return (
    <img
      src={imagePath(id, small)}
      alt={small ? '' : puzzle.alt}
      decoding="async"
      loading={small ? 'lazy' : 'eager'}
      onError={() => fail(true)}
      style={{
        objectPosition: focus,
        transformOrigin: focus,
        transform: 'scale(' + (puzzle.zoom || 1) + ')',
      }}
    />
  )
}

export function DailyPhoto() {
  const a = useApp()
  const { puzzle, progress, day } = a.mystery
  const done = progress.guess
  return (
    <button
      className="daily-photo"
      onClick={() => a.showMystery()}
      aria-label={done ? 'View mystery station result' : 'Play mystery station'}
    >
      <span className="daily-frame">
        <Clue small key={day} puzzle={puzzle} />
      </span>
      <span className="daily-caption">
        <span>
          {done ? <Check size={13} /> : <Camera size={13} />}{' '}
          {done ? 'Played today' : 'Daily photo'}
        </span>
        <strong>{done ? gameResult(done, puzzle.code) : 'Mystery station'}</strong>
      </span>
      <span className="daily-play">
        {done ? 'Result' : 'Play'}
        <ChevronRight size={14} />
      </span>
    </button>
  )
}

export function InspectClue() {
  const a = useApp()
  const { puzzle } = a.mystery
  const [zoom, change] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => {
      const el = viewport.current
      if (el)
        el.scrollTo((el.scrollWidth - el.clientWidth) / 2, (el.scrollHeight - el.clientHeight) / 2)
    })
    return () => cancelAnimationFrame(id)
  }, [zoom])
  return (
    <>
      <div
        className="clue-inspector"
        ref={viewport}
        tabIndex={0}
        aria-label="Photo detail"
        role="region"
      >
        <div className="clue-photo" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}>
          <Clue puzzle={puzzle} />
        </div>
      </div>
      <div className="clue-zoom">
        <button
          className="icon"
          aria-label="Zoom out of clue"
          disabled={zoom === 1}
          onClick={() => change(zoom - 1)}
        >
          <ZoomOut size={18} />
        </button>
        <span aria-live="polite">{zoom}×</span>
        <button
          className="icon"
          aria-label="Zoom into clue"
          disabled={zoom === 3}
          onClick={() => change(zoom + 1)}
        >
          <ZoomIn size={18} />
        </button>
      </div>
      <p className="clue-description">{puzzle.alt}</p>
      <Credit puzzle={puzzle} solved={false} />
    </>
  )
}

export function MysteryMapTools() {
  const { mystery, back } = useApp()
  return (
    <div className="map-top delay-map-top mystery-map-top">
      <div className="surface delay-mode">
        <Camera size={17} />
        <b>Mystery station</b>
        <span>{dayLabel(mystery.day)}</span>
      </div>
      <button className="surface exit-delay" onClick={back} aria-label="Close mystery station">
        <X size={17} />
        Close
      </button>
    </div>
  )
}

function Credit({ puzzle, solved }: { puzzle: Puzzle; solved: boolean }) {
  const id = stationImage(puzzle.code)
  if (!id) return null
  const photo = photos[id]
  return (
    <details className="clue-credit">
      <summary>Photo credit{!solved && ' · may reveal the answer'}</summary>
      <p>
        <a href={photo.url} target="_blank" rel="noreferrer">
          {photo.author} · Wikimedia Commons <ArrowUpRight size={11} />
        </a>{' '}
        ·{' '}
        <a href={licensePath(photo.license)} target="_blank" rel="noreferrer">
          {photo.license}
        </a>
        . Cropped for the puzzle.
      </p>
    </details>
  )
}

function Guess() {
  const a = useApp()
  const { mystery: m } = a
  const { pick, hints } = m.progress
  const [term, setTerm] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const results = useMemo(() => stationMatches(term, 6), [term, a.complete])
  const options = m.marks?.options || []
  const select = (code: string) => {
    setTerm('')
    field.current?.blur()
    a.guessStation(code, true)
  }
  const clear = () => {
    m.choose()
    setTerm('')
    if (hints === 2) a.setView({ kind: 'home' })
    else requestAnimationFrame(() => field.current?.focus())
  }
  return (
    <>
      {pick ? (
        <div className="mystery-pick" aria-live="polite">
          <div>
            <MapPin size={17} />
            <strong>{name(pick)}</strong>
            <span>{pick}</span>
            <button className="icon" onClick={clear} aria-label="Change my guess">
              <X size={16} />
            </button>
          </div>
          <button className="primary" onClick={a.confirmMystery}>
            Confirm my guess <ChevronRight size={17} />
          </button>
        </div>
      ) : (
        <>
          <form
            className="delay-search mystery-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              if (results[0]) select(results[0])
            }}
          >
            <Search size={16} />
            <input
              type="search"
              autoComplete="off"
              ref={field}
              aria-label="Search for a mystery station guess"
              placeholder="Search by station or code"
              onFocus={() => a.small && a.setSnap('full')}
              onChange={(e) => setTerm(e.target.value)}
              value={term}
            />
          </form>
          {term.trim() && (
            <div className="mystery-results">
              {!results.length && <p role="status">No match. Try a city or a station code.</p>}
              {results.map((code) => (
                <button key={code} onClick={() => select(code)}>
                  <b>{code}</b>
                  <span>{name(code)}</span>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {!term.trim() && (
        <>
          <div className="hint-actions" aria-live="polite">
            {hints ? (
              <span>
                <Sun size={14} /> {regionClue(m.puzzle.code)}
              </span>
            ) : (
              <span>Tap the map or search above.</span>
            )}
            {hints < 2 && (
              <button
                className="text-btn"
                onClick={() => {
                  m.hint()
                  if (hints === 1) a.setView({ kind: 'home' })
                  if (a.small) a.setSnap('full')
                }}
              >
                <CircleHelp size={14} />
                {hints ? 'Show 4 options' : 'Get a hint'}
              </button>
            )}
          </div>
          {options.length > 0 && (
            <div className="mystery-options">
              {options.map((code, i) => (
                <button key={code} onClick={() => select(code)} aria-pressed={pick === code}>
                  <b>{'ABCD'[i]}</b>
                  {name(code)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <p className="mystery-footnote">One guess per day. The next photo arrives at midnight IST.</p>
    </>
  )
}

function NextTrain({ code }: { code: string }) {
  const a = useApp()
  const now = Date.now()
  const minute = Math.floor(now / MIN)
  const next = useMemo(() => nextCall(code, now), [code, minute, a.complete])
  if (!next) return null
  const train = next.train
  const date = today(next.at) === today(now) ? '' : dayLabel(today(next.at)) + ' · '
  return (
    <button
      className="mystery-next"
      onClick={() => {
        if (!a.clock.live) a.goNow()
        a.select(train, next.day)
      }}
    >
      <TrainFront size={20} />
      <span>
        <small>
          Next scheduled {next.arrival ? 'arrival' : 'departure'} · {date}
          {clock(next.at)} IST
        </small>
        <strong>
          {train.num} · {next.arrival ? 'From ' + train.from : 'To ' + train.to}
        </strong>
      </span>
      <ChevronRight size={16} />
    </button>
  )
}

function Reveal({ guess }: { guess: string }) {
  const a = useApp()
  const { puzzle, day, progress, current } = a.mystery
  const { code } = puzzle
  const score = gameResult(guess, code)
  return (
    <>
      <div className="mystery-result" role="status">
        <div>
          <strong>{score}</strong>
          <span>{hintLabel(progress.hints)}</span>
        </div>
        <p>
          {guess === code
            ? 'You recognised ' + name(code) + '.'
            : 'You picked ' + name(guess) + '. Distance is as the crow flies.'}
        </p>
      </div>
      <div className="mystery-actions">
        <button className="secondary" onClick={() => a.openStation(code)}>
          <MapPin size={15} /> Station board
        </button>
        <ShareResult day={day} score={score} hints={progress.hints} />
      </div>
      <NextTrain code={code} />
      <Story code={code} />
      {day === current ? (
        <p className="mystery-footnote">A new station arrives at midnight IST.</p>
      ) : (
        <button className="wide-link" onClick={() => a.showMystery()}>
          Today’s mystery station <ChevronRight size={15} />
        </button>
      )}
    </>
  )
}

export function MysteryPanel() {
  const a = useApp()
  const { puzzle, progress } = a.mystery
  const { guess } = progress
  if (!a.complete || !stations[puzzle.code])
    return (
      <div className="delay-status" role="status">
        {a.phase === 'offline'
          ? 'The full timetable is needed to play.'
          : 'Getting the station list…'}
      </div>
    )
  return (
    <section className="mystery-game">
      <div className="mystery-heading">
        <h2>{guess ? 'Station revealed' : 'Which station is this?'}</h2>
        <span>{guess ? 'Result' : '1 guess'}</span>
      </div>
      <div className={'clue-photo' + (guess ? ' station-head solved' : '')}>
        {guess ? (
          <>
            <button
              aria-label="Open station photograph"
              onClick={() => a.openPhotos(stationAlbum(puzzle.code))}
            >
              <Clue puzzle={{ ...puzzle, zoom: 1, focus: 'center' }} />
            </button>
            <div className="enamel-wrap">
              <Nameboard code={puzzle.code} />
            </div>
          </>
        ) : (
          <button
            aria-label="Inspect photo clue"
            className="clue-inspect"
            onClick={() => a.show('clue')}
          >
            <Clue puzzle={puzzle} />
            <Maximize2 size={15} />
          </button>
        )}
      </div>
      {guess ? <Reveal guess={guess} /> : <Guess />}
      {!guess && (
        <details className="clue-credit">
          <summary>Describe the photo</summary>
          <p>{puzzle.alt}</p>
        </details>
      )}
      <Credit puzzle={puzzle} solved={!!guess} />
    </section>
  )
}
