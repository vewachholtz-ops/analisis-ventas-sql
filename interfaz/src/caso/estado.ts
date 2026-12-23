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
  const base = evaluar(tabla, [0])
  const soloStock = valorizar(tabla, hoy, base)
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

export const alternarCentro = (id: string) => cambiar({ mascara: estado.mascara ^ (1 << CANDIDATOS.indexOf(id)) })
export const ponerSupuesto = (id: string, valor: number) => cambiar({ supuestos: { ...estado.supuestos, [id]: valor } })

// si alguien pega otra dirección o usa «atrás», manda lo que diga la dirección
addEventListener('hashchange', () => {
  if (!location.hash.includes('?')) return
  const nuevo = leer()
  if (consultaDe(nuevo) === consultaDe(estado)) return
  estado = derivar(nuevo)
  oyentes.forEach((o) => o())
})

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
