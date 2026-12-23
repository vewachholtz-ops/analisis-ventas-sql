import { expect, it } from 'vitest'
import ref from '../../../resultados/caso/referencia.json'
import { CASO, SUPUESTOS } from './datos'
import { evaluar, preparar } from './modelo'
import { normal, poisson, simular } from './simulacion'

function cerca(a: number, b: number, que: string) {
  expect(Math.abs(a - b), `${que}: ${a} y ${b}`).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(b)))
}

it('normal y poisson invierten bien', () => {
  expect(normal(0.975)).toBeCloseTo(1.959964, 5)
  expect(normal(0.001)).toBeCloseTo(-3.090232, 5)
  expect([0.1, 0.5, 0.9, 0.999].map((u) => poisson(u, 2))).toEqual([0, 2, 4, 8])
})

it('la simulación da día a día lo mismo que en Python, con San Antonio detenido nueve días', () => {
  const r = ref.simulacion
  const tabla = preparar(CASO, SUPUESTOS, true)
  const red = evaluar(tabla, r.red.map((id) => CASO.centros.findIndex((c) => c.id === id)))
  const [puerto, desde, hasta] = r.cierre as [string, number, number]
  const sim = simular(tabla, red, {
    inicio: r.inicio,
    dias: r.dias,
    previos: r.previos,
    cierres: [{ puerto: CASO.puertos.findIndex((p) => p.id === puerto), desde, hasta }],
  })
  const nt = CASO.tiendas.length
  for (let d = 0; d < r.dias; d++) {
    const dia = (m: Float64Array) => m.subarray(d * nt, (d + 1) * nt).reduce((a, b) => a + b, 0)
    cerca(dia(sim.venta), r.venta[d], `venta del día ${d}`)
    cerca(dia(sim.perdida), r.perdida[d], `venta perdida del día ${d}`)
    cerca(dia(sim.disponible) / nt, r.disponible[d], `disponibilidad del día ${d}`)
  }
  for (let i = 0; i < nt; i++) {
    let camiones = 0
    for (let d = 0; d < r.dias; d++) camiones += sim.camiones[d * nt + i]
    expect(camiones, CASO.tiendas[i].nombre).toBe(r.camiones[i])
  }
  CASO.puertos.forEach((p, q) => {
    cerca(sim.llegan.reduce((a, f) => a + f[q], 0), r.llegan[q], `contenedores que llegan a ${p.nombre}`)
    cerca(sim.salen.reduce((a, f) => a + f[q], 0), r.salen[q], `contenedores que salen de ${p.nombre}`)
  })
  sim.stockCd[r.dias - 1].forEach((c, j) => c.forEach((x, o) => cerca(x, r.stock_cd[j][o], `stock del centro ${j}`)))
})
