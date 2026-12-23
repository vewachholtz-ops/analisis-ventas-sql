import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mejorCiudad, partes, siguientePaso, tiendasDe, ventaQueDaVuelta } from './porque'
import { CANDIDATOS, CASO, SUPUESTOS } from './datos'
import { aporte, cambiar, type Derivado, elegidas, elegir, leerCaso, STOCK, sumar, valorDe, valorSola } from './estado'
import { evaluar, preparar, valorizar } from './modelo'
import { paraQue, queCambiaria, sePaga, titular } from './relato'

// el estado vive en la dirección de la página: acá basta con una que no guarda nada
vi.hoisted(() => Object.assign(globalThis, { location: { hash: '' }, history: { replaceState: () => {} }, addEventListener: () => {} }))

const indice = (id: string) => CASO.centros.findIndex((c) => c.id === id)
/** El texto con espacios corrientes, para compararlo. */
const llano = (t: string) => t.replace(/\u00a0/g, ' ')
const caso = (): Derivado => leerCaso()

beforeEach(() => cambiar({ mascara: 0, stock: false, supuestos: { ...SUPUESTOS } }))

describe('elegir', () => {
  it('compara de a una: elegir otra reemplaza, y repetir vuelve a hoy', () => {
    elegir('ANF')
    expect(elegidas(caso())).toEqual(['ANF'])
    elegir('CCP')
    expect(elegidas(caso())).toEqual(['CCP'])
    elegir(STOCK)
    expect(elegidas(caso())).toEqual([STOCK])
    elegir(STOCK)
    expect(elegidas(caso())).toEqual([])
  })

  it('al combinar, lo elegido se suma y cada aporte es la diferencia que hace', () => {
    elegir('CCP')
    const sola = valorDe(caso(), caso().mascara, false)
    const suma = aporte(caso(), 'ANF')
    sumar('ANF')
    const d = caso()
    expect(elegidas(d)).toEqual(['ANF', 'CCP'])
    expect(d.total.van).toBeCloseTo(sola + suma, 6)
    expect(valorDe(d, d.mascara, d.stock)).toBeCloseTo(d.total.van, 6)
  })

  it('el stock y la bodega suman el total, aunque se elijan en cualquier orden', () => {
    elegir('CCP')
    sumar(STOCK)
    const d = caso()
    expect(d.mejoraStock.van + aporte(d, 'CCP')).toBeCloseTo(d.total.van, 6)
    expect(d.soloStock.van + d.centros.van).toBeCloseTo(d.total.van, 6)
  })
})

describe('por qué gana o pierde', () => {
  it('las partes suman la mejora de un año, en todas las ciudades y combinadas', () => {
    for (const stock of [false, true])
      for (const id of CANDIDATOS) {
        cambiar({ mascara: 1 << CANDIDATOS.indexOf(id), stock })
        const d = caso()
        const suma = partes(d.hoy, d.red).reduce((a, p) => a + p.monto, 0)
        expect(suma, `${id}, stock ${stock}`).toBeCloseTo(d.total.mejoraAnual, 6)
      }
  })

  it('con la venta que da vuelta la respuesta, el valor es cero', () => {
    for (const id of ['ANF', 'ZCO', 'CCP', 'LSQ']) {
      elegir(id)
      const c = indice(id)
      const suyas = tiendasDe(caso().red, c)
      const veces = ventaQueDaVuelta(SUPUESTOS, false, c, suyas)!
      expect(veces > 1, id).toBe(valorSola(caso(), id) < 0)
      const tiendas = CASO.tiendas.map((t, j) => (suyas.includes(j) ? { ...t, demanda: t.demanda * veces, volumen: t.volumen * veces } : t))
      const tabla = preparar({ ...CASO, tiendas }, SUPUESTOS, false)
      const hoy = evaluar(tabla, [0])
      expect(Math.abs(valorizar(tabla, hoy, evaluar(tabla, [0, c], hoy.m2[0])).van), id).toBeLessThan(15)
      elegir(id)
    }
  })

  it('lleva de cualquier punto de partida a la recomendación', () => {
    const mejor = caso().mejorConStock.mascara
    for (const inicio of ['ANF', 'LSC', 'YAI', 'CCP', STOCK]) {
      cambiar({ mascara: 0, stock: false })
      elegir(inicio)
      for (let i = 0; i < 8; i++) {
        const paso = siguientePaso(caso())
        if (!paso) break
        expect(paso.gana).toBeGreaterThan(0)
        if (paso.tipo === 'cambiar') cambiar({ mascara: 1 << CANDIDATOS.indexOf(paso.id), stock: false })
        else sumar(paso.id)
        expect(caso().total.van).toBeCloseTo(paso.total, 6)
      }
      expect([caso().mascara, caso().stock], `desde ${inicio}`).toEqual([mejor, true])
    }
  })
})

describe('lo que dice', () => {
  it('Antofagasta: para quién sirve, por qué no se paga y qué tendría que pasar', () => {
    elegir('ANF')
    const d = caso()
    expect(titular(d).titulo).toBe('En Antofagasta no conviene')
    expect(llano(titular(d).detalle)).toBe('Perdería $2.215 millones en diez años. Casi todo lo que ahorra en camiones se va en llevar la mercadería hasta allá y en mantener otra bodega.')
    expect(paraQue(d).texto).toBe('Para atender desde más cerca a 4 tiendas: de Arica a Antofagasta.')
    expect(llano(sePaga(d))).toMatch(/^No\. Cuesta \$4\.538 millones y tardaría 10 años/)
    expect(llano(queCambiaria(d)!)).toBe('Convendría si esas tiendas vendieran un 31 % más.')
  })

  it('cada ciudad explica lo que muestra su cifra', () => {
    for (const stock of [false, true])
      for (const id of CANDIDATOS) {
        cambiar({ mascara: 1 << CANDIDATOS.indexOf(id), stock })
        const d = caso()
        const textos = [titular(d).titulo, titular(d).detalle, paraQue(d).texto, sePaga(d), queCambiaria(d) ?? ''].map(llano)
        for (const t of textos) expect(t, `${id}: ${t}`).not.toMatch(/NaN|undefined|null|Infinity| {2}/)
        expect(sePaga(d).startsWith('Sí'), id).toBe(d.total.van > 0)
        if (!stock) expect(titular(d).titulo.includes('sí conviene'), id).toBe(valorSola(d, id) > 0)
      }
    expect(mejorCiudad(caso())).toBe('CCP')
  })

  it('La Serena quedaría vacía', () => {
    elegir('LSC')
    expect(titular(caso()).detalle).toContain('Quedaría vacía')
    expect(paraQue(caso()).texto).toMatch(/^Para ninguna tienda/)
    expect(queCambiaria(caso())).toBeNull()
  })

  it('si los supuestos cambian, cambia lo que dice', () => {
    cambiar({ supuestos: { ...SUPUESTOS, diesel: 2200, retorno: 0.95 } })
    elegir('ANF')
    expect(titular(caso()).titulo).toBe(valorSola(caso(), 'ANF') > 0 ? 'En Antofagasta sí conviene' : 'En Antofagasta no conviene')
  })
})
