// Los cálculos largos, en un hilo aparte: la simulación del puerto detenido y el riesgo del proyecto.
import type { Supuestos } from './datos'
import { estres, type PedidoEstres } from './estres'
import { montecarlo } from './riesgo'

export interface PedidoRiesgo {
  supuestos: Supuestos
  mascara: number
  stock: boolean
  cuantos: number
}
export type Pedido = { id: number } & ({ tipo: 'estres'; datos: PedidoEstres } | { tipo: 'riesgo'; datos: PedidoRiesgo })

addEventListener('message', (e: MessageEvent<Pedido>) => {
  const p = e.data
  try {
    const resultado = p.tipo === 'estres' ? estres(p.datos) : montecarlo(p.datos.supuestos, p.datos.mascara, p.datos.stock, p.datos.cuantos)
    postMessage({ id: p.id, resultado })
  } catch (error) {
    postMessage({ id: p.id, error: (error as Error).message })
  }
})
