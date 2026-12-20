import { Props, type Library } from './models'
import { Solid, seed, add, scaled, delta, type Vec } from './solid'
import { type Country } from './country'

import * as T from 'three'
const { sin, cos, PI, abs } = Math

function fan(s: Solid, p: Vec, h: number, angle: number) {
  const [x, y, z] = p
  const bend: Vec = [cos(angle), sin(angle), 0]
  const a = add([x, y, z + h * 0.54], scaled(bend, h * 0.13)),
    b = add(a, [0, 0, h * 0.46])
  s.beam(0x856345, p, a, 0.37)
  s.beam(0x986d4b, a, b, 0.28)
  for (let j = 0; j < 9; j++) {
    const az = angle + (2 * PI * j) / 9
    const crown = add(b, [cos(az) * h * 0.17, sin(az) * h * 0.17, h * (0.16 - 0.048 * (j % 4))])
    const tip = add(crown, [cos(az) * h * 0.22, sin(az) * h * 0.22, -h * (0.13 + 0.045 * (j % 4))])
    const normal: Vec = [-sin(az) * h * 0.058, cos(az) * h * 0.058, 0]
    s.face(j % 3 === 0 ? 0x175b40 : 0x40824b, b, add(crown, normal), tip, crown)
    s.face(j % 3 === 0 ? 0x82ad45 : 0x649438, b, crown, tip, delta(crown, normal))
  }
}
function tree(s: Solid, p: Vec, h: number, shade: number, conifer = false) {
  const [x, y, z] = p
  if (conifer) {
    s.column(0x493e36, x, y, z, 0.2, 0.42 * h, 0.13, 4)
    s.column(shade, x, y, z + h * 0.18, h * 0.29, h * 0.55, 0.4, 6)
    s.column(shade, x, y, z + h * 0.49, h * 0.21, h * 0.53, 0.03, 6)
  } else {
    s.column(0x594632, x, y, z, 0.22, 0.48 * h, 0.12, 4)
    s.column(shade, x, y, z + h * 0.3, h * 0.35, h * 0.32, 0.46 * h, 6)
    s.column(shade, x, y, z + h * 0.62, h * 0.46, h * 0.38, h * 0.14, 6)
  }
}
function house(s: Solid, p: Vec, size: number, paint: number, roof: number, rng: () => number) {
  const [x, y, z] = p
  s.box(paint, x, y, z + 0.13 * size, size, size * 0.75, size * 0.7)
  const left: Vec = [x - size * 0.57, y, z + size * 0.77],
    right: Vec = [x + size * 0.57, y, z + size * 0.77]
  for (const side of [-1, 1]) {
    const v = y + side * size * 0.43
    s.face(
      roof,
      left,
      right,
      [right[0], v, z + 0.47 * size],
      [left[0], v, z + 0.47 * size],
      side > 0 ? 0.67 : 1.12,
    )
    for (const j of [-1, 0, 1])
      s.box(
        s.night && rng() > 0.44 ? -0xffc05b : 0x435568,
        x + j * size * 0.27,
        y + side * size * 0.38,
        z + size * 0.27,
        size * 0.14,
        0.16,
        size * 0.16,
      )
  }
}
function tower(s: Solid, p: Vec, width: number, h: number, paint: number, rng: () => number) {
  const [x, y, z] = p,
    d = width * 0.76
  s.box(paint, x, y, z + h * 0.5 - 1, width, d, h + 2)
  for (let v = 4; v < h - 1; v += 4.8) {
    for (const side of [-1, 1]) {
      s.box(0x587182, x, y + side * d * 0.5, z + v, width * 0.89, 0.29, 1.69)
      s.box(0x69879c, x + side * width * 0.5, y, z + v, 0.29, d * 0.81, 1.69)
      if (s.night && rng() > 0.33)
        s.box(
          -0xffc96a,
          x + (rng() - 0.5) * width * 0.64,
          y + side * d * 0.51,
          z + v,
          4.12,
          0.42,
          1.57,
        )
    }
  }
  s.box(0xf3e9d9, x, y, z + h, width + 1, d + 1, 1)
  s.box(0xaaa397, x + width * 0.19, y, z + h + 1.38, width * 0.38, d * 0.34, 3.16)
  if (s.night) s.box(-0xff684c, x + width * 0.19, y, z + h + 3.56, 1.33, 1.33, 1.4)
}
function boat(s: Solid, p: Vec, length: number, angle: number, color: number, sail: boolean) {
  const [x, y, z] = p,
    l = length
  const world = (u: number, v: number, h: number): Vec => [
    x + l * (cos(angle) * u - sin(angle) * v),
    y + l * (sin(angle) * u + cos(angle) * v),
    z + l * h,
  ]
  for (const side of [-1, 1]) {
    const a = world(-0.49, side * 0.12, 0.14),
      b = world(0.31, side * 0.13, 0.13)
    s.face(color, a, b, world(0.23, side * 0.083, -0.024), world(-0.42, side * 0.088, -0.024))
    s.face(color, b, world(0.56, 0, 0.19), world(0.39, 0, 0), world(0.23, side * 0.083, -0.024))
    s.face(0xf2f0d6, a, b, world(0.56, 0, 0.19), world(-0.49, 0, 0.14))
    s.beam(0xf5bf6a, a, b, 0.12)
    s.face(
      0x99e2d5,
      world(-0.42, side * 0.12, 0.014),
      world(-1.5, side * 0.27, 0.01),
      world(-1.14, side * 0.18, 0.016),
    )
  }
  if (sail) {
    const top = world(0, 0, 1.12)
    s.beam(0x514537, world(0, 0, 0.11), top, 0.14)
    s.face(0xfff7da, top, world(-0.02, 0, 0.24), world(-0.45, 0.12, 0.28))
    s.face(color, world(0.04, 0, 0.93), world(0.43, -0.06, 0.27), world(0.04, 0, 0.23))
  } else {
    const a = world(-0.14, 0, 0.22)
    s.box(0xfff0d5, ...a, l * 0.27, l * 0.22, l * 0.23)
    s.box(0x25587d, a[0], a[1], a[2] + l * 0.035, l * 0.275, l * 0.225, l * 0.062)
    s.box(color, a[0], a[1], a[2] + l * 0.116, l * 0.31, l * 0.243, l * 0.029)
    s.beam(0x30405b, world(-0.04, 0, 0.25), world(-0.04, 0, 0.61), 0.09)
    s.face(0xff803f, world(-0.04, 0, 0.61), world(-0.21, 0, 0.54), world(-0.04, 0, 0.47))
  }
  if (s.night) s.box(-0xffd997, ...world(0.36, 0, 0.23), 0.4, 0.4, 0.43)
}
// Buildings and vegetation are illustrative, sampled at ground elevation.
export function surroundings(w: Country, night: boolean, compact: boolean, models?: Library) {
  const props = new Props(models, night),
    group = new T.Group()
  const sailors: ((t: number) => void)[] = []
  const s = new Solid(night),
    rng = seed(4544)
  const alpine = w.kind === 'alpine',
    city = w.kind === 'city',
    pamban = w.kind === 'ocean'
  const greens = alpine
    ? [0x246557, 0x366744, 0x214d38, 0x558253]
    : [0x447837, 0x1d673b, 0x2a8047, 0x729a35, 0x296646]
  const paint = [0xd98e5d, 0xffe8cd, 0xf4f0d9, 0xdce8e9, 0xf6b766, 0x93c2bb]
  const choose = (list: number[]) => list[Math.floor(rng() * list.length)]
  const ground = (x: number, y: number): Vec => {
    const p = w.pos(x, y)
    p[2] = w.land(p[0], p[1])
    return p
  }
  const half = city ? 762 : alpine ? 600 : pamban ? 520 : w.kind === 'valley' ? 261 : 497
  for (let i = 0; i < (compact ? 1730 : 2930); i++) {
    const x = (rng() - 0.5) * (alpine ? 2420 : 1750),
      y = (rng() - 0.5) * (alpine ? 2440 : 2410)
    if (abs(x) < 17) continue
    const p = ground(x, y)
    if (p[2] < w.sea + 1.6) continue
    const h = 6 + rng() * (alpine ? 16 : 10)
    const palm = !alpine && rng() > (pamban ? 0.18 : 0.64)
    if (models && abs(x) < (compact ? 332 : 480) && abs(y) < (alpine ? 930 : 1040)) {
      p[2] -= alpine ? 1 : 0.25
      props.add(
        alpine ? 'cedar' : palm ? 'palm' : 'neem',
        p,
        rng() * 2 * PI,
        (h + 1) / (alpine ? 15 : 12),
        0.76 + 0.58 * rng(),
      )
    } else if (palm) fan(s, p, h, rng() * PI * 2)
    else tree(s, p, h, choose(greens), alpine)
  }
  for (let i = 0; i < (city ? 350 : 142); i++) {
    const side = i % 2 ? -1 : 1,
      x = (rng() - 0.5) * (city ? 2950 : 1920)
    const y = side * (half + 17 + rng() * (city ? 642 : 490))
    if (abs(x) < 48) continue
    const p = ground(x, y)
    if (p[2] < w.sea + 2.4 || (alpine && abs(w.land(p[0] + 15, p[1]) - p[2]) > 8)) continue
    if (city && i < 236)
      tower(
        s,
        p,
        16 + rng() * 22,
        30 + Math.pow(rng(), 2) * 112,
        choose([0xe4dcca, 0xc7d6d1, 0xbcbcc1, 0xd7b09b, 0x9dabb9]),
        rng,
      )
    else
      house(
        s,
        p,
        7 + rng() * 10,
        choose(paint),
        choose([0xc5553b, 0xd26935, 0x9d4a3a, 0x417882]),
        rng,
      )
  }
  if (pamban) {
    const at = ground(-86, 628)
    if (at[2] > w.sea) props.add('lighthouse', at, 0.35, 1.25)
  }
  if (!alpine) {
    // On the wide crossings the fishing boats have room to move. Each
    // trajectory stays on its bank and runs in simulation time when seeking.
    const vessel = props.single('trawler')
    if (vessel) {
      const foam = new Solid(night)
      for (const k of [-1, 1]) {
        foam.face(
          0x96d9d3,
          [0, 3, 0.08],
          [k * 2.1, 1, 0.07],
          [k * 5.2, -12, 0.06],
          [k * 2.7, -5, 0.1],
        )
        foam.face(0xc9f0e1, [k * 2.8, -6, 0.06], [k * 3.4, -6, 0.14], [k * 6.7, -18, 0.06])
        foam.face(0x8dcecf, [k * 2, -6, 0.13], [0, -6, 0.08], [k * 2.7, -23, 0.09])
      }
      vessel.add(foam.mesh())
      const routes = [
        [-86, 38, 1],
        [-133, -166, -1],
        [161, 100, 1],
        [-196, 193, -1],
        [253, -67, -1],
      ]
      let count = 0
      for (const [offset, y, dir] of routes) {
        if ([0, 48, 112].some((f) => ground(offset + f * dir, y)[2] > w.sea - 0.64)) continue
        if (dir === 1 && offset < 0 && offset + 112 > -20) continue
        const ship = count++ ? vessel.clone() : vessel
        const heading = -Math.atan2(w.side[0] * dir, w.side[1] * dir)
        ship.rotation.order = 'ZXY'
        group.add(ship)
        const phase = rng() * PI * 2
        ship.scale.setScalar(pamban ? 1.1 : 0.88)
        sailors.push((t) => {
          const p = w.pos(
            offset + Math.min(108, t * 1.98) * dir,
            y,
            w.sea + 0.055 + 0.084 * sin(t * 1.41 + phase),
          )
          ship.position.set(...p)
          ship.rotation.set(
            0.025 * sin(phase + t * 1.68),
            0.057 * cos(t * 1.84 + phase),
            heading,
            'ZXY',
          )
        })
      }
    }
    for (let i = 0; i < 19; i++) {
      const lateral = (i % 2 ? -1 : 1) * (38 + rng() * (pamban ? 780 : 430))
      if ((city && abs(lateral) < 57) || (pamban && lateral > 58 && lateral < 131)) continue
      const p = ground(lateral, (rng() - 0.5) * half * 1.56)
      if (p[2] > w.sea - 0.55) continue
      p[2] = w.sea
      boat(
        s,
        p,
        7 + rng() * 14,
        rng() * PI * 2,
        choose([0x194579, 0xea5743, 0x01767f, 0xf6a725]),
        pamban && i % 3 === 1,
      )
    }
  }
  group.add(s.mesh(), props.build())
  return {
    group,
    update: (time: number) => {
      for (const move of sailors) move(time)
    },
  }
}
