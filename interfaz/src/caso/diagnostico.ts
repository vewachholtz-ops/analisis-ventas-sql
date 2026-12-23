// Las ocho consultas del diagnóstico (sql/caso/) con sus resultados publicados (resultados/caso/). Entran a la página al
// construirla; «Correr en tu navegador» las repite con DuckDB y compara.
import { useSyncExternalStore } from 'react'
import csv1 from '../../../resultados/caso/01_resultado.csv?raw'
import csv2 from '../../../resultados/caso/02_tiendas_nuevas.csv?raw'
import csv3 from '../../../resultados/caso/03_transporte.csv?raw'
import csv4 from '../../../resultados/caso/04_costo_servir.csv?raw'
import csv5 from '../../../resultados/caso/05_quiebres.csv?raw'
import csv6 from '../../../resultados/caso/06_stock.csv?raw'
import csv7 from '../../../resultados/caso/07_venta_perdida.csv?raw'
import csv8 from '../../../resultados/caso/08_bloqueo.csv?raw'
import sql1 from '../../../sql/caso/01_resultado.sql?raw'
import sql2 from '../../../sql/caso/02_tiendas_nuevas.sql?raw'
import sql3 from '../../../sql/caso/03_transporte.sql?raw'
import sql4 from '../../../sql/caso/04_costo_servir.sql?raw'
import sql5 from '../../../sql/caso/05_quiebres.sql?raw'
import sql6 from '../../../sql/caso/06_stock.sql?raw'
import sql7 from '../../../sql/caso/07_venta_perdida.sql?raw'
import sql8 from '../../../sql/caso/08_bloqueo.sql?raw'
import { type Fila, leerCsv } from '../lib/datos'
import { correr, diferencia } from '../lib/duckdb'

export interface ConsultaCaso {
  archivo: string
  sql: string
  publicada: Fila[]
}
const crear = (archivo: string, sql: string, csv: string): ConsultaCaso => ({ archivo, sql, publicada: leerCsv(csv) })

export const LAMINAS = {
  resultado: crear('01_resultado.sql', sql1, csv1),
  nuevas: crear('02_tiendas_nuevas.sql', sql2, csv2),
  transporte: crear('03_transporte.sql', sql3, csv3),
  servir: crear('04_costo_servir.sql', sql4, csv4),
  quiebres: crear('05_quiebres.sql', sql5, csv5),
  stock: crear('06_stock.sql', sql6, csv6),
  perdida: crear('07_venta_perdida.sql', sql7, csv7),
  bloqueo: crear('08_bloqueo.sql', sql8, csv8),
}
export type IdLamina = keyof typeof LAMINAS
export const IDS = Object.keys(LAMINAS) as IdLamina[]

export type Comprobacion = { fase: 'nada' } | { fase: 'corriendo' } | { fase: 'lista'; ms: number; distinta: string | null } | { fase: 'error'; mensaje: string }

const NADA: Comprobacion = { fase: 'nada' }
let estados: Partial<Record<IdLamina, Comprobacion>> = {}
const oyentes = new Set<() => void>()

export function useComprobacion(): Partial<Record<IdLamina, Comprobacion>> {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o)
      return () => oyentes.delete(o)
    },
    () => estados,
  )
}
export const comprobacionDe = (e: Partial<Record<IdLamina, Comprobacion>>, id: IdLamina) => e[id] ?? NADA

function publicar(id: IdLamina, c: Comprobacion) {
  estados = { ...estados, [id]: c }
  oyentes.forEach((o) => o())
}

/** Corre la consulta en el navegador y dice si da lo mismo que el resultado publicado. */
export async function comprobar(id: IdLamina): Promise<void> {
  if (estados[id]?.fase === 'corriendo') return
  publicar(id, { fase: 'corriendo' })
  try {
    const r = await correr(LAMINAS[id].sql, 5000, 'caso')
    publicar(id, { fase: 'lista', ms: r.ms, distinta: diferencia(r.filas, LAMINAS[id].publicada) })
  } catch (error) {
    publicar(id, { fase: 'error', mensaje: (error as Error).message })
  }
}

export async function comprobarTodas(): Promise<void> {
  for (const id of IDS) await comprobar(id)
}
