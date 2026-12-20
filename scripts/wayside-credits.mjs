// The app compiles the small lookup tables into JavaScript. Offer the
// underlying derivative geographic databases separately in machine-readable form.
import { writeFileSync } from 'node:fs'
import { sites } from '../src/core/places.ts'
import rivers from '../src/core/waters.json' with { type: 'json' }

const catalogue = {
  attribution: '© OpenStreetMap contributors via Geofabrik',
  license: 'https://opendatacommons.org/licenses/odbl/1-0/',
  coordinates: 'WGS84 longitude and latitude in decimal degrees',
  places: sites.map(({ id, title, code, point, heading }) => ({ id, title, code, point, heading })),
  rivers,
}
writeFileSync('public/data/wayside.json', JSON.stringify(catalogue) + '\n')
