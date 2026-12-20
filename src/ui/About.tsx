import { type ReactNode } from 'react'
import {
  Box,
  ChevronRight,
  Compass,
  Keyboard,
  Layers,
  Milestone,
  Share,
  TrainFront,
  Satellite,
} from 'lucide-react'
import { asof, numberFormat, since, stationList, trains } from '../core/catalog'
import { dayLabel, today } from '../core/time'
import { useApp } from './controller'
import { Wordmark } from '../Wordmark'

function SatelliteCredit({ year }: { year: 2016 | 2025 }) {
  return year === 2025 ? (
    <p>
      Contains modified Copernicus Sentinel data (2025). We combine and colour-correct the visible
      bands of the{' '}
      <Link to="https://source.coop/tge-labs/sentinel-2-quarterly-cloudless-mosaics">
        Sentinel-2 quarterly mosaics
      </Link>{' '}
      from the Copernicus Data Space, via Taylor Geospatial.
    </p>
  ) : (
    <p>
      <Link to="https://cloudless.eox.at">EOxCloudless</Link> by{' '}
      <Link to="https://eox.at/">EOX IT Services GmbH</Link> (Contains modified Copernicus Sentinel
      data 2016). Draped over terrain under{' '}
      <Link to="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>.
    </p>
  )
}

function Link({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a href={to} rel="noreferrer" target="_blank">
      {children}
    </a>
  )
}
export function About() {
  const a = useApp()
  return (
    <div className="about">
      <div className="about-id">
        <img src="/radar.svg" alt="" width="42" height="42" />
        <div>
          <Wordmark />
        </div>
        <button
          className="icon subtle"
          aria-label="Share FindTrainRealTime"
          title="Share FindTrainRealTime"
          onClick={() => a.show('invite')}
        >
          <Share size={18} />
        </button>
      </div>
      <div className="coverage-stats">
        <span>
          <b>{numberFormat(trains.length)}</b> services
        </span>
        <span>
          <b>{numberFormat(stationList.length)}</b> stations
        </span>
      </div>
      <h3>How the map works</h3>
      <p>
        We place each train on its route using the timetable and recent arrival patterns. Speed
        follows the time and distance between stops. Dots on a route mean we couldn’t match that
        section to a track.
      </p>
      <p>
        Selecting an eligible running train checks Where Is My Train via{' '}
        <Link to="https://loko.devh.in/docs">Loko</Link>. Use refresh for another check. A tick
        marks a reported time. Positions between reports and train speeds are estimates. Nearby
        ranks possible matches. Unreported delays and cancellations can change the result. Confirm
        travel plans on <Link to="https://enquiry.indianrail.gov.in/mntes/">NTES</Link>.
      </p>
      <p>
        Timetable built from runs between {dayLabel(today(Date.parse(since)))} and{' '}
        {dayLabel(today(Date.parse(asof)))} {asof.slice(0, 4)}, plus regional timetables. Newly
        introduced trains, diversions and one-off changes can be missing. We refresh this snapshot
        manually. If a train is missing, try looking up its number.
      </p>
      <p>
        Zoom in or filter by Suburban to see local trains. Some parcel services are included.
        Freight coverage is partial. Coach formations can change. The 3D trains, platforms and
        scenery are reconstructions based on mapped tracks, elevation, satellite imagery and
        building outlines.
      </p>
      <h3>Sources & credits</h3>
      <p>
        <Link to="https://huggingface.co/datasets/pjay-in/indian-railways-delays">
          pjay-in’s NTES archive
        </Link>{' '}
        (CC BY 4.0), processed for service days, times and punctuality.{' '}
        <Link to="https://wr.indianrailways.gov.in/">Western Railway</Link>,{' '}
        <Link to="https://github.com/reclaimchennai/India_GTFS">India GTFS</Link>,{' '}
        <Link to="/mumbai-licence.txt">Mumbai data licence</Link>,{' '}
        <Link to="https://github.com/datameet/railways">DataMeet</Link> and{' '}
        <Link to="https://github.com/yashveeeeeeer/india-geodata">India Geodata</Link>.
      </p>
      <p>
        © <Link to="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</Link>{' '}
        (ODbL), via <Link to="https://download.geofabrik.de/asia/india.html">Geofabrik</Link>,{' '}
        <Link to="https://openfreemap.org/">OpenFreeMap</Link>,{' '}
        <Link to="https://openmaptiles.org/">OpenMapTiles</Link>, Natural Earth.{' '}
        <Link to="https://registry.opendata.aws/terrain-tiles/">Mapzen terrain</Link> ·{' '}
        <Link to="/terrain-credits.txt">Terrain credits</Link>.
      </p>
      <SatelliteCredit year={2025} />
      <SatelliteCredit year={2016} />
      <p>
        India outline ©{' '}
        <Link to="https://surveyofindia.gov.in/pages/outline-maps-of-india">Survey of India</Link>.
        The map shows India’s official territorial claims. The boundary is generalised for display.
      </p>
      <p>
        <Link to="/data/wayside.txt">Station layouts and landmarks</Link> ·{' '}
        <Link to="/data/README.txt">Rail data and licence terms</Link> ·{' '}
        <Link to="/photos/credits.html">Photo credits</Link> ·{' '}
        <Link to="/third-party-licences.txt">Software credits</Link>
      </p>
      <h3>Privacy</h3>
      <p>
        Saved trains, searches, settings, Rail Passport journeys and puzzle progress stay in your
        browser. Your annual ticket shows totals. You can choose to include the station codes for
        your longest ride. A shared puzzle ticket includes the date, result and number of hints.
        Nearby matching runs on your device. Map providers receive tile requests for the area you
        view. If enabled, Cloudflare Web Analytics measures visits and page performance. Checks send
        the selected train, date or station codes to the report provider.
      </p>
      {!a.small && (
        <button className="wide-link" onClick={() => a.show('shortcuts')}>
          <Keyboard size={16} />
          Keyboard shortcuts <ChevronRight size={16} />
        </button>
      )}
    </div>
  )
}
export function Shortcuts() {
  return (
    <div className="shortcut-list">
      {[
        ['/', 'Search trains or stations'],
        ['Esc', 'Go back or close'],
        ['R', 'Show whole route'],
        ['F', 'Follow train'],
        ['3', 'Enter or leave 3D'],
        ['T', 'Change map time'],
        ['D', 'Toggle dark mode'],
      ].map(([k, v]) => (
        <div key={k} className="split">
          <span>{v}</span>
          <kbd>{k}</kbd>
        </div>
      ))}
      <p className="note">
        Click a selected train again to clear it. Right-click or long-press a point on the map to
        see passing trains.
      </p>
    </div>
  )
}
export function SceneInfo() {
  const a = useApp()
  const service = a.selected
  if (!service) return null
  const here = a.scenery
  const feature = a.adventure
  const status = (value: boolean | undefined, yes: string, no: string) =>
    value === undefined ? 'Loading…' : value ? yes : no
  return (
    <div className="scene-info">
      <div className="chapter-route">
        <b>{service.train.num}</b>
        <span>{feature?.title ?? service.train.name}</span>
      </div>
      <p>
        {feature
          ? 'This scenic replay follows the railway at a real crossing. We modelled the bridge, banks and skyline for this ride.'
          : 'This is a 3D reconstruction. These details reflect the area around the train.'}
      </p>
      <dl>
        <div>
          <dt>
            <TrainFront />
            Route
          </dt>
          <dd>{service.match ? 'Mapped track' : 'Approximate path'}</dd>
        </div>
        <div>
          <dt>
            <Layers />
            Terrain
          </dt>
          <dd>{status(here?.elevation, 'Elevation data', 'Illustrated')}</dd>
        </div>
        <div>
          <dt>
            <Satellite />
            Satellite
          </dt>
          <dd>
            {here
              ? here.satellite
                ? 'Sentinel-2 · ' + here.satellite
                : 'Illustrated ground'
              : 'Loading…'}
          </dd>
        </div>
        {feature ? (
          <div>
            <dt>
              <Box />
              Surroundings
            </dt>
            <dd>Hand-built scene</dd>
          </div>
        ) : (
          <>
            <div>
              <dt>
                <Compass />
                Local map
              </dt>
              <dd>{status(here?.streets, 'OpenStreetMap', 'Illustrated')}</dd>
            </div>
            <div>
              <dt>
                <Box />
                Buildings
              </dt>
              <dd>
                {here
                  ? here.buildings
                    ? numberFormat(here.buildings) +
                      ' mapped ' +
                      (here.buildings === 1 ? 'outline' : 'outlines')
                    : 'No mapped outlines'
                  : 'Loading…'}
              </dd>
            </div>
            {!!(here?.platforms || here?.illustratedPlatforms || here?.footbridges) && (
              <div>
                <dt>
                  <Milestone />
                  Stations
                </dt>
                <dd>
                  {!!here?.platforms && (
                    <span>
                      {here.platforms} mapped {here.platforms === 1 ? 'platform' : 'platforms'}
                    </span>
                  )}
                  {!!here?.footbridges && (
                    <span>
                      {here.footbridges} mapped{' '}
                      {here.footbridges === 1 ? 'footbridge' : 'footbridges'}
                    </span>
                  )}
                  {!!here?.illustratedPlatforms && <span>Illustrated platforms</span>}
                </dd>
              </div>
            )}
          </>
        )}
      </dl>
      {here?.satellite && <SatelliteCredit year={here.satellite} />}
      {!!here?.landmarks?.length && <p>Modelled nearby · {here.landmarks.join(' · ')}</p>}
      {here?.tracks && <p>Nearby tracks and sidings follow mapped rail lines.</p>}
      {!!here?.illustratedBuildings && (
        <p>
          The local map is unavailable. We added {numberFormat(here.illustratedBuildings)}{' '}
          {here.illustratedBuildings === 1 ? 'building' : 'buildings'} as scenery.
        </p>
      )}
      <p>
        The window follows the first coach. Terrain is smoothed near the track. The train’s
        position, platform choice and building heights are approximate. Trees, people, lighting and
        façades are illustrated. A nearby landmark may be hidden by buildings.
      </p>
      <button className="source-link" onClick={() => a.show('about')}>
        Sources &amp; credits <ChevronRight size={15} />
      </button>
    </div>
  )
}
