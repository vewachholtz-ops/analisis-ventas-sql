// El flujo de caja abierto por líneas, para la tabla del caso de negocio y para el Excel. Suma lo mismo que `valorizar`.
import type { Supuestos } from './datos'
import type { Evaluacion } from './modelo'

export interface Anio {
  anio: number
  operacion: number
  depreciacion: number
  impuesto: number
  inversion: number
  puesta: number
  capital: number
  flujo: number
  descontado: number
  /** Lo acumulado sin descontar y descontado. */
  acumulado: number
  acumuladoDescontado: number
}

export function abrirFlujo(e: Evaluacion, s: Supuestos): Anio[] {
  const n = e.flujo.length - 1
  const depreciacion = e.inversion / n
  let acumulado = 0
  let acumuladoDescontado = 0
  return e.flujo.map((flujo, i) => {
    const operacion = i ? e.mejoraAnual * ((1 + s.crecimiento) * (1 + s.inflacion)) ** i * (i === 1 && e.inversion ? s.rampa : 1) : 0
    const puesta = i ? 0 : -e.puestaEnMarcha
    const base = i ? operacion - depreciacion : puesta
    const descontado = flujo / (1 + s.tasa) ** i
    acumulado += flujo
    acumuladoDescontado += descontado
    return {
      anio: i,
      operacion,
      depreciacion: i ? depreciacion : 0,
      impuesto: -base * s.impuesto,
      inversion: i ? 0 : -e.inversion,
      puesta,
      capital: i ? (i === n ? e.capitalTrabajo : 0) : -e.capitalTrabajo,
      flujo,
      descontado,
      acumulado,
      acumuladoDescontado,
    }
  })
}
