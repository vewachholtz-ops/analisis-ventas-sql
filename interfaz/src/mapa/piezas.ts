// Las piezas del mapa: camiones, barcos, tiendas, centros y puertos, hechos de cajas de colores. Cada una mide 1 de largo
// y mira hacia +x; el mapa las agranda para que se lean desde lejos.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  type IUniform,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three'
import type { Compartido } from './terreno'

const AMARILLO = '#ffb800'
const BLANCO = '#f4f3ee'
const TINTA = '#1d2a30'
const AZUL = '#0b5e87'

interface Parte {
  g: BufferGeometry
  color: string
  /** Cuánto brilla de noche. */
  luz: number
}

/** Una caja con su base en `y`, centrada en x y z. */
function caja(x: number, y: number, z: number, lx: number, ly: number, lz: number, color: string, luz = 0): Parte {
  return { g: new BoxGeometry(lx, ly, lz).translate(x, y + ly / 2, z), color, luz }
}

function cilindro(x: number, y: number, z: number, radio: number, alto: number, color: string, lados = 12, luz = 0): Parte {
  return { g: new CylinderGeometry(radio, radio, alto, lados).translate(x, y + alto / 2, z), color, luz }
}

/** Un prisma con el perfil dado en (x, y) a lo largo de z: techos y proas. */
function prisma(perfil: [number, number][], z0: number, z1: number, color: string, luz = 0): Parte {
  const v: number[] = []
  const cara = (...p: [number, number, number][]) => {
    for (let i = 1; i + 1 < p.length; i++) v.push(...p[0], ...p[i], ...p[i + 1])
  }
  cara(...perfil.map(([x, y]): [number, number, number] => [x, y, z1]))
  cara(...[...perfil].reverse().map(([x, y]): [number, number, number] => [x, y, z0]))
  perfil.forEach(([x, y], i) => {
    const [x2, y2] = perfil[(i + 1) % perfil.length]
    cara([x, y, z0], [x2, y2, z0], [x2, y2, z1], [x, y, z1])
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3))
  g.computeVertexNormals()
  return { g, color, luz }
}

export function juntar(partes: Parte[]): BufferGeometry {
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const luz: number[] = []
  const c = new Color()
  for (const p of partes) {
    const g = p.g.index ? p.g.toNonIndexed() : p.g
    c.set(p.color)
    pos.push(...g.attributes.position.array)
    nor.push(...g.attributes.normal.array)
    for (let i = 0; i < g.attributes.position.count; i++) {
      col.push(c.r, c.g, c.b)
      luz.push(p.luz)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('tono', new BufferAttribute(new Float32Array(col), 3))
  g.setAttribute('luz', new BufferAttribute(new Float32Array(luz), 1))
  return g
}

export function camion(): BufferGeometry {
  return juntar([
    caja(-0.13, 0.07, 0, 0.72, 0.3, 0.26, BLANCO, 0.06),
    caja(-0.13, 0.13, 0, 0.722, 0.075, 0.264, AMARILLO, 0.35),
    caja(0.37, 0.05, 0, 0.17, 0.27, 0.25, AMARILLO, 0.3),
    caja(0.43, 0.17, 0, 0.06, 0.11, 0.255, TINTA),
    caja(0.01, 0.02, 0, 0.94, 0.06, 0.2, TINTA),
    caja(-0.36, 0, 0, 0.17, 0.09, 0.27, '#12181b'),
    caja(0.37, 0, 0, 0.09, 0.09, 0.27, '#12181b'),
    caja(0.46, 0.08, 0, 0.012, 0.05, 0.22, '#fff6d6', 1.6),
    caja(-0.494, 0.09, 0, 0.012, 0.04, 0.24, '#d8342c', 0.9),
  ])
}

const CONTENEDORES = ['#c8452f', '#2f6f8f', '#e0a21b', '#5d7d4a', '#8c3f5c', '#e6e2d6', '#d9772b', '#3c5a7d']

export function barco(): BufferGeometry {
  const partes: Parte[] = [
    prisma([[-0.5, 0], [0.38, 0], [0.5, 0.115], [-0.5, 0.115]], -0.075, 0.075, '#1c3c50'),
    caja(-0.06, -0.012, 0, 0.88, 0.03, 0.146, '#9c2f24'),
    caja(-0.02, 0.112, 0, 0.92, 0.008, 0.15, '#6d7b80'),
    caja(-0.36, 0.115, 0, 0.055, 0.16, 0.14, BLANCO, 0.95),
    caja(-0.355, 0.24, 0, 0.03, 0.022, 0.18, TINTA, 0.8),
    caja(-0.41, 0.115, 0, 0.035, 0.19, 0.045, AMARILLO, 0.4),
  ]
  let n = 0
  for (let i = 0; i < 9; i++) {
    const x = 0.33 - i * 0.079 - (i > 7 ? 0.075 : 0)
    const pisos = i === 0 ? 2 : i > 7 ? 2 : 3 + ((i * 5) % 2)
    for (let j = 0; j < pisos; j++)
      for (let k = 0; k < 3; k++) {
        n = (n * 5 + 3 + i + j * 2) % 17
        partes.push(caja(x, 0.12 + j * 0.03, (k - 1) * 0.047, 0.074, 0.028, 0.044, CONTENEDORES[(n + k) % CONTENEDORES.length], 0.3))
      }
  }
  return juntar(partes)
}

export function barcaza(): BufferGeometry {
  return juntar([
    caja(0, 0, 0, 1, 0.09, 0.3, '#24506b'),
    caja(0, 0.09, 0, 0.96, 0.012, 0.28, '#8a979b'),
    caja(-0.4, 0.1, 0, 0.13, 0.2, 0.24, BLANCO, 0.6),
    caja(-0.38, 0.27, 0, 0.08, 0.035, 0.26, TINTA, 0.8),
    caja(0.02, 0.1, -0.07, 0.34, 0.12, 0.09, BLANCO),
    caja(0.02, 0.1, 0.07, 0.34, 0.12, 0.09, BLANCO),
    caja(0.24, 0.1, -0.07, 0.08, 0.1, 0.09, AMARILLO, 0.3),
    caja(0.24, 0.1, 0.07, 0.08, 0.1, 0.09, AMARILLO, 0.3),
  ])
}

export function tienda(): BufferGeometry {
  return juntar([
    caja(0, 0, 0, 1.34, 0.03, 1.5, '#5d686c'),
    caja(0, 0.02, -0.18, 1, 0.42, 0.86, BLANCO),
    caja(0, 0.42, -0.18, 1.02, 0.05, 0.88, '#c9ced0'),
    caja(0, 0.22, 0.27, 0.62, 0.32, 0.1, AZUL, 0.5),
    caja(0, 0.36, 0.325, 0.42, 0.09, 0.01, AMARILLO, 1.3),
    caja(0, 0.02, 0.3, 0.4, 0.18, 0.05, '#bfe3ee', 1.1),
    ...[-0.45, -0.15, 0.15, 0.45].map((x, i) => caja(x, 0.03, 0.56, 0.11, 0.06, 0.2, CONTENEDORES[i + 1])),
  ])
}

/** Un centro de distribución: nave larga, andenes con camiones y el patio. */
export function centro(): BufferGeometry {
  const partes: Parte[] = [
    caja(0, 0, 0.02, 1.16, 0.016, 0.86, '#717c80'),
    caja(0, 0.016, -0.12, 1, 0.17, 0.44, BLANCO),
    caja(0, 0.1, -0.12, 1.004, 0.035, 0.444, AMARILLO, 0.5),
    caja(0, 0.185, -0.12, 1.01, 0.014, 0.45, '#aab4b7'),
    caja(-0.41, 0.016, 0.13, 0.17, 0.12, 0.1, AZUL, 0.6),
  ]
  for (let i = 0; i < 5; i++) partes.push(caja(-0.4 + i * 0.2, 0.198, -0.12, 0.05, 0.014, 0.36, '#dfeef3', 0.7))
  for (let i = 0; i < 7; i++) {
    const x = -0.24 + i * 0.105
    partes.push(caja(x, 0.03, 0.102, 0.06, 0.08, 0.008, TINTA, 0.9))
    if (i % 3 !== 1) {
      partes.push(caja(x, 0.035, 0.21, 0.055, 0.07, 0.18, i % 2 ? BLANCO : '#e7e2d2'))
      partes.push(caja(x, 0.03, 0.33, 0.052, 0.06, 0.04, AMARILLO, 0.3))
    }
  }
  return juntar(partes)
}

/** Un puerto: el muelle, dos grúas pórtico y las pilas de contenedores. */
export function puerto(): BufferGeometry {
  const partes: Parte[] = [caja(0, 0, -0.1, 1.3, 0.03, 0.62, '#8d9698')]
  for (const x of [-0.32, 0.26]) {
    for (const dx of [-0.07, 0.07]) for (const z of [0.02, 0.16]) partes.push(caja(x + dx, 0.03, z, 0.02, 0.36, 0.02, '#d64a34', 0.4))
    partes.push(caja(x, 0.37, 0.13, 0.05, 0.035, 0.78, '#d64a34', 0.5), caja(x, 0.4, 0.09, 0.16, 0.05, 0.05, '#d64a34', 0.4), caja(x, 0.45, 0.09, 0.03, 0.12, 0.03, '#d64a34', 0.4), caja(x, 0.32, 0.2, 0.07, 0.05, 0.07, BLANCO, 0.9))
  }
  let n = 0
  for (let i = 0; i < 8; i++)
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < 1 + ((i + k) % 3); j++) {
        n = (n * 7 + 5) % 23
        partes.push(caja(-0.53 + i * 0.15, 0.03 + j * 0.05, -0.32 + k * 0.12, 0.13, 0.048, 0.09, CONTENEDORES[n % CONTENEDORES.length]))
      }
  return juntar(partes)
}

/** La estela de un barco: una cuña de espuma que se abre hacia atrás. */
export function estela(): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([0.42, 0.002, 0, -2.3, 0.002, -0.42, -2.3, 0.002, 0.42]), 3))
  g.setAttribute('lado', new BufferAttribute(new Float32Array([0, 0, 1, -1, 1, 1]), 2))
  return g
}

export function materialEstela(compartido: Compartido): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: compartido as Record<string, IUniform>,
    vertexShader: /* glsl */ `
attribute vec2 lado;
varying vec2 vLado;
void main() {
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0);
  p.xyz += (cameraPosition - p.xyz) * 0.006;
  vLado = lado;
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    fragmentShader: /* glsl */ `
uniform float uNoche;
varying vec2 vLado;
void main() {
  float x = vLado.x;
  float y = abs(vLado.y) / max(1e-3, x);
  float espuma = smoothstep(0.55, 0.95, y) * 0.55 + exp(-y * y * 22.0) * 0.5;
  gl_FragColor = vec4(vec3(mix(0.92, 0.45, uNoche)), espuma * pow(1.0 - x, 1.6) * (1.0 - smoothstep(0.97, 1.0, y)) * mix(0.8, 0.45, uNoche));
  #include <colorspace_fragment>
}`,
  })
}

/** La columna de una tienda: mide 1 de alto y se estira según los días de entrega. */
export function columna(): BufferGeometry {
  return juntar([cilindro(0, 0, 0, 0.5, 1, '#ffffff', 20, 1)])
}

// ---------------------------------------------------------------- cómo se ven

/** Color por vértice, un sol fijo y luces de noche. `teñir` multiplica el color por el de cada instancia. */
export function materialPieza(compartido: Compartido, op: { columna?: boolean; fantasma?: boolean } = {}): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    transparent: !!op.fantasma,
    depthWrite: !op.fantasma,
    uniforms: { ...compartido, uCerca: { value: 0.012 } } as Record<string, IUniform>,
    vertexShader: /* glsl */ `
uniform float uCerca;
attribute vec3 tono;
attribute float luz;
attribute vec4 tinte;
varying vec3 vNormal, vTono, vPos;
varying float vLuz, vAlto, vAlfa;
void main() {
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  float d = distance(cameraPosition, p.xyz);
  p.xyz += (cameraPosition - p.xyz) / d * d * uCerca;
  vTono = tono * tinte.rgb;
  vAlfa = tinte.a;
  vLuz = luz;
  vAlto = position.y;
  vPos = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    fragmentShader: /* glsl */ `
uniform float uNoche;
varying vec3 vNormal, vTono, vPos;
varying float vLuz, vAlto, vAlfa;
void main() {
  vec3 arriba = normalize(vPos + vec3(0.0, 6371.0, 0.0));
  vec3 n = normalize(vNormal);
  vec3 mira = normalize(cameraPosition - vPos);
  if (dot(n, mira) < 0.0) n = -n;
  float sol = max(dot(n, normalize(vec3(-0.55, 0.62, -0.30))), 0.0);
  float cielo = 0.5 + 0.5 * dot(n, arriba);
  vec3 dia = vTono * (vec3(1.0, 0.95, 0.86) * sol * 1.05 + mix(vec3(0.30, 0.30, 0.30), vec3(0.52, 0.60, 0.68), cielo));
  ${op.columna ? 'dia = vTono * (0.62 + 0.34 * sol + 0.20 * vAlto + 0.35 * smoothstep(0.97, 1.0, vAlto));' : ''}
  vec3 noche = vTono * (vec3(0.10, 0.14, 0.22) + vec3(0.16, 0.20, 0.28) * cielo) + vTono * vLuz * ${op.columna ? '(0.55 + 0.5 * vAlto)' : '0.95'};
  gl_FragColor = vec4(mix(dia, noche, uNoche), ${op.fantasma ? 'vAlfa' : '1.0'});
  #include <colorspace_fragment>
}`,
  })
}

const M = new Matrix4()
const Q = new Quaternion()
const LADO = new Vector3()
const FRENTE = new Vector3()
const ESCALA = new Vector3()

/** Un montón de copias de una pieza, cada una con su lugar, su rumbo, su tamaño y su tinte. */
export class Copias {
  readonly malla: InstancedMesh<BufferGeometry, ShaderMaterial>
  private readonly tinte: InstancedBufferAttribute

  constructor(g: BufferGeometry, m: ShaderMaterial, cuantas: number) {
    this.malla = new InstancedMesh(g, m, cuantas)
    this.tinte = new InstancedBufferAttribute(new Float32Array(cuantas * 4).fill(1), 4)
    g.setAttribute('tinte', this.tinte)
    this.malla.frustumCulled = false
    this.malla.count = 0
  }

  /** `frente` es hacia dónde mira la pieza; `alto` la estira. */
  poner(i: number, p: Vector3, arribaDe: Vector3, frente: Vector3, escala: number, alto = 1): void {
    LADO.crossVectors(frente, arribaDe).normalize()
    FRENTE.crossVectors(arribaDe, LADO)
    Q.setFromRotationMatrix(M.makeBasis(FRENTE, arribaDe, LADO))
    M.compose(p, Q, ESCALA.set(escala, escala * alto, escala))
    this.malla.setMatrixAt(i, M)
  }

  teñir(i: number, c: Color, alfa = 1): void {
    this.tinte.setXYZW(i, c.r, c.g, c.b, alfa)
    this.tinte.needsUpdate = true
  }

  listo(cuantas: number): void {
    this.malla.count = cuantas
    this.malla.instanceMatrix.needsUpdate = true
  }
}
