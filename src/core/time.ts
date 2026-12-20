export const DAY = 86400000,
  IST = 19800000,
  MIN = 60000
export const today = (ts: number) => Math.floor((ts + IST) / DAY)
export const start = (day: number) => day * DAY - IST
export const sinceStart = (day: number, ts: number) => (ts - start(day)) / MIN
export const dayString = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)
export const weekday = (day: number) => (((day + 4) % 7) + 7) % 7
export const dayLabel = (day: number, long = false) =>
  new Date(day * DAY).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(long ? { weekday: 'short' } : {}),
  })
export const pad = (n: number) => String(n).padStart(2, '0')
export function fmt(value: number) {
  if (!Number.isFinite(value)) return '—'
  const mins = ((Math.floor(value) % 1440) + 1440) % 1440
  return pad(Math.floor(mins / 60)) + ':' + pad(mins % 60)
}
export const clock = (ts: number) => fmt((ts + IST) / MIN)
export function duration(mins: number) {
  let n = Math.max(0, Math.round(mins))
  const d = Math.floor(n / 1440)
  n -= d * 1440
  return [
    d ? d + 'd' : '',
    n >= 60 ? Math.floor(n / 60) + 'h' : '',
    n % 60 || (!d && !n) ? (n % 60) + 'm' : '',
  ]
    .filter(Boolean)
    .join(' ')
}
export function relative(mins: number) {
  const n = Math.round(mins)
  return n === 0 ? 'Now' : n > 0 ? 'In ' + duration(n) : duration(-n) + ' ago'
}
export function delayLabel(mins: number, short = false) {
  const n = Math.round(mins)
  if (!n) return 'On time'
  return short
    ? (n < 0 ? '−' : '+') + Math.abs(n) + 'm'
    : duration(Math.abs(n)) + (n < 0 ? ' early' : ' late')
}
export type ClockState = { time: number; stamp: number; rate: number; live: boolean }
export const realTime = (): ClockState => ({
  time: Date.now(),
  stamp: performance.now(),
  rate: 1,
  live: true,
})
export const simulation = (time: number, rate = 0): ClockState => ({
  time,
  rate,
  stamp: performance.now(),
  live: false,
})
export const instant = (c: ClockState) =>
  c.live ? Date.now() : c.time + (performance.now() - c.stamp) * c.rate
