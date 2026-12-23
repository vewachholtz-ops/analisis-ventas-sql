// Por qué una bodega más gana o pierde plata, contado en partes: a qué tiendas les sirve, qué ahorra y qué cuesta en un
// año, si alcanza a pagarse y qué tendría que pasar para que la respuesta fuera otra. Son los números del modelo, ordenados
// para poder explicarlos.
import { CANDIDATOS, CASO, type Supuestos } from './datos'
import { aporte, type Derivado, elegidas, STOCK, valorDe, valorSola } from './estado'
import { evaluar, preparar, type Resultado, valorizar } from './modelo'
import { cruce } from './riesgo'

export interface Parte {
  id: 'camiones' | 'venta' | 'traer' | 'mantener'
  monto: number
}

/** La mejora de un año en cuatro partes, en MM$: lo que suma va positivo y lo que resta, negativo. */
export function partes(antes: Resultado, despues: Resultado): Parte[] {
  const mantener = (r: Resultado) => r.arriendo + r.fijo + r.manejo + r.mantener
  return [
    { id: 'camiones', monto: antes.transporte - despues.transporte },
    { id: 'venta', monto: despues.contribucion - antes.contribucion },
    { id: 'traer', monto: antes.entrada - despues.entrada },
    { id: 'mantener', monto: mantener(antes) - mantener(despues) },
  ]
}

/** Las tiendas que abastece ese centro, de norte a sur. */
export const tiendasDe = (r: Resultado, centro: number): number[] => r.tiendas.filter((t) => t.centro === centro).map((t) => t.tienda)

/** Cuántos días demora el pedido de esas tiendas, según lo que vende cada una. */
export function espera(r: Resultado, tiendas: number[]): number {
  const venta = tiendas.reduce((a, j) => a + r.tiendas[j].venta, 0)
  return tiendas.reduce((a, j) => a + r.tiendas[j].diasEntrega * r.tiendas[j].venta, 0) / venta
}

/** Por cuánto habría que multiplicar la venta de esas tiendas para que la respuesta se diera vuelta: 1.31 es vender un
 * 31 % más. Es null si no cambia ni con cinco veces la venta de hoy ni con la décima parte. */
export function ventaQueDaVuelta(s: Supuestos, stock: boolean, centro: number, tiendas: number[]): number | null {
  if (!tiendas.length) return null
  const suyas = new Set(tiendas)
  const van = (veces: number) => {
    const caso = { ...CASO, tiendas: CASO.tiendas.map((t, j) => (suyas.has(j) ? { ...t, demanda: t.demanda * veces, volumen: t.volumen * veces } : t)) }
    const tabla = preparar(caso, s, stock)
    const hoy = evaluar(tabla, [0])
    return valorizar(tabla, hoy, evaluar(tabla, [0, centro], hoy.m2[0])).van
  }
  return cruce(van, 1, [5, 0.1], 14)
}

/** La ciudad que más ganaría sola, si alguna gana. */
export function mejorCiudad(d: Derivado): string | null {
  const id = CANDIDATOS.reduce((a, b) => (valorSola(d, b) > valorSola(d, a) ? b : a))
  return valorSola(d, id) > 0.5 ? id : null
}

/** Qué conviene probar ahora: otra ciudad en vez de esta, o el cambio que más suma a lo elegido. */
export interface Paso {
  tipo: 'cambiar' | 'sumar' | 'quitar'
  id: string
  /** Cuánto mejora con eso, y a cuánto llega en total. */
  gana: number
  total: number
}

export function siguientePaso(d: Derivado): Paso | null {
  const actuales = elegidas(d)
  const ahora = valorDe(d, d.mascara, d.stock)
  const mejor = mejorCiudad(d)
  // mientras se comparan ciudades, la que más gana
  if (!d.stock && mejor && !(actuales.length === 1 && actuales[0] === mejor) && valorSola(d, mejor) > ahora) return { tipo: 'cambiar', id: mejor, gana: valorSola(d, mejor) - ahora, total: valorSola(d, mejor) }
  const pasos = [...CANDIDATOS, STOCK].map((id): Paso => {
    const suma = aporte(d, id)
    return actuales.includes(id) ? { tipo: 'quitar', id, gana: -suma, total: ahora - suma } : { tipo: 'sumar', id, gana: suma, total: ahora + suma }
  })
  const paso = pasos.reduce((a, b) => (b.gana > a.gana ? b : a))
  return paso.gana > 0.5 ? paso : null
}
