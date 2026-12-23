// El modelo de la red: cuánto cuesta abastecer las tiendas desde un conjunto de centros, qué tan bien quedan atendidas y
// cuánto vale el cambio. Es el mismo de src/mostrador/modelo.py y las pruebas exigen que den lo mismo.
//
// Acá se separa en dos pasos: `preparar` calcula una vez cada par centro-tienda y `evaluar` arma con eso cualquier red.
// Así se prueban las 512 redes cada vez que alguien mueve un supuesto.
import type { Caso, Supuestos } from './datos'

const DIAS = 365
const SEMANAS = 52

// ---------------------------------------------------------------- la distribución normal

/** Probabilidad acumulada de la normal, con 15 decimales (Hart, 1968; versión de G. West). */
export function acumulada(z: number): number {
  const x = Math.abs(z)
  let c = 0
  if (x <= 37) {
    const e = Math.exp((-x * x) / 2)
    if (x < 7.07106781186547) {
      let n = 3.52624965998911e-2 * x + 0.700383064443688
      n = n * x + 6.37396220353165
      n = n * x + 33.912866078383
      n = n * x + 112.079291497871
      n = n * x + 221.213596169931
      n = n * x + 220.206867912376
      let d = 8.83883476483184e-2 * x + 1.75566716318264
      d = d * x + 16.064177579207
      d = d * x + 86.7807322029461
      d = d * x + 296.564248779674
      d = d * x + 637.333633378831
      d = d * x + 793.826512519948
      d = d * x + 440.413735824752
      c = (e * n) / d
    } else c = e / (x + 1 / (x + 2 / (x + 3 / (x + 4 / (x + 0.65))))) / 2.506628274631
  }
  return z > 0 ? 1 - c : c
}

/** La función de pérdida de la normal: cuántas desviaciones faltan en promedio si se cubren z desviaciones. */
export function perdidaNormal(z: number): number {
  return Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI) - z * acumulada(-z)
}

/** El z que deja esa pérdida (bisección: la función siempre baja). */
export function zPara(perdida: number): number {
  let abajo = -4
  let arriba = 6
  for (let i = 0; i < 60; i++) {
    const medio = (abajo + arriba) / 2
    if (perdidaNormal(medio) > perdida) abajo = medio
    else arriba = medio
  }
  return (abajo + arriba) / 2
}

// ---------------------------------------------------------------- cada centro con cada tienda

/** Cómo quedaría una tienda si la abastece ese centro. Plata en MM$ al año, tiempo en días. */
export interface Atencion {
  tienda: number
  centro: number
  km: number
  viajesSemana: number
  diasEntrega: number
  diasPedido: number
  diasSeguridad: number
  disponibilidad: number
  venta: number
  ventaPerdida: number
  margen: number
  transporte: number
  entrada: number
  inventario: number
  /** km recorridos en el año, ida y vuelta. */
  kmAnual: number
  /** Costo de llevarle la mercadería, con lo que cuesta dejarla en el centro: por esto se elige quién la abastece. */
  costo: number
}

export interface Tabla {
  caso: Caso
  s: Supuestos
  /** [centro][tienda] */
  pares: Atencion[][]
  /** El puerto por el que le conviene importar a cada centro, y cuánto cuesta dejarle un m³ importado y uno nacional. */
  puerto: number[]
  entrada: [number, number][]
  /** Días de seguridad de cada familia si todo su stock está en un solo centro. */
  seguridad: number[]
}

/** Lo que cobra un camión por kilómetro, en $. */
export function tarifaKm(s: Supuestos): number {
  return (s.diesel / s.rendimiento + s.camion_km) * (1 + s.margen_transportista)
}

/** Con `porDistancia`, cada tienda guarda el stock que necesita para llegar a la meta; si no, los mismos días todas. */
export function preparar(caso: Caso, s: Supuestos, porDistancia: boolean): Tabla {
  const tKm = tarifaKm(s)
  const util = s.camion_m3 * s.ocupacion
  const puerto: number[] = []
  const entrada: [number, number][] = []
  for (const c of caso.centros) {
    let mejor = Infinity
    let cual = 0
    caso.puertos.forEach((p, i) => {
      const costo = (p.recargo * s.dolar + s.contenedor_fijo + tKm * 2 * c.kmPuerto[i]) / s.contenedor_m3
      if (costo < mejor) [mejor, cual] = [costo, i]
    })
    puerto.push(cual)
    entrada.push([mejor, (s.carga + tKm * (1 + s.retorno) * c.kmNacional) / (s.camion_m3 * s.ocupacion)])
  }
  const pares = caso.centros.map((c, i) =>
    caso.tiendas.map((t, j): Atencion => {
      const viajes = Math.max(s.viajes_min, t.volumen / SEMANAS / util)
      const km = c.km[j]
      const transporte = (SEMANAS * viajes * (s.carga + tKm * (1 + s.retorno) * km + t.barcaza)) / 1e6
      const entra = (t.volumen * (t.importado * entrada[i][0] + (1 - t.importado) * entrada[i][1])) / 1e6
      const viaje = km / s.km_dia + t.barcazaDias
      const entrega = s.preparacion + viaje
      const pedido = 7 / Math.max(1, Math.min(3, Math.floor(viajes / 2 + 0.5)))
      const desviacion = Math.sqrt(s.cv_diario ** 2 * (entrega + pedido) + (s.cv_viaje * viaje) ** 2)
      const z = porDistancia ? zPara(((1 / s.meta_disponible - 1) * pedido) / desviacion) : s.seguridad_dias / desviacion
      // lo que falta entre un pedido y el siguiente; como la venta perdida no se acumula, se suma también abajo
      const faltante = desviacion * perdidaNormal(z)
      const disponible = (s.disponible_cd * pedido) / (pedido + faltante)
      // venta online: cada día menos de espera la sube un poco
      const hoy = caso.centros[0].km[j] / s.km_dia + t.barcazaDias
      const online = s.online * s.online_dia * (hoy - viaje)
      const perdida = t.demanda * (1 - disponible) * s.venta_perdida
      const venta = (t.demanda - perdida) * (1 + online)
      return {
        tienda: j,
        centro: i,
        km,
        viajesSemana: viajes,
        diasEntrega: entrega,
        diasPedido: pedido,
        diasSeguridad: z * desviacion,
        disponibilidad: disponible,
        venta,
        ventaPerdida: perdida,
        margen: venta * (t.margen - s.tienda_variable),
        transporte,
        entrada: entra,
        inventario: ((t.demanda * (1 - t.margen)) / DIAS) * (z * desviacion + pedido / 2 + viaje),
        kmAnual: SEMANAS * viajes * km * 2,
        costo: transporte + entra,
      }
    }),
  )
  const seguridad = caso.familias.map((f) => {
    const plazo = f.importado * s.plazo_importado + (1 - f.importado) * s.plazo_nacional
    return s.z_cd * s.cv_nacional * Math.sqrt(plazo / 7) * 7
  })
  return { caso, s, pares, puerto, entrada, seguridad }
}

// ---------------------------------------------------------------- una red

/** La red completa en un año, en MM$. */
export interface Resultado {
  /** Índices de los centros abiertos; el 0 es Santiago. */
  centros: number[]
  ventas: number
  contribucion: number
  transporte: number
  entrada: number
  arriendo: number
  fijo: number
  manejo: number
  mantener: number
  inventario: number
  ventaPerdida: number
  km: number
  logistica: number
  /** Lo que queda después de la logística: las redes se comparan por esta cifra. */
  resultado: number
  /** m² y m³ al año de cada centro abierto, en el orden de `centros`. */
  m2: number[]
  volumen: number[]
  /** Quién abastece a cada tienda y cómo queda. */
  tiendas: Atencion[]
}

/** Un año de la red con esos centros abiertos. `m2Hoy` es el tamaño actual de Santiago: el espacio que sobra no se
 * devuelve entero. */
export function evaluar(tabla: Tabla, centros: number[], m2Hoy?: number): Resultado {
  const { caso, s, pares } = tabla
  const nf = caso.familias.length
  const r: Resultado = {
    centros,
    ventas: 0,
    contribucion: 0,
    transporte: 0,
    entrada: 0,
    arriendo: 0,
    fijo: 0,
    manejo: 0,
    mantener: 0,
    inventario: 0,
    ventaPerdida: 0,
    km: 0,
    logistica: 0,
    resultado: 0,
    m2: [],
    volumen: [],
    tiendas: [],
  }
  const demanda = centros.map(() => new Float64Array(nf))
  const total = new Float64Array(nf)
  for (let j = 0; j < caso.tiendas.length; j++) {
    let mejor = pares[centros[0]][j]
    let cual = 0
    for (let i = 1; i < centros.length; i++) {
      const otro = pares[centros[i]][j]
      if (otro.costo < mejor.costo - 1e-9) [mejor, cual] = [otro, i]
    }
    r.ventas += mejor.venta
    r.contribucion += mejor.margen
    r.transporte += mejor.transporte
    r.entrada += mejor.entrada
    r.ventaPerdida += mejor.ventaPerdida
    r.inventario += mejor.inventario
    r.km += mejor.kmAnual
    const t = caso.tiendas[j]
    for (let k = 0; k < nf; k++) {
      const d = t.demanda * t.mezcla[k]
      demanda[cual][k] += d
      total[k] += d
    }
    r.tiendas.push(mejor)
  }
  centros.forEach((c, i) => {
    let guardado = 0
    let flujo = 0
    for (let k = 0; k < nf; k++) {
      const d = demanda[i][k]
      if (d <= 0) continue
      const f = caso.familias[k]
      // al repartir una familia entre centros, cada uno necesita proporcionalmente más seguridad (raíz cuadrada)
      const dias = tabla.seguridad[k] / Math.sqrt(d / total[k]) + f.importado * s.ciclo_importado + (1 - f.importado) * s.ciclo_nacional
      r.inventario += ((d * (1 - f.margen)) / DIAS) * dias
      guardado += ((d * f.m3) / DIAS) * dias
      flujo += d * f.m3
    }
    const m2 = s.m2_base + guardado / s.m3_por_m2 + (flujo / DIAS) * s.m2_por_flujo
    r.volumen.push(flujo)
    r.m2.push(m2)
    r.manejo += (flujo * s.manejo_m3) / 1e6
    const paga = c === 0 && m2Hoy !== undefined ? m2 + (1 - s.recuperable) * Math.max(0, m2Hoy - m2) : m2
    r.arriendo += (paga * (caso.centros[c].arriendo + s.gasto_comun) * s.uf * 12) / 1e6
    r.fijo += s.fijo_cd * (c === 0 ? s.fijo_cd_base : 1)
  })
  r.mantener = s.mantener * r.inventario
  r.logistica = r.transporte + r.entrada + r.arriendo + r.fijo + r.manejo + r.mantener
  r.resultado = r.contribucion - r.logistica
  return r
}

/** El promedio de las tiendas, según lo que vende cada una. */
export function promedio(r: Resultado, que: 'diasEntrega' | 'disponibilidad' | 'diasSeguridad' | 'km'): number {
  let suma = 0
  for (const t of r.tiendas) suma += t[que] * t.venta
  return suma / r.ventas
}

// ---------------------------------------------------------------- la plata

/** El proyecto: la red nueva contra la de hoy. MM$ corrientes. */
export interface Evaluacion {
  inversion: number
  puestaEnMarcha: number
  capitalTrabajo: number
  mejoraAnual: number
  flujo: number[]
  van: number
  tir: number | null
  recuperacion: number | null
}

export function van(flujo: number[], tasa: number): number {
  let v = 0
  for (let i = flujo.length - 1; i >= 0; i--) v = v / (1 + tasa) + flujo[i]
  return v
}

/** La tasa que deja el VAN en cero; null si no hay (nunca se paga, o no hay inversión). */
export function tir(flujo: number[]): number | null {
  if (flujo[0] >= 0 || flujo.reduce((a, b) => a + b, 0) <= 0) return null
  let abajo = 0
  let arriba = 10
  for (let i = 0; i < 80; i++) {
    const medio = (abajo + arriba) / 2
    if (van(flujo, medio) > 0) abajo = medio
    else arriba = medio
  }
  return (abajo + arriba) / 2
}

/** En cuántos años se recupera la inversión (sin descontar). */
export function recuperacion(flujo: number[]): number | null {
  let acumulado = 0
  for (let i = 0; i < flujo.length; i++) {
    if (i && acumulado < 0 && acumulado + flujo[i] >= 0) return i - 1 - acumulado / flujo[i]
    acumulado += flujo[i]
  }
  return null
}

/** Flujo de caja del cambio, en pesos corrientes, al horizonte del caso. */
export function valorizar(tabla: Tabla, hoy: Resultado, nueva: Resultado): Evaluacion {
  const { s } = tabla
  let inversion = 0
  nueva.centros.forEach((c, i) => {
    if (c) inversion += (s.capex_fijo + s.capex_m2 * nueva.m2[i]) * (s.uf / 1e6) * (1 + s.contingencia)
  })
  const nuevos = nueva.centros.length - 1
  const puesta = s.puesta_en_marcha * nuevos
  const capital = nueva.inventario - hoy.inventario
  const mejora = nueva.resultado - hoy.resultado
  const n = Math.round(s.horizonte)
  const flujo = [-inversion - puesta * (1 - s.impuesto) - capital]
  for (let i = 1; i <= n; i++) {
    const operacion = mejora * ((1 + s.crecimiento) * (1 + s.inflacion)) ** i * (i === 1 && nuevos ? s.rampa : 1)
    const depreciacion = inversion / n
    flujo.push((operacion - depreciacion) * (1 - s.impuesto) + depreciacion + (i === n ? capital : 0))
  }
  return {
    inversion,
    puestaEnMarcha: puesta,
    capitalTrabajo: capital,
    mejoraAnual: mejora,
    flujo,
    van: van(flujo, s.tasa),
    tir: tir(flujo),
    recuperacion: recuperacion(flujo),
  }
}

/** Dos cambios hechos a la vez: sus flujos se suman. */
export function juntos(a: Evaluacion, b: Evaluacion, tasa: number): Evaluacion {
  const flujo = a.flujo.map((x, i) => x + b.flujo[i])
  return {
    inversion: a.inversion + b.inversion,
    puestaEnMarcha: a.puestaEnMarcha + b.puestaEnMarcha,
    capitalTrabajo: a.capitalTrabajo + b.capitalTrabajo,
    mejoraAnual: a.mejoraAnual + b.mejoraAnual,
    flujo,
    van: van(flujo, tasa),
    tir: tir(flujo),
    recuperacion: recuperacion(flujo),
  }
}

// ---------------------------------------------------------------- todas las redes

export interface Opcion {
  /** Qué candidatos están abiertos, como bits: el 1 es el primero de la lista. */
  mascara: number
  centros: number[]
  resultado: Resultado
  evaluacion: Evaluacion
}

export function centrosDe(mascara: number, candidatos: number): number[] {
  const c = [0]
  for (let i = 0; i < candidatos; i++) if ((mascara >> i) & 1) c.push(i + 1)
  return c
}

/** Las 512 redes con Santiago siempre abierto, en el orden de su máscara, contra la red de un solo centro. */
export function todasLasRedes(tabla: Tabla): Opcion[] {
  const n = tabla.caso.centros.length - 1
  const hoy = evaluar(tabla, [0])
  const opciones: Opcion[] = []
  for (let m = 0; m < 1 << n; m++) {
    const centros = centrosDe(m, n)
    const resultado = evaluar(tabla, centros, hoy.m2[0])
    opciones.push({ mascara: m, centros, resultado, evaluacion: valorizar(tabla, hoy, resultado) })
  }
  return opciones
}
