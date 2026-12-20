import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Box,
  Camera,
  ChevronDown,
  MapPin,
  Moon,
  Route,
  TrainFront,
} from 'lucide-react'
import { asof, name, numbered, stations, type Train } from '../core/catalog'
import { stationStory, trainStory } from '../core/stories'
import { stationAlbum, trainAlbum, crossingPhotos, frames } from '../core/photos'
import { adventures } from '../core/rides'
import { dayLabel, fmt, today } from '../core/time'
import { useApp } from './controller'

export function Story({ code, train, day }: { code?: string; train?: Train; day?: number }) {
  const a = useApp()
  const [open, toggle] = useState(false)
  const story = useMemo(
    () =>
      code ? stationStory(code) : train && day !== undefined ? trainStory(train, day) : undefined,
    [code, train, day, a.complete],
  )
  if (!story) return null
  const historical = !!story.source
  const target = story.train && numbered.get(story.train)
  const station = story.station && stations[story.station] ? story.station : undefined
  const ride = story.ride && adventures.find((v) => v.slug === story.ride)
  const photo = ride
    ? frames(ride.title, crossingPhotos[ride.slug] || [])
    : code
      ? stationAlbum(code)
      : train
        ? trainAlbum(train).filter((frame) => frame.subject === 'Service archive')
        : []
  const label = historical ? 'Railway story' : 'From the timetable'
  return (
    <section className="rail-story" aria-label={label}>
      <button
        className="story-main"
        onClick={() => {
          toggle(!open)
          if (!open && a.small) a.setSnap('full')
        }}
        aria-expanded={open}
      >
        <span className="story-tag">
          {historical ? <BookOpen size={14} /> : <Route size={14} />}
          {label}
        </span>
        <ChevronDown size={15} />
        <span className="story-line">{story.text}</span>
      </button>
      {open && (
        <div className="story-more">
          {story.note && <p>{story.note}</p>}
          {story.midnights && (
            <div className="story-departures story-midnights">
              {story.midnights.map((entry) => (
                <button
                  key={entry.day}
                  onClick={() => a.openStation(entry.station)}
                  aria-label={
                    dayLabel(entry.day) + ', ' + entry.where + '. Open ' + name(entry.station)
                  }
                >
                  <Moon size={14} />
                  {dayLabel(entry.day)}
                  <span>{entry.where}</span>
                  <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          )}
          {target && story.departures && (
            <div className="story-departures">
              {story.departures.map((origin) => (
                <button key={origin} onClick={() => a.select(target, origin)}>
                  <TrainFront size={14} />
                  {target.num}{' '}
                  <span>
                    {dayLabel(origin, true)} · {fmt(target.stops[0][2])}
                  </span>
                  <ArrowUpRight size={13} />
                </button>
              ))}
            </div>
          )}
          <div className="story-links">
            {ride && !a.flat && (
              <button onClick={() => a.ride(ride, { angle: 'side', mode: 'day' })}>
                <Box size={14} /> Ride in 3D
              </button>
            )}
            {target && !story.departures && (
              <button onClick={() => a.select(target)}>
                <TrainFront size={14} /> Explore {target.num}
              </button>
            )}
            {station && (
              <button onClick={() => a.openStation(station)}>
                <MapPin size={14} />
                {name(station)}
              </button>
            )}
            {historical && !!photo.length && (
              <button onClick={() => a.openPhotos(photo)}>
                <Camera size={14} /> View photo
              </button>
            )}
            {historical && train && !station && !target && !ride && !photo.length && (
              <button onClick={a.fullRoute}>
                <Route size={14} /> See route
              </button>
            )}
          </div>
          {story.source ? (
            <a className="story-cite" href={story.source.url} rel="noreferrer" target="_blank">
              Source · {story.source.publisher}
              <ArrowUpRight size={12} />
            </a>
          ) : (
            <span className="story-cite">
              FindTrainRealTime timetable · {dayLabel(today(Date.parse(asof)))} {asof.slice(0, 4)}
            </span>
          )}
        </div>
      )}
    </section>
  )
}
