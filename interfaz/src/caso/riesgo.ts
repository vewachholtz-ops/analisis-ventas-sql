// El riesgo del proyecto: qué supuestos mueven más el resultado, desde dónde deja de convenir y qué pasa si todos se
// mueven a la vez. Cada supuesto incierto se sortea en un triángulo entre su mínimo, su valor y su máximo.
import { CASO, GRUPOS, type Supuesto, type Supuestos } from './datos'
import { centrosDe, evaluar, preparar, type Tabla, valorizar } from './modelo'
import { azar } from './simulacion'

/** Lo que no se sortea: la tasa es una decisión, y la UF, el impuesto y el horizonte se dan por sabidos. */
const FIJOS = new Set(['tasa', 'uf', 'impuesto', 'horizonte', 'inflacion', 'meta_disponible', 'seguridad_dias'])
export const INCIERTOS: Supuesto[] = GRUPOS.flatMap((g) => g.supuestos).filter((s) => s.max > s.min && !FIJOS.has(s.id))

/** El VAN de los centros de esa red, contra seguir solo con Santiago y la misma política de stock. */
export function vanDe(s: Supuestos, mascara: number, stock: boolean): number {
  const tabla = preparar(CASO, s, stock)
  const hoy = evaluar(tabla, [0])
  return valorizar(tabla, hoy, evaluar(tabla, centrosDe(mascara, CASO.centros.length - 1), hoy.m2[0])).van
}

// ---------------------------------------------------------------- qué supuesto pesa más

export interface Palanca {
  id: string
  nombre: string
  unidad: string
  min: number
  max: number
  vanMin: number
  vanMax: number
}

/** El VAN con cada supuesto en su mínimo y en su máximo, y los demás quietos; del que más lo mueve al que menos. */
export function tornado(s: Supuestos, mascara: number, stock: boolean): Palanca[] {
  const tasa = GRUPOS.flatMap((g) => g.supuestos).find((x) => x.id === 'tasa')!
  return [...INCIERTOS, tasa]
    .map((x) => ({
      id: x.id,
      nombre: x.nombre,
      unidad: x.unidad,
      min: x.min,
      max: x.max,
      vanMin: vanDe({ ...s, [x.id]: x.min }, mascara, stock),
      vanMax: vanDe({ ...s, [x.id]: x.max }, mascara, stock),
    }))
    .sort((a, b) => Math.abs(b.vanMax - b.vanMin) - Math.abs(a.vanMax - a.vanMin))
}

/** El valor de un supuesto que deja el VAN en cero, buscando hasta el doble del rango razonable; null si no hay. */
export function umbral(s: Supuestos, id: string, mascara: number, stock: boolean): number | null {
  const x = GRUPOS.flatMap((g) => g.supuestos).find((q) => q.id === id)!
  const ancho = x.max - x.min
  // una parte de algo no pasa de 100 % ni baja de cero, y casi nada más puede ser negativo
  const parte = x.unidad.startsWith('%') && x.min >= 0
  const extremos = [x.min >= 0 ? Math.max(parte ? 0 : x.min * 0.1, x.min - 2 * ancho) : x.min - 2 * ancho, parte ? Math.min(1, x.max + 2 * ancho) : x.max + 2 * ancho]
  return cruce((v) => vanDe({ ...s, [id]: v }, mascara, stock), s[id], extremos)
}

/** Dónde cambia de signo una función, partiendo de un punto y mirando hacia cada extremo; null si no cambia. */
export function cruce(f: (v: number) => number, desde: number, extremos: number[], pasos = 40): number | null {
  const aqui = f(desde) > 0
  for (const extremo of extremos) {
    if (f(extremo) > 0 === aqui) continue
    let [a, b] = [desde, extremo]
    for (let i = 0; i < pasos; i++) {
      const m = (a + b) / 2
      if (f(m) > 0 === aqui) a = m
      else b = m
    }
    return (a + b) / 2
  }
  return null
}

/** Cuánto más tendrían que vender las tiendas de una zona para que sumar ese centro a la red creara valor: 0.4 es un 40 %
 * más; null si ni con el triple alcanza. */
export function ventaParaSumar(s: Supuestos, mascara: number, centro: number, zonas: string[]): number | null {
  const suma = (extra: number) => {
    const caso = { ...CASO, tiendas: CASO.tiendas.map((t) => (zonas.includes(t.zona) ? { ...t, demanda: t.demanda * (1 + extra), volumen: t.volumen * (1 + extra) } : t)) }
    const van = vanDeTodas(preparar(caso, s, true))
    return van[mascara | (1 << (centro - 1))] - van[mascara]
  }
  return cruce(suma, 0, [2])
}

// ---------------------------------------------------------------- todos a la vez

function triangular(u: number, min: number, moda: number, max: number): number {
  const m = Math.max(min, Math.min(max, moda))
  const f = (m - min) / (max - min)
  return u < f ? min + Math.sqrt(u * (max - min) * (m - min)) : max - Math.sqrt((1 - u) * (max - min) * (max - m))
}

/** El futuro número i: siempre el mismo para la misma semilla. */
export function futuro(s: Supuestos, i: number, semilla = 1): Supuestos {
  const f = { ...s }
  INCIERTOS.forEach((x, k) => (f[x.id] = triangular(azar(semilla, 9, i, k, 0), x.min, s[x.id], x.max)))
  return f
}

/** El VAN de las 512 redes, sin guardar nada más: lo mismo que `todasLasRedes`, pero diez veces más rápido. */
export function vanDeTodas(tabla: Tabla): Float64Array {
  const { caso, s, pares, seguridad } = tabla
  const [nc, nt, nf] = [caso.centros.length, caso.tiendas.length, caso.familias.length]
  // para cada tienda, los centros del más barato al más caro; a igual costo, el primero
  const orden = caso.tiendas.map((_, j) => caso.centros.map((_, i) => i).sort((a, b) => pares[a][j].costo - pares[b][j].costo || a - b))
  const demanda = caso.tiendas.flatMap((t) => t.mezcla.map((m) => m * t.demanda))
  const total = new Float64Array(nf)
  demanda.forEach((d, x) => (total[x % nf] += d))
  const fijos = caso.familias.map((f) => f.importado * s.ciclo_importado + (1 - f.importado) * s.ciclo_nacional)
  const n = Math.round(s.horizonte)
  // cuánto vale hoy un peso de mejora al año, de inversión y de capital de trabajo
  let anual = 0
  let conRampa = 0
  let escudo = 0
  for (let i = 1; i <= n; i++) {
    const d = (1 + s.tasa) ** -i
    const x = (((1 + s.crecimiento) * (1 + s.inflacion)) ** i) * (1 - s.impuesto) * d
    anual += x
    conRampa += i === 1 ? x * s.rampa : x
    escudo += (s.impuesto / n) * d
  }
  const capital = 1 - (1 + s.tasa) ** -n
  const salida = new Float64Array(1 << (nc - 1))
  const d = new Float64Array(nc * nf)
  let [hoyResultado, hoyInventario, hoyM2] = [0, 0, 0]
  for (let mascara = 0; mascara < salida.length; mascara++) {
    d.fill(0)
    let resultado = 0
    let inventario = 0
    for (let j = 0; j < nt; j++) {
      let c = 0
      for (const i of orden[j])
        if (!i || (mascara >> (i - 1)) & 1) {
          c = i
          break
        }
      const p = pares[c][j]
      resultado += p.margen - p.costo
      inventario += p.inventario
      for (let k = 0; k < nf; k++) d[c * nf + k] += demanda[j * nf + k]
    }
    let inversion = 0
    let nuevos = 0
    for (let c = 0; c < nc; c++) {
      if (c && !((mascara >> (c - 1)) & 1)) continue
      let guardado = 0
      let flujo = 0
      for (let k = 0; k < nf; k++) {
        const x = d[c * nf + k]
        if (x <= 0) continue
        const f = caso.familias[k]
        const dias = seguridad[k] / Math.sqrt(x / total[k]) + fijos[k]
        inventario += ((x * (1 - f.margen)) / 365) * dias
        guardado += ((x * f.m3) / 365) * dias
        flujo += x * f.m3
      }
      const m2 = s.m2_base + guardado / s.m3_por_m2 + (flujo / 365) * s.m2_por_flujo
      if (!mascara) hoyM2 = m2
      const paga = c ? m2 : m2 + (1 - s.recuperable) * Math.max(0, hoyM2 - m2)
      resultado -= (flujo * s.manejo_m3) / 1e6 + (paga * (caso.centros[c].arriendo + s.gasto_comun) * s.uf * 12) / 1e6 + s.fijo_cd * (c ? 1 : s.fijo_cd_base)
      if (c) {
        nuevos++
        inversion += (s.capex_fijo + s.capex_m2 * m2) * (s.uf / 1e6) * (1 + s.contingencia)
      }
    }
    resultado -= s.mantener * inventario
    if (!mascara) [hoyResultado, hoyInventario] = [resultado, inventario]
    salida[mascara] = (resultado - hoyResultado) * (nuevos ? conRampa : anual) - inversion * (1 - escudo) - s.puesta_en_marcha * nuevos * (1 - s.impuesto) - (inventario - hoyInventario) * capital
  }
  return salida
}

export interface Riesgo {
  /** El VAN de la red elegida en cada futuro, de menor a mayor. */
  van: number[]
  /** Qué parte de los futuros gana cada red, de la que más gana a la que menos. */
  ganadoras: { mascara: number; parte: number }[]
  /** VAN de cada centro solo, en cada futuro: para ver si el segundo mejor está cerca. */
  nunca: number
}

export function montecarlo(s: Supuestos, mascara: number, stock: boolean, cuantos: number): Riesgo {
  const van: number[] = []
  const veces = new Map<number, number>()
  for (let i = 0; i < cuantos; i++) {
    const todas = vanDeTodas(preparar(CASO, futuro(s, i), stock))
    van.push(todas[mascara])
    let mejor = 0
    for (let m = 1; m < todas.length; m++) if (todas[m] > todas[mejor]) mejor = m
    veces.set(mejor, (veces.get(mejor) ?? 0) + 1)
  }
  van.sort((a, b) => a - b)
  const ganadoras = [...veces].map(([m, n]) => ({ mascara: m, parte: n / cuantos })).sort((a, b) => b.parte - a.parte)
  return { van, ganadoras, nunca: (veces.get(0) ?? 0) / cuantos }
}

export const cuantil = (orden: number[], q: number) => {
  const x = q * (orden.length - 1)
  const i = Math.floor(x)
  return orden[i] + (orden[Math.min(orden.length - 1, i + 1)] - orden[i]) * (x - i)
}
