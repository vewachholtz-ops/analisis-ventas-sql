import { writeFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { CASO, SUPUESTOS } from './datos'
import { hojasModelo, modeloExcel } from './excel'
import { evaluar, juntos, preparar, todasLasRedes, valorizar } from './modelo'
import { tornado } from './riesgo'
import type { Proyecto } from './estado'

const bits = (...ids: string[]) => ids.reduce((m, id) => m | (1 << (CASO.centros.findIndex((c) => c.id === id) - 1)), 0)

function proyecto(mascara: number, stock: boolean) {
  const tablaHoy = preparar(CASO, SUPUESTOS, false)
  const tabla = stock ? preparar(CASO, SUPUESTOS, true) : tablaHoy
  const hoy = evaluar(tablaHoy, [0])
  const base = evaluar(tabla, [0])
  const opciones = todasLasRedes(tabla)
  const soloStock = valorizar(tabla, hoy, base)
  const opcion = opciones[mascara]
  const p: Proyecto = { mascara, stock, esMejor: false, esElegida: true, tabla, base, opcion, soloStock, total: juntos(soloStock, opcion.evaluacion, SUPUESTOS.tasa) }
  return [p, hoy, tablaHoy, opciones, tornado(SUPUESTOS, mascara, stock)] as const
}

describe('el modelo en Excel', () => {
  it('cada fórmula lleva su valor calculado y las hojas quedan bien armadas', () => {
    const { hojas, nombres } = hojasModelo(...proyecto(bits('CCP'), true))
    let formulas = 0
    for (const h of hojas)
      for (const [f, c, x] of h.todas())
        if (x.f !== undefined) {
          formulas++
          expect(x.v, `${h.nombre}, fila ${f + 1}, columna ${c + 1}`).not.toBeUndefined()
          if (typeof x.v === 'number') expect(Number.isFinite(x.v), `${h.nombre}, fila ${f + 1}, columna ${c + 1}: ${x.f}`).toBe(true)
        }
    expect(formulas).toBeGreaterThan(4000)
    expect(Object.keys(nombres)).toContain('s_diesel')
    const zip = unzipSync(modeloExcel(...proyecto(bits('CCP'), true)))
    expect(Object.keys(zip)).toContain('xl/worksheets/sheet11.xml')
    expect(strFromU8(zip['xl/workbook.xml'])).toContain('name="Resumen"')
  })

  // tests/test_excel.py los pide para recalcularlos con LibreOffice
  const destino = process.env.MOSTRADOR_XLSX
  it.runIf(destino)('escribe los libros de prueba', () => {
    writeFileSync(`${destino}/concepcion.xlsx`, modeloExcel(...proyecto(bits('CCP'), true)))
    writeFileSync(`${destino}/varios.xlsx`, modeloExcel(...proyecto(bits('ANF', 'YAI', 'PMC'), false)))
  })
})
