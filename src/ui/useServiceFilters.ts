import { useMemo, useState } from 'react'
import { groups } from '../core/catalog'
import { availableGroups, toggleType, filterParams, parseFilters } from '../core/filters'
import type { Run } from '../core/motion'

const mapOrder = (r: Run) =>
  ((parseInt(r.train.num) * 67) % 997) + (r.train.group < 3 ? -120 : r.train.group === 5 ? 50 : 0)

export function useServiceFilters(all: Run[]) {
  const [initialFilters] = useState(() => parseFilters(new URLSearchParams(window.location.search)))
  const [allowed, setAllowed] = useState(initialFilters.allowed)
  const [cat, setCat] = useState(initialFilters.cat)
  const [onlyMoving, setOnlyMoving] = useState(initialFilters.onlyMoving)
  const [speed, setSpeed] = useState(initialFilters.speed)
  const running = useMemo(() => new Set(all.map((r) => r.train.num)), [all])
  const filtered = allowed.length !== groups.length || !!cat || onlyMoving || speed > 0
  const listed = useMemo(
    () =>
      all
        .filter(
          (r) =>
            allowed.includes(r.train.group) &&
            (!cat || r.train.cat === cat || r.train.motionClass === cat) &&
            (!onlyMoving || !r.halt) &&
            (!speed || (r.speedKnown && r.speed >= speed)),
        )
        .sort((a, b) => mapOrder(a) - mapOrder(b)),
    [all, allowed, cat, onlyMoving, speed],
  )
  function clearFilters() {
    setAllowed(availableGroups)
    setCat('')
    setOnlyMoving(false)
    setSpeed(0)
  }
  function toggleGroup(g: number) {
    setCat('')
    setAllowed((a) => toggleType(a, g))
  }
  function setOnly(g: number) {
    setCat('')
    setSpeed(0)
    setOnlyMoving(false)
    setAllowed((a) => (a.length === 1 && a[0] === g ? availableGroups : [g]))
  }
  const mapLink = new URL('/', window.location.origin)
  if (filtered) mapLink.search = filterParams({ allowed, cat, onlyMoving, speed }).toString()
  return {
    allowed,
    toggleGroup,
    setOnly,
    cat,
    setCat,
    onlyMoving,
    setOnlyMoving,
    speed,
    setSpeed,
    filtered,
    clearFilters,
    listed,
    running,
    mapLink,
  }
}
