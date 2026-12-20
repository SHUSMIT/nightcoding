import { useEffect, useRef, useState } from 'react'
import type { Train } from '../core/catalog'
import { canReport, runId, type Fixes } from '../core/motion'
import { statusFor, fetchSchedule, RouteMismatch } from '../core/reports'
import { MIN } from '../core/time'

// A report and a missing timetable share one selection. Both successes and
// failures from a previous screen must stay out of the current one.
export function useTrainReports(notify: (text: string) => void) {
  const [checking, setChecking] = useState<string>()
  const [fail, setFail] = useState<{ id: string; changed: boolean }>()
  const [formations, setFormations] = useState<Record<string, string[]>>({})
  const [fixes, setFixes] = useState<Fixes>({})
  const requests = useRef(0)
  useEffect(
    () => () => {
      requests.current++
    },
    [],
  )

  function resetRequests() {
    requests.current++
    setChecking(undefined)
    setFail(undefined)
  }

  async function loadSchedule(number: string, day: number) {
    resetRequests()
    const token = requests.current
    try {
      const result = await fetchSchedule(number, day)
      if (token === requests.current) return result
    } catch {
      if (token === requests.current) notify('No complete schedule returned for ' + number)
    }
  }

  async function check(t: Train, d: number, manual = false) {
    if (!canReport(t)) {
      if (manual) notify('This service uses the published timetable')
      return
    }
    const id = runId(t, d),
      prior = fixes[id]
    if (prior && Date.now() - prior.checked < MIN) {
      if (manual) notify('Checked less than a minute ago')
      return
    }
    const token = ++requests.current
    setChecking(id)
    setFail(undefined)
    try {
      const fix = await statusFor(t, d)
      if (requests.current !== token) return
      if (prior && fix.stamp < prior.stamp) {
        if (manual) notify('The available report is older. Keeping the previous update.')
        return
      }
      setFixes((old) => ({ ...old, [id]: fix }))
      if (manual)
        notify(prior?.stamp === fix.stamp ? 'No newer report yet' : 'Train report updated')
    } catch (error) {
      if (requests.current === token) {
        const changed = error instanceof RouteMismatch
        setFail({ id, changed })
        if (manual)
          notify(
            changed
              ? 'Route mismatch. Verify the stops on NTES.'
              : 'No fresh report. Showing the current projection.',
          )
      }
    } finally {
      if (requests.current === token) setChecking(undefined)
    }
  }

  return { fixes, check, checking, fail, formations, setFormations, loadSchedule, resetRequests }
}
