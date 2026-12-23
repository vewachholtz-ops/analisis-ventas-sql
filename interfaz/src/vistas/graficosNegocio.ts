// Los gráficos del caso de negocio: de dónde sale la mejora, el flujo de caja, qué supuesto pesa más y los mil futuros.
import * as Plot from '@observablehq/plot'
import type { Supuestos } from '../caso/datos'
import type { Anio } from '../caso/flujo'
import { type Evaluacion, recuperacion, type Resultado } from '../caso/modelo'
import { cuantil, type Palanca } from '../caso/riesgo'
import { anios, mm, mmDelta } from '../caso/textos'
import { enteros, pct } from '../lib/formato'
import { color } from '../lib/tema'
import { verSupuesto } from './Supuestos'

const base = (width: number, height: number) => ({ width, height, style: { fontSize: '14px', fontFamily: 'inherit', overflow: 'visible' } })

export interface Paso {
  nombre: string
  valor: number
}

/** De qué está hecha la mejora de un año: cada línea es la diferencia entre la red nueva y la de comparación. */
export function pasosDe(hoy: Resultado, nueva: Resultado): Paso[] {
  return [
    { nombre: 'Camiones a las tiendas', valor: hoy.transporte - nueva.transporte },
    { nombre: 'Venta que se recupera', valor: nueva.contribucion - hoy.contribucion },
    { nombre: 'Traer la mercadería al centro', valor: hoy.entrada - nueva.entrada },
    { nombre: 'Arriendo', valor: hoy.arriendo - nueva.arriendo },
    { nombre: 'Equipo y sistemas', valor: hoy.fijo - nueva.fijo },
    { nombre: 'Seguros y merma del stock', valor: hoy.mantener - nueva.mantener },
  ].filter((p) => Math.abs(p.valor) >= 0.5)
}

export function cascada(pasos: Paso[]) {
  return (ancho: number) => {
    let nivel = 0
    const filas = pasos.map((p) => {
      const desde = nivel
      nivel += p.valor
      return { ...p, desde, hasta: nivel, total: false }
    })
    filas.push({ nombre: 'Mejora al año', valor: nivel, desde: 0, hasta: nivel, total: true })
    const angosto = ancho < 640
    const extremos = filas.flatMap((f) => [f.desde, f.hasta])
    const [min, max] = [Math.min(0, ...extremos), Math.max(0, ...extremos)]
    const aire = (max - min) * 0.12
    if (angosto)
      // en el teléfono, acostada
      return Plot.plot({
        ...base(ancho, filas.length * 44 + 10),
        marginLeft: 126,
        marginRight: 6,
        marginTop: 4,
        marginBottom: 4,
        x: { axis: null, domain: [min - aire, max + aire * 2.2] },
        y: { axis: null, domain: filas.map((f) => f.nombre), padding: 0.3 },
        marks: [
          Plot.axisY({ tickSize: 0, label: null, lineWidth: 8.5 }),
          Plot.barX(filas, { y: 'nombre', x1: 'desde', x2: 'hasta', fill: (f) => (f.total ? color('vial') : f.valor > 0 ? color('dato') : color('contexto')) }),
          Plot.ruleX([0], { stroke: color('eje') }),
          Plot.text(filas, { y: 'nombre', x: (f) => Math.max(f.desde, f.hasta), text: (f) => (f.total ? mm(f.valor) : mmDelta(f.valor)), dx: 6, textAnchor: 'start', fill: color('tinta'), fontWeight: 600 }),
        ],
      })
    return Plot.plot({
      ...base(ancho, 330),
      marginLeft: 4,
      marginRight: 4,
      marginTop: 26,
      marginBottom: 48,
      x: { axis: null, domain: filas.map((f) => f.nombre), padding: 0.26 },
      y: { axis: null, domain: [min - aire * 0.4, max + aire * 0.4] },
      marks: [
        Plot.link(
          filas.slice(0, -1).map((p, i) => ({ a: p.nombre, b: filas[i + 1].nombre, y: p.hasta })),
          { x1: 'a', x2: 'b', y1: 'y', y2: 'y', stroke: color('eje'), strokeDasharray: '2 3' },
        ),
        Plot.barY(filas, { x: 'nombre', y1: 'desde', y2: 'hasta', fill: (f) => (f.total ? color('vial') : f.valor > 0 ? color('dato') : color('contexto')) }),
        Plot.ruleY([0], { stroke: color('eje') }),
        Plot.axisX({ tickSize: 0, label: null, lineWidth: 8.5, anchor: 'bottom' }),
        Plot.text(filas, { x: 'nombre', y: (f) => Math.max(f.desde, f.hasta), text: (f) => (f.total ? mm(f.valor) : mmDelta(f.valor)), dy: -11, fill: color('tinta'), fontWeight: 600, fontSize: 15 }),
      ],
    })
  }
}

/** Las barras son el flujo de cada año; la línea, lo que se lleva acumulado. */
export function caja(filas: Anio[], e: Evaluacion) {
  return (ancho: number) => {
    const pago = recuperacion(e.flujo)
    const valores = filas.flatMap((f) => [f.flujo, f.acumulado])
    const [min, max] = [Math.min(...valores), Math.max(...valores)]
    const angosto = ancho < 560
    return Plot.plot({
      ...base(ancho, 340),
      marginLeft: 56,
      marginRight: 12,
      marginTop: 26,
      marginBottom: 40,
      x: { type: 'linear', label: 'año', labelAnchor: 'center', labelArrow: 'none', domain: [-0.6, filas.length - 0.4], ticks: filas.map((f) => f.anio), tickFormat: (x: number) => String(x), tickSize: 0, labelOffset: 36 },
      y: { label: null, domain: [min * 1.12, max * 1.12], ticks: 6, tickFormat: (y: number) => mm(y), tickSize: 0 },
      marks: [
        Plot.gridY({ stroke: color('grilla'), strokeOpacity: 1, ticks: 6 }),
        Plot.rectY(filas, { x1: (f) => f.anio - 0.33, x2: (f) => f.anio + 0.33, y1: 0, y2: 'flujo', fill: (f) => (f.flujo < 0 ? color('contexto') : color('dato')) }),
        Plot.ruleY([0], { stroke: color('eje') }),
        Plot.line(filas, { x: 'anio', y: 'acumulado', stroke: color('vial'), strokeWidth: 3 }),
        Plot.dot(filas, { x: 'anio', y: 'acumulado', r: 4, fill: color('vial'), stroke: color('superficie'), strokeWidth: 1.5 }),
        ...(pago === null
          ? []
          : [
              Plot.ruleX([pago], { x: (d: number) => d, y1: min * 0.42, y2: 0, stroke: color('tinta'), strokeWidth: 1.5 }),
              Plot.dot([pago], { x: (d: number) => d, y: 0, r: 7, fill: color('superficie'), stroke: color('tinta'), strokeWidth: 2 }),
              Plot.text([pago], { x: (d: number) => d, y: min * 0.42, text: () => `Recuperada a los ${anios(pago)}`, dx: angosto ? -30 : 8, dy: angosto ? 14 : 2, textAnchor: 'start', fill: color('tinta'), fontWeight: 700 }),
            ]),
        Plot.tip(filas, Plot.pointerX({ x: 'anio', y: 'acumulado', title: (f: Anio) => `Año ${f.anio}\nFlujo: ${mm(f.flujo)}\nAcumulado: ${mm(f.acumulado)}\nAcumulado descontado: ${mm(f.acumuladoDescontado)}`, fontSize: 13.5 })),
      ],
    })
  }
}

/** El VAN con cada supuesto en sus dos extremos. */
export function palancas(filas: Palanca[], van: number) {
  return (ancho: number) => {
    const puntas = filas.flatMap((p) => [
      { ...p, v: p.vanMin, extremo: p.min },
      { ...p, v: p.vanMax, extremo: p.max },
    ])
    const [min, max] = [Math.min(0, ...puntas.map((p) => p.v)), Math.max(...puntas.map((p) => p.v))]
    const aire = (max - min) * 0.2
    const angosto = ancho < 560
    return Plot.plot({
      ...base(ancho, filas.length * (angosto ? 50 : 40) + 44),
      marginLeft: angosto ? 124 : 236,
      marginRight: 4,
      marginTop: 28,
      marginBottom: 14,
      x: { axis: null, domain: [min - aire * 0.6, max + aire] },
      y: { axis: null, domain: filas.map((p) => p.nombre), padding: 0.34 },
      marks: [
        Plot.axisY({ tickSize: 0, label: null, lineWidth: angosto ? 8.5 : 17 }),
        Plot.ruleX([0], { stroke: color('baya'), strokeDasharray: '4 3' }),
        Plot.text([0], { x: 0, frameAnchor: 'top', dy: -20, text: () => 'VAN cero', fill: color('baya'), fontWeight: 600 }),
        Plot.barX(filas, { y: 'nombre', x1: 'vanMin', x2: 'vanMax', fill: color('dato') }),
        Plot.ruleX([van], { stroke: color('vial'), strokeWidth: 3 }),
        Plot.text([van], { x: (d: number) => d, frameAnchor: 'top', dy: -20, text: () => `VAN ${mm(van)}`, fill: color('tinta'), fontWeight: 600 }),
        ...[true, false].map((alto) =>
          Plot.text(
            puntas.filter((p) => p.v >= van === alto),
            { x: 'v', y: 'nombre', text: (p) => verSupuesto({ unidad: p.unidad.startsWith('%') ? '%' : p.unidad.startsWith('$') ? '$' : '' }, p.extremo), dx: alto ? 6 : -6, textAnchor: alto ? 'start' : 'end', fill: color('tinta-suave'), stroke: color('superficie'), strokeWidth: 5, fontSize: 13 },
          ),
        ),
        Plot.tip(filas, Plot.pointerY({ x: 'vanMax', y: 'nombre', title: (p: Palanca) => `${p.nombre}\ncon ${verSupuesto(p, p.min)}: VAN ${mm(p.vanMin)}\ncon ${verSupuesto(p, p.max)}: VAN ${mm(p.vanMax)}`, fontSize: 13.5 })),
      ],
    })
  }
}

/** Mil futuros: el VAN de cada uno, en barras de mil millones. */
export function futuros(van: number[]) {
  return (ancho: number) => {
    const paso = 1000
    const cuenta = new Map<number, number>()
    // las colas largas se juntan en los extremos
    const [a, b] = [Math.floor(cuantil(van, 0.004) / paso), Math.ceil(cuantil(van, 0.996) / paso)]
    for (const v of van) {
      const k = Math.max(a, Math.min(b - 1, Math.floor(v / paso)))
      cuenta.set(k, (cuenta.get(k) ?? 0) + 1)
    }
    const filas = Array.from({ length: b - a }, (_, i) => ({ x1: (a + i) * paso, x2: (a + i + 1) * paso, n: cuenta.get(a + i) ?? 0 }))
    const medio = cuantil(van, 0.5)
    const tope = Math.max(...filas.map((f) => f.n))
    return Plot.plot({
      ...base(ancho, 300),
      marginLeft: 6,
      marginRight: 6,
      marginTop: 34,
      marginBottom: 28,
      x: { label: null, domain: [a * paso, b * paso], ticks: ancho < 500 ? 4 : 7, tickFormat: (x: number) => mm(x), tickSize: 0 },
      y: { axis: null, domain: [0, tope] },
      marks: [
        Plot.rectY(filas, { x1: 'x1', x2: 'x2', y: 'n', fill: (f) => (f.x1 < 0 ? color('baya') : color('dato')), insetLeft: 1, insetRight: 1 }),
        Plot.ruleY([0], { stroke: color('eje') }),
        Plot.ruleX([medio], { stroke: color('vial'), strokeWidth: 3 }),
        Plot.text([medio], { x: (d: number) => d, y: tope, text: () => `la mitad queda sobre ${mm(medio)}`, dy: -18, fill: color('tinta'), fontWeight: 600 }),
        Plot.tip(filas, Plot.pointerX({ x: (f: { x1: number; x2: number }) => (f.x1 + f.x2) / 2, y: 'n', title: (f: { x1: number; x2: number; n: number }) => `VAN entre ${mm(f.x1)} y ${mm(f.x2)}\n${enteros(f.n)} futuros (${pct((100 * f.n) / van.length, 1)})`, fontSize: 13.5 })),
      ],
    })
  }
}

export type { Supuestos }
