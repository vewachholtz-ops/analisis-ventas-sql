// Los datos del caso: los mismos archivos de caso/ que usa Python, ya con la forma que pide el modelo.
import red from '../../../caso/red.json'
import archivo from '../../../caso/supuestos.json'

export interface Tienda {
  id: string
  nombre: string
  zona: string
  lat: number
  lon: number
  m2: number
  apertura: string
  /** Lo que vendería en un año si nunca le faltara nada, en MM$. */
  demanda: number
  /** m³ al año, qué parte es importada y su margen bruto: salen de la mezcla de familias que vende. */
  volumen: number
  importado: number
  margen: number
  /** Qué parte de su demanda es de cada familia. */
  mezcla: number[]
  /** Costo en $ por viaje y días que agrega la barcaza, si no se llega por tierra. */
  barcaza: number
  barcazaDias: number
}

export interface Centro {
  id: string
  nombre: string
  lugar: string
  lat: number
  lon: number
  /** UF por m² al mes. */
  arriendo: number
  /** km por carretera a cada tienda, a cada puerto y a los proveedores nacionales. */
  km: number[]
  kmPuerto: number[]
  kmNacional: number
}

export interface Puerto {
  id: string
  nombre: string
  lat: number
  lon: number
  /** Cuánto más cuesta el flete marítimo que a San Antonio, en USD por contenedor. */
  recargo: number
}

export interface Familia {
  nombre: string
  /** m³ por MM$ de venta, margen bruto y qué parte del volumen es importada. */
  m3: number
  margen: number
  importado: number
}

export interface Caso {
  familias: Familia[]
  tiendas: Tienda[]
  /** El primero es el que existe hoy. */
  centros: Centro[]
  puertos: Puerto[]
}

export type Supuestos = Record<string, number>

export interface Supuesto {
  id: string
  nombre: string
  unidad: string
  valor: number
  min: number
  max: number
  fuente?: string
  url?: string
}

const familias: Familia[] = red.familias

function tienda(t: (typeof red.tiendas)[number]): Tienda {
  const demanda = t.demanda.reduce((a, b) => a + b, 0)
  const volumen = t.demanda.reduce((a, x, k) => a + x * familias[k].m3, 0)
  return {
    id: t.id,
    nombre: t.nombre,
    zona: t.zona,
    lat: t.lat,
    lon: t.lon,
    m2: t.m2,
    apertura: t.apertura,
    demanda,
    volumen,
    importado: t.demanda.reduce((a, x, k) => a + x * familias[k].m3 * familias[k].importado, 0) / volumen,
    margen: t.demanda.reduce((a, x, k) => a + x * familias[k].margen, 0) / demanda,
    mezcla: t.demanda.map((x) => x / demanda),
    barcaza: (t as { barcaza?: number }).barcaza ?? 0,
    barcazaDias: (t as { barcaza_dias?: number }).barcaza_dias ?? 0,
  }
}

export const CASO: Caso = {
  familias,
  tiendas: red.tiendas.map(tienda),
  centros: red.centros.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    lugar: c.lugar,
    lat: c.lat,
    lon: c.lon,
    arriendo: c.arriendo_uf_m2,
    km: c.km,
    kmPuerto: c.km_puerto,
    kmNacional: c.km_nacional,
  })),
  puertos: red.puertos.map((p) => ({ id: p.id, nombre: p.nombre, lat: p.lat, lon: p.lon, recargo: p.recargo_usd })),
}

export interface Grupo {
  id: string
  nombre: string
  supuestos: Supuesto[]
  /** Lo que el modelo también usa y no se mueve con una perilla, con su origen. */
  notas?: { texto: string; url?: string }[]
}

export const GRUPOS: Grupo[] = archivo.grupos

/** El valor de partida de cada supuesto. */
export const SUPUESTOS: Supuestos = Object.fromEntries(GRUPOS.flatMap((g) => g.supuestos.map((s) => [s.id, s.valor])))

export const CANDIDATOS = CASO.centros.slice(1).map((c) => c.id)
/** Los nombres de los centros nuevos de una red (Santiago está siempre). */
export const nombresDe = (centros: number[]) => centros.filter((c) => c).map((c) => CASO.centros[c].nombre)
