import { useEffect, useMemo, useState } from 'react'
import { changeTrip, readTrips, summary, travelMap, tripKey, type RailTrip } from '../core/passport'

const storageKey = 'tr24:passport:v1'
function read() {
  try {
    return { trips: readTrips(localStorage.getItem(storageKey)), error: '' }
  } catch {
    return {
      trips: [],
      error: 'Couldn’t read this passport. Check browser storage. No changes were made.',
    }
  }
}

export function usePassport(active: boolean, tracks: boolean) {
  const [{ trips, error }, setData] = useState(read)
  const [filter, setYear] = useState('')
  const [selected, setSelected] = useState('')
  const [draft, setDraft] = useState<{ num?: string; before?: RailTrip }>({})
  const years = useMemo(
    () => [...new Set(trips.map((t) => t.date.slice(0, 4)))].sort().reverse(),
    [trips],
  )
  const year = years.includes(filter) ? filter : ''
  const stats = useMemo(() => summary(trips, year), [trips, year])
  const focused = selected && active ? stats.rides.find((t) => tripKey(t) === selected) : undefined
  const map = useMemo(
    () => (active ? travelMap(tracks ? (focused ? [focused] : stats.rides) : []) : undefined),
    [active, tracks, focused, stats],
  )
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === storageKey || e.key === null) setData(read())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  function chooseYear(value: string) {
    setYear(value)
    setSelected('')
  }
  function save(before?: RailTrip, after?: RailTrip) {
    // Read on write so a form left open in another tab cannot erase newer trips.
    const current = read()
    if (current.error) throw Error(current.error)
    const next = changeTrip(current.trips, before, after)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      throw Error(
        'Couldn’t save this change. Check that this browser allows local storage and has space.',
      )
    }
    setData({ trips: next, error: '' })
    chooseYear(year && after ? after.date.slice(0, 4) : year)
  }
  return {
    active,
    trips,
    years,
    year,
    chooseYear,
    stats,
    map,
    focused,
    setSelected,
    draft,
    setDraft,
    error,
    save,
  }
}
