import { groups, classes } from './catalog.ts'

export const availableGroups = groups.map((_, i) => i)
const slugs = groups.map((g) => g.name.toLowerCase().replaceAll(' ', '-'))
export type Filters = { allowed: number[]; cat: string; onlyMoving: boolean; speed: number }

export function toggleType(selected: number[], next: number) {
  if (selected.length === groups.length) return [next]
  if (!selected.includes(next)) return [...selected, next]
  return selected.length === 1 ? availableGroups : selected.filter((i) => i !== next)
}

// Only the public catalogue filters go into a shared link. Never include
// the user's location, bookmarks, nearby point or search text.
export function filterParams({ allowed, cat, onlyMoving, speed }: Filters) {
  const params = new URLSearchParams()
  if (allowed.length !== groups.length) params.set('type', allowed.map((i) => slugs[i]).join(','))
  if (cat) params.set('service', cat)
  if (onlyMoving) params.set('moving', '1')
  if (speed) params.set('speed', String(speed))
  return params
}
export function parseFilters(params: URLSearchParams): Filters {
  const cat = params.get('service') || ''
  const names = params.get('type')?.toLowerCase().split(',') ?? []
  const allowed = availableGroups.filter((i) => names.includes(slugs[i]))
  const speed = Number(params.get('speed'))
  return {
    allowed: allowed.length ? allowed : availableGroups,
    cat: Object.hasOwn(classes, cat) ? cat : '',
    onlyMoving: params.get('moving') === '1',
    speed: speed > 0 && speed <= 160 && speed % 5 === 0 ? speed : 0,
  }
}
