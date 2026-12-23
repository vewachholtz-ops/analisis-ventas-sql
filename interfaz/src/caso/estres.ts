// ¿Y si el puerto se detiene? Simula día por día dos redes con y sin el cierre, con la misma demanda, y mide lo que se
// deja de vender. Corre en un trabajador aparte (trabajo.ts) para no congelar el mapa.
import { CASO, type Supuestos } from './datos'
import { evaluar, preparar } from './modelo'
import { porDia, type Simulacion, simular } from './simulacion'

/** Parte el 5 de octubre: el cierre empieza el 28, como el de 2026. */
export const INICIO = '2026-10-05'
export const DIA_CIERRE = 23
export const DIAS = 100

export interface PedidoEstres {
  supuestos: Supuestos
  /** Las redes que se comparan: centros abiertos y si el stock depende de la distancia. */
  redes: { centros: number[]; stock: boolean }[]
  puerto: number
  duracion: number
}

export interface EfectoCierre {
  /** Cuántos puntos baja la disponibilidad por el cierre, cada día, en promedio de siete días. */
  baja: number[]
  /** MM$ de venta que se pierden por el cierre, y cuánto margen iba en esa venta. */
  ventaPerdida: number
  margenPerdido: number
}

export function estres(p: PedidoEstres): EfectoCierre[] {
  return p.redes.map((red) => {
    const tabla = preparar(CASO, p.supuestos, red.stock)
    const r = evaluar(tabla, red.centros)
    const op = { inicio: INICIO, dias: DIAS, previos: 120 }
    const con = simular(tabla, r, { ...op, cierres: [{ puerto: p.puerto, desde: DIA_CIERRE, hasta: DIA_CIERRE + p.duracion }] })
    const sin = simular(tabla, r, op)
    const suma = (s: Simulacion) => porDia(s, 'venta').reduce((a, b) => a + b, 0)
    const ventaPerdida = suma(sin) - suma(con)
    const a = disponibles(sin)
    const b = disponibles(con)
    const baja = a.map((_, i) => {
      const desde = Math.max(0, i - 6)
      return (100 * a.slice(desde, i + 1).reduce((x, v, k) => x + v - b[desde + k], 0)) / (i + 1 - desde)
    })
    return { baja, ventaPerdida, margenPerdido: (ventaPerdida * r.contribucion) / r.ventas }
  })
}

/** El promedio de las tiendas, según lo que vende cada una. */
function disponibles(s: Simulacion): number[] {
  const peso = CASO.tiendas.map((t) => t.demanda)
  const total = peso.reduce((a, b) => a + b, 0)
  return Array.from({ length: s.dias }, (_, d) => peso.reduce((a, w, i) => a + w * s.disponible[d * s.tiendas + i], 0) / total)
}
