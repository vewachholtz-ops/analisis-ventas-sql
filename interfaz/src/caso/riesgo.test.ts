import { describe, expect, it } from 'vitest'
import { CASO, SUPUESTOS } from './datos'
import { preparar, todasLasRedes } from './modelo'
import { futuro, INCIERTOS, montecarlo, tornado, umbral, vanDe, vanDeTodas } from './riesgo'

const CONCEPCION = 1 << (CASO.centros.findIndex((c) => c.id === 'CCP') - 1)

describe('el riesgo', () => {
  it('la cuenta rápida de las 512 redes da lo mismo que la completa, también en futuros sorteados', () => {
    for (const s of [SUPUESTOS, futuro(SUPUESTOS, 3), futuro(SUPUESTOS, 17)])
      for (const stock of [true, false]) {
        const tabla = preparar(CASO, s, stock)
        const rapida = vanDeTodas(tabla)
        todasLasRedes(tabla).forEach((o, m) => expect(Math.abs(rapida[m] - o.evaluacion.van), `red ${m}`).toBeLessThan(1e-6))
      }
  })

  it('cada futuro queda dentro de los rangos y es siempre el mismo', () => {
    for (let i = 0; i < 200; i++) {
      const f = futuro(SUPUESTOS, i)
      for (const x of INCIERTOS) {
        expect(f[x.id]).toBeGreaterThanOrEqual(x.min)
        expect(f[x.id]).toBeLessThanOrEqual(x.max)
      }
    }
    expect(futuro(SUPUESTOS, 5)).toEqual(futuro(SUPUESTOS, 5))
  })

  it('en el umbral el VAN es cero', () => {
    const u = umbral(SUPUESTOS, 'diesel', CONCEPCION, true)
    expect(u).not.toBeNull()
    expect(Math.abs(vanDe({ ...SUPUESTOS, diesel: u! }, CONCEPCION, true))).toBeLessThan(1)
  })

  it('el tornado va del supuesto que más pesa al que menos', () => {
    const t = tornado(SUPUESTOS, CONCEPCION, true).map((p) => Math.abs(p.vanMax - p.vanMin))
    expect(t).toEqual([...t].sort((a, b) => b - a))
  })

  it('las partes de las ganadoras suman uno', () => {
    const r = montecarlo(SUPUESTOS, CONCEPCION, true, 60)
    expect(r.van).toHaveLength(60)
    expect(r.ganadoras.reduce((a, g) => a + g.parte, 0)).toBeCloseTo(1, 9)
  })
})
