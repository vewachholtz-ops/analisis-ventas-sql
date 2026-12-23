// Las cifras del caso escritas para leerse, y la frase que resume la red que se está mirando.
import { NB, numero } from '../lib/formato'
import { CASO, nombresDe } from './datos'
import type { Derivado } from './estado'
import { promedio } from './modelo'

const signo = (n: number, texto: string) => (n < 0 ? `−${texto}` : texto)

/** 1598.4 → «$1.598 millones» (la entrada está en millones de pesos); sobre diez mil, redondeado a la centena. */
export function millones(mm: number, conSigno = false): string {
  const a = Math.abs(mm)
  const t = `$${a < 9.95 ? numero(a, 1) : numero(a < 9950 ? a : Math.round(a / 100) * 100)}${NB}millones`
  return conSigno && mm > 0 ? `+${t}` : signo(mm, t)
}

/** Sin redondear: para un total que aparece junto a sus partes y tiene que cuadrar con ellas. */
export const millonesJustos = (mm: number) => signo(mm, `$${numero(Math.abs(mm))}${NB}millones`)

/** Para tablas con el encabezado MM$. */
export const mm = (x: number, decimales = 0) => signo(Math.round(x * 10 ** decimales) / 10 ** decimales, numero(Math.abs(x), decimales))
export const mmDelta = (x: number) => (Math.round(x) === 0 ? '0' : x > 0 ? `+${numero(x)}` : `−${numero(-x)}`)
export const porciento = (x: number, decimales = 1) => signo(x, `${numero(Math.abs(x) * 100, decimales)}${NB}%`)
export const dias = (x: number, decimales = 1) => `${numero(x, decimales)}${NB}días`
export const anios = (x: number) => `${numero(x, 1)}${NB}años`

/** «Iquique, Antofagasta y Concepción» */
export function lista(nombres: string[]): string {
  return nombres.length < 2 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')}${/^h?i[^aeo]/i.test(nombres[nombres.length - 1]) ? ' e ' : ' y '}${nombres[nombres.length - 1]}`
}

const NUMEROS = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve']

/** La frase: qué pasa con esta red, en palabras de directorio. */
export function frase(d: Derivado): { titulo: string; detalle: string } {
  const nuevos = nombresDe(d.red.centros)
  const n = nuevos.length
  const donde = lista(nuevos)
  if (!n && !d.stock) {
    const peor = d.hoy.tiendas.reduce((a, b) => (b.diasEntrega > a.diasEntrega ? b : a))
    const vacios = 1 - promedio(d.hoy, 'disponibilidad')
    return {
      titulo: 'Hoy todo sale de Santiago',
      detalle: `Reponer ${CASO.tiendas[peor.tienda].nombre} toma ${dias(peor.diasEntrega)}, a cada tienda le falta en promedio el ${porciento(vacios, 0)} de sus productos y mover la mercadería cuesta ${millones(d.hoy.logistica)} al año. ¿Conviene un segundo centro? Toca una ciudad y mira qué cambia.`,
    }
  }
  if (!n) {
    const t = d.total
    return {
      titulo: `Sin abrir nada, ${t.mejoraAnual > 0 ? `se ganan ${millones(t.mejoraAnual)} más al año` : `se pierden ${millones(-t.mejoraAnual)} al año`}`,
      detalle: `Basta con que cada tienda guarde stock según lo que demora su camión: más en Arica y Punta Arenas, menos en Maipú. Pide ${millones(t.capitalTrabajo)} más de inventario y ninguna obra.`,
    }
  }
  const e = d.centros
  const cual = n === 1 ? `Un segundo centro en ${donde}` : `Abrir ${NUMEROS[n]} centros (${donde})`
  const verbo = n === 1 ? (e.van > 0 ? 'crea' : 'destruye') : e.van > 0 ? 'crea' : 'destruye'
  const plazo = e.recuperacion ? `se recupera en ${anios(e.recuperacion)}` : 'no se recupera en diez años'
  return {
    titulo: `${cual} ${verbo} ${millones(Math.abs(e.van))} de valor`,
    detalle:
      e.mejoraAnual > 0
        ? `Deja ${millones(e.mejoraAnual)} más al año. Hay que poner ${millones(e.inversion + e.puestaEnMarcha + Math.max(0, e.capitalTrabajo))} entre obra, puesta en marcha e inventario, y eso ${plazo}.`
        : `Lo que ahorra en camiones no paga el arriendo, la gente y el inventario repetido: cuesta ${millones(-e.mejoraAnual)} más al año.`,
  }
}
