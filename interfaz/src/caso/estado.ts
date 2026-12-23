// El estado del caso, compartido por todas las vistas: qué centros están abiertos, si el stock de seguridad depende de la
// distancia y los supuestos. De ahí sale todo lo demás. Queda en la dirección de la página, para poder compartirlo.
import { useSyncExternalStore } from 'react'
import { CANDIDATOS, CASO, SUPUESTOS, type Supuestos } from './datos'
import { type Evaluacion, evaluar, juntos, type Opcion, preparar, type Resultado, type Tabla, todasLasRedes, valorizar } from './modelo'

export interface Estado {
  /** Los candidatos abiertos, como bits, en el orden de CANDIDATOS. */
  mascara: number
  /** El stock de seguridad de cada tienda según su distancia, en vez de los mismos días para todas. */
  stock: boolean
  supuestos: Supuestos
}

export interface Derivado extends Estado {
  /** La empresa de hoy: un centro y el mismo stock en todas las tiendas. */
  tablaHoy: Tabla
  hoy: Resultado
  tabla: Tabla
  red: Resultado
  /** El cambio completo contra hoy, y qué parte pone cada decisión. */
  total: Evaluacion
  soloStock: Evaluacion
  centros: Evaluacion
  /** Las 512 redes con la política de stock elegida, en el orden de su máscara. */
  opciones: Opcion[]
  /** La que más vale de todas. */
  mejor: Opcion
  /** Los supuestos que ya no son los de partida. */
  cambiados: string[]
  /** Lo mismo con el stock según la distancia: es la comparación que usan las opciones, el negocio y la recomendación. */
  tablaStock: Tabla
  opcionesStock: Opcion[]
  mejorConStock: Opcion
  /** Las 512 redes con el stock de hoy, y lo que vale repartirlo según la distancia sin abrir nada. */
  opcionesHoy: Opcion[]
  mejoraStock: Evaluacion
}

function leer(): Estado {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
  const red = (q.get('red') ?? '').split(',').filter(Boolean)
  const supuestos = { ...SUPUESTOS }
  for (const par of (q.get('s') ?? '').split(',')) {
    const [id, v] = par.split(':')
    if (id in supuestos && Number.isFinite(Number(v)) && v) supuestos[id] = Number(v)
  }
  return {
    mascara: red.reduce((m, id) => m | (CANDIDATOS.includes(id) ? 1 << CANDIDATOS.indexOf(id) : 0), 0),
    stock: q.get('stock') === '1',
    supuestos,
  }
}

const oyentes = new Set<() => void>()
let guardado: { clave: string; parejo: Opcion[]; conStock: Opcion[] } | null = null

function derivar(e: Estado): Derivado {
  const s = e.supuestos
  const tablaHoy = preparar(CASO, s, false)
  const tablaStock = preparar(CASO, s, true)
  const hoy = evaluar(tablaHoy, [0])
  const tabla = e.stock ? tablaStock : tablaHoy
  // las 512 redes solo cambian si cambian los supuestos
  const clave = JSON.stringify(s)
  if (guardado?.clave !== clave) guardado = { clave, parejo: todasLasRedes(tablaHoy), conStock: todasLasRedes(tablaStock) }
  const opcionesStock = guardado.conStock
  const opciones = e.stock ? opcionesStock : guardado.parejo
  const elegida = opciones[e.mascara]
  const mejoraStock = valorizar(tablaStock, hoy, evaluar(tablaStock, [0]))
  const soloStock = e.stock ? mejoraStock : valorizar(tablaHoy, hoy, hoy)
  const mejorDe = (o: Opcion[]) => o.reduce((a, b) => (b.evaluacion.van > a.evaluacion.van + 1e-6 ? b : a))
  return {
    ...e,
    tablaHoy,
    hoy,
    tabla,
    red: elegida.resultado,
    total: juntos(soloStock, elegida.evaluacion, s.tasa),
    soloStock,
    centros: elegida.evaluacion,
    opciones,
    mejor: mejorDe(opciones),
    tablaStock,
    opcionesStock,
    mejorConStock: mejorDe(opcionesStock),
    opcionesHoy: guardado.parejo,
    mejoraStock,
    cambiados: Object.keys(s).filter((k) => s[k] !== SUPUESTOS[k]),
  }
}

let estado: Derivado = derivar(leer())

/** Lo que va en la dirección después de «#mapa»: vacío si todo está como al principio. */
export function consultaDe(e: Estado): string {
  const q: string[] = []
  const red = CANDIDATOS.filter((_, i) => (e.mascara >> i) & 1)
  if (red.length) q.push(`red=${red.join(',')}`)
  if (e.stock) q.push('stock=1')
  const s = Object.keys(e.supuestos).filter((k) => e.supuestos[k] !== SUPUESTOS[k])
  if (s.length) q.push(`s=${s.map((k) => `${k}:${+e.supuestos[k].toPrecision(6)}`).join(',')}`)
  return q.length ? `?${q.join('&')}` : ''
}

export function cambiar(parte: Partial<Estado>): void {
  estado = derivar({ mascara: estado.mascara, stock: estado.stock, supuestos: estado.supuestos, ...parte })
  const [pagina] = location.hash.split('?')
  if (/^(#(mapa|diagnostico|opciones|negocio|recomendacion))?$/.test(pagina)) history.replaceState(null, '', `${pagina || '#mapa'}${consultaDe(estado)}`)
  oyentes.forEach((o) => o())
}

/** Lo que se puede elegir en el mapa: una ciudad, por su id, o repartir mejor el stock. */
export const STOCK = 'stock'
const bit = (id: string) => 1 << CANDIDATOS.indexOf(id)

export const elegidas = (e: Estado): string[] => [...CANDIDATOS.filter((id) => e.mascara & bit(id)), ...(e.stock ? [STOCK] : [])]

/** Deja elegida solo esa cosa; si ya lo estaba, se vuelve a la empresa de hoy. */
export function elegir(id: string): void {
  const actuales = elegidas(estado)
  if (actuales.length === 1 && actuales[0] === id) return cambiar({ mascara: 0, stock: false })
  cambiar({ mascara: id === STOCK ? 0 : bit(id), stock: id === STOCK })
}

/** La suma a lo que ya está elegido, o la quita si ya estaba. */
export const sumar = (id: string) => cambiar(id === STOCK ? { stock: !estado.stock } : { mascara: estado.mascara ^ bit(id) })

/** Cuánto vale esa combinación contra la empresa de hoy: su VAN, en MM$. */
export const valorDe = (d: Derivado, mascara: number, stock: boolean): number =>
  stock ? d.mejoraStock.van + d.opcionesStock[mascara].evaluacion.van : d.opcionesHoy[mascara].evaluacion.van

/** Lo que esa cosa suma o resta a lo demás que está elegido. */
export function aporte(d: Derivado, id: string): number {
  if (id === STOCK) return valorDe(d, d.mascara, true) - valorDe(d, d.mascara, false)
  const sin = d.mascara & ~bit(id)
  return valorDe(d, sin | bit(id), d.stock) - valorDe(d, sin, d.stock)
}

/** Lo que valdría esa cosa sola. */
export const valorSola = (d: Derivado, id: string): number => (id === STOCK ? d.mejoraStock.van : valorDe(d, bit(id), false))
export const ponerSupuesto = (id: string, valor: number) => cambiar({ supuestos: { ...estado.supuestos, [id]: valor } })

// si alguien pega otra dirección o usa «atrás», manda lo que diga la dirección
addEventListener('hashchange', () => {
  if (!location.hash.includes('?')) return
  const nuevo = leer()
  if (consultaDe(nuevo) === consultaDe(estado)) return
  estado = derivar(nuevo)
  oyentes.forEach((o) => o())
})

/** El estado de este momento, fuera de React. */
export const leerCaso = (): Derivado => estado

export function useCaso(): Derivado {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o)
      return () => oyentes.delete(o)
    },
    () => estado,
  )
}

/** Lo que se evalúa en el caso de negocio: la red que se armó en el mapa o, si no se ha tocado nada, la mejor. */
export interface Proyecto {
  mascara: number
  stock: boolean
  /** Es la que gana entre las 512. */
  esMejor: boolean
  /** La armó la persona en el mapa. */
  esElegida: boolean
  tabla: Tabla
  base: Resultado
  opcion: Opcion
  soloStock: Evaluacion
  total: Evaluacion
}

export function proyectoDe(d: Derivado): Proyecto {
  const esElegida = d.mascara !== 0
  const mascara = d.mascara || d.mejorConStock.mascara
  const stock = d.stock || !esElegida
  const opcion = (stock ? d.opcionesStock : d.opciones)[mascara]
  const tabla = stock ? d.tablaStock : d.tablaHoy
  const base = evaluar(tabla, [0])
  const soloStock = valorizar(tabla, d.hoy, base)
  // una política sola no necesita rampa ni obra: es la misma empresa con otra regla de reposición
  return { mascara, stock, esElegida, esMejor: stock && mascara === d.mejorConStock.mascara, tabla, base, opcion, soloStock, total: juntos(soloStock, opcion.evaluacion, d.supuestos.tasa) }
}
