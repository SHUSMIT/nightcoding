import type { Map as GLMap, StyleSpecification } from 'maplibre-gl'
import { style } from './style'
import { overview } from './flatMap'
export type Mode = 'light' | 'dark' | 'system'
export type MapSettings = {
  mode: Mode
  relief: boolean
  rail: boolean
  stations: boolean
  buildings: boolean
  labels: boolean
}
const night: Record<string, string> = {
  '#acdaf6': '#0a2038',
  '#9cd2f4': '#0d2c4a',
  '#8ccce8': '#18446b',
  '#7fc6e2': '#1e4562',
  '#f6f4e9': '#1d3040',
  '#f8f8f5': '#242f3e',
  '#f7f8ef': '#263748',
  '#f8f8ef': '#223444',
  '#f5f4e9': '#243544',
  '#e7f1e0': '#203a40',
  '#c3e1c5': '#24433f',
  '#abd2bd': '#31504e',
  '#d4d7ca': '#465368',
  '#e9ebe4': '#667692',
  '#fafafa': '#9eabc6',
  '#ffffff': '#152132',
  '#91cfa0': '#155146',
  '#bce3ac': '#2d5348',
  '#efdfb8': '#4d463e',
  '#b6dbcf': '#17414a',
  '#e6e8cb': '#273c45',
  '#c0e5b6': '#204c42',
  '#e7e5e6': '#303444',
  '#ebeae6': '#283446',
  '#f8dfe0': '#452f47',
  '#f6ebcf': '#433d44',
  '#eeeae2': '#2c3849',
  '#a4d59f': '#1d4b3f',
  '#fff': '#455269',
  '#e4d4af': '#524839',
  '#fff9dd': '#88755b',
  '#d9d9d7': '#37485e',
  '#eeede9': '#37485e',
  '#788e9f': '#91a8c3',
  '#808795': '#becadd',
  white: '#142235',
  '#3885b4': '#79abdf',
  '#d6f3ff': '#0b253c',
  '#425668': '#d7e4f6',
  '#716f72': '#adbbce',
  '#ffffffcc': '#121e30d9',
  '#8c8199': '#9290aa',
  '#776696': '#b5a5e6',
  '#877590': '#9a8db4',
  '#618e77': '#071b29',
  '#7a947f': '#264655',
}
function tone(value: unknown): unknown {
  if (typeof value === 'string' && value in night) return night[value]
  if (Array.isArray(value)) return value.map(tone)
  return value
}
function tint(layer: string, key: string, value: unknown) {
  if (layer === 'terrain' && key === 'hillshade-highlight-color') return '#9caebb'
  if (layer === 'ties' && key === 'line-color') return '#314057'
  return tone(value)
}
for (const source of ['land', 'india', 'world', 'states'] as const) {
  const spec = style.sources[source]
  if (spec.type === 'geojson') spec.data = overview(source === 'world' ? 'borders' : source)
}
const darkStyle = structuredClone(style)
for (const layer of darkStyle.layers) {
  if (!('paint' in layer) || !layer.paint) continue
  for (const [key, value] of Object.entries(layer.paint))
    if (key.includes('color')) Object.assign(layer.paint, { [key]: tint(layer.id, key, value) })
}
export const palette = (dark: boolean): StyleSpecification => (dark ? darkStyle : style)
export function updatePalette(m: GLMap, dark: boolean) {
  for (const layer of palette(dark).layers) {
    if (!('paint' in layer) || !layer.paint || !m.getLayer(layer.id)) continue
    for (const [key, value] of Object.entries(layer.paint))
      if (key.includes('color'))
        m.setPaintProperty(layer.id, key as Parameters<GLMap['setPaintProperty']>[1], value)
  }
}
