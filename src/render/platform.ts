import * as T from 'three'
import { stations, stationTrains, name } from '../core/catalog'
import { type Props } from './models'
import { type LocalTrack } from './track'
import { shadow, waiting } from './travellers'
import { Solid, type Vec } from './solid'
import type { Plan } from './surface'
import { stationMesh } from './stationMesh'
import type { SitePlan } from './stationData'
import type { Clearance } from './corridor'
const { sin, cos, PI, abs } = Math

function enamel(code: string, night: boolean) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 384
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#2d2721'
  ctx.fillRect(0, 0, c.width, c.height)
  const enamel = ctx.createLinearGradient(0, 0, 0, c.height)
  enamel.addColorStop(0, '#ffdf55')
  enamel.addColorStop(1, '#ffb40a')
  ctx.fillStyle = enamel
  ctx.fillRect(14, 14, 996, 356)
  const native = stations[code]?.[6],
    title = name(code).toUpperCase()
  ctx.fillStyle = '#1b1b13'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (native) {
    ctx.font = 'bold 123px sans-serif'
    ctx.fillText(native, 512, 115, 947)
  }
  ctx.font = '900 134px "Inter Variable",sans-serif'
  ctx.fillText(title, 512, native ? 263 : 196, 952)
  const material = new T.MeshBasicMaterial({
    color: night ? 0xcac8d2 : 0xffffff,
    map: new T.CanvasTexture(c),
  })
  material.map!.colorSpace = T.SRGBColorSpace
  material.map!.anisotropy = 4
  return material
}
function board(group: T.Group, s: Solid, paint: T.Material, at: Vec, yaw: number, size = 1) {
  const w = 6.3 * size,
    h = 2.36 * size
  for (const sign of [-1, 1]) {
    const x = at[0] + sign * cos(yaw) * (w / 2 - 0.27),
      y = at[1] + sign * sin(yaw) * (w / 2 - 0.27)
    const base = at[2] - 0.84
    s.column(0x26211f, x, y, base + 0.82, 0.094, 2.1 + h, 0.09)
    s.column(0xf9a709, x, y, base + 1.58, 0.1, 1.35 + h)
    const face = new T.Mesh(new T.PlaneGeometry(w, h), paint)
    face.rotation.order = 'ZXY'
    face.rotation.z = yaw + (sign > 0 ? 0 : PI)
    face.rotation.x = PI / 2
    face.position.set(
      at[0] + sin(yaw) * 0.062 * sign,
      at[1] - cos(yaw) * 0.062 * sign,
      base + 2.29 + h / 2,
    )
    group.add(face)
  }
}

// Mapped layouts take precedence. Use the same scenery pack for their
// smaller details and the fallback at stations lacking usable geometry.
export function platforms(
  axis: LocalTrack,
  props: Props,
  plan: Plan,
  sites: SitePlan[],
  near: Clearance,
  compact: boolean,
) {
  const group = new T.Group(),
    s = new Solid(props.night),
    overhead = new Solid(props.night)
  let mapped = 0,
    footbridges = 0,
    illustrated = 0
  for (const site of sites) {
    const { code, here } = site
    const station = stations[code]
    if (!station) continue
    let paint: T.Material | undefined
    const show = (p: Vec, angle: number, scale = 1) =>
      board(group, s, (paint ??= enamel(code, props.night)), p, angle, scale)
    const built = stationMesh(site, axis, near, s, overhead, props, plan, show, compact)
    footbridges += built.bridges
    if (built.platforms) {
      mapped += built.platforms
      continue
    }
    illustrated++
    const major =
      (stationTrains.get(code)?.length ?? 0) > 62 ||
      station[7] === 'J' ||
      station[7] === 'T' ||
      /^NSG[12]$/.test(station[8] || '')
    const small = station[7] === 'H'
    const origin = axis.bufferStart && here === 0
    const terminal = axis.bufferEnd && here === axis.section.end
    const back = origin ? -24 : terminal ? -524 : small ? -142 : major ? -328 : -215,
      front = terminal ? 24 : origin ? 524 : small ? 94 : major ? 233 : 155
    const yaw = (x: number) => {
      const a = axis.tangent(here + x, 9)
      return -Math.atan2(a[0], a[1])
    }
    const pose = (along: number, x: number, height = 0.84) => axis.frame(here + along)(x, height)
    for (const k of small ? [-1] : [1, -1]) {
      // A continuous warning strip follows the same curve as the rails.
      for (let p = back; p < front; p += 4) {
        const a = axis.frame(here + p),
          b = axis.frame(here + Math.min(front, p + 4))
        const strip = (paint: number, x: number, y: number, z: number, h = z) =>
          s.face(paint, a(k * x, z), b(k * x, z), b(k * y, h), a(k * y, h))
        const edge = (p - back) % 8 === 0 ? 0xf5ede1 : 0xb0412c
        strip(0x8c7a68, 2.18, 2.18, -0.9, 0.69)
        strip(edge, 2.14, 2.14, 0.59, 0.847)
        strip(edge, 2.14, 2.52, 0.847)
        strip(0xd2bdab, 2.52, 3.09, 0.84)
        strip(0xffc342, 3.09, 3.32, 0.85)
        strip(0xb8a48f, 3.32, 3.7, 0.84)
        strip(0xb8b1a6, 3.7, 11.8, 0.84)
        strip(0x86705a, 11.8, 11.8, 0.84, -0.92)
        strip(0xd8824f, 11.4, 11.81, 0.89)
        s.beam(0x948f87, a(k * 3.73, 0.847), a(k * 11.8, 0.847), 0.027)
        const bay =
          (p >= -48 && p < 16 && k > 0 && !small) ||
          (p >= -48 && p < -16 && small) ||
          (!small &&
            k > 0 &&
            (((p >= -120 || p < -136) && p < -87 && p >= -88 - 16 * (major ? 8 : 4)) ||
              (p >= 56 && p < 56 + 16 * (major ? 8 : 4))))
        if (bay) strip(props.night ? 0xc6ae8f : 0x93897b, 3.73, 11.2, 0.852)
        if (p >= -136 && p < -123 && !small) strip(0x8a8379, 4.43, 8.8, 0.853)
        if ((p - back) % 8 === 0) s.beam(0x918c84, a(k * 3.73, 0.86), a(k * 11.8, 0.86), 0.028)
      }
      for (const x of [back, front])
        s.beam(0x9c8b72, pose(x, k * 2.15, 0.1), pose(x, k * 11.8, 0.1), 0.24, 1.47)
      for (const along of [back + 9, front - 11]) show(pose(along, 7 * k), yaw(along) + k * 0.36)
      for (let along = back + 24; along < front - 14; along += 32) {
        props.add('lamp', pose(along, 11.1 * k), yaw(along))
        if (abs(along + 72) < 15 || abs(along - 28) < 9) continue
        props.add('bench', pose(along, 6.96 * k), yaw(along) + (k < 0 ? PI : 0))
        props.add('planter', pose(along + 2.2, 6.95 * k), yaw(along))
        shadow(s, pose(along, 6.96 * k), 1.39, 0.52, yaw(along))
        shadow(s, pose(along + 2.2, 6.95 * k), 0.43, 0.41, yaw(along))
        if (abs(along - 5) < 32 || along - 9 < back) continue
        const key = Math.floor(here) + 3 * along + k * 137
        if (!small || key % 3 !== 0)
          waiting(s, props, pose(along - 8, 5.32 * k), yaw(along) + k * 1.46, key)
        if (major && key % 3 !== 1)
          waiting(s, props, pose(along - 6.72, 5.95 * k), yaw(along) + k * 1.92, key + 37)
      }
      if (!small || k < 0) {
        for (let along = -40; along <= (small ? -24 : 8); along += 16) {
          if (k < 0 && !small) continue
          if (along >= back + 8 && along <= front - 8)
            props.add('shelter', pose(along, 7.28 * k), yaw(along))
        }
        const bays = k < 0 ? 0 : major ? 8 : 4
        if (!small)
          for (let j = 0; j < bays; j++) {
            const along = -96 - j * 16
            if (along !== -128 && !origin) props.add('shelter', pose(along, 7.28 * k), yaw(along))
            if (k > 0 && !terminal)
              props.add('shelter', pose(64 + j * 16, 7.28 * k), yaw(64 + j * 16))
          }
      }
      const loc = pose(-9, k * 8.25)
      props.add('chai', loc, yaw(-9) + (k < 0 ? PI : 0))
      for (const step of terminal ? [] : [0, 1, 2, 3, 4]) {
        const distance = 44 + step * 7
        props.add('auto', pose(distance, k * 15, -0.61), yaw(distance) + 0.32 * k)
      }
    }
    for (const k of small ? [-1] : [-1, 1]) {
      const d = k > 0 ? 19 : -12
      show(pose(d, 8.54 * k), yaw(d) + PI / 2, 0.83)
    }
    if (!small) {
      const portal = origin ? 134 : -134
      if (!built.bridges) props.add('footway', pose(portal, 0, 0), yaw(portal))
      if (!terminal && !origin) props.add('tank', pose(-157, 17.5, -0.64), yaw(-157))
      const ctx = plan.ctx
      for (const k of [-1, 1]) {
        ctx.beginPath()
        for (let p = back; p <= front; p += 8) {
          const [x, y] = pose(p, k * 16)
          if (p === back) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = '#a2998c'
        ctx.lineWidth = 9
        ctx.stroke()
      }
    }
  }
  if (s.indices.length) group.add(s.mesh())
  if (overhead.indices.length) {
    const mesh = overhead.mesh()
    mesh.userData.cutaway = true
    group.add(mesh)
  }
  return { group, mapped, footbridges, illustrated }
}
