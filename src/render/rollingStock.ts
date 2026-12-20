import * as T from 'three'
import { stock } from '../core/fleet'
import { drivingCar, type Vehicles } from '../core/modelPacks'
import type { Fix } from '../core/motion'
import { lampGlow } from './headlamps'
import { surface } from './models'
import type { Train } from '../core/catalog'
import { Solid, type Vec } from './solid'

const cream = 0xf8f6ed,
  silver = 0xb6c5d2,
  metal = 0x778ca2,
  black = 0x132031,
  glass = 0x163652,
  sapphire = 0x1451b9,
  orange = 0xf77434,
  red = 0xde3536,
  plum = 0x713381,
  yellow = 0xffbe35

function bogies(s: Solid, base: number, heavy = false) {
  s.box(black, 0, 0, 0.94, 2.9, base * 2 + 5, 0.35)
  for (const y of [-base, base]) {
    s.box(0x273343, 0, y, 0.54, 2.32, heavy ? 5.1 : 3.83, 0.34)
    for (const offset of heavy ? [-1.72, 0, 1.72] : [-1.18, 1.18]) {
      for (const sign of [-1, 1]) {
        const x = sign * 0.86
        function circle(x: number, r: number): Vec[] {
          return Array.from({ length: 12 }, (_, i): Vec => [
            x,
            y + offset + r * Math.cos((i * Math.PI) / 6),
            0.458 + r * Math.sin((i * Math.PI) / 6),
          ])
        }
        const wheel = circle(x + 0.1 * sign, 0.452),
          hub = circle(x + 0.12 * sign, 0.31)
        s.strip(circle(x - 0.13 * sign, 0.452), wheel, metal)
        s.strip(wheel, hub, 0x4e5b6b)
        for (let i = 1; i < hub.length - 1; i++) s.face(black, hub[0], hub[i], hub[i + 1])
        s.box(0x536172, sign * 1.12, y + offset, 0.51, 0.22, 0.37, 0.32)
      }
    }
    for (const side of [-1, 1]) {
      s.box(black, side * 1.2, y, 0.78, 0.26, heavy ? 4.53 : 3.3, 0.32)
      s.box(0x536172, side * 1.3, y, 0.87, 0.15, heavy ? 4.1 : 3, 0.075)
      for (const n of [-1, 1])
        s.column(0x343d4c, side * 1.24, y + 0.61 * n, 0.5, 0.17, 0.48, 0.17, 6)
    }
  }
  for (let i = -2; i <= 2; i++) {
    s.box(i % 2 ? 0x42505c : 0x343c4a, 0, 1.55 * i, 0.58, 2.53, 1.45, 0.55)
    for (const j of [-1, 1]) s.box(0x657181, j * 1.28, 1.55 * i, 0.65, 0.055, 1.4, 0.08)
  }
}
function roofEquipment(s: Solid, y: number, z: number) {
  s.box(0x8596a9, 0, y, z - 0.04, 2.18, 3.9, 0.15)
  s.box(0xd5dfe5, 0, y, z + 0.1, 2.05, 3.79, 0.21)
  for (const x of [-0.53, 0.53]) {
    s.column(0x657789, x, y + 0.77, z + 0.2, 0.415, 0.055, 0.415, 14)
    s.column(0x465462, x, y + 0.77, z + 0.252, 0.335, 0.024, 0.335, 12)
    s.column(silver, x, y + 0.77, z + 0.273, 0.089, 0.02)
  }
  for (let i = 0; i < 7; i++) s.box(metal, 0, y - 0.14 - 0.19 * i, z + 0.205, 1.64, 0.08, 0.026)
}
function pantograph(s: Solid, y: number, z: number) {
  const steel = 0x435366,
    copper = 0xe26e38
  s.box(steel, 0, y, z, 1.4, 2.55, 0.14)
  for (const side of [-1, 1]) {
    for (const off of [-0.83, 0.83]) s.column(0x834535, side * 0.48, y + off, z, 0.13, 0.24, 0.1)
    s.beam(copper, [side * 0.42, y - 0.75, z + 0.24], [side * 0.2, y + 0.86, 5.02], 0.081)
    s.beam(steel, [side * 0.2, y + 0.86, 5.02], [side * 0.37, y - 0.1, 5.65], 0.063)
  }
  s.box(black, 0, y - 0.1, 5.68, 2.22, 0.17, 0.072)
}
function shell(
  s: Solid,
  sections: [number, number, number, number][],
  colour: number,
  roof: number,
  accent: number,
) {
  const rings = sections.map(([y, w, top, base]): Vec[] => {
    const a = Math.min(0.48, (top - base) * 0.29)
    return [
      [-w + 0.27, y, base],
      [w - 0.27, y, base],
      [w, y, base + 0.27],
      [w, y, top - a],
      [w - 0.12, y, top - a * 0.41],
      [w - 0.42, y, top - 0.06],
      [0, y, top],
      [-w + 0.42, y, top - 0.06],
      [-w + 0.12, y, top - a * 0.41],
      [-w, y, top - a],
      [-w, y, base + 0.27],
    ]
  })
  for (let k = 1; k < rings.length; k++) {
    const a = rings[k - 1],
      b = rings[k]
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      const paint = i === 0 || i === 1 || i === 10 ? accent : i === 5 || i === 6 ? roof : colour
      s.face(
        paint,
        a[i],
        b[i],
        b[j],
        a[j],
        [0.35, 0.59, 0.8, 0.89, 0.95, 1, 1.03, 1.05, 0.93, 0.73, 0.49][i],
      )
    }
  }
  for (const ring of [rings[0], rings.at(-1)!]) {
    for (let i = 1; i < ring.length - 1; i++)
      s.face(colour, ring[0], ring[i], ring[i + 1], undefined, 0.85)
  }
}
function cab(s: Solid, y: number, colour: number, loco: boolean) {
  s.box(colour, 0, y + 0.06, 2.23, 3.06, 0.13, 2.14)
  s.box(black, 0, y + 0.14, 2.84, 3.01, 0.06, 1.05)
  for (const side of [-1, 1]) {
    s.box(glass, side * 0.735, y + 0.17, 2.82, 1.3, 0.04, 0.83)
    s.box(0x8ab9ce, side * 0.735, y + 0.19, 3.08, 1.29, 0.05, 0.1)
    s.beam(black, [side * 0.46, y + 0.23, 2.38], [side * 0.87, y + 0.23, 2.95], 0.042)
    s.box(black, side * 1.06, y + 0.15, 1.57, 0.52, 0.12, 0.32)
    s.box(-0xffe7ab, side * 1.06, y + 0.22, 1.57, 0.35, 0.07, 0.18)
    s.box(0x374856, side * 1.05, y + 0.21, 0.91, 0.4, 0.34, 0.31)
  }
  s.box(loco ? 0xe95131 : plum, 0, y + 0.14, 1.98, 3.12, 0.08, 0.31)
  s.box(-0xffeab3, 0, y + 0.11, 3.53, 0.49, 0.19, 0.17)
  s.box(black, 0, y + 0.16, 0.87, 3.03, 0.25, 0.36)
  s.box(black, 0, y + 0.42, 0.78, 0.47, 0.5, 0.32)
}
function vandeNose(s: Solid) {
  // Tapered shell, swept cab glass and two paint bands curving over the nose.
  const rows: [number, number, number, number][] = [
    [8, 1.73, 4.03, 0.9],
    [9.04, 1.71, 3.93, 0.85],
    [10.26, 1.61, 3.38, 0.73],
    [11.3, 1.5, 2.62, 0.67],
    [11.9, 1.37, 1.93, 0.67],
    [12.1, 1.22, 1.54, 0.77],
  ]
  shell(s, rows, cream, cream, sapphire)
  for (let i = 1; i < rows.length; i++) {
    const [a, w, z, b] = rows[i - 1],
      [a2, w2, z2, b2] = rows[i]
    for (const f of [-1, 1]) {
      s.face(
        sapphire,
        [(w + 0.011) * f, a, b + 0.17],
        [(w2 + 0.011) * f, a2, b2 + 0.17],
        [(w2 + 0.011) * f, a2, z2 - 0.3],
        [(w + 0.011) * f, a, z - 0.3],
        0.92,
      )
      if (i < 4)
        s.face(
          glass,
          [f * (w + 0.022), a, z - 0.5],
          [f * (w2 + 0.022), a2, z2 - 0.5],
          [f * (w2 + 0.022), a2, z2 - 1.05],
          [f * (w + 0.022), a, z - 1.05],
        )
      s.face(
        sapphire,
        [f * (w + 0.014), a, z - 0.4],
        [f * (w2 + 0.014), a2, z2 - 0.4],
        [f * (w2 - 0.52), a2, z2 + 0.01],
        [f * (w - 0.52), a, z + 0.01],
      )
    }
  }
  for (let i = 1; i <= 3; i++) {
    const [y, w, z] = rows[i - 1],
      [y2, w2, z2] = rows[i]
    const a = w - 0.49,
      b = w2 - 0.49
    s.face(
      i === 2 ? 0x265377 : glass,
      [-a, y, z + 0.034],
      [a, y, z + 0.034],
      [b, y2, z2 + 0.034],
      [-b, y2, z2 + 0.034],
    )
  }
  for (const side of [-1, 1]) {
    s.beam(0x12243b, [side * 0.85, 11.28, 2.7], [side * 0.51, 10.2, 3.49], 0.045)
    s.beam(0x1e3658, [side * 0.85, 11.42, 2.55], [side * 1.16, 11.86, 2.04], 0.34, 0.15)
    s.beam(-0xffedb6, [side * 0.85, 11.49, 2.57], [side * 1.16, 11.93, 2.06], 0.19, 0.116)
    s.beam(sapphire, [side * 1.09, 11.98, 1.12], [side * 0.93, 12.12, 1.47], 0.32)
  }
  s.box(-0xffffdd, 0, 9.27, 3.91, 0.56, 0.19, 0.105)
  s.box(sapphire, 0, 12.05, 0.91, 2.48, 0.19, 0.25)
}
function makeModel(t: Train, engine: boolean, night: boolean, panto: boolean) {
  const s = new Solid(night)
  const style = stock(t).style
  const freight = style === 'freight',
    vb = style === 'fast',
    emu = style === 'commuter'
  const loco = engine && !vb && !emu
  const base = loco ? 9.7 : 11.53
  const band = vb
    ? sapphire
    : emu
      ? plum
      : loco
        ? orange
        : freight
          ? 0x643a38
          : t.cat === 'TEJ'
            ? orange
            : t.group === 2
              ? 0x3b92c9
              : t.cat === 'GBR'
                ? 0x2a914f
                : red
  const body = vb ? cream : emu ? 0xe7e3d9 : loco ? 0xfff1d6 : freight ? 0xb85734 : band
  const top = vb && engine ? 8 : base
  bogies(s, loco ? 5.3 : 7.26, loco)
  shell(
    s,
    [
      [-base, 1.73, 4.03, 0.93],
      [top, 1.73, 4.03, 0.93],
    ],
    body,
    vb ? 0xebf0f1 : silver,
    loco ? black : vb ? sapphire : metal,
  )
  if (engine) {
    if (vb) vandeNose(s)
    else cab(s, top, emu ? yellow : body, loco)
  }
  for (const side of [-1, 1]) {
    const wall = (
      col: number,
      y: number,
      z: number,
      len: number,
      h: number,
      depth = 0.017,
      w = 1.733,
    ) => s.box(col, side * w, y, z, depth, len, h)
    const len = base + top,
      center = (top - base) / 2
    wall(vb ? band : emu ? plum : loco ? 0xdb502a : 0xd1d8d7, center, loco ? 1.96 : 1.48, len, 0.36)
    wall(loco ? orange : vb ? sapphire : 0xffde89, center, 3.42, len, 0.08)
    if (loco) {
      for (let i = -3; i <= 3; i++) {
        wall(0x717c76, i * 1.94, 2.91, 1.62, 0.63)
        for (let k = 0; k < 4; k++) wall(0xc5cbbe, i * 1.94, 2.67 + k * 0.15, 1.55, 0.048, 0.04)
      }
      wall(0xe39554, 0, 1.68, len, 0.19)
      for (const sign of [-1, 1]) wall(glass, sign * 8.78, 2.81, 1.42, 0.81, 0.025)
      wall(0x214260, 0, 2.33, 3, 0.15, 0.022)
    } else if (freight) {
      for (let i = 0; i < 32; i++) wall(0x71392e, -10.85 + 0.69 * i, 2.47, 0.085, 2.07, 0.085)
      for (const m of [-6, 6]) wall(0xd9783a, m, 2.33, 2.3, 2.27, 0.14)
    } else {
      const n = vb && engine ? 9 : emu ? 14 : 11,
        span = vb && engine ? 14.4 : 17.66
      wall(vb ? sapphire : emu ? 0xfaf3e6 : 0xe5e5da, center, 2.68, len, 1.18, 0.028)
      for (let j = 0; j < n; j++) {
        const y = center - span * 0.5 + ((j + 0.5) * span) / n
        const w = span / n - 0.12
        wall(black, y, 2.68, w, 1.05, 0.04)
        wall(night ? (j % 3 ? -0xffc167 : -0xffdd9e) : glass, y, 2.69, w - 0.1, 0.93, 0.054)
        wall(night ? 0xaa7647 : 0x55829f, y, 2.96, w - 0.1, 0.11, 0.06)
        if (!vb) wall(0xd7dfde, y, 2.68, 0.046, 0.92, 0.067)
        if (emu && j % 5 === 2) wall(black, y, 2.14, 1.67, 2.17, 0.094)
      }
      for (const sign of [-1, 1]) {
        const y = center + sign * (len / 2 - 1.08)
        wall(loco ? 0xbda778 : 0x57677a, y, 2.22, 1.13, 2.46, 0.08)
        wall(vb ? cream : emu ? 0xb398be : body, y, 2.22, 1.02, 2.37, 0.1)
        wall(glass, y, 2.75, 0.69, 0.88, 0.117)
        wall(silver, y, 0.88, 1.04, 0.1, 0.23)
        wall(0xffc651, y + 0.45, 2.1, 0.06, 0.42, 0.14)
      }
    }
    wall(0x73818f, -base + 0.18, 2.27, 0.19, 2.52, 0.075)
  }
  s.box(0x223141, 0, -base - 0.21, 2.24, 2.76, 0.44, 2.89)
  s.box(0x46525b, 0, -base - 0.21, 3.78, 2.67, 0.33, 0.12)
  if (loco) {
    s.box(0x5d676d, 0, 0, 4.05, 2.05, 8, 0.28)
    for (const y of [-6, -2, 2, 6]) {
      for (const x of [-0.87, 0.87]) s.column(0x91492b, x, y, 4, 0.16, 0.37, 0.12)
    }
    for (const side of [-1, 1])
      s.beam(0xc0774a, [side * 0.87, -6, 4.39], [side * 0.87, 6, 4.39], 0.05)
    pantograph(s, -5.1, 4.17)
  } else if (!freight) {
    roofEquipment(s, -6.8, 4.04)
    if (panto) pantograph(s, 1.2, 4.04)
    roofEquipment(s, engine && vb ? 4.1 : 6.8, 4.04)
  }
  return s.mesh()
}

// The same meshes can carry different liveries and lit saloons. These
// colours match the material slots in scripts/train_models.py.
function livery(train: Train, night: boolean, reverse = false) {
  const changes = new Map<number, number>()
  if (train.cat === 'VNDS' || train.cat === 'VNDM') {
    changes.set(0x094399, 0xea6222)
    changes.set(0x125ba6, 0xff8c39)
    changes.set(0x08327a, 0x34404c)
  }
  if (drivingCar(train) === 'memu') changes.set(0xbb245b, 0x125ba6)
  if (['TEJ', 'AMTB'].includes(train.cat) || ['12951', '12952'].includes(train.num))
    changes.set(0xd83535, 0xf47c2d)
  else if (train.group === 2) changes.set(0xd83535, 0x3576bf)
  else if (train.cat === 'GBR') changes.set(0xd83535, 0x338958)
  if (night) {
    changes.set(0x174265, -0xfcb66b)
    changes.set(0x193951, -0xffdb9c)
    changes.set(0x1f4d69, -0xffc887)
    changes.set(0x619abc, -0xc78648)
  }
  if (reverse) {
    changes.set(-0xfff7d9, -0xf33b24)
    changes.set(-0xffe3a2, -0xf33b24)
  }
  return (col: number) => changes.get(col) ?? col
}

function lettering(
  car: T.Mesh,
  title: string,
  width: number,
  height: number,
  p: Vec,
  side: number,
  colour: string,
  slope = 0,
) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.font = 'bold 81px "Arial", "Noto Sans Devanagari", sans-serif'
  ctx.fillStyle = colour
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(title, 256, 68, 497)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const label = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: T.FrontSide }),
  )
  label.position.set(...p)
  label.rotation.set(
    Math.PI / 2 - Math.atan(slope),
    0,
    side ? (side * Math.PI) / 2 : Math.PI,
    'ZXY',
  )
  car.add(label)
}

function detailed(train: Train, night: boolean, library: Vehicles) {
  const key = drivingCar(train)
  const unit = key === 'vande' || key === 'memu' || key === 'local'
  const engine = library[key]
  const middle = library[key === 'vande' ? 'vandeCoach' : unit ? 'localCoach' : 'lhb']
  if (!engine || !middle) return
  const paint = livery(train, night)
  const first = surface(engine, night, paint)
  const coach =
    train.cat === 'PEXP' ? makeModel(train, false, night, false) : surface(middle, night, paint)
  const tail =
    unit || key === 'wap5' ? surface(engine, night, livery(train, night, true)) : undefined
  const raised = unit && train.motionClass !== 'DMU' && library.panto ? coach.clone() : undefined
  if (raised && library.panto) raised.add(surface(library.panto, night))
  if (!unit) {
    for (const side of [1, -1]) {
      lettering(
        first,
        side > 0 ? 'भारतीय रेल' : 'INDIAN RAILWAYS',
        6.25,
        1.08,
        [side * 1.683, 0, 2.933],
        side,
        '#172a40',
      )
      lettering(
        first,
        key === 'wap5' ? 'WAP-5' : 'WAP-7',
        2.55,
        0.44,
        [side * 1.71, 0, 2.06],
        side,
        '#fff6e0',
      )
    }
  } else if (key === 'vande') {
    lettering(first, train.num, 1.17, 0.248, [0, 10.855, 3.505], 0, '#ffcc75', 1.33)
    if (train.cat !== 'VNDM')
      lettering(
        first,
        'वंदे भारत',
        1.526,
        0.442,
        [0, 12.17, 1.658],
        0,
        train.cat === 'VNDS' ? '#c64f16' : '#103875',
        0.178,
      )
  } else if (key === 'memu') {
    lettering(first, train.num, 1.09, 0.204, [-0.728, 11.7, 3.495], 0, '#ffbf56')
  }
  if (night) lampGlow(first, key)
  return { first, coach, tail, raised, key }
}

export function consist(train: Train, night: boolean, vehicles?: Vehicles, fix?: Fix) {
  const type = stock(train, fix)
  const distributed = type.style === 'fast' || type.style === 'commuter'
  const paired = train.cat === 'AMTB'
  const pack = vehicles && detailed(train, night, vehicles)
  const first = pack?.first ?? makeModel(train, true, night, false)
  const coach = pack?.coach ?? makeModel(train, false, night, false)
  const raised = pack
    ? pack.raised
    : distributed && train.motionClass !== 'DMU'
      ? makeModel(train, false, night, true)
      : undefined
  const count = Math.min(26, Math.max(paired ? 3 : 2, type.cars || 12))
  const group = new T.Group()
  group.name = pack?.key ?? 'standard'
  const offsets: number[] = []
  for (let i = 0; i < count; i++) {
    const tail = (distributed || paired) && i === count - 1
    const template =
      i === 0 ? first : tail ? (pack?.tail ?? first) : raised && i % 4 === 1 ? raised : coach
    group.add(template.parent ? template.clone() : template)
    // A conventional electric loco is shorter than a passenger coach.
    offsets.push(i * 23.52 - (i && !distributed ? 1.82 : 0) - (paired && tail ? 1.82 : 0))
  }
  return { group, reverseTail: distributed || paired, offsets }
}
