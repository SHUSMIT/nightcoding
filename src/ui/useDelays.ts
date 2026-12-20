import { useEffect, useMemo, useState } from 'react'
import { asof, readBundle, stationPriority } from '../core/catalog'
import { delayPins, validArchive, type DelayArchive } from '../core/delays'
import { stationOrder } from '../core/mapStations'

export function useDelays(
  needed: boolean,
  mapIndex: number | undefined,
  filter: 'all' | 'low' | 'high' = 'all',
) {
  const [archive, setArchive] = useState<DelayArchive>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!needed || archive) return
    let ignore = false
    setFailed(false)
    readBundle<DelayArchive>('station-delays', asof + '-1', retry)
      .then((result) => {
        if (!validArchive(result, asof)) throw Error('Mismatched station archive')
        if (!ignore) setArchive(result)
      })
      .catch(() => {
        if (!ignore) setFailed(true)
      })
    return () => {
      ignore = true
    }
  }, [needed, retry, archive, asof])
  const index = mapIndex === undefined || mapIndex < 0 ? 6 : Math.min(6, mapIndex)
  const pins = useMemo(
    () =>
      mapIndex === undefined
        ? undefined
        : archive
          ? delayPins(archive, index, stationPriority).filter(
              (p) => filter === 'all' || p.level === filter,
            )
          : [],
    [mapIndex, archive, index, stationPriority, filter],
  )
  const markers = useMemo(
    () =>
      pins
        ?.slice()
        .sort((a, b) => (stationOrder.get(a.code) ?? 100) - (stationOrder.get(b.code) ?? 100)),
    [pins],
  )
  return { archive, failed, index, pins, markers, retry: () => setRetry((x) => x + 1) }
}
