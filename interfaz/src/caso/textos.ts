// Las cifras del caso escritas para leerse.
import { NB, numero } from '../lib/formato'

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
