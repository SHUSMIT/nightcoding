import qrcode from 'qrcode-generator'
import {
  name,
  numberFormat,
  stationTrains,
  stations,
  stationRole,
  type Train,
} from '../core/catalog'
import { shortName } from '../core/sights'
import { dayLabel, fmt, duration } from '../core/time'
import { hintLabel } from '../core/mystery'
import type { Adventure } from '../core/rides'
import type { ticketFigures } from '../core/passport'

export type CardInfo = {
  train?: Train
  station?: string
  day: number
  scene?: Adventure
  dark: boolean
  href: string
  mystery?: { score: string; hints: number }
  passport?: ReturnType<typeof ticketFigures>
}

async function image(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}
async function cover(dark: boolean, poster: SVGSVGElement | null) {
  if (!poster) return image('/art/india-by-rail' + (dark ? '-night' : '') + '.jpg')
  const art = poster.cloneNode(true) as SVGElement
  art.setAttribute('width', '1080')
  art.setAttribute('height', '480')
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(art)], { type: 'image/svg+xml' }),
  )
  try {
    return await image(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Render locally. Only a public train, station or scenic link is encoded.
// The times on a journey card are the scheduled times, so it can be kept.
export async function postcard(
  { train: t, station, day, scene, dark, href, mystery, passport }: CardInfo,
  poster: SVGSVGElement | null,
) {
  const [hero, mark] = await Promise.all([
    cover(dark, poster),
    image('/brand/findtrainrealtime-dark.svg'),
    document.fonts.load('750 44px "Inter Variable"'),
    document.fonts.load('800 64px "Manrope Variable"'),
  ])
  const canvas = document.createElement('canvas')
  const w = (canvas.width = 1080),
    h = (canvas.height = 1080)
  const c = canvas.getContext('2d')!
  const ink = '#0a2648',
    secondary = '#486584',
    blue = '#095ccf',
    paper = '#fffcf5',
    orange = '#ff671d'
  function rect(x: number, y: number, width: number, height: number, fill: string, radius = 0) {
    c.beginPath()
    if (radius) c.roundRect(x, y, width, height, radius)
    else c.rect(x, y, width, height)
    c.fillStyle = fill
    c.fill()
  }
  function text(
    label: string,
    x: number,
    y: number,
    limit: number,
    sz: number,
    weight = 630,
    fill = ink,
    align: CanvasTextAlign = 'left',
    heading = false,
  ) {
    c.textAlign = align
    c.fillStyle = fill
    c.textBaseline = 'middle'
    const font = (n: number) =>
      weight + ' ' + n + 'px "' + (heading ? 'Manrope' : 'Inter') + ' Variable", sans-serif'
    c.font = font(sz)
    if ('letterSpacing' in c) c.letterSpacing = sz > 50 ? '-1.8px' : '-0.4px'
    const measured = c.measureText(label).width
    if (measured > limit) c.font = font(Math.max(sz * 0.68, Math.floor((sz * limit) / measured)))
    c.fillText(label, x, y, limit)
  }
  function line(x: number, y: number, to: number, y2: number, tone: string, thickness: number) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(to, y2)
    c.strokeStyle = tone
    c.lineWidth = thickness
    c.stroke()
  }
  function dot(x: number, y: number, r: number, fill: string) {
    c.fillStyle = fill
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  const head = 438
  rect(0, 0, w, h, paper)
  const hr = (w * hero.naturalHeight) / hero.naturalWidth
  c.drawImage(hero, 0, Math.min(0, (head - hr) * 0.26), w, hr)
  const dim = c.createLinearGradient(0, head * 0.49, 0, head)
  dim.addColorStop(0, 'rgba(1,17,49,0)')
  dim.addColorStop(0.62, 'rgba(1,17,49,.60)')
  dim.addColorStop(1, 'rgba(1,17,49,.94)')
  c.fillStyle = dim
  c.fillRect(0, 0, w, head)
  rect(0, head, w, h - head, paper)
  c.drawImage(mark, 54, 323, 364, 73)
  text(
    passport
      ? 'RAIL PASSPORT'
      : mystery
        ? 'MYSTERY STATION'
        : scene
          ? 'SCENIC RIDE'
          : station
            ? 'STATION POSTCARD'
            : 'INDIA BY RAIL',
    1024,
    370,
    510,
    26,
    660,
    '#f8fbfd',
    'right',
  )
  rect(0, head, w, 8, orange)
  if (passport) {
    // The image receives only the figures in the preview. The QR always
    // opens a blank entry point into the recipient's own passport.
    text(passport.year + '   /   MY YEAR BY RAIL', 56, 514, 490, 33, 750, blue)
    text(numberFormat(passport.km) + ' km', 50, 614, 960, 126, 820, ink, 'left', true)
    line(56, 700, 1024, 700, '#d1dbe5', 2)
    const fields = [
      [numberFormat(passport.journeys), passport.journeys === 1 ? 'Journey' : 'Journeys'],
      [numberFormat(passport.stations), 'Stations visited'],
      [numberFormat(passport.longest) + ' km', 'Longest ride'],
    ]
    for (const [i, [value, caption]] of fields.entries()) {
      const x = [56, 352, 710][i]
      if (i) line(x - 45, 738, x - 45, 818, '#d1dbe5', 2)
      text(value, x, 757, 295, 52, 810, ink, 'left', true)
      text(caption, x, 810, 295, 30, 605, secondary)
    }
    if (passport.route) text(passport.route, 1024, 514, 500, 32, 730, blue, 'right')
  } else if (mystery) {
    // Neither the original photo nor any station identifiers appear in a result.
    rect(56, 493, 968, 224, ink, 12)
    rect(63, 500, 954, 210, '#ffcd30', 7)
    for (const x of [79, 1001]) for (const y of [517, 693]) dot(x, y, 4, '#624315')
    text(
      'MY GUESS   ·   ' + hintLabel(mystery.hints).toUpperCase(),
      w / 2,
      552,
      886,
      32,
      670,
      '#342807',
      'center',
    )
    text(mystery.score, w / 2, 632, 880, 94, 825, '#171610', 'center', true)
    text('One photo. One guess.', 56, 790, 694, 47, 760, ink, 'left', true)
    text(
      dayLabel(day) + ' ' + new Date(day * 86400000).getUTCFullYear(),
      1024,
      790,
      265,
      34,
      630,
      secondary,
      'right',
    )
  } else if (station) {
    const s = stations[station],
      title = name(station)
    const native = s[6] && s[6] !== title ? s[6] : undefined
    rect(56, 493, 968, 224, ink, 12)
    rect(63, 500, 954, 210, '#ffcd30', 7)
    if (native) text(native, w / 2, 560, 890, 63, 740, '#1e1d19', 'center')
    text(
      title.toUpperCase(),
      w / 2,
      native ? 650 : 607,
      903,
      native ? 65 : 85,
      820,
      '#1e1d19',
      'center',
    )
    text(
      [station, stationRole(station), s[5]].filter(Boolean).join('  ·  '),
      56,
      788,
      970,
      46,
      760,
      ink,
      'left',
      true,
    )
  } else if (t) {
    const first = t.stops[0],
      last = t.stops.at(-1)!
    const from = shortName(first[0]),
      to = shortName(last[0])
    if (scene) {
      text(scene.title, 54, 545, 968, 87, 815, ink, 'left', true)
      text(scene.place, 56, 642, 960, 46, 590, blue)
      text(t.num + '   ' + t.name, 56, 766, 966, 54, 730, ink, 'left', true)
    } else {
      const nw = t.num.length > 5 ? 221 : 189
      rect(54, 497, nw, 78, blue, 15)
      text(t.num, 54 + nw / 2, 539, nw - 28, 48, 760, '#fff', 'center')
      text(t.name, 79 + nw, 539, 940 - nw, 59, 820, ink, 'left', true)
      text(first[0], 55, 664, 320, 64, 805)
      text(last[0], 1025, 664, 320, 64, 805, ink, 'right')
      line(392, 661, 679, 661, '#93b4d9', 4)
      dot(393, 661, 11, blue)
      dot(393, 661, 5, paper)
      dot(681, 661, 11, orange)
      dot(539, 661, 30, ink)
      c.lineCap = 'round'
      line(526, 661, 551, 661, '#fff', 4)
      line(542, 651, 552, 661, '#fff', 4)
      line(542, 671, 552, 661, '#fff', 4)
      text(from, 55, 731, 468, 40, 610, secondary)
      text(to, 1025, 731, 468, 40, 610, secondary, 'right')
      text(fmt(first[2]) + '  ·  ' + dayLabel(day), 55, 797, 450, 35, 710, ink)
      text(
        fmt(last[1]) + '  ·  ' + dayLabel(day + Math.floor(last[1] / 1440)),
        1025,
        797,
        450,
        35,
        710,
        ink,
        'right',
      )
    }
  } else {
    text('Which train just passed?', 54, 556, 970, 76, 815, ink, 'left', true)
    text('Find it on the map. Follow it across India.', 56, 667, 964, 43, 550, secondary)
    text('Or hop aboard for a 3D ride.', 56, 736, 964, 43, 660, blue)
  }
  c.lineCap = 'butt'
  c.setLineDash([14, 13])
  line(15, 861, w - 15, 861, '#b4bcca', 3)
  c.setLineDash([])
  dot(0, 861, 17, ink)
  dot(w, 861, 17, ink)
  const num = station ? (stationTrains.get(station)?.length ?? 0) : 0
  const label = passport
    ? 'Scan to start your Rail Passport'
    : mystery
      ? 'Scan to try this station'
      : station
        ? numberFormat(num) + (num === 1 ? ' service' : ' services') + '  ·  Station board'
        : scene
          ? 'Scan to ride in 3D'
          : t
            ? duration(t.stops.at(-1)![1] - t.stops[0][2]) + '  ·  Scheduled times in IST'
            : 'Scan to explore the map'
  text(label, 56, 933, 754, 36, 665)
  text('FindTrainRealTime', 56, 1006, 744, 46, 790, blue, 'left', true)
  const qr = qrcode(0, 'M')
  qr.addData(href)
  qr.make()
  const n = qr.getModuleCount(),
    factor = Math.floor(174 / n)
  const origin = Math.round(936 - (n * factor) / 2),
    top = Math.round(970 - (n * factor) / 2)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      if (qr.isDark(j, i)) rect(origin + i * factor, top + j * factor, factor, factor, ink)
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error('No image'))), 'image/png'),
  )
}

// A separate camera render keeps the saved image free of buttons, map tips
// and personal information. No upload and no device screenshot permission.
export async function ridePrint({ train: t, scene }: CardInfo, shot: HTMLCanvasElement) {
  const [logo] = await Promise.all([
    image('/brand/findtrainrealtime-dark.svg'),
    document.fonts.load('750 44px "Inter Variable"'),
    document.fonts.load('800 64px "Manrope Variable"'),
  ])
  if (!t) throw Error('Missing service')
  const canvas = document.createElement('canvas')
  const w = (canvas.width = shot.width),
    h = (canvas.height = shot.height)
  const portrait = h > w,
    edge = portrait ? 58 : 74
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(shot, 0, 0)
  const wash = ctx.createLinearGradient(0, 0, 0, h)
  wash.addColorStop(0, 'rgba(0,16,44,.5)')
  wash.addColorStop(0.23, 'rgba(0,14,37,0)')
  wash.addColorStop(0.56, 'rgba(0,14,37,0)')
  wash.addColorStop(0.78, 'rgba(0,14,37,.49)')
  wash.addColorStop(1, 'rgba(2,14,35,.98)')
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, w, h)
  const width = portrait ? 326 : 380
  ctx.drawImage(logo, edge - 6, edge * 0.8, width, (width * 70) / 348)
  function line(
    text: string,
    x: number,
    y: number,
    max: number,
    size: number,
    weight = 620,
    heading = false,
    col = '#f4f9ff',
    align: CanvasTextAlign = 'left',
  ) {
    const font = (s: number) =>
      weight + ' ' + s + 'px "' + (heading ? 'Manrope' : 'Inter') + ' Variable", sans-serif'
    ctx.fillStyle = col
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.font = font(size)
    ctx.letterSpacing = heading ? '-2.8px' : '0px'
    const actual = ctx.measureText(text).width
    if (actual > max) ctx.font = font(Math.max(22, Math.floor((size * max) / actual)))
    ctx.fillText(text, x, y, max)
  }
  const title = scene?.title ?? t.name
  const detail = scene?.place ?? shortName(t.stops[0][0]) + '  →  ' + shortName(t.stops.at(-1)![0])
  const caption = h - (portrait ? 248 : 242)
  ctx.fillStyle = '#ff7c2c'
  ctx.fillRect(edge, caption - 16, 10, 32)
  line(t.num + '   ·   ' + detail, edge + 30, caption, w - edge * 2 - 40, portrait ? 31 : 36, 640)
  line(title, edge - 3, h - 151, w - edge * 2, portrait ? 78 : 87, 820, true)
  const source = shot.dataset.satellite
  if (source) {
    line(
      source === '2025'
        ? 'Contains modified Copernicus Sentinel data (2025)'
        : 'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)',
      w - edge,
      h - 23,
      w - edge * 2,
      portrait ? 16 : 18,
      520,
      false,
      '#c1cbdc',
      'right',
    )
  }
  line('FindTrainRealTime', edge, h - 55, 380, portrait ? 29 : 32, 700)
  line(
    '3D view   ·   © OpenStreetMap contributors   ·   OpenFreeMap   ·   Mapzen',
    w - edge,
    h - 55,
    w - edge * 2 - 265,
    portrait ? 17 : 19,
    520,
    false,
    '#c1cbdc',
    'right',
  )
  return new Promise<Blob>((ok, fail) =>
    canvas.toBlob((value) => (value ? ok(value) : fail(Error('Could not save'))), 'image/png'),
  )
}
