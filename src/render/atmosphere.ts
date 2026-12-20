import * as T from 'three'
import type { SceneName } from '../core/rides'
import type { Vec } from './solid'

// Analytic sky, water and highlights, with the same sun direction in each.
// The geometry, lighting and camera move independently. No skybox download.
const noise = `
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float grain(vec2 p){
 vec2 q=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(q),hash(q+vec2(1.,0.)),f.x),mix(hash(q+vec2(0.,1.)),hash(q+1.),f.x),f.y);
}
float textureAt(vec2 p){
 float n=grain(p)*.54;
 p=mat2(.93,1.72,-1.72,.93)*p;
 n+=grain(p+17.)*.26;
 p=mat2(1.94,-.63,.63,1.94)*p;
 n+=grain(p)*.14+grain(p*2.1)*.06;
 return n;
}
`
const skyVertex = `
varying vec3 ray;
void main(){
 ray=position;
 vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
 gl_Position=p.xyww;
}
`
const skyFragment = `
uniform vec3 sunDir;
uniform vec3 horizon;
uniform vec3 midSky;
uniform vec3 zenith;
uniform float night;
uniform float sunset;
uniform float time;
varying vec3 ray;
${noise}
void main(){
 vec3 v=normalize(ray);
 float h=max(0.,v.z);
 float glow=clamp(dot(v,sunDir),0.,1.);
 vec3 col=mix(horizon,midSky,smoothstep(-.04,.32,h));
 col=mix(col,zenith,smoothstep(.13,.84,h));
 vec3 solar=mix(vec3(1.,.76,.38),vec3(.54,.75,1.),night);
 col=mix(col,mix(vec3(.115,.174,.314),vec3(.423,.235,.32),(1.-smoothstep(.0,.14,h))),
       sunset*.58*(1.-pow(glow,3.))*smoothstep(.015,.425,h));
 col+=vec3(1.,.24,.026)*sunset*pow(glow,6.)*.56;
 col+=vec3(.35,.08,.004)*sunset*exp(-abs(h-.093)*10.);
 col+=solar*(pow(glow,10.)*.21+pow(glow,170.)*.65+pow(glow,880.)*.81)*(1.-night*.73);
 if(night>.5&&h>.04){
    vec2 starUV=(v.xy/(h+.55))*440.;
    vec2 cell=floor(starUV);
    float spark=step(.9976,grain(cell*vec2(1.9,8.)))*
      (1.-smoothstep(.05,.38,length(fract(starUV)-.5)))*smoothstep(.04,.55,h);
    col+=vec3(spark);
 }
 col=mix(col,mix(vec3(2.5,2.1,1.2),vec3(1.,1.12,1.6),night),smoothstep(.99969,.99981,glow));
 col=mix(col,col*vec3(1.18,.88,.68),sunset*pow(glow,7.));
 if(h>.008){
   vec2 uv=v.xy/(h+.007)*vec2(1.12,2.68)+vec2(time*.0012,0.);
   float cloud=textureAt(uv);
   vec3 tint=mix(vec3(.86,.88,1.),vec3(1.28,1.14,.95),smoothstep(.44,.76,cloud));
   tint=mix(tint,mix(vec3(.56,.25,.27),vec3(1.13,.69,.36),smoothstep(.46,.72,cloud)),sunset);
   tint=mix(tint,vec3(.085,.121,.207),night);
   float opacity=smoothstep(.545,.735,cloud)*smoothstep(.0,.15,h)*(.9-.49*night);
   col=mix(col,tint,opacity);
 }
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}
`
const seaVertex = `
varying vec3 world;
void main(){
 world=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`
const seaFragment = `
uniform vec3 sunDir;
uniform vec3 horizon;
uniform vec3 sea;
uniform float night;
uniform float time;
uniform vec2 across;
uniform float mist;
uniform float sheen;
uniform sampler2D reflectionMap;
uniform mat4 waterCamera;
varying vec3 world;
${noise}
void main(){
 vec3 r=world-cameraPosition;
 float distanceToEye=length(r);
 vec3 v=r/distanceToEye;

 vec2 p=world.xy;
 float lateral=dot(p,across);
 float a=textureAt(p*vec2(.015,.023));
 vec2 q=p*vec2(.31,1.06)+vec2(time*.20,-time*.28);
 float n=grain(q)*.6+grain(q*2.6+time*.41)*.32+grain(q*4.4-time*.32)*.08;
 float glimmer=pow(max(0.,1.-abs(v.z)),3.);
 float rough=1.-smoothstep(45.,440.,distanceToEye);
 float waves=mix(a,n,rough);
 vec3 color=sea*(.65+waves*.57+a*.25);
 color=mix(color,horizon,.03+.36*glimmer);
 if(sheen>0.){
    vec4 projected=waterCamera*vec4(world,1.);
    vec2 uv=projected.xy/projected.w*.5+.5;
    vec2 drift=vec2(waves-.49,n-.5)*vec2(.019,.068)*(.49+.51*rough);
    vec4 mirrored=texture2D(reflectionMap,clamp(uv+drift,.002,.998));
    vec3 tint=mix(vec3(.72,.9,.97),vec3(.92,.93,1.13),night);
    float amount=sheen*(.28+.54*glimmer);
    color=color*(1.-amount*mirrored.a)+amount*mirrored.rgb*tint;
 }
 vec3 reflected=reflect(v,normalize(vec3((waves-.52)*.24,(n-.48)*.28,1.)));
 float highlight=max(0.,dot(reflected,sunDir));
 color+=mix(vec3(1.,.78,.49),vec3(.34,.66,1.),night)*(pow(highlight,72.)*.25+pow(highlight,900.)*1.65);
 float shadow=smoothstep(1.8,4.+abs(world.z)*.07,abs(lateral+world.z*.39));
 color*=mix(.58,1.,shadow);
 color+=smoothstep(.81,.99,n)*(.27+.38*glimmer)*rough*(1.-night*.8);
 float haze=1.-exp(-mist*mist*distanceToEye*distanceToEye);
 gl_FragColor=vec4(mix(color,horizon,haze*.88),1.);
 #include <colorspace_fragment>
}
`
export function atmosphere(
  scene: T.Scene,
  kind: SceneName,
  dark: boolean,
  seaLevel: number,
  side: Vec,
  compact: boolean,
  skyOnly = false,
  evening = false,
) {
  const horizon = new T.Color(
    dark
      ? 0x424675
      : evening
        ? 0xffb782
        : kind === 'alpine'
          ? 0xc7dfee
          : kind === 'ocean'
            ? 0xffebd8
            : 0xc9e3f0,
  )
  const haze = skyOnly
    ? dark
      ? 0.00079
      : 0.00054
    : kind === 'alpine'
      ? evening
        ? 0.00039
        : 0.00045
      : kind === 'ocean'
        ? 0.00069
        : 0.00081
  const color =
    kind === 'ocean'
      ? 0x139fb3
      : kind === 'alpine'
        ? 0x309eaa
        : kind === 'valley'
          ? 0x3a978f
          : 0x348aae
  scene.fog = new T.FogExp2(horizon, haze)
  scene.background = horizon
  const dir = new T.Vector3(
    side[0] * 0.79 - side[1] * 0.55,
    side[1] * 0.79 + side[0] * 0.55,
    dark ? 0.24 : evening ? 0.077 : 0.29,
  ).normalize()
  // Low western sun. Keeping the sun fixed in geographic space makes
  // reflections and the two window views agree as the railway curves.
  if (evening) dir.set(-0.942, -0.335, kind === 'alpine' ? 0.141 : 0.089).normalize()
  const uniforms = {
    reflectionMap: { value: null as T.Texture | null },
    waterCamera: { value: new T.Matrix4() },
    sheen: { value: 0 },
    sunDir: { value: dir },
    time: { value: 0 },
    sunset: { value: evening ? 1 : 0 },
    horizon: { value: horizon },
    night: { value: dark ? 1 : 0 },
    midSky: { value: new T.Color(dark ? 0x293c6e : evening ? 0xc47686 : 0x79c7f9) },
    zenith: { value: new T.Color(dark ? 0x081329 : evening ? 0x254284 : 0x2079c9) },
    sea: { value: new T.Color(dark ? 0x133765 : color) },
    mist: { value: haze },
    across: { value: new T.Vector2(side[0], side[1]) },
  }
  const dome = new T.Mesh(
    new T.SphereGeometry(32, 32, 20),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
    }),
  )
  dome.renderOrder = -100
  dome.frustumCulled = false
  scene.add(dome)
  const plane = new T.Mesh(
    new T.PlaneGeometry(28000, 28000),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: seaVertex,
      fragmentShader: seaFragment,
      side: T.DoubleSide,
    }),
  )
  plane.position.z = seaLevel
  plane.renderOrder = 1
  if (!skyOnly) scene.add(plane)
  else {
    plane.geometry.dispose()
    plane.material.dispose()
  }
  // Render the reflected train, piers, skyline and shore below the horizon.
  // Analytic sky and ripples still work on low-power GPUs without a second pass.
  const mirror = new T.PerspectiveCamera(),
    focus = new T.Vector3()
  const clip = [new T.Plane(new T.Vector3(0, 0, 1), -seaLevel - 0.03)]
  const clearColor = new T.Color()
  const reflection =
    skyOnly || kind === 'alpine' || navigator.hardwareConcurrency <= 2
      ? null
      : new T.WebGLRenderTarget(1, 1, { depthBuffer: true, generateMipmaps: false })
  const update = (
    time: number,
    renderer: T.WebGLRenderer,
    camera: T.PerspectiveCamera,
    aim: T.Vector3,
    quality: number,
  ) => {
    uniforms.time.value = time
    uniforms.sheen.value = 0
    if (!reflection || quality < 0.91) return
    const aspect = camera.aspect
    const edge = compact ? 286 : 492
    reflection.setSize(
      Math.max(1, Math.round(edge * Math.min(1, aspect))),
      Math.max(1, Math.round(edge / Math.max(1, aspect))),
    )
    const reflect = (p: T.Vector3) => p.setZ(seaLevel * 2 - p.z)
    reflect(mirror.position.copy(camera.position))
    mirror.up.copy(camera.up)
    mirror.lookAt(reflect(focus.copy(aim)))
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    // Reflect the vertical lens shift used to keep controls off the train.
    mirror.projectionMatrix.elements[9] *= -1
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
    mirror.updateMatrixWorld()
    uniforms.waterCamera.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    const original = renderer.getRenderTarget(),
      background = scene.background,
      previous = renderer.clippingPlanes
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(clearColor)
    plane.visible = dome.visible = false
    scene.background = null
    renderer.setClearColor(0, 0)
    renderer.clippingPlanes = clip
    renderer.setRenderTarget(reflection)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(original)
    renderer.clippingPlanes = previous
    renderer.setClearColor(clearColor, alpha)
    scene.background = background
    plane.visible = dome.visible = true
    uniforms.reflectionMap.value = reflection.texture
    uniforms.sheen.value = 1
  }
  return { update, dispose: () => reflection?.dispose() }
}
