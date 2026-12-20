import { useState, useLayoutEffect, useEffect } from 'react'
import type { MapSettings } from '../palette'

export function useStored<T>(key: string, initial: T, syncTabs = false) {
  const [v, set] = useState<T>(() => {
    try {
      const value = JSON.parse(localStorage.getItem('tr24:' + key) || 'null')
      return (key === 'map' ? { ...initial, ...value } : (value ?? initial)) as T
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('tr24:' + key, JSON.stringify(v))
    } catch {}
  }, [key, v])
  useEffect(() => {
    if (!syncTabs) return
    const receive = (e: StorageEvent) => {
      if (e.key !== 'tr24:' + key || e.newValue === null) return
      try {
        // Skip intermediate writes when another tab changes the selection twice.
        if (localStorage.getItem(e.key) === e.newValue) set(JSON.parse(e.newValue))
      } catch {}
    }
    window.addEventListener('storage', receive)
    return () => window.removeEventListener('storage', receive)
  }, [key, syncTabs])
  return [v, set] as const
}
function readSize() {
  const safeTop =
    parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0
  return { width: window.innerWidth, height: window.innerHeight, safeTop }
}
const isPhone = (w: number, h: number) => w <= 720 && h > w * 0.86
const defaultMap: MapSettings = {
  mode: 'system',
  rail: true,
  stations: true,
  relief: true,
  labels: true,
  buildings: true,
}

export function useAppearance() {
  const [size, resize] = useState(readSize)
  const small = isPhone(size.width, size.height)
  const [settings, setSettings] = useStored('map', defaultMap)
  const [system, setSystem] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const mapDark = settings.mode === 'dark' || (settings.mode === 'system' && system)
  const [lighting, setLighting] = useState<'day' | 'night' | 'sunset'>()
  const dark = lighting ? lighting === 'night' : mapDark
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute('content', dark ? '#162537' : '#eef5fa')
  }, [dark])
  useEffect(() => {
    const mode = matchMedia('(prefers-color-scheme: dark)')
    const theme = () => setSystem(mode.matches),
      update = () => resize(readSize())
    mode.addEventListener('change', theme)
    window.addEventListener('resize', update)
    return () => {
      mode.removeEventListener('change', theme)
      window.removeEventListener('resize', update)
    }
  }, [])
  return { size, small, settings, setSettings, mapDark, lighting, setLighting, dark }
}
