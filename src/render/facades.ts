import * as T from 'three'
import { Solid, type Vec } from './solid'

// Draw the windows in the wall material. A distant apartment block can
// still have a lit façade without allocating thousands of window meshes.
// The floor plan comes from the vector tile. The finish is illustrative.
export class Facades extends Solid {
  private walls: number[] = []
  wall(
    paint: number,
    a: Vec,
    b: Vec,
    c: Vec,
    d: Vec,
    light: number,
    base: number,
    length: number,
    seed: number,
  ) {
    const count = Math.max(1, Math.round(length / 3.25))
    const floors = Math.max(1, Math.round((d[2] - base) / 3.3))
    const start = ((a[2] - base) / Math.max(1, d[2] - base)) * floors
    while (this.walls.length < this.positions.length) this.walls.push(0)
    this.walls.push(0, start, seed, count, start, seed, count, floors, seed, 0, floors, seed)
    this.face(paint, a, b, c, d, light)
  }
  mesh() {
    const result = super.mesh()
    if (!this.walls.length) return result
    const walls = new Float32Array(this.positions.length)
    walls.set(this.walls)
    result.geometry.setAttribute('rooms', new T.BufferAttribute(walls, 3))
    const night = this.night
    const material = result.material
    material.onBeforeCompile = (shader) => {
      shader.uniforms.afterDark = { value: night ? 1 : 0 }
      shader.vertexShader =
        'attribute vec3 rooms; varying vec3 shelter;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n shelter=rooms;',
        )
      shader.fragmentShader =
        'varying vec3 shelter; uniform float afterDark;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        if (shelter.z>0.0 && shelter.y>0.0) {
          vec2 cell=floor(shelter.xy);
          vec2 pos=fract(shelter.xy);
          vec2 edge=max(vec2(.007),fwidth(shelter.xy)*.53);
          float id=fract(sin(dot(cell,vec2(47.723,9.105))+shelter.z*29.0)*492.91);
          float style=fract(shelter.z*5.381);
          float win=style<.23?.37:style<.43?.18:.256;
          vec2 inset=abs(pos-vec2(.5,.54));
          vec2 pane=1.-smoothstep(vec2(win,.208)-edge,vec2(win,.208)+edge,inset);
          float sill=1.-smoothstep(.024-edge.y,.024+edge.y,abs(pos.y-.277));
          float grid=1.-smoothstep(.013-edge.x,.013+edge.x,abs(pos.x-.5));
          float floorBand=1.-smoothstep(.021-edge.y,.021+edge.y,abs(pos.y-.922));
          float fade=1.-smoothstep(.28,1.,max(edge.x,edge.y));
          vec3 glass=mix(vec3(.031,.083,.133),vec3(.183,.282,.33),id);
          glass*=.8+.32*pos.y;
          if(afterDark>.5) glass=id>.61?mix(vec3(.61,.246,.074),vec3(1.,.77,.508),id):vec3(.017,.03,.061);
          if(style<.22) outgoingLight*=1.-.12*floorBand*fade;
          outgoingLight*=1.-.32*sill*fade;
          outgoingLight=mix(outgoingLight,glass,pane.x*pane.y*fade*(1.-grid*.57));
        }
        #include <opaque_fragment>`,
        )
    }
    return result
  }
}
