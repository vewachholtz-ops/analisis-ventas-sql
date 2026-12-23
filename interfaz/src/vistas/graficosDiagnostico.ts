// Los gráficos del diagnóstico. Un color de dato, gris para el contexto y amarillo para lo que hay que mirar.
import * as Plot from '@observablehq/plot'
import { LAMINAS } from '../caso/diagnostico'
import type { Fila } from '../lib/datos'
import { numero, pct } from '../lib/formato'
import { color } from '../lib/tema'

const TRANSPORTE = 'Transporte a tiendas'
const v = (f: Fila, k: string) => Number(f[k])
const t = (f: Fila, k: string) => String(f[k])
/** Una fila con su semana ya convertida en fecha. */
type ConFecha = { f: Fila; fecha: Date }
const conSigno = (x: number, d = 2) => (x < 0 ? `−${numero(-x, d)}` : `+${numero(x, d)}`)

function tonos() {
  return {
    dato: color('dato'),
    contexto: color('contexto'),
    vial: color('vial'),
    baya: color('baya'),
    tinta: color('tinta'),
    suave: color('tinta-suave'),
    superficie: color('superficie'),
    grilla: color('grilla'),
    eje: color('eje'),
  }
}
const base = (width: number, height: number) => ({ width, height, style: { fontSize: '13px', fontFamily: 'inherit', overflow: 'visible' } })

/** Qué movió el margen, en puntos de la venta. */
export function resultado(ancho: number) {
  const c = tonos()
  const filas = LAMINAS.resultado.publicada
    .filter((f) => f.cuenta !== 'Ventas' && f.cuenta !== 'EBITDA')
    .map((f) => ({ cuenta: t(f, 'cuenta'), cambio: v(f, 'pct_venta_actual') - v(f, 'pct_venta_anterior') }))
    .sort((a, b) => a.cambio - b.cambio)
  const angosto = ancho < 520
  return Plot.plot({
    ...base(ancho, 236),
    marginLeft: angosto ? 118 : 186,
    marginRight: 40,
    marginTop: 4,
    marginBottom: 24,
    x: { label: null, domain: [angosto ? -1.42 : -1.12, 0.34], ticks: [-1, -0.5, 0], tickFormat: (x: number) => (x ? conSigno(x, 1) : '0'), tickSize: 0 },
    y: { axis: null, domain: filas.map((f) => f.cuenta), padding: 0.32 },
    marks: [
      Plot.axisY({ tickSize: 0, label: null, lineWidth: angosto ? 8 : 20 }),
      Plot.gridX([-1, -0.5], { stroke: c.grilla, strokeOpacity: 1 }),
      Plot.barX(filas, { x: 'cambio', y: 'cuenta', fill: (d) => (d.cuenta === TRANSPORTE ? c.vial : c.contexto) }),
      Plot.ruleX([0], { stroke: c.eje }),
      ...[true, false].map((sube) =>
        Plot.text(
          filas.filter((d) => d.cambio >= 0 === sube),
          { x: 'cambio', y: 'cuenta', text: (d) => conSigno(d.cambio), dx: sube ? 7 : -7, textAnchor: sube ? 'start' : 'end', fill: c.tinta, fontWeight: 600 },
        ),
      ),
    ],
  })
}

/** Cuánto pesan las seis tiendas nuevas en cada cosa. */
export function nuevas(ancho: number) {
  const c = tonos()
  const [siempre, nueva] = LAMINAS.nuevas.publicada
  const filas = [
    ['Tiendas', 'tiendas'],
    ['Venta de hoy', 'venta_actual'],
    ['Crecimiento de la venta', 'cambio_venta'],
    ['Alza del transporte', 'cambio_transporte'],
  ].flatMap(([que, k]) => {
    const [a, b] = [v(siempre, k), v(nueva, k)]
    return [
      { que, grupo: 'nuevas', desde: 0, hasta: (100 * b) / (a + b) },
      { que, grupo: 'siempre', desde: (100 * b) / (a + b), hasta: 100 },
    ]
  })
  const angosto = ancho < 520
  return Plot.plot({
    ...base(ancho, 196),
    marginLeft: angosto ? 100 : 172,
    marginRight: 6,
    marginTop: 4,
    marginBottom: 4,
    x: { axis: null, domain: [0, 100] },
    y: { axis: null, domain: ['Tiendas', 'Venta de hoy', 'Crecimiento de la venta', 'Alza del transporte'], padding: 0.3 },
    marks: [
      Plot.axisY({ tickSize: 0, label: null, lineWidth: angosto ? 7 : 20 }),
      Plot.barX(filas, { x1: 'desde', x2: 'hasta', y: 'que', fill: (d) => (d.grupo === 'nuevas' ? c.vial : c.contexto), insetRight: 1 }),
      Plot.text(
        filas.filter((d) => d.grupo === 'nuevas'),
        { x: 'desde', y: 'que', text: (d) => pct(d.hasta, 0), dx: 8, textAnchor: 'start', fill: '#10242c', fontWeight: 600, fontSize: 14 },
      ),
    ],
  })
}

/** De lo que costaba el transporte a lo que cuesta, por causa. */
export function transporte(ancho: number) {
  const c = tonos()
  const cuenta = LAMINAS.resultado.publicada.find((f) => f.cuenta === TRANSPORTE)!
  let nivel = -v(cuenta, 'anterior')
  const angosto = ancho < 520
  const pasos = [
    { nombre: '2025', desde: 0, hasta: nivel, tipo: 'total', texto: numero(nivel) },
    ...LAMINAS.transporte.publicada.map((f) => {
      const desde = nivel
      nivel += v(f, 'efecto')
      return { nombre: t(f, 'causa'), desde, hasta: nivel, tipo: 'cambio', texto: `+${numero(v(f, 'efecto'))}` }
    }),
    { nombre: '2026', desde: 0, hasta: -v(cuenta, 'actual'), tipo: 'total', texto: numero(-v(cuenta, 'actual')) },
  ]
  return Plot.plot({
    ...base(ancho, 290),
    marginLeft: 6,
    marginRight: 6,
    marginTop: 24,
    marginBottom: angosto ? 52 : 44,
    x: { axis: null, domain: pasos.map((p) => p.nombre), padding: 0.28 },
    y: { axis: null, domain: [0, 14600] },
    marks: [
      Plot.barY(pasos, { x: 'nombre', y1: 'desde', y2: 'hasta', fill: (d) => (d.tipo === 'total' ? c.contexto : d.nombre === 'Kilómetro más caro' ? c.vial : c.dato) }),
      Plot.link(pasos.slice(0, -1).map((p, i) => ({ a: p.nombre, b: pasos[i + 1].nombre, y: p.hasta })), { x1: 'a', x2: 'b', y: 'y', stroke: c.eje, strokeDasharray: '2 3' } as Plot.LinkOptions),
      Plot.ruleY([0], { stroke: c.eje }),
      Plot.axisX({ tickSize: 0, label: null, lineWidth: angosto ? 5 : 7.5 }),
      Plot.text(pasos, { x: 'nombre', y: 'hasta', text: 'texto', dy: -11, fill: c.tinta, fontWeight: 600, fontSize: 14.5 }),
    ],
  })
}

/** Las tiendas que se nombran, las más importantes primero; las del segundo grupo llevan su nombre abajo del punto. */
const NOMBRADAS = ['Punta Arenas', 'Coyhaique', 'Arica', 'Castro', 'Iquique', 'Puerto Montt', 'Antofagasta', 'La Serena']
const ABAJO = new Set(['Antofagasta', 'La Serena'])

/** Lo que cuesta llegar a cada tienda, según lo lejos que está. */
export function servir(ancho: number) {
  const c = tonos()
  const filas = LAMINAS.servir.publicada
  const angosto = ancho < 520
  const nombradas = filas.filter((f) => NOMBRADAS.slice(0, angosto ? 4 : 8).includes(t(f, 'tienda')))
  return Plot.plot({
    ...base(ancho, 340),
    marginLeft: 38,
    marginRight: angosto ? 20 : 50,
    marginTop: 20,
    marginBottom: 40,
    x: { label: 'km desde el centro de Santiago', labelAnchor: 'center', labelArrow: 'none', domain: [0, 2150], ticks: 5, tickFormat: (x: number) => numero(x), tickSize: 0, labelOffset: 36 },
    y: { label: null, domain: [0, 29], ticks: [0, 10, 20], tickFormat: (x: number) => `$${x}`, tickSize: 0 },
    r: { domain: [0, 18000], range: [0, angosto ? 9 : 12] },
    marks: [
      Plot.gridY([10, 20], { stroke: c.grilla, strokeOpacity: 1 }),
      Plot.ruleY([0], { stroke: c.eje }),
      Plot.dot(filas, { x: 'km', y: 'transporte_por_100', r: 'venta', fill: (d) => (d.nueva ? c.vial : c.dato), fillOpacity: 0.9, stroke: c.superficie, strokeWidth: 1.5 }),
      ...[true, false].map((abajo) =>
        Plot.text(
          nombradas.filter((f) => ABAJO.has(t(f, 'tienda')) === abajo),
          {
            x: 'km',
            y: 'transporte_por_100',
            text: (d) => (v(d, 'transporte_por_100') > 15 ? `${d.tienda}: $${numero(v(d, 'transporte_por_100'))}` : t(d, 'tienda')),
            dy: abajo ? 19 : -17,
            fill: c.tinta,
            stroke: c.superficie,
            strokeWidth: 4,
          },
        ),
      ),
      Plot.tip(filas, Plot.pointer({ x: 'km', y: 'transporte_por_100', title: (d: Fila) => `${d.tienda}, a ${numero(v(d, 'km'))} km\nDe cada $100: $${numero(v(d, 'transporte_por_100'), 1)} en transporte\ny quedan $${numero(v(d, 'queda_por_100'), 1)} de margen\nVende $${numero(v(d, 'venta'))} millones al año`, fontSize: 13 })),
    ],
  })
}

/** Días de góndola vacía contra días para reponer, con su recta. */
export function quiebres(ancho: number) {
  const c = tonos()
  const filas = LAMINAS.quiebres.publicada
  const [b, a] = [v(filas[0], 'puntos_por_dia'), v(filas[0], 'punto_de_partida')]
  const angosto = ancho < 520
  return Plot.plot({
    ...base(ancho, 330),
    marginLeft: 44,
    marginRight: angosto ? 34 : 50,
    marginTop: 18,
    marginBottom: 40,
    x: { label: 'días que demora reponer la tienda', labelAnchor: 'center', labelArrow: 'none', domain: [1.6, 9], ticks: 7, tickSize: 0, labelOffset: 36 },
    y: { label: null, domain: [0, 27], ticks: [0, 5, 10, 15, 20, 25], tickFormat: (y: number) => pct(y, 0), tickSize: 0 },
    marks: [
      Plot.gridY([5, 10, 15, 20, 25], { stroke: c.grilla, strokeOpacity: 1 }),
      Plot.ruleY([0], { stroke: c.eje }),
      Plot.line([1.8, 8.8].map((x) => ({ x, y: a + b * x })), { x: 'x', y: 'y', stroke: c.vial, strokeWidth: 3 }),
      Plot.dot(filas, { x: 'dias_entrega', y: 'pct_sin_stock', r: 5, fill: c.dato, stroke: c.superficie, strokeWidth: 1.5 }),
      ...[-14, 15].map((dy) =>
        Plot.text(
          filas.filter((f) => (dy < 0 ? ['Punta Arenas', 'Calama', 'Osorno'] : ['Coyhaique', 'Arica', 'Talca']).includes(t(f, 'tienda'))),
          { x: 'dias_entrega', y: 'pct_sin_stock', text: 'tienda', dy, fill: c.tinta },
        ),
      ),
      Plot.tip(filas, Plot.pointer({ x: 'dias_entrega', y: 'pct_sin_stock', title: (d: Fila) => `${d.tienda}\nReponerla toma ${numero(v(d, 'dias_entrega'), 1)} días\nSin stock ${pct(v(d, 'pct_sin_stock'), 1)} del tiempo`, fontSize: 13 })),
    ],
  })
}

/** Los días de stock de cada zona contra los que demora su camión. */
export function stock(ancho: number) {
  const c = tonos()
  const filas = LAMINAS.stock.publicada
  const angosto = ancho < 520
  return Plot.plot({
    ...base(ancho, 280),
    marginLeft: angosto ? 104 : 124,
    marginRight: 20,
    marginTop: 6,
    marginBottom: 24,
    x: { label: null, domain: [0, 8], ticks: [0, 2, 4, 6, 8], tickFormat: (x: number) => (x === 8 ? '8 días' : String(x)), tickSize: 0 },
    y: { label: null, domain: filas.map((f) => t(f, 'zona')), tickSize: 0 },
    marks: [
      Plot.gridX([2, 4, 6, 8], { stroke: c.grilla, strokeOpacity: 1 }),
      Plot.ruleX([0], { stroke: c.eje }),
      Plot.link(filas, { x1: 'dias_entrega', x2: 'dias_de_stock', y: 'zona', stroke: (d: Fila) => (v(d, 'colchon') < 0.5 ? c.baya : c.contexto), strokeWidth: 4 } as Plot.LinkOptions),
      Plot.dot(filas, { x: 'dias_entrega', y: 'zona', r: 6.5, fill: c.vial, stroke: c.superficie, strokeWidth: 1.5 }),
      Plot.dot(filas, { x: 'dias_de_stock', y: 'zona', r: 6.5, fill: c.dato, stroke: c.superficie, strokeWidth: 1.5 }),
      Plot.tip(filas, Plot.pointerY({ x: 'dias_de_stock', y: 'zona', title: (d: Fila) => `${d.zona}: ${d.tiendas} tiendas\nDemora ${numero(v(d, 'dias_entrega'), 1)} días y guarda ${numero(v(d, 'dias_de_stock'), 1)}\nSin stock ${pct(v(d, 'pct_sin_stock'), 1)} del tiempo`, fontSize: 13 })),
    ],
  })
}

/** La venta que se pierde por no tener el producto, por familia y origen. */
export function perdida(ancho: number) {
  const c = tonos()
  const filas = LAMINAS.perdida.publicada
  const familias = [...new Set(filas.map((f) => t(f, 'familia')))]
  return Plot.plot({
    ...base(ancho, 292),
    marginLeft: 122,
    marginRight: 52,
    marginTop: 4,
    marginBottom: 6,
    x: { axis: null, domain: [0, 4300] },
    y: { label: null, domain: familias, tickSize: 0, padding: 0.3 },
    marks: [
      Plot.barX(filas, Plot.stackX({ x: 'perdida', y: 'familia', fill: (d: Fila) => (d.origen === 'importado' ? c.dato : c.contexto), order: (d: Fila) => (d.origen === 'importado' ? 0 : 1), insetRight: 1 } as Plot.BarXOptions)),
      Plot.ruleX([0], { stroke: c.eje }),
      Plot.text(
        filas.filter((f, i) => filas.findIndex((g) => g.familia === f.familia) === i),
        { x: 'perdida_familia', y: 'familia', text: (d) => numero(v(d, 'perdida_familia')), dx: 7, textAnchor: 'start', fill: c.tinta, fontWeight: 600 },
      ),
      Plot.tip(filas, Plot.pointer(Plot.stackX({ x: 'perdida', y: 'familia', order: (d: Fila) => (d.origen === 'importado' ? 0 : 1), title: (d: Fila) => `${d.familia}, ${d.origen}\n$${numero(v(d, 'perdida'))} millones perdidos\nSin stock ${pct(v(d, 'pct_sin_stock'), 1)} del tiempo`, fontSize: 13 } as Plot.TipOptions) as Plot.TipOptions)),
    ],
  })
}

const SEMANA = 7 * 86_400_000

/** Las semanas alrededor del bloqueo. */
export function bloqueo(ancho: number) {
  const c = tonos()
  const filas: ConFecha[] = LAMINAS.bloqueo.publicada.map((f) => ({ f, fecha: new Date(`${f.semana}T00:00:00Z`) }))
  const peor = filas.filter((d) => t(d.f, 'semana') === '2026-11-09')
  const ultima = filas[filas.length - 1]
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  const angosto = ancho < 520
  const series = [
    { k: 'sin_stock_importado', nombre: 'Importado', tono: c.dato },
    { k: 'sin_stock_nacional', nombre: 'Nacional', tono: c.suave },
  ]
  return Plot.plot({
    ...base(ancho, 310),
    marginLeft: 42,
    marginRight: angosto ? 70 : 84,
    marginTop: 26,
    marginBottom: 28,
    x: { type: 'utc', label: null, tickSize: 0, ticks: ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'].map((d) => new Date(`${d}T00:00:00Z`)), tickFormat: (d: Date) => `1 ${MESES[d.getUTCMonth()]}` },
    y: { label: null, domain: [0, 20], ticks: [0, 5, 10, 15, 20], tickFormat: (y: number) => pct(y, 0), tickSize: 0 },
    marks: [
      Plot.rectY([0], { x1: new Date('2026-10-28T00:00:00Z'), x2: new Date('2026-11-06T00:00:00Z'), y1: 0, y2: 20, fill: c.baya, fillOpacity: 0.16 }),
      Plot.text([0], { x: new Date('2026-11-01T12:00:00Z'), y: 20, text: () => 'Bloqueo', dy: -11, fill: c.baya, fontWeight: 600 }),
      Plot.gridY([5, 10, 15, 20], { stroke: c.grilla, strokeOpacity: 1 }),
      Plot.ruleY([0], { stroke: c.eje }),
      ...series.flatMap(({ k, nombre, tono }) => [
        Plot.line(filas, { x: 'fecha', y: (d: ConFecha) => v(d.f, k), stroke: tono, strokeWidth: 2.4, strokeLinejoin: 'round' }),
        Plot.text([ultima], { x: 'fecha', y: (d: ConFecha) => v(d.f, k), text: () => nombre, dx: 9, textAnchor: 'start', fill: c.tinta, fontWeight: 600 }),
      ]),
      Plot.dot(peor, { x: 'fecha', y: (d: ConFecha) => v(d.f, 'sin_stock_importado'), r: 5.5, fill: c.vial, stroke: c.tinta, strokeWidth: 1.5 }),
      Plot.text(peor, { x: 'fecha', y: (d: ConFecha) => v(d.f, 'sin_stock_importado'), text: (d: ConFecha) => pct(v(d.f, 'sin_stock_importado'), 1), dx: 11, dy: -9, textAnchor: 'start', fill: c.tinta, fontWeight: 700 }),
      Plot.tip(
        filas,
        Plot.pointerX({
          x: 'fecha',
          y: (d: ConFecha) => v(d.f, 'sin_stock_importado'),
          title: (d: ConFecha) => {
            const fin = new Date(+d.fecha + SEMANA - 86_400_000)
            return `Del ${d.fecha.getUTCDate()} ${MESES[d.fecha.getUTCMonth()]} al ${fin.getUTCDate()} ${MESES[fin.getUTCMonth()]}\nImportado sin stock: ${pct(v(d.f, 'sin_stock_importado'), 1)}\nNacional sin stock: ${pct(v(d.f, 'sin_stock_nacional'), 1)}\nContenedores que salieron: ${numero(v(d.f, 'contenedores'))}`
          },
          fontSize: 13,
        }),
      ),
    ],
  })
}
