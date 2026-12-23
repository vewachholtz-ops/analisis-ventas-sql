import { describe, expect, it } from 'vitest'
import ref from '../../../resultados/caso/referencia.json'
import { CASO, SUPUESTOS, type Supuestos } from './datos'
import { acumulada, evaluar, perdidaNormal, preparar, todasLasRedes, valorizar, zPara } from './modelo'

const indice = (id: string) => CASO.centros.findIndex((c) => c.id === id)
/** Iguales hasta la novena cifra. */
function iguales(a: number, b: number, que: string) {
  expect(Math.abs(a - b), `${que}: ${a} y ${b}`).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(b)))
}

describe('la normal', () => {
  it('da los valores de las tablas', () => {
    iguales(acumulada(0), 0.5, 'en 0')
    iguales(acumulada(1.96), 0.9750021048517795, 'en 1,96')
    iguales(acumulada(-8), 6.220960574271785e-16, 'en −8')
    iguales(perdidaNormal(0), 0.3989422804014327, 'pérdida en 0')
  })
  it('zPara deshace perdidaNormal', () => {
    for (const z of [-1, 0, 0.7, 2, 3.2]) expect(zPara(perdidaNormal(z))).toBeCloseTo(z, 8)
  })
})

describe('el modelo da lo mismo que en Python', () => {
  for (const caso of ref.redes) {
    const nombre = `${caso.red.join('+')}, stock ${caso.por_distancia ? 'por distancia' : 'parejo'}, ${Object.keys(caso.supuestos).length ? 'otros supuestos' : 'supuestos de partida'}`
    it(nombre, () => {
      const s: Supuestos = { ...SUPUESTOS, ...(caso.supuestos as Supuestos) }
      const tabla = preparar(CASO, s, caso.por_distancia)
      const hoy = evaluar(tabla, [0])
      const r = evaluar(tabla, caso.red.map(indice), hoy.m2[0])
      const e = caso.resultado
      for (const [mio, suyo] of [
        ['ventas', 'ventas'],
        ['contribucion', 'contribucion'],
        ['transporte', 'transporte'],
        ['entrada', 'entrada'],
        ['arriendo', 'arriendo'],
        ['fijo', 'fijo'],
        ['manejo', 'manejo'],
        ['mantener', 'mantener'],
        ['inventario', 'inventario'],
        ['ventaPerdida', 'venta_perdida'],
        ['km', 'km'],
        ['logistica', 'logistica'],
        ['resultado', 'resultado'],
      ] as const)
        iguales(r[mio], e[suyo], mio)
      caso.red.forEach((id, i) => {
        iguales(r.m2[i], (e.m2 as Record<string, number>)[id], `m² de ${id}`)
        expect(CASO.puertos[tabla.puerto[indice(id)]].id).toBe((e.puerto as Record<string, string>)[id])
      })
      r.tiendas.forEach((t, j) => {
        const [centro, ...cifras] = e.tiendas[j] as [string, ...number[]]
        expect(CASO.centros[t.centro].id).toBe(centro)
        const mias = [t.diasEntrega, t.diasSeguridad, t.disponibilidad, t.venta, t.transporte, t.inventario]
        mias.forEach((x, k) => iguales(x, cifras[k], `${CASO.tiendas[j].nombre}, cifra ${k}`))
      })
      const v = valorizar(tabla, hoy, r)
      const w = caso.evaluacion
      v.flujo.forEach((x, i) => iguales(x, w.flujo[i], `flujo del año ${i}`))
      iguales(v.van, w.van, 'VAN')
      iguales(v.tir ?? -1, w.tir ?? -1, 'TIR')
      iguales(v.recuperacion ?? -1, w.recuperacion ?? -1, 'recuperación')
    })
  }

  it('ordena igual las mejores redes de las 512', () => {
    const redes = todasLasRedes(preparar(CASO, SUPUESTOS, true))
    expect(redes).toHaveLength(512)
    iguales(redes.reduce((a, o) => a + o.evaluacion.van, 0) / 1e3, ref.suma_van / 1e3, 'la suma de los VAN')
    const orden = [...redes].sort((a, b) => b.evaluacion.van - a.evaluacion.van || a.centros.length - b.centros.length)
    ref.mejores.forEach((m, i) => {
      expect(orden[i].centros.map((c) => CASO.centros[c].id)).toEqual(m.red)
      iguales(orden[i].evaluacion.van, m.van, m.red.join('+'))
    })
  })
})
