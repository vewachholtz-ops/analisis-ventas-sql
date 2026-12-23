// El relieve: Chile por pedazos, con más detalle donde mira la cámara, y Sudamérica alrededor. El color, el sol y las
// sombras ya vienen en las imágenes (scripts/relieve.py); acá se levantan las alturas, se enciende la noche y se pinta
// lo que cambia: el brillo del mar, la onda de un centro nuevo y la bruma.
import { gunzipSync } from 'fflate'
import {
  BufferAttribute,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DataUtils,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  type PerspectiveCamera,
  PlaneGeometry,
  RedFormat,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  type IUniform,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import { ALREDEDOR, DETALLE, GLSL_GEO, punto } from './geo'

const CARPETA = `${import.meta.env.BASE_URL}mapa/`
const FRANJAS = 4
/** Filas repetidas en los bordes de cada franja, sobre su alto útil. */
const BORDE = 16 / 2370
const COLUMNAS = 8
const FILAS = 24
const ANCHO = (DETALLE.e - DETALLE.o) / COLUMNAS
const ALTO = (DETALLE.n - DETALLE.s) / FILAS
/** Divisiones de un pedazo, de cerca a lejos. */
const NIVELES = [80, 40, 20]
/** Tamaño de las grillas de alturas: Chile cada 0,02° y los alrededores cada 0,2°. */
const FINA = [675, 1975]
const GRUESA = [300, 360]

/** Lo que comparten todos los materiales del mapa. */
export interface Compartido {
  [uniform: string]: IUniform
  uExagera: IUniform<number>
  uNoche: IUniform<number>
  uTiempo: IUniform<number>
  uBruma: IUniform<Color>
  /** Cuánta bruma hay entre la cámara y el suelo. */
  uAire: IUniform<number>
  /** Longitud, latitud, radio en km y fuerza de la onda que sale de un centro nuevo. */
  uOnda: IUniform<Vector4>
}

export function crearCompartido(): Compartido {
  return {
    uExagera: { value: 8 },
    uNoche: { value: 0 },
    uTiempo: { value: 0 },
    uBruma: { value: new Color('#dfe9ec') },
    uAire: { value: 0.045 },
    uOnda: { value: new Vector4(0, 0, 0, 0) },
  }
}

const VERTICES = /* glsl */ `
${GLSL_GEO}
uniform sampler2D uAlturas;
uniform float uExagera;
uniform vec4 uRegion; // oeste, norte, ancho, alto
uniform float uBaja;
attribute vec4 pedazo; // oeste, norte, ancho, alto
attribute float falda;
varying vec2 vUv;
varying vec2 vLonLat;
varying vec3 vPos;
varying vec3 vArriba;
void main() {
  vec2 lonlat = vec2(pedazo.x + position.x * pedazo.z, pedazo.y - position.y * pedazo.w);
  vUv = vec2((lonlat.x - uRegion.x) / uRegion.z, (uRegion.y - lonlat.y) / uRegion.w);
  float h = texture2D(uAlturas, vUv).r * uExagera - falda * 14.0 - uBaja;
  vArriba = vertical(lonlat);
  vPos = enEscena(vArriba, h);
  vLonLat = lonlat;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}
`

const FRAGMENTOS = /* glsl */ `
${GLSL_GEO}
uniform sampler2D uColor;
uniform sampler2D uCapas; // agua, Chile
uniform sampler2D uLuces;
uniform vec4 uCorte; // de la uv de la región a la de esta imagen
uniform float uNoche;
uniform float uTiempo;
uniform vec3 uBruma;
uniform float uAire;
uniform vec4 uOnda;
uniform float uDetalle;
varying vec2 vUv;
varying vec2 vLonLat;
varying vec3 vPos;
varying vec3 vArriba;

float azar(vec2 p) {
  uvec2 q = uvec2(ivec2(p) + 1048576) * uvec2(1597334677u, 3812015801u);
  return float((q.x ^ q.y) * 1597334677u) / 4294967295.0;
}
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  if (uDetalle < 0.5) {
    // los alrededores dejan el hueco donde va Chile
    vec2 d = (vLonLat - vec2(${DETALLE.o.toFixed(1)}, ${DETALLE.s.toFixed(1)})) / vec2(${(DETALLE.e - DETALLE.o).toFixed(1)}, ${(DETALLE.n - DETALLE.s).toFixed(1)});
    if (all(greaterThan(d, vec2(0.02, 0.007))) && all(lessThan(d, vec2(0.98, 0.993)))) discard;
  }
  vec3 color = texture2D(uColor, vUv * uCorte.zw + uCorte.xy).rgb;
  // lejos de Chile no hay máscara: el agua se reconoce por lo azul
  vec2 capas = uDetalle > 0.5 ? texture2D(uCapas, vUv).rg : vec2(smoothstep(0.03, 0.07, color.b - color.r), 0.0);
  float agua = capas.r;
  float chile = capas.g;
  vec3 mira = normalize(cameraPosition - vPos);
  float lejos = distance(cameraPosition, vPos);

  // los vecinos, un poco más apagados: se entiende de qué país se habla
  float gris = dot(color, vec3(0.3, 0.55, 0.15));
  vec3 vecino = mix(vec3(gris), color, 0.55) * 0.86;
  color = mix(vecino, color, max(chile, agua));

  // grano fino de cerca, para que la foto no se vea borrosa
  float cerca = smoothstep(900.0, 150.0, lejos) * uDetalle;
  if (cerca > 0.0) {
    vec2 q = (vLonLat + vec2(71.0, 36.5)) * vec2(cos(radians(vLonLat.y)), 1.0);
    float g = ruido(q * 260.0) * 0.6 + ruido(q * 610.0) * 0.4 - 0.5;
    color *= 1.0 + g * 0.24 * cerca * (1.0 - agua);
  }

  // el sol del noroeste en el mar
  if (agua > 0.01 && uNoche < 0.99) {
    vec2 q = vLonLat * vec2(cos(radians(vLonLat.y)), 1.0);
    float onda = ruido(q * 34.0 + vec2(uTiempo * 0.22, uTiempo * 0.13)) + ruido(q * 91.0 - vec2(uTiempo * 0.3, 0.0)) * 0.6;
    vec3 n = normalize(vArriba + vec3(onda - 0.8, 0.0, onda - 0.75) * 0.10);
    vec3 sol = normalize(vec3(-0.62, 0.55, -0.56));
    float brillo = pow(max(dot(n, normalize(sol + mira)), 0.0), 60.0);
    float rasante = pow(1.0 - max(dot(vArriba, mira), 0.0), 4.0);
    color += (vec3(1.0, 0.95, 0.84) * brillo * 0.22 + uBruma * rasante * 0.10) * agua * (1.0 - uNoche);
  }

  if (uNoche > 0.01) {
    float luz = uDetalle > 0.5 ? texture2D(uLuces, vUv).r : 0.0;
    vec3 noche = color * vec3(0.055, 0.085, 0.150) * (0.75 + 0.75 * chile) + vec3(0.003, 0.006, 0.013);
    luz = max(0.0, luz - 0.035);
    noche += vec3(1.0, 0.70, 0.34) * luz * 1.5 + vec3(1.0, 0.92, 0.78) * pow(luz, 2.2) * 2.2;
    color = mix(color, noche, uNoche);
  }

  if (uOnda.w > 0.0) {
    float d = distance(vertical(uOnda.xy), vArriba) * R;
    float frente = exp(-pow((d - uOnda.z) / (18.0 + uOnda.z * 0.05), 2.0));
    color += vec3(1.0, 0.74, 0.10) * frente * uOnda.w * (0.35 + 0.65 * max(chile, agua * 0.4));
  }

  // mientras más rasante la mirada, más aire atraviesa
  float aire = 1.0 / max(dot(vArriba, mira), 0.04);
  color = mix(color, uBruma, (1.0 - exp(-(aire - 1.0) * uAire)) * 0.92);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`

/** Una grilla de n × n celdas con una falda alrededor, para tapar las rendijas entre pedazos de distinto detalle. */
function grilla(nx: number, ny: number): InstancedBufferGeometry {
  const plano = new PlaneGeometry(1, 1, nx + 2, ny + 2)
  const pos = plano.attributes.position
  const falda = new Float32Array(pos.count)
  for (let j = 0; j <= ny + 2; j++)
    for (let i = 0; i <= nx + 2; i++) {
      const v = j * (nx + 3) + i
      const x = Math.max(0, Math.min(nx, i - 1))
      const y = Math.max(0, Math.min(ny, j - 1))
      pos.setXYZ(v, x / nx, y / ny, 0)
      falda[v] = i === 0 || j === 0 || i === nx + 2 || j === ny + 2 ? 1 : 0
    }
  const g = new InstancedBufferGeometry()
  g.index = plano.index
  g.setAttribute('position', pos)
  g.setAttribute('falda', new BufferAttribute(falda, 1))
  return g
}

function texturaAlturas(datos: Int16Array, [w, h]: number[], desde: number): DataTexture {
  // vienen como diferencias con el vecino de la izquierda, en pasos de 2 m; quedan en km
  const a = new Uint16Array(w * h)
  for (let j = 0; j < h; j++) {
    let v = 0
    for (let i = 0; i < w; i++) {
      v += datos[desde + j * w + i]
      a[j * w + i] = DataUtils.toHalfFloat((v * 2) / 1000)
    }
  }
  const t = new DataTexture(a, w, h, RedFormat, HalfFloatType)
  t.minFilter = t.magFilter = LinearFilter
  t.wrapS = t.wrapT = ClampToEdgeWrapping
  t.needsUpdate = true
  return t
}

const vacia = () => {
  const t = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  t.needsUpdate = true
  return t
}

export class Terreno {
  readonly grupo = new Group()
  /** km sobre el mar de un lugar, sin exagerar. */
  altura: (lon: number, lat: number) => number = () => 0
  private readonly materiales: ShaderMaterial[] = []
  private readonly fondo: ShaderMaterial
  private readonly mallas: { franja: number; nivel: number; malla: Mesh; datos: InstancedBufferAttribute }[] = []
  private readonly pedazos: { franja: number; centro: Vector3; radio: number; datos: number[] }[] = []
  private readonly texturas: Texture[] = []

  constructor(
    compartido: Compartido,
    private readonly anisotropia: number,
    private readonly fina: boolean,
  ) {
    const vacio = vacia()
    const region = (g: typeof DETALLE) => ({ value: new Vector4(g.o, g.n, g.e - g.o, g.n - g.s) })
    const comunes = { uAlturas: { value: vacio }, uCapas: { value: vacio }, uLuces: { value: vacio } }
    for (let f = 0; f < FRANJAS; f++)
      this.materiales.push(
        new ShaderMaterial({
          vertexShader: VERTICES,
          fragmentShader: FRAGMENTOS,
          uniforms: { ...compartido, ...comunes, uColor: { value: vacio }, uCorte: { value: new Vector4(0, 0, 1, 1) }, uRegion: region(DETALLE), uDetalle: { value: 1 }, uBaja: { value: 0 } },
        }),
      )
    this.fondo = new ShaderMaterial({
      vertexShader: VERTICES,
      fragmentShader: FRAGMENTOS,
      uniforms: { ...compartido, uAlturas: { value: vacio }, uCapas: { value: vacio }, uLuces: { value: vacio }, uColor: { value: vacio }, uCorte: { value: new Vector4(0, 0, 1, 1) }, uRegion: region(ALREDEDOR), uDetalle: { value: 0 }, uBaja: { value: 4 } },
    })
    for (let n = 0; n < NIVELES.length; n++)
      for (let f = 0; f < FRANJAS; f++) {
        const g = grilla(NIVELES[n], NIVELES[n])
        const datos = new InstancedBufferAttribute(new Float32Array(COLUMNAS * FILAS * 4), 4)
        g.setAttribute('pedazo', datos)
        const malla = new Mesh(g, this.materiales[f])
        malla.frustumCulled = false
        this.mallas.push({ franja: f, nivel: n, malla, datos })
        this.grupo.add(malla)
      }
    for (let j = 0; j < FILAS; j++)
      for (let i = 0; i < COLUMNAS; i++) {
        const o = DETALLE.o + i * ANCHO
        const n = DETALLE.n - j * ALTO
        const centro = punto(o + ANCHO / 2, n - ALTO / 2, 8)
        this.pedazos.push({ franja: Math.floor((j * FRANJAS) / FILAS), centro, radio: centro.distanceTo(punto(o, n)) + 45, datos: [o, n, ANCHO, ALTO] })
      }
    // Sudamérica y los mares alrededor: una sola grilla que sigue más allá de la foto, repitiendo su borde
    const g = grilla(260, 240)
    g.setAttribute('pedazo', new InstancedBufferAttribute(new Float32Array([-128, 14, 108, 100]), 4))
    g.instanceCount = 1
    const malla = new Mesh(g, this.fondo)
    malla.frustumCulled = false
    this.grupo.add(malla)
  }

  /** Baja las alturas, una primera foto y sus máscaras; después llegan las fotos grandes y cada una avisa para dibujar
   * de nuevo. */
  async cargar(avisa: () => void): Promise<void> {
    const alturas = fetch(`${CARPETA}alturas.bin.gz`)
      .then((r) => {
        if (!r.ok) throw new Error('falta el relieve')
        return r.arrayBuffer()
      })
      .then((b) => {
        // algunos servidores ya lo entregan descomprimido
        const bytes = new Uint8Array(b)
        const crudo = bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes
        const datos = new Int16Array(crudo.buffer, crudo.byteOffset, crudo.byteLength / 2)
        const fina = texturaAlturas(datos, FINA, 0)
        for (const m of this.materiales) m.uniforms.uAlturas.value = fina
        this.fondo.uniforms.uAlturas.value = texturaAlturas(datos, GRUESA, FINA[0] * FINA[1])
        const medias = fina.image.data as unknown as Uint16Array
        const [w, h] = FINA
        this.altura = (lon, lat) => {
          const x = Math.max(0, Math.min(w - 1.001, ((lon - DETALLE.o) / (DETALLE.e - DETALLE.o)) * w - 0.5))
          const y = Math.max(0, Math.min(h - 1.001, ((DETALLE.n - lat) / (DETALLE.n - DETALLE.s)) * h - 0.5))
          const [i, j] = [Math.floor(x), Math.floor(y)]
          const v = (a: number, b2: number) => DataUtils.fromHalfFloat(medias[b2 * w + a])
          const arribaFila = v(i, j) * (1 - x + i) + v(i + 1, j) * (x - i)
          const abajoFila = v(i, j + 1) * (1 - x + i) + v(i + 1, j + 1) * (x - i)
          return arribaFila * (1 - y + j) + abajoFila * (y - j)
        }
      })
    const chica = this.imagen('dia-s.webp').then((t) => {
      for (const m of this.materiales) m.uniforms.uColor.value = t
    })
    const lejos = this.imagen('fondo.webp').then((t) => {
      this.fondo.uniforms.uColor.value = t
    })
    const capas = this.imagen('mascara.webp', false).then((t) => {
      for (const m of this.materiales) m.uniforms.uCapas.value = t
    })
    const luces = this.imagen('luces.webp', false).then((t) => {
      for (const m of this.materiales) m.uniforms.uLuces.value = t
    })
    await Promise.all([alturas, chica, lejos, capas, luces])
    avisa()
    const grandes = this.materiales.map((m, f) =>
      this.imagen(`dia-${f}${this.fina ? '' : '-m'}.webp`).then((t) => {
        const alto = 1 + 2 * BORDE
        m.uniforms.uColor.value = t
        m.uniforms.uCorte.value = new Vector4(0, (BORDE - f) / alto, 1, FRANJAS / alto)
        avisa()
      }),
    )
    await Promise.all(grandes)
  }

  private async imagen(nombre: string, color = true): Promise<Texture> {
    const r = await fetch(CARPETA + nombre)
    if (!r.ok) throw new Error(`falta ${nombre}`)
    const mapa = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const t = new Texture(mapa as unknown as HTMLImageElement)
    t.flipY = false
    t.wrapS = t.wrapT = ClampToEdgeWrapping
    t.minFilter = LinearMipmapLinearFilter
    t.magFilter = LinearFilter
    t.anisotropy = color ? this.anisotropia : 1
    if (color) t.colorSpace = SRGBColorSpace
    t.needsUpdate = true
    this.texturas.push(t)
    return t
  }

  /** Reparte los pedazos según qué tan lejos están de la cámara. */
  actualizar(camara: PerspectiveCamera, distancia: number): void {
    const cuantos = this.mallas.map(() => 0)
    const mira = camara.getWorldDirection(new Vector3())
    const media = new Vector2(camara.fov * camara.aspect, camara.fov).length() * 0.5 * (Math.PI / 180) + 0.1
    const cos = Math.cos(Math.min(1.5, media))
    const sen = Math.sin(Math.min(1.5, media))
    for (const p of this.pedazos) {
      const d = p.centro.clone().sub(camara.position)
      const largo = d.length()
      // fuera del cono de la cámara
      const eje = d.dot(mira)
      const lado = Math.sqrt(Math.max(0, largo * largo - eje * eje))
      if (lado * cos - eje * sen > p.radio) continue
      const nivel = largo < Math.max(700, distancia * 0.55) ? 0 : largo < Math.max(2200, distancia * 1.25) ? 1 : 2
      const m = nivel * FRANJAS + p.franja
      this.mallas[m].datos.array.set(p.datos, cuantos[m]++ * 4)
    }
    this.mallas.forEach((m, i) => {
      m.malla.visible = cuantos[i] > 0
      ;(m.malla.geometry as InstancedBufferGeometry).instanceCount = cuantos[i]
      m.datos.needsUpdate = true
    })
  }

  botar(): void {
    for (const t of this.texturas) t.dispose()
    for (const m of [...this.materiales, this.fondo]) {
      ;(m.uniforms.uAlturas.value as Texture).dispose()
      m.dispose()
    }
    this.grupo.traverse((o) => (o as Mesh).geometry?.dispose())
  }
}

/** Qué tan altos se ven los cerros: de lejos hay que exagerarlos más para que la cordillera se note. */
export function exageracion(distancia: number): number {
  const t = Math.max(0, Math.min(1, Math.log(distancia / 250) / Math.log(4500 / 250)))
  return 4 + 7 * t * t * (3 - 2 * t)
}
