import { paintBase, type Request } from './paint'

self.onmessage = ({ data }: { data: { id: number; params: Request } }) => {
  const { id, params } = data
  try {
    const raster = paintBase(params)
    self.postMessage({ id, raster }, { transfer: [raster.image.data.buffer] })
  } catch {
    self.postMessage({ id })
  }
}
