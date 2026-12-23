// La red día por día: cada tienda vende sus 160 productos, pide a su centro, el centro pide a sus proveedores y los
// barcos llegan al puerto, si está abierto. Es la misma simulación de src/mostrador/simulacion.py, con el mismo azar:
// una función de (semilla, día, tienda, producto), así dos redes distintas enfrentan exactamente la misma demanda.
import { csvParse } from 'd3-dsv'
import csv from '../../../caso/productos.csv?raw'
import type { Caso } from './datos'
import type { Resultado, Tabla } from './modelo'

const ESTACIONES: Record<string, number[]> = {
  pareja: [0.95, 0.88, 1.02, 0.98, 1.0, 1.02, 0.98, 0.97, 0.98, 1.03, 1.05, 1.14],
  invierno: [0.3, 0.35, 0.8, 1.35, 1.95, 2.05, 1.7, 1.15, 0.75, 0.55, 0.45, 0.6],
  verano: [1.6, 1.1, 0.6, 0.35, 0.25, 0.25, 0.3, 0.45, 0.95, 1.55, 2.1, 2.5],
  primavera: [0.85, 0.75, 0.75, 0.7, 0.55, 0.5, 0.6, 0.95, 1.6, 1.85, 1.65, 1.25],
  regalo: [0.75, 0.75, 0.85, 0.85, 1.05, 1.1, 0.9, 0.95, 0.85, 1.1, 1.15, 1.7],
}
/** Lunes a domingo. */
const DIA_SEMANA = [0.82, 0.8, 0.84, 0.9, 1.08, 1.38, 1.18]
const PATRONES: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4] }
const DISPERSION = 0.72
const MODA = 0.25
const SUSTITUYE = 0.6
const LLENO = 0.8

export interface Producto {
  sku: string
  nombre: string
  familia: number
  importado: boolean
  precio: number
  margen: number
  volumen: number
  parte: number
  estacion: string
}

export function cargarProductos(caso: Caso): Producto[] {
  const filas = csvParse(csv)
  const pesos = new Map<string, number>()
  for (const f of filas) pesos.set(f.familia, (pesos.get(f.familia) ?? 0) + +f.peso)
  return filas.map((f) => ({
    sku: f.sku,
    nombre: f.nombre,
    familia: caso.familias.findIndex((x) => x.nombre === f.familia),
    importado: f.origen === 'importado',
    precio: +f.precio,
    margen: +f.margen_pct / 100,
    volumen: +f.volumen_m3,
    parte: +f.peso / pesos.get(f.familia)!,
    estacion: f.estacion,
  }))
}

// ---------------------------------------------------------------- el azar

function mezclar(h: number): number {
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  return h ^ (h >>> 16)
}

/** Un número entre 0 y 1, siempre el mismo para los mismos argumentos. */
export function azar(semilla: number, canal: number, dia: number, fila: number, columna: number): number {
  const base = (Math.imul(semilla, 0x9e3779b1) + Math.imul(canal, 0x7f4a7c15) + Math.imul(dia, 0x94d049bb)) | 0
  const h = mezclar(mezclar(base ^ Math.imul(fila, 0x27d4eb2f)) ^ Math.imul(columna, 0x165667b1))
  return ((h >>> 0) + 0.5) / 4294967296
}

/** La inversa de la normal (aproximación racional de Acklam). */
export function normal(u: number): number {
  const cola = Math.min(u, 1 - u)
  if (cola >= 0.02425) {
    const q = u - 0.5
    const r = q * q
    return (
      ((((((-3.969683028665376e1 * r + 2.209460984245205e2) * r - 2.759285104469687e2) * r + 1.38357751867269e2) * r - 3.066479806614716e1) * r + 2.506628277459239) * q) /
      (((((-5.447609879822406e1 * r + 1.615858368580409e2) * r - 1.556989798598866e2) * r + 6.680131188771972e1) * r - 1.328068155288572e1) * r + 1)
    )
  }
  const t = Math.sqrt(-2 * Math.log(cola))
  const borde =
    (((((-7.784894002430293e-3 * t - 3.223964580411365e-1) * t - 2.400758277161838) * t - 2.549732539343734) * t + 4.374664141464968) * t + 2.938163982698783) /
    ((((7.784695709041462e-3 * t + 3.224671290700398e-1) * t + 2.445134137142996) * t + 3.754408661907416) * t + 1)
  return u < 0.5 ? borde : -borde
}

/** La inversa de la Poisson: la primera cantidad cuya probabilidad acumulada pasa de u. Desde 40, la normal. */
export function poisson(u: number, media: number): number {
  if (media >= 40) return Math.max(0, Math.floor(media + Math.sqrt(media) * normal(u) + 0.5))
  let p = Math.exp(-media)
  let acumulada = p
  let k = 0
  while (u > acumulada && k < 200) {
    k++
    p = (p * media) / k
    acumulada += p
  }
  return k
}

// ---------------------------------------------------------------- la simulación

/** Un puerto detenido entre dos días (el segundo ya no cuenta). */
export interface Cierre {
  puerto: number
  desde: number
  hasta: number
}

/** Lo que pasó cada día. Las matrices van aplanadas: [día · tiendas + tienda]. */
export interface Simulacion {
  dias: number
  tiendas: number
  centros: number
  venta: Float64Array
  perdida: Float64Array
  disponible: Float64Array
  camiones: Float64Array
  m3: Float64Array
  /** Stock en los centros, en días de venta: [día][centro][importado, nacional]. */
  stockCd: [number, number][][]
  /** Contenedores que llegan al puerto y los que logran salir: [día][puerto]. */
  llegan: number[][]
  salen: number[][]
}

export interface OpcionesSimulacion {
  /** AAAA-MM-DD */
  inicio: string
  dias: number
  /** Días que se simulan antes, sin informarlos, para partir con los stocks en régimen. */
  previos?: number
  semilla?: number
  cierres?: Cierre[]
}

const DIA_MS = 86_400_000

export function simular(tabla: Tabla, red: Resultado, op: OpcionesSimulacion): Simulacion {
  const { caso, s } = tabla
  const { dias, previos = 140, semilla = 20261220, cierres = [] } = op
  const p = cargarProductos(caso)
  const nt = caso.tiendas.length
  const np = p.length
  const nf = caso.familias.length
  const nc = red.centros.length
  const npu = caso.puertos.length
  const deCd = red.tiendas.map((t) => red.centros.indexOf(t.centro))
  const viaje = red.tiendas.map((t) => Math.floor(t.diasEntrega - s.preparacion + 0.5))
  const porSemana = red.tiendas.map((t) => Math.max(1, Math.min(3, Math.floor(t.viajesSemana / 2 + 0.5))))
  const recibe = new Uint8Array(nt * nf * 7)
  for (let i = 0; i < nt; i++)
    for (let k = 0; k < nf; k++) for (const x of PATRONES[porSemana[i]]) recibe[(i * nf + k) * 7 + ((x + k + i) % 7)] = 1

  const media = new Float64Array(nt * np)
  const sesgo = new Float64Array(nt * np)
  const pesa = new Float64Array(nt * np)
  for (let i = 0; i < nt; i++) {
    let suma = 0
    for (let q = 0; q < np; q++) {
      const t = caso.tiendas[i]
      const a = i * np + q
      media[a] = (t.demanda * t.mezcla[p[q].familia] * p[q].parte * 1e6) / p[q].precio / 365
      sesgo[a] = Math.exp(0.1 * normal(azar(semilla, 1, 0, i, q)))
      pesa[a] = media[a] * p[q].precio
      suma += pesa[a]
    }
    for (let q = 0; q < np; q++) pesa[i * np + q] /= suma
  }
  const cubre = red.tiendas.map((t, i) => t.diasEntrega + 7 / porSemana[i] + t.diasSeguridad)
  const ciclo = p.map((q) => (q.importado ? 28 : 7))
  const plazo = p.map((q) => Math.trunc(q.importado ? s.plazo_importado : s.plazo_nacional))
  // cada familia pide su importación en una semana distinta
  const fase = p.map((q) => (q.importado ? (q.familia * 7) % 28 : q.familia % 7))
  const dia0 = Date.parse(op.inicio) - previos * DIA_MS
  const diaSemana = (x: number) => (new Date(dia0 + x * DIA_MS).getUTCDay() + 6) % 7
  const total = previos + dias
  const margenPlazo = Math.max(...plazo) + 40

  // lo que vende cada producto cada día respecto de su promedio: el mes (interpolado entre los días 15) y el día de la semana
  const nd = total + margenPlazo + 60
  const factor = new Float64Array(nd * np)
  const acumulado = new Float64Array((nd + 1) * np)
  for (let x = 0; x < nd; x++) {
    const d = new Date(dia0 + x * DIA_MS)
    const m = d.getUTCMonth() + (d.getUTCDate() - 15) / 30
    const i = Math.floor(m)
    const f = m - i
    const semana = DIA_SEMANA[diaSemana(x)]
    const mes: Record<string, number> = {}
    for (const e in ESTACIONES) mes[e] = ESTACIONES[e][(i + 12) % 12] * (1 - f) + ESTACIONES[e][(i + 13) % 12] * f
    for (let q = 0; q < np; q++) {
      factor[x * np + q] = mes[p[q].estacion] * semana
      acumulado[(x + 1) * np + q] = acumulado[x * np + q] + factor[x * np + q]
    }
  }
  const meses = Math.floor(total / 30) + 3
  const moda = new Float64Array(meses * np)
  for (let m = 0; m < meses; m++)
    for (let q = 0; q < np; q++) moda[m * np + q] = Math.exp(MODA * normal(azar(semilla, 6, 0, m, q)) - MODA ** 2 / 2)
  const modaEn = (x: number, q: number) => {
    const i = Math.floor(x / 30)
    const f = x / 30 - i
    return moda[i * np + q] * (1 - f) + moda[(i + 1) * np + q] * f
  }

  const mediaCd = new Float64Array(nc * np)
  for (let i = 0; i < nt; i++) for (let q = 0; q < np; q++) mediaCd[deCd[i] * np + q] += media[i * np + q]
  // la seguridad del centro, en días de venta, por familia (como en el modelo)
  const seguridadCd = (importado: number) => s.z_cd * s.cv_nacional * Math.sqrt((importado * s.plazo_importado + (1 - importado) * s.plazo_nacional) / 7) * 7
  const ss = new Float64Array(nc * np)
  for (let k = 0; k < nf; k++) {
    const suyos = p.map((_, q) => q).filter((q) => p[q].familia === k)
    const propia = red.centros.map((_, j) => suyos.reduce((a, q) => a + mediaCd[j * np + q] * p[q].precio, 0))
    const nacional = propia.reduce((a, b) => a + b, 0)
    propia.forEach((d, j) => {
      if (d > 0) for (const q of suyos) ss[j * np + q] = seguridadCd(p[q].importado ? 1 : 0) / Math.sqrt(d / nacional)
    })
  }

  const xTienda = new Float64Array(nt * np)
  for (let i = 0; i < nt; i++)
    for (let q = 0; q < np; q++) xTienda[i * np + q] = Math.floor(media[i * np + q] * cubre[i] * factor[q] + 1)
  const xCd = new Float64Array(nc * np)
  for (let j = 0; j < nc; j++) for (let q = 0; q < np; q++) xCd[j * np + q] = mediaCd[j * np + q] * (ss[j * np + q] + ciclo[q] * 0.6)
  const anillo = Math.max(...viaje) + 4
  const enCamino = Array.from({ length: anillo }, () => new Float64Array(nt * np))
  const enCaminoTotal = new Float64Array(nt * np)
  const llegaCd = Array.from({ length: total + margenPlazo + 80 }, () => new Float64Array(nc * np))
  const porLlegar = new Float64Array(nc * np)
  // lo que ya venía en camino al partir: un ciclo pedido por cada ciclo del plazo
  for (let q = 0; q < np; q++)
    for (let x = fase[q]; x < plazo[q]; x += ciclo[q])
      for (let j = 0; j < nc; j++) {
        const cant = mediaCd[j * np + q] * (acumulado[(x + ciclo[q]) * np + q] - acumulado[x * np + q])
        llegaCd[x][j * np + q] += cant
        porLlegar[j * np + q] += cant
      }

  let extra = new Float64Array(nt * nf)
  const muelle = new Float64Array(nt * np)
  const desde = new Int32Array(nt)
  let espera: [number, number, Float64Array][] = []
  const pedido = new Float64Array(nt * np)
  const pideCd = new Float64Array(nc * np)
  const r: Simulacion = {
    dias,
    tiendas: nt,
    centros: nc,
    venta: new Float64Array(dias * nt),
    perdida: new Float64Array(dias * nt),
    disponible: new Float64Array(dias * nt),
    camiones: new Float64Array(dias * nt),
    m3: new Float64Array(dias * nt),
    stockCd: Array.from({ length: dias }, () => red.centros.map((): [number, number] => [0, 0])),
    llegan: Array.from({ length: dias }, () => Array<number>(npu).fill(0)),
    salen: Array.from({ length: dias }, () => Array<number>(npu).fill(0)),
  }
  const puertoDe = red.centros.map((c) => tabla.puerto[c])

  for (let x = 0; x < total; x++) {
    const y = x - previos
    const semana = diaSemana(x)

    // 1. llega mercadería a los centros; lo importado, solo si su puerto funciona
    const cerrado = caso.puertos.map((_, q) => cierres.some((c) => c.puerto === q && c.desde <= y && y < c.hasta))
    for (let j = 0; j < nc; j++) {
      const importa = new Float64Array(np)
      let cont = 0
      for (let q = 0; q < np; q++) {
        const n = llegaCd[x][j * np + q]
        if (p[q].importado) {
          importa[q] = n
          cont += n * p[q].volumen
        } else {
          xCd[j * np + q] += n
          porLlegar[j * np + q] -= n
        }
      }
      cont /= s.contenedor_m3
      if (y >= 0) r.llegan[y][puertoDe[j]] += cont
      if (cont > 0) espera.push([x, j, importa])
    }
    const cupo = caso.puertos.map(() => true)
    espera = espera.filter(([x0, j, cant]) => {
      const pu = puertoDe[j]
      if (cerrado[pu] || !cupo[pu]) return true
      let cont = 0
      for (let q = 0; q < np; q++) {
        xCd[j * np + q] += cant[q]
        porLlegar[j * np + q] -= cant[q]
        cont += cant[q] * p[q].volumen
      }
      if (y >= 0) r.salen[y][pu] += cont / s.contenedor_m3
      // al reabrir, lo atrasado sale de a poco: una importación al día por puerto
      if (x > x0) cupo[pu] = false
      return false
    })

    // 2. la venta del día; 3. al cierre llega lo despachado a las tiendas
    const extraNueva = new Float64Array(nt * nf)
    const llegaHoy = enCamino.shift()!
    const manana = Math.min(x + 3, nd - 1)
    const semanaManana = DIA_SEMANA[(semana + 3) % 7]
    pideCd.fill(0)
    const modaHoy = new Float64Array(np)
    const modaPron = new Float64Array(np)
    for (let q = 0; q < np; q++) {
      modaHoy[q] = modaEn(x, q)
      modaPron[q] = modaEn(Math.max(0, x - 15), q)
    }
    for (let i = 0; i < nt; i++) {
      let vendido = 0
      let perdido = 0
      let hay = 0
      for (let q = 0; q < np; q++) {
        const a = i * np + q
        const k = p[q].familia
        const precio = p[q].precio
        const esperada = media[a] * factor[x * np + q] * modaHoy[q]
        const mult = Math.exp(DISPERSION * normal(azar(semilla, 2, x, i, q)) - DISPERSION ** 2 / 2)
        const pide = poisson(azar(semilla, 3, x, i, q), esperada * mult + (extra[i * nf + k] * p[q].parte) / precio)
        const vende = Math.min(pide, Math.max(0, Math.floor(xTienda[a])))
        xTienda[a] -= vende
        const falta = (pide - vende) * precio
        extraNueva[i * nf + k] += falta
        vendido += vende * precio
        perdido += falta
        if (xTienda[a] >= 1) hay += pesa[a]
        xTienda[a] += llegaHoy[a]
        enCaminoTotal[a] -= llegaHoy[a]

        // 4. las tiendas piden lo que les falta para llegar a su nivel
        pedido[a] = 0
        if (recibe[(i * nf + k) * 7 + semana]) {
          const pronostico = ((media[a] * factor[manana * np + q]) / semanaManana) * modaPron[q]
          const nivel = Math.floor(pronostico * sesgo[a] * cubre[i] + 1)
          pedido[a] = Math.max(0, nivel - xTienda[a] - enCaminoTotal[a] - muelle[a])
          pideCd[deCd[i] * np + q] += pedido[a]
        }
      }
      for (let k = 0; k < nf; k++) extraNueva[i * nf + k] *= SUSTITUYE
      if (y >= 0) {
        r.venta[y * nt + i] = vendido / 1e6
        r.perdida[y * nt + i] = ((1 - SUSTITUYE) * perdido) / 1e6
        r.disponible[y * nt + i] = hay
      }
    }
    extra = extraNueva
    llegaHoy.fill(0)
    enCamino.push(llegaHoy)

    // el centro prepara lo que tiene y los camiones salen cuando van llenos
    const alcanza = new Float64Array(nc * np)
    for (let a = 0; a < nc * np; a++) alcanza[a] = pideCd[a] > 0 ? Math.min(1, Math.max(0, xCd[a]) / Math.max(pideCd[a], 1e-9)) : 0
    for (let i = 0; i < nt; i++) {
      let carga = 0
      for (let q = 0; q < np; q++) {
        const a = i * np + q
        const b = deCd[i] * np + q
        if (pedido[a] > 0) {
          const manda = Math.floor(pedido[a] * alcanza[b] + 1e-9)
          xCd[b] -= manda
          muelle[a] += manda
        }
        carga += muelle[a] * p[q].volumen
      }
      desde[i] = carga > 0 ? desde[i] + 1 : 0
      const camiones = Math.ceil(carga / s.camion_m3 - 1e-9)
      const ultimo = carga / s.camion_m3 - (camiones - 1)
      if (carga <= 0 || (ultimo < LLENO && desde[i] <= 2)) continue
      // mientras más lejos, más atrasos
      const u = azar(semilla, 4, x, i, 0)
      const atraso = (u < 0.05 + 0.06 * viaje[i] ? 1 : 0) + (u < 0.02 * viaje[i] ? 1 : 0)
      const llega = enCamino[viaje[i] + atraso]
      for (let a = i * np; a < (i + 1) * np; a++) {
        llega[a] += muelle[a]
        enCaminoTotal[a] += muelle[a]
        muelle[a] = 0
      }
      desde[i] = 0
      if (y >= 0) {
        r.m3[y * nt + i] = carga
        r.camiones[y * nt + i] = camiones
      }
    }

    // 5. los centros piden a sus proveedores
    for (let q = 0; q < np; q++) {
      if ((((x - fase[q]) % ciclo[q]) + ciclo[q]) % ciclo[q]) continue
      const llega = x + plazo[q]
      for (let j = 0; j < nc; j++) {
        const b = j * np + q
        const meta = mediaCd[b] * (acumulado[(llega + ciclo[q]) * np + q] - acumulado[x * np + q] + ss[b] * factor[llega * np + q])
        const error = Math.exp(0.12 * normal(azar(semilla, 5, x, j, q)))
        const cant = Math.max(0, Math.floor(meta * error - xCd[b] - porLlegar[b]))
        llegaCd[llega][b] += cant
        porLlegar[b] += cant
      }
    }

    if (y < 0) continue
    for (let j = 0; j < nc; j++) {
      const guarda = [0, 0]
      const diario = [0, 0]
      for (let q = 0; q < np; q++) {
        const o = p[q].importado ? 0 : 1
        guarda[o] += xCd[j * np + q] * p[q].volumen
        diario[o] += ((mediaCd[j * np + q] * factor[x * np + q]) / DIA_SEMANA[semana]) * p[q].volumen
      }
      r.stockCd[y][j] = [guarda[0] / Math.max(1e-9, diario[0]), guarda[1] / Math.max(1e-9, diario[1])]
    }
  }
  return r
}

/** Suma de una matriz por día. */
export function porDia(sim: Simulacion, que: 'venta' | 'perdida' | 'camiones' | 'm3'): number[] {
  return Array.from({ length: sim.dias }, (_, d) => {
    let suma = 0
    for (let i = 0; i < sim.tiendas; i++) suma += sim[que][d * sim.tiendas + i]
    return suma
  })
}
