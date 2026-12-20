// HTML keeps every source and licence accessible if JS is disabled.
// The viewer only needs filenames, captions and links already in the page.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import {
  photos,
  imagePath,
  licensePath,
  stationImage,
  landmarkPhotos,
  tracksidePhotos,
  enginePhotos,
  archiveNumbers,
} from '../src/core/photos.ts'

import { exampleTrains, firstView } from '../src/core/places.ts'
const lookouts = new Map(Object.entries(tracksidePhotos).map(([site, id]) => [id, site]))
// Standalone archive and fallback pages use the same local fonts as the map.
mkdirSync('public/brand', { recursive: true })
for (const family of ['inter', 'manrope']) {
  const src = 'node_modules/@fontsource-variable/' + family
  copyFileSync(
    src + '/files/' + family + '-latin-wght-normal.woff2',
    'public/brand/' + family + '.woff2',
  )
  copyFileSync(src + '/LICENSE', 'public/brand/' + family + '-licence.txt')
}

const { stations, trains } = JSON.parse(gunzipSync(readFileSync('public/data/services.bin')))
const numbers = new Set(trains.map((train) => train[0]))
const gateways = {
  gateway: 'CSMT',
  qutub: 'NDLS',
  taj: 'AGC',
  sanchi: 'SCI',
  palace: 'MYS',
  howrah: 'HWH',
  tawang: 'BHNG',
}
const bridges = {
  chenab: 'chenab',
  'chenab-work': 'chenab',
  pamban: 'pamban',
  'pamban-dusk': 'pamban',
  'pamban-old': 'pamban',
  vasai: 'vasai',
  kaveri: 'kaveri',
}
const subjects = ['Trains', 'Stations', 'Engines', 'Coaches', 'Scenery', 'Landmarks']
const detail = new Set([
  'ac1',
  'ac1-double',
  'ac3e',
  'tejas',
  'tejas-e',
  'lhb',
  'tamil',
  'sleeper-coach',
  'raj',
  'vivek-sign',
])
export function subject(id) {
  if (stationImage(id) && /^[A-Z0-9]+$/.test(id)) return 'Stations'
  if (enginePhotos.includes(id) || id === 'tejas-loco' || id === 'demu-cab') return 'Engines'
  if (detail.has(id)) return 'Coaches'
  if (landmarkPhotos.includes(id) || lookouts.has(id)) return 'Landmarks'
  if (bridges[id] || ['mandovi-view', 'zuari', 'dudhsagar'].includes(id)) return 'Scenery'
  return 'Trains'
}
const top = [
  'vb-srinagar',
  'CSMT',
  'pamban-old',
  'western',
  'wap7',
  'mandovi-view',
  'dusk-memu',
  'LKO',
  'gateway',
  'tejas-e',
  'dudhsagar',
  'howrah',
  'SBC',
  'delhi-raj',
  'wap5',
  'SINA',
  'kanya',
  'vb-sunset',
  'HWH',
  'tejas-loco',
  'kaveri',
  'MYS',
  'mandovi',
  'pamban-dusk',
  'ac1',
  'KJM',
  'taj',
  'karnataka',
  'MAS',
  'tawang',
  'vb-sbc',
  'karnataka-diesel',
]
const order = Object.keys(photos).sort((a, b) => {
  const x = top.indexOf(a),
    y = top.indexOf(b)
  if (x >= 0 || y >= 0) return (x < 0 ? Infinity : x) - (y < 0 ? Infinity : y)
  return photos[a].caption.localeCompare(photos[b].caption, 'en-IN')
})
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const link = (url, name) =>
  '<a href="' + esc(url) + '" rel="noreferrer" target="_blank">' + esc(name) + '</a>'
function stationLink(key) {
  const station = gateways[key] ?? (/^[A-Z0-9]+$/.test(key) ? key : undefined)
  if (station && stations[station]) {
    const label =
      key === 'tawang'
        ? 'Railhead · Bhalukpong'
        : gateways[key]
          ? 'Station · ' + station
          : 'Station board · ' + station
    return '<a href="/?station=' + station + '">' + label + ' ↗</a>'
  }
  if (bridges[key]) return '<a href="/?ride=' + bridges[key] + '">Ride in 3D ↗</a>'
  return archiveNumbers(key)
    .filter((n) => numbers.has(n))
    .map((num) => '<a href="/?train=' + num + '">Train ' + num + ' ↗</a>')
    .join(' ')
}
function mapLink(key) {
  const site = key === 'howrah' ? 'howrah-bridge' : lookouts.get(key)
  const train = exampleTrains[site]
  const angle = firstView(site)
  const rideLink =
    train && numbers.has(train)
      ? '<a href="/?train=' +
        train +
        '&amp;view=3d&amp;camera=' +
        angle +
        '&amp;light=day&amp;sight=' +
        site +
        '">' +
        (angle === 'window' ? 'Window seat' : 'Aerial view') +
        ' · ' +
        train +
        ' ↗</a>'
      : ''
  return [rideLink, stationLink(key)].filter(Boolean).join(' ')
}
const body = order
  .map((key) => {
    const p = photos[key]
    const title = decodeURIComponent(p.url.split('/File:').pop()).replaceAll('_', ' ')
    const source = p.credit ? ' · ' + link(p.credit, 'Original source') : ''
    const by = (p.license === 'CC0' ? '' : '© ') + esc(p.author)
    const station = stations[key],
      type = subject(key)
    const meta = [
      key,
      ...(station ? [station[2], station[5], station[6]] : []),
      ...archiveNumbers(key),
    ]
      .filter(Boolean)
      .join(' ')
    const credit = by + ' / Wikimedia Commons · ' + link(licensePath(p.license), p.license) + source
    const routes = mapLink(key)
    return (
      '<article id="' +
      key +
      '" data-type="' +
      type +
      '" data-keywords="' +
      esc(meta) +
      '">' +
      '<a class="picture" href="' +
      imagePath(key) +
      '" aria-label="View ' +
      esc(p.caption) +
      '"><img width="250" height="176" loading="lazy" decoding="async" src="' +
      imagePath(key, true) +
      '" alt="' +
      esc(p.caption) +
      '"></a>' +
      '<h2>' +
      esc(p.caption) +
      '</h2><details><summary>Photo credits</summary><div class="record"><p>' +
      credit +
      '</p><p>' +
      link(p.url, title) +
      '</p></div></details>' +
      (routes ? '<nav class="routes" aria-label="Open on map">' + routes + '</nav>' : '') +
      '</article>'
    )
  })
  .join('\n')
const selection = ['All', ...subjects]
  .map(
    (label, i) => '<button type="button" aria-pressed="' + (i === 0) + '">' + label + '</button>',
  )
  .join('')
const template = readFileSync('scripts/gallery.html', 'utf8')
const html = template
  .replaceAll('{{total}}', String(order.length))
  .replace('{{filters}}', selection)
  .replace('{{photos}}', () => body)
writeFileSync('public/photos/credits.html', html)
