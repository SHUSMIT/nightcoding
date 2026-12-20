import { add, delta, scaled, normal, Solid, type Vec } from './solid'
import type { Country } from './country'
import type { LocalTrack } from './track'

// The structures below are stylised from their published dimensions.
// The deck itself follows the same centreline used to animate the train.
function arch(s: Solid, axis: LocalTrack, w: Country) {
  const at = axis.anchor,
    steel = 0x6f8795,
    pale = 0xa9bcc0,
    blue = 0x556778
  const half = 233.5,
    panels = 32,
    step = (2 * half) / panels
  const frame = axis.frame(at)
  const curve = (u: number) => -12 - 136 * (u / half) ** 2
  const node = (u: number, side: number, top = 0) =>
    frame(side * (5.8 + 5.3 * (u / half) ** 2), curve(u) - 8.3 + top * 8.3, u)
  const beam = (a: Vec, b: Vec, c = steel, t = 0.94) => s.beam(c, a, b, t)
  for (let i = 0; i < panels; i++) {
    const a = -half + i * step,
      b = a + step
    for (const side of [-1, 1]) {
      beam(node(a, side), node(b, side), steel, 2.1)
      beam(node(a, side, 1), node(b, side, 1), pale, 1.73)
      beam(node(a, side), node(a, side, 1), steel, 1.22)
      beam(node(a, side), node(b, side, 1), blue, 0.95)
      beam(node(b, side), node(a, side, 1), steel, 0.95)
      beam(node(a, side), node(b, -side), pale, 0.63)
      if (i % 2 === 0) {
        const height = curve(a)
        const p = node(a, side, 1)
        const q = frame(side * 4.28, -3.2, a)
        beam(p, q, steel, 2.37)
        const count = Math.ceil((-height - 4) / 13)
        if (side === 1) {
          const other = node(a, -1, 1),
            r = frame(-4.28, -3.2, a)
          const A = (t: number) => add(p, scaled(delta(q, p), t / count)),
            B = (t: number) => add(other, scaled(delta(r, other), t / count))
          for (let k = 0; k < count; k++) {
            beam(A(k), B(k), blue, 0.76)
            beam(A(k), B(k + 1), steel, 0.64)
            beam(A(k + 1), B(k), pale, 0.64)
          }
        }
      }
    }
    beam(node(a, -1), node(a, 1), steel, 1.07)
  }
  for (let u = -1280; u < 864; u += 8) {
    const a = axis.frame(at + u),
      b = axis.frame(at + u + 8)
    for (const side of [-1, 1]) {
      const d = 5.8 * side
      s.face(0x5b6c75, a(0, -0.46), a(d, -0.46), b(d, -0.46), b(0, -0.46))
      s.face(0x66828f, a(d, -0.46), a(d, -4.36), b(d, -4.36), b(d, -0.46))
      beam(a(d, -0.5), b(d, -0.5), 0xc2cacc, 0.39)
      beam(a(d, -4.22), b(d, -4.22), pale, 0.37)
      beam(a(d, -4.22), b(d, -0.5), 0x919fa5, 0.41)
      beam(a(d, -0.5), b(d, -4.22), 0x9aabb8, 0.4)
      beam(a(d, 0.73), b(d, 0.73), pale, 0.13)
      beam(a(d, 0.73), a(d, -0.5), pale, 0.16)
    }
    s.face(blue, a(-5.8, -4.25), a(5.8, -4.25), b(5.8, -4.25), b(-5.8, -4.25))
    if (u % 16 === 0 && s.night) s.box(-0xffbd60, ...a(5.84, 0.85), 0.38, 0.38, 0.3)
  }
  for (const sign of [-1, 1]) {
    for (const side of [-1, 1]) {
      const heel = node(sign * half, side)
      const top: Vec = [heel[0], heel[1], -145]
      const floor = Math.min(-163, w.land(heel[0], heel[1]) - 27)
      beam(top, [heel[0], heel[1], floor], 0xa19784, 14)
      beam(add(heel, [0, 0, 3]), add(heel, [0, 0, -4]), 0x827e79, 16)
    }
    for (let u = 248; u < (sign < 0 ? 1250 : 860); u += 56) {
      const a = axis.frame(at + u * sign),
        p = a(0, 0),
        z = Math.min(-10, w.land(p[0], p[1]) - 18)
      for (const side of [-1, 1]) {
        const n = Math.ceil((-4 - z) / 12)
        const v = (i: number) => a(side * (5.27 - i / n), z + ((-4 - z) * i) / n)
        const other = (i: number) => a(-side * (5.27 - i / n), z + ((-4 - z) * i) / n)
        beam(v(0), v(n), steel, 2.85)
        for (let i = 0; i < n; i++) {
          beam(v(i), other(i + 1), pale, 0.63)
          if (side === 1) beam(v(i), other(i), blue, 0.87)
        }
      }
      beam(a(-6, -4.72), a(6, -4.72), steel, 2.74)
    }
  }
}

function lift(s: Solid, axis: LocalTrack) {
  const f = axis.frame(axis.anchor)
  const steel = 0x30739a,
    bright = 0x84bdd5,
    iron = 0x235078,
    rail = 0xffbd3f
  const side = (d: number, z: number, u: number) => f(d * 4.53, z, u)
  for (const sign of [-1, 1]) {
    const y = sign * 36.25
    s.beam(0xa8adad, f(-5.4, -3.41, y), f(5.4, -3.41, y), 6.72, 1.82)
    for (const d of [-1, 1]) {
      for (const u of [y - 2.73, y + 2.73]) {
        s.beam(iron, side(d, -3.3, u), side(d, 29, u), 1.02)
        for (let z = 0; z < 26; z += 4.25) {
          const other = u < y ? u + 5.46 : u - 5.46
          s.beam(steel, side(d, z, u), side(d, z + 4.25, other), 0.33)
        }
      }
      s.beam(steel, side(d, 28, y - 3.22), side(d, 28, y + 3.22), 1.46, 2.6)
      s.beam(rail, side(d, 29.5, y - 3.22), side(d, 29.5, y + 3.22), 0.16)
      s.beam(0xf1f0e3, side(d, 12, y), side(d, 23, y), 1.78)
      s.beam(0x63737f, side(d, 23, y), side(d, 27, y), 0.16)
      s.beam(0xb9baba, side(d, -10.4, y), side(d, -3.42, y), 2.84)
      if (s.night) s.box(-0xff7559, ...side(d, 29.52, y), 0.5, 0.55, 0.4)
    }
    for (const h of [17.7, 22.2, 26.7]) {
      s.beam(steel, side(-1, h, y), side(1, h, y), 0.68)
      if (h < 26.6)
        for (const d of [-1, 1]) s.beam(bright, side(d, h, y), side(-d, h + 4.5, y), 0.32)
    }
  }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const a = -36.25 + (i * 72.5) / 12,
        b = a + 72.5 / 12
      const frame = (u: number, z: number) => f(d * 3.7, z, u)
      const z1 = i % 2 === 0 ? -0.81 : 7.67,
        z2 = i % 2 === 0 ? 7.67 : -0.81
      s.beam(steel, frame(a, 7.67), frame(b, 7.67), 0.52)
      s.beam(iron, frame(a, -0.81), frame(b, -0.81), 0.62)
      s.beam(steel, frame(a, z1), frame(b, z2), 0.44)
      s.beam(bright, frame(a, -0.81), frame(a, 7.67), 0.22)
      s.beam(rail, frame(a, 1), frame(b, 1), 0.11)
      if (i % 2 === 0) s.beam(steel, frame(a, 7.67), f(0, 7.67, a), 0.27)
    }
  }
}

function road(s: Solid, w: Country) {
  // A road viaduct parallel to the sea crossing.
  let distance = 0
  for (let k = 1; k < w.lines.length; k++) {
    const a = w.lines[k - 1],
      b = w.lines[k]
    const len = Math.hypot(...delta(b, a)),
      v = normal(delta(b, a))
    const n = Math.ceil(len / 25)
    function p(t: number, x: number, z: number): Vec {
      const h = 7 + 6 * Math.exp(-(((distance + (t * len) / n - 714) / 195) ** 2))
      return add(add(a, scaled(v, (t * len) / n)), [x * v[1], -x * v[0], z + h])
    }
    for (let i = 0; i < n; i++) {
      s.beam(0xb2a797, p(i, 0, -1), p(i + 1, 0, -1), 11.44, 1.76)
      s.beam(0x686e71, p(i, 0, 0), p(i + 1, 0, 0), 10.1, 0.17)
      for (const side of [-1, 1]) {
        s.beam(0xf7e8c2, p(i, side * 5.4, 0.22), p(i + 1, side * 5.4, 0.22), 0.31, 1.01)
        const bottom = p(i, side * 3, -2)
        s.beam(0xb5ada3, bottom, [bottom[0], bottom[1], w.sea - 0.4], 1.91)
      }
      if (i % 3 === 0) {
        s.beam(0x828887, p(i, 5, 0.62), p(i, 5, 6), 0.15)
        s.beam(s.night ? -0xffdda2 : 0x94938e, p(i, 5, 6), p(i, 3, 6), 0.23)
      }
    }
    distance += len
  }
}

export function bridge(axis: LocalTrack, w: Country, night: boolean) {
  const s = new Solid(night)
  if (w.kind === 'alpine') {
    arch(s, axis, w)
    return s.mesh()
  }
  const ocean = w.kind === 'ocean',
    city = w.kind === 'city',
    valley = w.kind === 'valley'
  if (ocean) {
    lift(s, axis)
    road(s, w)
  }
  const tracks = city ? [0, -5.8, 23, 28.7] : valley ? [0, -8] : ocean ? [0, 46] : [0]
  const step = ocean ? 20.72 : city ? 31 : 27
  const from = ocean ? -1588 : city ? -703 : valley ? -239 : -479
  const to = ocean ? 490 : city ? 703 : valley ? 239 : 479
  for (let y = from; y < to; y += step) {
    const p = axis.frame(axis.anchor + y),
      q = axis.frame(axis.anchor + y + step)
    for (const side of tracks) {
      if (ocean && Math.abs(y) < 38 && side === 0) continue
      const single = side !== 0
      if (single) {
        s.beam(0x8a8684, p(side, -1), q(side, -1), 4.52, 1.53)
        for (let i = 0; i < step; i += 0.82) {
          s.face(
            0xb5ada1,
            p(side - 1.32, -0.213, i),
            p(side + 1.32, -0.213, i),
            p(side + 1.32, -0.213, i + 0.25),
            p(side - 1.32, -0.213, i + 0.25),
          )
        }
        for (const dir of [-1, 1]) {
          s.beam(0xc7c9c7, p(side + dir * 0.81, -0.14), q(side + dir * 0.81, -0.14), 0.14)
          s.beam(0x617785, p(side + dir * 2.24, -1.43), q(side + dir * 2.24, -1.43), 0.14, 0.69)
          s.beam(0xadb6b6, p(side + dir * 2.18, 0.47), q(side + dir * 2.18, 0.47), 0.063)
          for (let k = 0; k < step; k += 5.25)
            s.beam(0x97a7ac, p(side + dir * 2.18, -0.44, k), p(side + dir * 2.18, 0.49, k), 0.082)
          if (city) s.beam(0x809099, p(side + dir * 2.1, -0.33), p(side + dir * 2.1, 6.7), 0.26)
        }
        if (city) {
          s.beam(0x596f7d, p(side - 2.2, 6.68), p(side + 2.2, 6.68), 0.23)
          s.beam(0x383947, p(side, 6.51), q(side, 6.51), 0.055)
        }
      }
      s.beam(0xaba5a2, p(side - 2.7, -2.24), p(side + 2.7, -2.24), 2.86, 1.32)
      s.beam(0x9c9995, p(side - 1.91, w.sea + 0.28), p(side + 1.91, w.sea + 0.28), 2.93, 0.92)
      for (const d of [-1, 1])
        s.beam(0xb2aca0, p(side + 1.38 * d, w.sea - 2), p(side + 1.38 * d, -2.62), 1.55)
      if (night && side === 0) s.box(-0xffbf65, ...p(2.94, 0.79), 0.26, 0.26, 0.25)
    }
  }
  return s.mesh()
}
