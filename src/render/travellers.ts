import { seed, type Solid, type Vec } from './solid'
import type { Props } from './models'

const travellers = ['backpack', 'luggage', 'reader', 'kurta'] as const

// Tiny contact shadows stay attached to the platform slab, which can be
// several metres above the ground. A stable seed keeps the same people
// in place when the next section streams in or the lighting changes.
export function shadow(s: Solid, p: Vec, along: number, across: number, angle: number) {
  const dx = Math.cos(angle),
    dy = Math.sin(angle)
  const point = (a: number): Vec => {
    const x = Math.cos(a) * across,
      y = Math.sin(a) * along
    return [p[0] + dx * x - dy * y, p[1] + dy * x + dx * y, p[2] + 0.027]
  }
  const a = point(0)
  for (let i = 1; i < 7; i++)
    s.face(0x958678, a, point((i * Math.PI) / 4), point(((i + 1) * Math.PI) / 4))
}
export function waiting(s: Solid, props: Props, p: Vec, angle: number, index: number) {
  const rng = seed(Math.imul(index + 111, 9919))
  const key = travellers[Math.floor(rng() * travellers.length)]
  const h = 0.922 + 0.12 * rng()
  const yaw = angle + (rng() - 0.5) * 1.56
  props.add(key, p, yaw, h, 0.82 + 0.29 * rng())
  shadow(s, p, 0.39, key === 'luggage' ? 0.51 : 0.3, yaw)
}
