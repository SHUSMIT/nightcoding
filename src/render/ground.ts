import * as T from 'three'
import { seed, type Vec } from './solid'
import { clamp } from '../core/geometry'
import { opticalWidth, type Overhead } from './optical'

let roughness: Uint8Array<ArrayBuffer> | undefined

// A small, seamless noise field. Mipmaps filter out the fine detail as the
// camera pulls away. All views use the same metre scale, including phone views.
function rockGrain() {
  const n = 256
  if (!roughness) {
    const rng = seed(9234)
    const out = new Float32Array(n * n)
    for (let k = 0; k < 6; k++) {
      const extent = 8 << k,
        rate = extent / n,
        weight = [0.28, 0.23, 0.17, 0.13, 0.11, 0.08][k]
      const noise = Float32Array.from({ length: extent * extent }, rng)
      for (let y = 0; y < n; y++) {
        const b = Math.floor(y * rate),
          t = y * rate - b,
          u = t * t * (3 - 2 * t)
        const row = b * extent,
          next = ((b + 1) % extent) * extent
        for (let x = 0; x < n; x++) {
          const a = Math.floor(x * rate),
            v = x * rate - a,
            w = v * v * (3 - 2 * v),
            i = (a + 1) % extent
          out[y * n + x] +=
            weight *
            ((noise[row + a] * (1 - w) + noise[row + i] * w) * (1 - u) +
              (noise[next + a] * (1 - w) + noise[next + i] * w) * u)
        }
      }
    }
    roughness = Uint8Array.from(out, (v) => Math.round(255 * clamp(0.5 + (v - 0.5) * 1.84)))
  }
  const tex = new T.DataTexture(roughness, n, n, T.RedFormat)
  tex.wrapT = tex.wrapS = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

type Tint = (x: number, y: number, z: number, nz: number, color: T.Color) => void
type Options = {
  coords: number[]
  land: (x: number, y: number) => number
  night: boolean
  sun: Vec
  tint: Tint
  tile?: { texture: T.Texture; span: number }
  offset?: [number, number]
  strength?: number
  dusk?: boolean
}

// Shared vertices keep the light continuous across the grid. Vertex heights
// follow the DEM, detail colours follow slope, elevation and distance to water.
export function ground({
  coords,
  land,
  night,
  sun,
  tint,
  tile,
  offset = [0, 0],
  strength = 1,
  dusk = false,
}: Options) {
  const n = coords.length,
    g = new T.BufferGeometry(),
    length = n * n
  const points = new Float32Array(length * 3),
    uv = new Float32Array(length * 2),
    colors = new Float32Array(length * 3),
    sunlight = new Float32Array(length),
    ridge = new Float32Array(length)
  const indices = new (length > 65535 ? Uint32Array : Uint16Array)((n - 1) * (n - 1) * 6)
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const v = j * n + i,
        x = coords[i],
        y = coords[j]
      points[v * 3] = x
      points[v * 3 + 1] = y
      points[v * 3 + 2] = land(x, y)
      if (tile) {
        uv[v * 2] = x / tile.span + 0.5
        uv[v * 2 + 1] = y / tile.span + 0.5
      }
      if (i && j) {
        const a = v - n - 1,
          b = a + 1,
          c = v - 1
        indices[k++] = a
        indices[k++] = b
        indices[k++] = v
        indices[k++] = a
        indices[k++] = v
        indices[k++] = c
      }
    }
  g.setAttribute('position', new T.BufferAttribute(points, 3))
  g.setIndex(new T.BufferAttribute(indices, 1))
  if (tile) g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  g.computeVertexNormals()
  const normal = g.getAttribute('normal'),
    col = new T.Color()
  for (let i = 0; i < length; i++) {
    const nz = normal.getZ(i)
    const illumination = normal.getX(i) * sun[0] + normal.getY(i) * sun[1] + nz * sun[2]
    const exposure = 0.56 + 0.14 * nz + 0.55 * Math.max(-0.37, illumination)
    sunlight[i] = exposure
    if (dusk) {
      // Sample the relief toward the low sun once per vertex. The crest
      // blocks warm direct light while the shaded gorge retains blue sky fill.
      const x = points[3 * i],
        y = points[3 * i + 1],
        z = points[3 * i + 2]
      let slope = -0.31
      for (const d of [68, 174, 386, 775, 1400]) {
        const level = land(x + sun[0] * d, y + sun[1] * d)
        slope = Math.max(slope, (level - z) / d - sun[2])
      }
      const factor = clamp(0.63 - slope * 3.8) * clamp(0.59 + illumination * 1.63)
      ridge[i] = factor
    }
    tint(points[3 * i], points[3 * i + 1], points[3 * i + 2], nz, col)
    colors[3 * i] = col.r * exposure * (night ? 0.102 : 1)
    colors[3 * i + 1] = col.g * exposure * (night ? 0.175 : 1)
    colors[3 * i + 2] = col.b * exposure * (night ? 0.341 : 1)
  }
  g.setAttribute('ridge', new T.BufferAttribute(ridge, 1))
  g.setAttribute('illumination', new T.BufferAttribute(sunlight, 1))
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  const mat = new T.MeshBasicMaterial({ vertexColors: true, map: tile?.texture ?? null })
  const noise = rockGrain()
  const optical = { value: null as T.Texture | null }
  const hasImagery = { value: 0 }
  mat.userData.textures = [noise]
  mat.userData.drape = (plate: Overhead) => {
    const texture = new T.CanvasTexture(plate.canvas)
    texture.anisotropy = 4
    texture.colorSpace = T.SRGBColorSpace
    mat.userData.textures.push(texture)
    optical.value = texture
    hasImagery.value = plate.year === 2025 ? 1 : 0.96
  }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.optical = optical
    shader.uniforms.hasImagery = hasImagery
    shader.uniforms.skyFill = {
      value: night ? new T.Vector3(0.12, 0.2, 0.36) : new T.Vector3(1, 1, 1),
    }
    shader.uniforms.footprint = { value: opticalWidth }
    shader.uniforms.sunsetAlpine = { value: dusk ? 1 : 0 }
    shader.uniforms.grainField = { value: noise }
    shader.uniforms.strength = { value: strength }
    shader.uniforms.anchor = { value: new T.Vector2(...offset) }
    const varyings =
      'centroid varying vec3 localPoint;centroid varying float steepness; varying float daylight; varying float ridgeLight;\n'
    shader.vertexShader =
      varyings +
      'attribute float illumination; attribute float ridge;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPoint=position; steepness=1.-normal.z; daylight=illumination; ridgeLight=ridge;',
      )
    shader.fragmentShader =
      varyings +
      'uniform float sunsetAlpine;uniform sampler2D optical; uniform float hasImagery; uniform vec3 skyFill; uniform float footprint; uniform sampler2D grainField;uniform float strength;uniform vec2 anchor;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      // Separate optical and street extents keep the satellite texture over
      // distant ridges without stretching a single edge pixel to the horizon.
      if (hasImagery>0.) {
        vec2 xy=localPoint.xy/footprint;
        vec4 aerial=texture2D(optical,xy+.5);
        float detail=.13;
        #ifdef USE_MAP
          detail=diffuseColor.a*(1.-smoothstep(.38,.489,max(abs(vMapUv.x-.5),abs(vMapUv.y-.5))));
        #endif
        float visibility=(1.-smoothstep(.395,.499,length(xy)))*aerial.a*hasImagery;
        vec3 surface=aerial.rgb*daylight*skyFill*diffuse;
        diffuseColor.rgb=mix(diffuseColor.rgb,surface,visibility*(1.-detail));
      }
      if(sunsetAlpine>0.){
        float exposure=smoothstep(.05,.975,ridgeLight);
        vec3 shadow=diffuseColor.rgb*vec3(.385,.609,.89)+vec3(.009,.016,.037);
        vec3 golden=diffuseColor.rgb*vec3(1.57,1.01,.55)+vec3(.025,.006,.0);
        diffuseColor.rgb=mix(shadow,golden,exposure);
      }
      diffuseColor.a=opacity;
      vec2 st=localPoint.xy+anchor;
      float cliff=smoothstep(.035,.34,steepness);
      vec2 strata=st*vec2(.006,.009)+localPoint.z*vec2(.002,.011);
      float n1=texture2D(grainField,st*.00245).r;
      float n2=texture2D(grainField,strata+.031*n1).r;
      float n3=texture2D(grainField,st*.046+vec2(.07*n2,.04*n1)).r;
      float edges=abs(n2-.53);
      float trees=1.13*(n1-.5)+.73*(n2-.5)+.39*(n3-.5);
      float stone=.63*(n1-.5)+1.29*(edges-.15)+.5*(n3-.5);
      diffuseColor.rgb*=max(.38,1.+strength*mix(trees,stone,cliff));
      diffuseColor.rgb+=strength*vec3(.72,-.15,-.6)*(n1-.5)*diffuseColor.rgb;
     `,
        )
        .replace(
          '#include <fog_fragment>',
          `
        #include <fog_fragment>
        #ifdef FOG_EXP2
          if(distance(cameraPosition,localPoint)*fogDensity>2.35)gl_FragColor.rgb=fogColor;
        #endif
     `,
        )
  }
  return new T.Mesh(g, mat)
}
