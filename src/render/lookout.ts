import { clamp } from '../core/geometry'
import { alongside } from '../core/alongside'
import { approach } from '../core/sights'
import type { LocalTrack } from './track'
import type { Vec } from './solid'

const { abs, atan2, hypot, min, max, cos, sin, PI } = Math
const rad = PI / 180

// Follow the bearing to the actual site through a passing window. Fade the
// aim at both ends, so the next view reverts to the passenger's forward gaze.
export function lookout(
  axis: LocalTrack,
  reference: number,
  seat: number,
  installed: string[] | undefined,
  ground?: (x: number, y: number) => number,
) {
  if (!installed?.length || axis.flags(seat) & 2) return
  const km = reference / 1000
  let offset = Infinity
  let site
  for (const view of alongside(axis.trip).views) {
    const delta = abs(km - view.at)
    if (delta >= approach(view.distance) || delta >= offset || !installed.includes(view.item.title))
      continue
    site = view
    offset = delta
  }
  if (!site) return
  const [x, y] = axis.project(site.item.point)
  const h = site.item.height
  const here = axis.point(seat)
  const dx = x - here[0],
    dy = y - here[1]
  const z = ground?.(x, y) ?? here[2]
  const distance = max(hypot(dx, dy), 1)
  const ramp = clamp((1 - offset / approach(site.distance)) / 0.52)
  const blend = ramp * ramp * (3 - 2 * ramp)
  return {
    bend(right: boolean, facing: Vec) {
      if (right !== site.right) return { turn: 0, tilt: 0, zoom: 1 }
      const normal = (right ? 1 : -1) * (dx * facing[1] - dy * facing[0])
      const along = dx * facing[0] + dy * facing[1]
      const look = clamp(atan2(normal, along) / rad, 34, 136)
      const height = clamp(atan2(z + h * 0.46 - here[2] - 2.39, distance) / rad, -6, 27)
      const zoom = clamp(0.61 + Math.max(site.item.width * 0.42, h) / distance, 0.65, 1)
      return { turn: blend * (look - 73), tilt: (height + 2) * blend, zoom: 1 - blend * (1 - zoom) }
    },
    // Place the train in the foreground with the landmark beyond it. A
    // tram-sized gate and a 666 m truss need very different framing.
    panorama(eye: Vec, aim: Vec, yaw: number, pitch: number, mult: number, portrait: boolean) {
      const yawAngle = atan2(dy, dx) + PI - yaw * rad
      const tilt = clamp(32 + pitch, 7, 76) * rad
      const radius =
        max(99, distance * 1.22 + h * 0.56, min(site.item.width * 0.86, 424)) *
        clamp(mult, 0.62, 1.85) *
        (portrait ? 1.13 : 1)
      const target: Vec = [
        here[0] + dx * 0.39,
        here[1] + dy * 0.39,
        here[2] + (z - here[2]) * 0.4 + h * 0.18,
      ]
      const camera: Vec = [
        target[0] + radius * cos(tilt) * cos(yawAngle),
        target[1] + radius * cos(tilt) * sin(yawAngle),
        target[2] + radius * sin(tilt),
      ]
      // At long range an overview framed around the train makes even the
      // Taj Mahal a speck. Fly to the far side of the landmark instead.
      // Keep the rail corridor as the backdrop and preserve metre scale.
      if (
        (site.distance > 415 || ['agra', 'fort'].includes(site.item.id)) &&
        site.item.id !== 'howrah-bridge'
      ) {
        const complex = site.item.width > 390
        const scale = site.item.id === 'agra' ? 1.4 : complex ? 1.23 : 1.43
        const span =
          max(
            142,
            min(245, site.distance * 0.148),
            h * 3.0,
            max(site.item.width, site.item.depth) * scale,
          ) *
          clamp(mult, 0.62, 2) *
          (portrait ? 1.35 : 1)
        const az = yawAngle - PI + 0.42
        const rise = clamp((complex ? 24 : 22) + pitch, 9, 72) * rad
        camera[0] = x + span * cos(az) * cos(rise)
        camera[1] = y + span * sin(az) * cos(rise)
        camera[2] = z + h * 0.45 + span * sin(rise)
        target[0] = x
        target[1] = y
        target[2] = z + h * 0.34 - (complex ? span * 0.038 : 0)
      }
      camera[2] = max(camera[2], (ground?.(camera[0], camera[1]) ?? 0) + 8)
      for (let i = 0; i < 3; i++) {
        eye[i] += (camera[i] - eye[i]) * blend
        aim[i] += (target[i] - aim[i]) * blend
      }
    },
  }
}
