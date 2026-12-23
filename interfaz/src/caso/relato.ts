// Lo que el mapa dice de la elección, en palabras de todos los días: el titular, para qué serviría, si se paga y qué
// tendría que pasar para que la respuesta fuera otra. Todo sale de los números, así que cambia con los supuestos.
import { NB, numero } from '../lib/formato'
import { CASO } from './datos'
import { type Derivado, elegidas, STOCK, valorDe, valorSola } from './estado'
import { espera, partes, tiendasDe, ventaQueDaVuelta } from './porque'
import { anios, dias, lista, millones, millonesJustos, porciento } from './textos'

const indice = (id: string) => CASO.centros.findIndex((c) => c.id === id)
export const nombreDe = (id: string) => (id === STOCK ? 'Repartir mejor el stock' : CASO.centros[indice(id)].nombre)
const NUMEROS = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve']
/** «ganaría $4.899 millones» o «perdería $2.215 millones» */
export const ganaria = (mm: number) => `${mm >= 0 ? 'ganaría' : 'perdería'} ${millonesJustos(Math.abs(mm))}`
const mayuscula = (t: string) => t[0].toUpperCase() + t.slice(1)
/** «9 meses», «4,5 años», «10 años» */
const plazo = (a: number) => (a < 1 ? `${numero(Math.max(1, a * 12))}${NB}${Math.round(a * 12) <= 1 ? 'mes' : 'meses'}` : a > 9.75 ? `${numero(a)}${NB}años` : anios(a))

/** Las tiendas de un centro, sin nombrarlas todas: «de Linares a Punta Arenas». */
function rango(tiendas: number[]): string {
  const nombres = tiendas.map((j) => CASO.tiendas[j].nombre)
  if (nombres.length < 3) return lista(nombres)
  const seguidas = tiendas[tiendas.length - 1] - tiendas[0] === tiendas.length - 1
  return `${seguidas ? 'de' : 'entre'} ${nombres[0]} ${seguidas ? 'a' : 'y'} ${nombres[nombres.length - 1]}`
}

const cuantas = (n: number) => (n === 1 ? 'una tienda' : `${numero(n)} tiendas`)

/** La tienda a la que hoy le falta más. */
const masVacia = (d: Derivado) => d.hoy.tiendas.reduce((a, b) => (b.disponibilidad < a.disponibilidad ? b : a)).tienda

// ---------------------------------------------------------------- el titular

/** La razón, en una frase, de que una ciudad gane o pierda. */
function razon(d: Derivado, id: string): string {
  const c = indice(id)
  const [antes, despues] = [d.opcionesHoy[0].resultado, d.red]
  if (!tiendasDe(despues, c).length) return 'Quedaría vacía: a todas las tiendas les sigue saliendo más barato recibir desde Santiago.'
  const p = Object.fromEntries(partes(antes, despues).map((x) => [x.id, x.monto])) as Record<string, number>
  if (d.centros.van > 0) {
    const kmPuerto = CASO.centros[c].kmPuerto[d.tabla.puerto[c]]
    return kmPuerto < 60
      ? `Tiene un puerto a ${numero(kmPuerto)}${NB}km, así que llevar la mercadería hasta allá casi no cuesta más.`
      : 'Lo que ahorra en camiones paga llevar la mercadería hasta allá, mantener otra bodega y la obra.'
  }
  const aSantiago = CASO.centros[0].km[CASO.tiendas.findIndex((t) => t.id === id)]
  if (aSantiago < 320) return `Queda a solo ${numero(aSantiago)}${NB}km de Santiago, así que ahorra pocos camiones, y otra bodega cuesta igual.`
  const parte = -(p.traer + p.mantener) / (p.camiones + p.venta)
  if (parte >= 1) return 'Lo que ahorra en camiones no paga ni llevar la mercadería hasta allá y mantener otra bodega.'
  if (parte > 0.85) return 'Casi todo lo que ahorra en camiones se va en llevar la mercadería hasta allá y en mantener otra bodega.'
  return 'Ahorra más de lo que gasta cada año, pero no lo suficiente para pagar la obra y el inventario.'
}

export interface Titular {
  titulo: string
  detalle: string
  /** Qué hacer, cuando todavía no se elige nada. */
  invita?: string
}

export function titular(d: Derivado): Titular {
  const actuales = elegidas(d)
  const ciudades = actuales.filter((id) => id !== STOCK)
  const donde = lista(ciudades.map(nombreDe))
  const valor = valorDe(d, d.mascara, d.stock)
  if (!actuales.length) {
    const peor = d.hoy.tiendas.reduce((a, b) => (b.diasEntrega > a.diasEntrega ? b : a))
    return {
      titulo: '¿Dónde conviene una segunda bodega?',
      detalle: `Casa Coigüe, una cadena inventada, abastece sus ${CASO.tiendas.length} tiendas desde una sola bodega en Santiago. A ${CASO.tiendas[peor.tienda].nombre}, el pedido demora ${dias(peor.diasEntrega)}.`,
      invita: 'Elige una ciudad: verás para qué serviría otra bodega ahí, qué ahorra, qué cuesta y si conviene.',
    }
  }
  if (!ciudades.length)
    return {
      titulo: valor > 0 ? `Sin abrir nada, ganaría ${millonesJustos(valor)}` : 'Repartir el stock según la distancia no conviene',
      detalle: valor > 0 ? 'Basta con repartir mejor el stock: más reserva en las tiendas lejanas, que hoy se quedan sin productos, y ninguna obra.' : `En diez años ${ganaria(valor)}: el inventario de más cuesta más que las ventas que recupera.`,
    }
  if (d.stock) {
    const [s, c] = [d.mejoraStock.van, d.centros.van]
    return {
      titulo: `${ciudades.length === 1 ? 'Con las dos cosas' : 'Con todo eso'} ${ganaria(valor)}`,
      detalle: `En diez años, repartir mejor el stock ${s > 0 ? 'suma' : 'resta'} ${millones(Math.abs(s))} y abrir en ${donde} ${c > 0 ? 'suma' : 'resta'} ${millones(Math.abs(c))}.`,
    }
  }
  if (ciudades.length === 1) return { titulo: `En ${donde} ${valor > 0 ? 'sí' : 'no'} conviene`, detalle: `${mayuscula(ganaria(valor))} en diez años. ${razon(d, ciudades[0])}` }
  const mejor = ciudades.reduce((a, b) => (valorSola(d, b) > valorSola(d, a) ? b : a))
  const sola = valorSola(d, mejor)
  return {
    titulo: ciudades.length < 4 ? `Con ${donde}, ${ganaria(valor)}` : `Con ${NUMEROS[ciudades.length]} bodegas más, ${ganaria(valor)}`,
    detalle: `${sola > valor && sola > 0 ? `Abrir solo ${nombreDe(mejor)} gana más: ${millonesJustos(sola)} en diez años.` : 'Es lo que quedaría en diez años.'} Cada bodega pide su propia obra, su arriendo y su inventario.`,
  }
}

// ---------------------------------------------------------------- las tres respuestas

export interface Contraste {
  /** Qué se compara, y cómo se escriben las dos cifras. */
  que: string
  hoy: number
  despues: number
  ver: (x: number) => string
  /** Las cifras son días de espera: van con los colores del mapa. */
  enDias: boolean
}

/** Para qué serviría lo elegido, y el antes y después que lo muestra. */
export function paraQue(d: Derivado): { texto: string; contraste: Contraste | null } {
  const ciudades = elegidas(d).filter((id) => id !== STOCK)
  if (!ciudades.length) {
    const j = masVacia(d)
    const falta = (x: number) => porciento(x, 0)
    const [hoy, despues] = [1 - d.hoy.tiendas[j].disponibilidad, 1 - d.red.tiendas[j].disponibilidad]
    return {
      texto: `Para que no falten productos lejos. Hoy todas las tiendas guardan ${dias(d.supuestos.seguridad_dias, 0)} de reserva, demore lo que demore su camión.`,
      contraste: { que: `Productos que faltan en ${CASO.tiendas[j].nombre}`, hoy, despues, ver: falta, enDias: false },
    }
  }
  const atendidas = ciudades.map((id) => tiendasDe(d.red, indice(id)))
  const todas = atendidas.flat().sort((a, b) => a - b)
  if (!todas.length) return { texto: `Para ninguna tienda: a todas les sigue saliendo más barato recibir desde Santiago.`, contraste: null }
  const texto =
    ciudades.length === 1
      ? `Para atender desde más cerca a ${cuantas(todas.length)}: ${rango(todas)}.`
      : ciudades.length < 4
        ? `${ciudades.map((id, i) => `${nombreDe(id)} atendería ${atendidas[i].length ? cuantas(atendidas[i].length) : 'ninguna tienda'}`).join('; ')}.`
        : `Las ${NUMEROS[ciudades.length]} bodegas nuevas atenderían ${numero(todas.length)} de las ${CASO.tiendas.length} tiendas.`
  return {
    texto,
    contraste: { que: 'Días que demora su pedido', hoy: espera(d.hoy, todas), despues: espera(d.red, todas), ver: (x) => dias(x), enDias: true },
  }
}

/** Si lo elegido alcanza a pagarse. */
export function sePaga(d: Derivado): string {
  const e = d.total
  const cuesta = e.inversion + e.puestaEnMarcha + Math.max(0, e.capitalTrabajo)
  if (!d.mascara) return e.van > 0 ? `Sí, en ${plazo(e.recuperacion ?? 0)}. No pide obras, solo ${millones(e.capitalTrabajo)} más de inventario.` : `No: pide ${millones(e.capitalTrabajo)} más de inventario y no los devuelve.`
  if (e.van > 0) return `Sí, en ${plazo(e.recuperacion ?? 0)}. Cuesta ${millones(cuesta)} entre obras, puesta en marcha e inventario.`
  const que = `Cuesta ${millones(cuesta)}`
  if (e.mejoraAnual <= 0) return `No. ${que}, y después deja ${millones(-e.mejoraAnual)} menos cada año.`
  if (e.recuperacion === null) return `No. ${que}, y con ${millones(e.mejoraAnual)} al año no los devuelve en diez años.`
  return `No. ${que} y tardaría ${plazo(e.recuperacion)} en devolverlos: rinde menos que el ${porciento(d.supuestos.tasa, 0)} al año que pide la empresa.`
}

/** Qué tendría que pasar con la venta de esas tiendas para que la respuesta fuera otra. Solo con una ciudad elegida. */
export function queCambiaria(d: Derivado): string | null {
  const ciudades = elegidas(d).filter((id) => id !== STOCK)
  if (ciudades.length !== 1) return null
  const c = indice(ciudades[0])
  const suyas = tiendasDe(d.red, c)
  if (!suyas.length) return null
  const veces = ventaQueDaVuelta(d.supuestos, d.stock, c, suyas)
  const gana = d.centros.van > 0
  const esas = suyas.length === 1 ? 'esa tienda vendiera' : 'esas tiendas vendieran'
  if (veces === null) return gana ? `Seguiría conviniendo aunque ${esas} la décima parte.` : `Ni con cinco veces la venta de ${suyas.length === 1 ? 'esa tienda' : 'esas tiendas'} convendría.`
  if (gana) return `Seguiría conviniendo aunque ${esas} hasta un ${numero((1 - veces) * 100)}${NB}% menos.`
  return veces < 2 ? `Convendría si ${esas} un ${numero((veces - 1) * 100)}${NB}% más.` : `Convendría si ${esas} ${numero(veces, 1)} veces lo de hoy.`
}
