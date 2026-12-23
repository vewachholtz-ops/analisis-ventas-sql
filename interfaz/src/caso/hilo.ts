// Le pasa cálculos al trabajador y guarda las respuestas, para no repetir el mismo.
import { useEffect, useState } from 'react'
import type { EfectoCierre, PedidoEstres } from './estres'
import type { Riesgo } from './riesgo'
import type { PedidoRiesgo } from './trabajo'

let trabajador: Worker | null = null
let siguiente = 0
const esperan = new Map<number, { listo: (v: unknown) => void; falla: (e: Error) => void }>()
const guardadas = new Map<string, Promise<unknown>>()

function pedir<T>(tipo: string, datos: unknown): Promise<T> {
  const clave = JSON.stringify([tipo, datos])
  const ya = guardadas.get(clave)
  if (ya) return ya as Promise<T>
  if (!trabajador) {
    trabajador = new Worker(new URL('./trabajo.ts', import.meta.url), { type: 'module' })
    trabajador.onmessage = (e: MessageEvent<{ id: number; resultado?: unknown; error?: string }>) => {
      const q = esperan.get(e.data.id)
      esperan.delete(e.data.id)
      if (e.data.error) q?.falla(new Error(e.data.error))
      else q?.listo(e.data.resultado)
    }
  }
  const id = siguiente++
  const promesa = new Promise<T>((listo, falla) => esperan.set(id, { listo: listo as (v: unknown) => void, falla }))
  trabajador.postMessage({ id, tipo, datos })
  guardadas.set(clave, promesa)
  promesa.catch(() => guardadas.delete(clave))
  return promesa
}

export const pedirEstres = (p: PedidoEstres) => pedir<EfectoCierre[]>('estres', p)
export const pedirRiesgo = (p: PedidoRiesgo) => pedir<Riesgo>('riesgo', p)

/** El resultado de un cálculo largo: null mientras llega. Si cambia lo pedido, espera un momento antes de partir, para no
 * calcular cada paso de una perilla que se está moviendo. */
export function useCalculo<P, T>(calcular: (p: P) => Promise<T>, pedido: P): { valor: T | null; error: string | null } {
  const clave = JSON.stringify(pedido)
  const [r, setR] = useState<{ clave: string; valor: T | null; error: string | null }>({ clave: '', valor: null, error: null })
  useEffect(() => {
    let vigente = true
    const espera = setTimeout(
      () =>
        calcular(JSON.parse(clave) as P).then(
          (valor) => vigente && setR({ clave, valor, error: null }),
          (e: Error) => vigente && setR({ clave, valor: null, error: e.message }),
        ),
      250,
    )
    return () => {
      vigente = false
      clearTimeout(espera)
    }
  }, [calcular, clave])
  return r.clave === clave ? r : { valor: null, error: null }
}
