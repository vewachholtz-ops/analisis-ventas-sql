// El cielo: el borde de la Tierra con su atmósfera, claro de día y con estrellas de noche.
import { BufferAttribute, BufferGeometry, Color, Mesh, ShaderMaterial } from 'three'
import type { Compartido } from './terreno'

export interface TonosCielo {
  bajo: string
  alto: string
}

export function crearCielo(compartido: Compartido): { malla: Mesh<BufferGeometry, ShaderMaterial>; tonos: (t: TonosCielo) => void } {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const m = new ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: { ...compartido, uBajo: { value: new Color('#dfe9ec') }, uAlto: { value: new Color('#b9d0da') } },
    vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
  vDir = (inverse(viewMatrix) * vec4(p.xyz / p.w, 0.0)).xyz;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uBajo;
uniform vec3 uAlto;
uniform float uNoche;
varying vec3 vDir;
float azar(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  vec3 o = cameraPosition + vec3(0.0, 6371.0, 0.0);
  float t = -dot(o, d);
  float a = max(0.0, (t > 0.0 ? length(o + d * t) : length(o)) - 6371.0);
  vec3 dia = mix(uBajo, uAlto, smoothstep(0.0, 1500.0, a));
  dia += vec3(0.05, 0.05, 0.045) * exp(-a / 70.0);
  vec3 noche = mix(uAlto, uBajo, exp(-a / 420.0));
  noche += vec3(0.05, 0.19, 0.34) * exp(-a / 95.0) + vec3(0.10, 0.22, 0.30) * exp(-a / 22.0);
  vec3 q = d * 420.0;
  vec3 c = floor(q);
  float h = azar(c);
  float e = smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * step(0.9968, h);
  noche += vec3(0.75, 0.85, 1.0) * e * (0.25 + 0.6 * fract(h * 917.0)) * smoothstep(60.0, 700.0, a);
  gl_FragColor = vec4(mix(dia, noche, uNoche), 1.0);
  #include <colorspace_fragment>
}`,
  })
  const malla = new Mesh(g, m)
  malla.frustumCulled = false
  malla.renderOrder = -10
  return {
    malla,
    tonos: (t) => {
      m.uniforms.uBajo.value.set(t.bajo)
      m.uniforms.uAlto.value.set(t.alto)
    },
  }
}
