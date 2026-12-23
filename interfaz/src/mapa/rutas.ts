// Las rutas dibujadas sobre el relieve: líneas de ancho parejo en pantalla, más gruesas donde pasan más camiones, con
// marcas que avanzan en el sentido en que va la carga. Las que se destacan van en amarillo y las demás, en gris claro.
import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, ShaderMaterial, Vector2, Color } from 'three'
import type { Caminos } from './caminos'
import { GLSL_GEO } from './geo'
import type { Compartido } from './terreno'

const PASO = 6 // km entre puntos, para que la línea siga los cerros

export class Rutas {
  readonly malla: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private readonly tramoDe: number[] = []
  private readonly antes: InstancedBufferAttribute
  private readonly ahora: InstancedBufferAttribute
  /** Cuánto se destaca cada tramo, antes y ahora. */
  private readonly tono: InstancedBufferAttribute
  private paso = 1

  constructor(caminos: Caminos, altura: (lon: number, lat: number) => number, compartido: Compartido) {
    const a: number[] = []
    const b: number[] = []
    const km: number[] = []
    caminos.tramos.forEach((t, i) => {
      let largo = 0
      for (let j = 0; j + 1 < t.linea.length; j++) {
        const [p, q] = [t.linea[j], t.linea[j + 1]]
        const d = Math.hypot((q[0] - p[0]) * Math.cos((p[1] * Math.PI) / 180), q[1] - p[1]) * 111.2
        const n = Math.max(1, Math.ceil(d / PASO))
        for (let k = 0; k < n; k++) {
          const [x0, y0, x1, y1] = [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, p[0] + ((q[0] - p[0]) * (k + 1)) / n, p[1] + ((q[1] - p[1]) * (k + 1)) / n]
          a.push(x0, y0, t.mar ? 0 : altura(x0, y0))
          b.push(x1, y1, t.mar ? 0 : altura(x1, y1))
          km.push(largo + (d * k) / n, largo + (d * (k + 1)) / n, t.mar ? 1 : 0)
          this.tramoDe.push(i)
        }
        largo += d
      }
    })
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('a', new InstancedBufferAttribute(new Float32Array(a), 3))
    g.setAttribute('b', new InstancedBufferAttribute(new Float32Array(b), 3))
    g.setAttribute('km', new InstancedBufferAttribute(new Float32Array(km), 3))
    this.antes = new InstancedBufferAttribute(new Float32Array(this.tramoDe.length), 1)
    this.ahora = new InstancedBufferAttribute(new Float32Array(this.tramoDe.length), 1)
    this.tono = new InstancedBufferAttribute(new Float32Array(this.tramoDe.length * 2).fill(1), 2)
    g.setAttribute('antes', this.antes)
    g.setAttribute('ahora', this.ahora)
    g.setAttribute('tono', this.tono)
    g.instanceCount = this.tramoDe.length
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: {
        ...compartido,
        uPantalla: { value: new Vector2(1, 1) },
        uKmPx: { value: 1 },
        uPaso: { value: 1 },
        uRuta: { value: new Color('#ffc21a') },
        uFlujo: { value: new Color('#ffffff') },
      },
      vertexShader: /* glsl */ `
${GLSL_GEO}
uniform float uExagera;
uniform vec2 uPantalla;
uniform float uPaso;
uniform float uKmPx;
attribute vec3 a, b, km;
attribute float antes, ahora;
attribute vec2 tono;
varying float vLado, vKm, vMedio, vFlujo, vMar, vTono;
vec3 lugar(vec3 p) {
  vec3 q = enEscena(vertical(p.xy), p.z * uExagera + 0.4);
  // un poco hacia la cámara, para que no la tape el relieve más grueso de lejos
  float d = distance(cameraPosition, q);
  return q + (cameraPosition - q) / d * min(d * 0.012, 60.0);
}
void main() {
  float f = mix(antes, ahora, uPaso);
  float n = abs(f);
  float ancho = n < 0.02 ? 0.0 : (0.9 + 0.95 * pow(n, 0.42)) * mix(0.72, 1.0, smoothstep(5.0, 0.8, uKmPx));
  vec4 pa = projectionMatrix * viewMatrix * vec4(lugar(a), 1.0);
  vec4 pb = projectionMatrix * viewMatrix * vec4(lugar(b), 1.0);
  vec2 sa = pa.xy / pa.w * uPantalla, sb = pb.xy / pb.w * uPantalla;
  vec2 dir = sb - sa;
  dir = length(dir) < 1e-3 ? vec2(1.0, 0.0) : normalize(dir);
  vMedio = ancho * 0.5 + 1.0;
  vec4 p = position.x < 0.5 ? pa : pb;
  vec2 corre = (vec2(-dir.y, dir.x) * position.y + dir * (position.x * 2.0 - 1.0) * 0.35) * (vMedio + 0.7);
  p.xy += corre / uPantalla * p.w;
  if (ancho <= 0.0) p = vec4(2.0, 2.0, 2.0, 1.0);
  vLado = position.y * (vMedio + 0.7);
  vKm = mix(km.x, km.y, position.x);
  vFlujo = f;
  vMar = km.z;
  vTono = mix(tono.x, tono.y, uPaso);
  gl_Position = p;
}`,
      fragmentShader: /* glsl */ `
uniform float uTiempo, uKmPx, uNoche;
uniform vec3 uRuta, uFlujo;
varying float vLado, vKm, vMedio, vFlujo, vMar, vTono;
void main() {
  float d = abs(vLado);
  float centro = 1.0 - smoothstep(vMedio - 1.6, vMedio - 0.6, d);
  float borde = 1.0 - smoothstep(vMedio - 0.5, vMedio + 0.5, d);
  // el largo de las marcas salta de a potencias de 2: al acercarse no se estiran
  float periodo = exp2(ceil(log2(uKmPx * 30.0)));
  float fase = fract(vKm / periodo * 1.0 - uTiempo * 0.42 * sign(vFlujo));
  if (vFlujo < 0.0) fase = 1.0 - fase;
  float marca = smoothstep(0.62, 0.93, fase) * (1.0 - smoothstep(0.93, 0.97, fase));
  vec3 quieta = mix(vec3(0.80, 0.85, 0.87), vec3(0.30, 0.37, 0.42), uNoche);
  vec3 color = mix(mix(quieta, uRuta, vTono), uFlujo, marca * mix(0.35, 0.9, vTono));
  float alfa = borde * 0.42;
  if (vMar > 0.5) {
    float punto = step(0.45, fract(vKm / periodo * 2.0));
    centro *= punto;
    alfa *= punto;
    color = mix(vec3(0.85, 0.95, 1.0), uFlujo, marca);
  }
  vec3 orilla = mix(vec3(0.03, 0.05, 0.06), vec3(0.0, 0.01, 0.02), uNoche);
  float cubre = max(centro, alfa);
  if (cubre < 0.01) discard;
  gl_FragColor = vec4(mix(orilla, color, centro), cubre);
  #include <colorspace_fragment>
}`,
    })
    this.malla = new Mesh(g, m)
    this.malla.frustumCulled = false
    this.malla.renderOrder = 2
  }

  /** Cambia los flujos; las líneas pasan de los de antes a los nuevos. */
  poner({ flujos, tonos }: { flujos: Float32Array; tonos: Float32Array }, deInmediato: boolean): void {
    const k = this.paso
    for (let i = 0; i < this.tramoDe.length; i++) {
      this.antes.array[i] = this.antes.array[i] * (1 - k) + this.ahora.array[i] * k
      this.ahora.array[i] = flujos[this.tramoDe[i]]
      const t = this.tono.array
      t[2 * i] = t[2 * i] * (1 - k) + t[2 * i + 1] * k
      t[2 * i + 1] = tonos[this.tramoDe[i]]
    }
    this.antes.needsUpdate = this.ahora.needsUpdate = this.tono.needsUpdate = true
    this.paso = deInmediato ? 1 : 0
  }

  actualizar(dt: number, ancho: number, alto: number, kmPx: number): boolean {
    const u = this.malla.material.uniforms
    u.uPantalla.value.set(ancho / 2, alto / 2)
    u.uKmPx.value = kmPx
    if (this.paso < 1) this.paso = Math.min(1, this.paso + dt / 0.9)
    u.uPaso.value = this.paso * this.paso * (3 - 2 * this.paso)
    return this.paso < 1
  }
}
