// The report provider returns untyped, sometimes incomplete JSON.
export type Obj = Record<string, unknown>
export const record = (o: unknown): Obj => (o && typeof o === 'object' ? (o as Obj) : {})
export const items = (o: unknown): Obj[] => (Array.isArray(o) ? o.map(record) : [])
export const text = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
export const numeric = (v: unknown) =>
  text(v) && Number.isFinite(Number(v)) ? Number(v) : undefined
export const codeOf = (o: Obj) =>
  text(o.station_code ?? o.stationCode ?? o.stn_code ?? o.code).toUpperCase()
// Ambiguous local timestamps vary with the viewer's timezone. Reject dates
// JavaScript would silently roll into the next month as well.
export function timestamp(value: unknown) {
  const iso = text(value)
  if (
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:[+-]\d\d:\d\d|Z)$/.test(
      iso,
    )
  )
    return
  const stamp = Date.parse(iso)
  const date = iso.slice(0, 10)
  if (Number.isFinite(stamp) && new Date(date).toISOString().startsWith(date)) return stamp
}
export function coachesOf(obj: Obj) {
  const raw =
    obj.rake ??
    obj.coach_position ??
    obj.coachPosition ??
    obj.coach_layout ??
    obj.coach_sequence ??
    obj.coaches
  const parts =
    typeof raw === 'string'
      ? raw.split(/[-, |]+/)
      : Array.isArray(raw)
        ? raw.map((c) => text(record(c).code || record(c).coach_number || c))
        : []
  const codes = parts.map((v) => v.toUpperCase()).filter((v) => /^[A-Z0-9]{1,6}$/.test(v))
  return codes.length >= 3 && codes.length <= 30 ? codes : undefined
}
export function validPlatform(value: unknown) {
  const p = text(value).toUpperCase()
  return /^[A-Z0-9/-]{1,5}$/.test(p) && !['-', '0', 'NA', 'TBA', 'N/A', 'NULL'].includes(p)
    ? p
    : undefined
}
