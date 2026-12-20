import * as T from 'three'
import type { CustomLayerInterface } from 'maplibre-gl'
import { type Run, distanceCovered } from './core/motion'
import { requestPack, family } from './core/modelPacks'
import { consist } from './render/rollingStock'
import { release } from './render/solid'
import { buildTrack, LocalTrack } from './render/track'

export function miniature(
  getRun: () => Run | undefined,
  dark: () => boolean,
): CustomLayerInterface {
  const scene = new T.Scene(),
    camera = new T.Camera()
  let renderer: T.WebGLRenderer
  let train: ReturnType<typeof consist> | undefined, axis: LocalTrack | undefined
  let redraw: (() => void) | undefined
  let key = '',
    section = -1
  const line = new T.Group()
  scene.add(line)
  const transform = new T.Matrix4(),
    scale = new T.Vector3()
  return {
    id: 'miniature',
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      redraw = () => map.triggerRepaint()
      const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),
        alpha = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      renderer = new T.WebGLRenderer({ canvas: map.getCanvas(), context: gl })
      renderer.autoClear = false
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, alpha)
    },
    render(_gl, args) {
      const r = getRun()
      if (!r) return
      const d = distanceCovered(r) * 1000,
        night = dark(),
        newKey = r.id + (night ? 'night' : 'day')
      if (key !== newKey || !train) {
        if (train) {
          scene.remove(train.group)
          release(train.group)
        }
        const models = requestPack(family(r.train))
        train = consist(r.train, night, models.data, r.fix)
        if (!models.data)
          void models.ready.then((data) => {
            if (data && key === newKey && redraw) {
              key = ''
              redraw()
            }
          })
        scene.add(train.group)
        key = newKey
        section = -1
      }
      const patch = Math.floor(d / 384)
      if (patch !== section || !axis) {
        release(line)
        section = patch
        axis = new LocalTrack(r.train, d)
        const start = patch * 384
        line.add(buildTrack(axis, night, start - 624, start + 1296))
      }
      const { origin, units } = axis
      transform.makeTranslation(origin.x, origin.y, 0).scale(scale.set(units, -units, units))
      camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(transform)
      const cars = train.group.children
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i],
          at = d - train.offsets[i]
        const p = axis.point(at),
          dir = axis.tangent(at, 8)
        car.position.set(...p)
        car.rotation.z =
          -Math.atan2(dir[0], dir[1]) + (train.reverseTail && i === cars.length - 1 ? Math.PI : 0)
      }
      renderer.resetState()
      renderer.clearDepth()
      renderer.render(scene, camera)
    },
    onRemove() {
      redraw = undefined
      release(scene)
      renderer?.dispose()
    },
  }
}
