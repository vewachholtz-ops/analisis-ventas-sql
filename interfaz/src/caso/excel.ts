// El modelo completo en Excel, con las fórmulas a la vista: cambiar un supuesto o abrir un centro ahí mismo recalcula
// todo. Las cuentas son las de modelo.ts; tests/test_excel.py lo recalcula con LibreOffice y exige los mismos números.
import { CASO, GRUPOS, type Supuestos, nombresDe } from './datos'
import type { Proyecto } from './estado'
import { abrirFlujo } from './flujo'
import { acumulada, type Atencion, evaluar, type Evaluacion, type Opcion, perdidaNormal, type Resultado, type Tabla, tarifaKm } from './modelo'
import type { Palanca } from './riesgo'
import { type Celda, Hoja, letra, libro, ref } from './xlsx'

const NF = CASO.familias.length
const NT = CASO.tiendas.length
const NC = CASO.centros.length
const NP = CASO.puertos.length
/** Pasos de Newton para encontrar el factor de seguridad: Excel no trae la inversa de la función de pérdida. */
const PASOS = 9

// dónde está cada cosa: filas y columnas desde cero
const FAM = { m3: 3, margen: 4, importado: 5, plazo: 6, seguridad: 7, ciclo: 8 }
const TI = { fila: 4, barcaza: 3, barcazaDias: 4, demanda: 5, total: 5 + NF, volumen: 6 + NF, importado: 7 + NF, margen: 8 + NF, km: 9 + NF }
const CE = { fila: 4, arriendo: 1, puertos: 2, nacional: 2 + NP, costo: 3 + NP, mejor: 3 + 2 * NP, puerto: 4 + 2 * NP, entradaNacional: 5 + 2 * NP, hoy: 6 + 2 * NP, nueva: 7 + 2 * NP }
const RECARGO = CE.fila + NC + 3
const ES = {
  fila: 5, viajes: 1, costo: 2, mejor: 2 + NC, centro: 3 + NC, km: 4 + NC, entrega: 5 + NC, pedido: 6 + NC, desviacion: 7 + NC, objetivo: 8 + NC,
  newton: 9 + NC, z: 9 + NC + PASOS, faltante: 10 + NC + PASOS, disponible: 11 + NC + PASOS, perdida: 12 + NC + PASOS, venta: 13 + NC + PASOS,
  margen: 14 + NC + PASOS, transporte: 15 + NC + PASOS, entrada: 16 + NC + PASOS, inventario: 17 + NC + PASOS, kmAnual: 18 + NC + PASOS,
} // prettier-ignore
const CC = { fila: ES.fila + NT + 5, demanda: 2, inventario: 2 + NF, guardado: 3 + NF, flujo: 4 + NF, m2: 5 + NF, paga: 6 + NF, arriendo: 7 + NF, fijo: 8 + NF, manejo: 9 + NF }
const RE = { fila: CC.fila + NC + 4 }
const LINEAS = ['ventas', 'contribucion', 'transporte', 'entrada', 'arriendo', 'fijo', 'manejo', 'inventario', 'mantener', 'logistica', 'resultado', 'ventaPerdida'] as const
const NOMBRES_LINEA: Record<(typeof LINEAS)[number], string> = {
  ventas: 'Ventas',
  contribucion: 'Contribución (margen menos costos de tienda variables)',
  transporte: 'Transporte a tiendas',
  entrada: 'Importación y proveedores',
  arriendo: 'Arriendo de centros',
  fijo: 'Equipo y sistemas',
  manejo: 'Recepción, picking y despacho',
  inventario: 'Inventario',
  mantener: 'Seguros, merma y obsolescencia',
  logistica: 'Costo logístico',
  resultado: 'Resultado después de logística',
  ventaPerdida: 'Venta perdida por quiebres',
}

/** Un rango fijo en otra hoja. */
const rango = (hoja: string, f0: number, c0: number, f1: number, c1: number) => `${hoja}!$${letra(c0)}$${f0 + 1}:$${letra(c1)}$${f1 + 1}`
const familia = (k: keyof typeof FAM) => rango('Familias', FAM[k], 1, FAM[k], NF)
/** La densidad de la normal. Ojo con el paréntesis: en Excel, −x^2 es (−x)². */
const normalPhi = (z: string) => `EXP(-(${z}^2)/2)/SQRT(2*PI())`

function hojaSupuestos(s: Supuestos, nombres: Record<string, string>): Hoja {
  const h = new Hoja('Supuestos')
  h.anchos = [52, 14, 22, 12, 12, 90, 60]
  h.fijas = [3, 1]
  h.poner(0, 0, { v: 'Supuestos', aspecto: 'titulo' })
  h.poner(1, 0, { v: 'Lo que está en azul se puede cambiar; todo lo demás se recalcula. MM$ = millones de pesos.', aspecto: 'nota' })
  h.fila(2, 0, ['Supuesto', 'Valor', 'Unidad', 'Mínimo', 'Máximo', 'Fuente', 'Enlace'], { aspecto: 'encabezado' })
  let f = 3
  for (const g of GRUPOS) {
    h.fila(f++, 0, [g.nombre, null, null, null, null, null, null], { aspecto: 'seccion' })
    for (const x of g.supuestos) {
      const parte = x.unidad.startsWith('%')
      const formato = parte ? 'pct2' : Math.abs(s[x.id]) >= 100 ? 'entero' : 'dos'
      h.fila(f, 0, [x.nombre, { v: s[x.id], formato, aspecto: 'dato' }, x.unidad, { v: x.min, formato }, { v: x.max, formato }, x.fuente ?? 'Supuesto del caso, sin fuente pública.', x.url ?? null])
      nombres[`s_${x.id}`] = `Supuestos!$B$${f + 1}`
      f++
    }
  }
  h.fila(f++, 0, ['Se calcula de lo anterior', null, null, null, null, null, null], { aspecto: 'seccion' })
  h.fila(f, 0, ['Tarifa de un camión', { f: '(s_diesel/s_rendimiento+s_camion_km)*(1+s_margen_transportista)', v: tarifaKm(s), formato: 'dos' }, '$/km'])
  nombres.tarifa_km = `Supuestos!$B$${++f}`
  h.fila(f, 0, ['Carga útil de un camión', { f: 's_camion_m3*s_ocupacion', v: s.camion_m3 * s.ocupacion, formato: 'dos' }, 'm³'])
  nombres.carga_util = `Supuestos!$B$${++f}`
  return h
}

function hojaFamilias(t: Tabla): Hoja {
  const { s } = t
  const h = new Hoja('Familias')
  h.anchos = [46, ...CASO.familias.map(() => 15)]
  h.fijas = [3, 1]
  h.poner(0, 0, { v: 'Familias de productos', aspecto: 'titulo' })
  h.poner(1, 0, { v: 'Sale de los 160 productos del caso.', aspecto: 'nota' })
  h.fila(2, 0, [null, ...CASO.familias.map((x) => x.nombre)], { aspecto: 'encabezado' })
  const linea = (fila: number, nombre: string, celda: (k: number) => Celda) => h.fila(fila, 0, [nombre, ...CASO.familias.map((_, k) => celda(k))])
  const c = (fila: number, k: number) => ref(fila, k + 1)
  linea(FAM.m3, 'm³ por cada MM$ de venta', (k) => ({ v: CASO.familias[k].m3, formato: 'cuatro', aspecto: 'dato' }))
  linea(FAM.margen, 'Margen bruto', (k) => ({ v: CASO.familias[k].margen, formato: 'pct2', aspecto: 'dato' }))
  linea(FAM.importado, 'Parte importada del volumen', (k) => ({ v: CASO.familias[k].importado, formato: 'pct2', aspecto: 'dato' }))
  const plazo = (k: number) => CASO.familias[k].importado * s.plazo_importado + (1 - CASO.familias[k].importado) * s.plazo_nacional
  linea(FAM.plazo, 'Plazo de reposición, días', (k) => ({ f: `${c(FAM.importado, k)}*s_plazo_importado+(1-${c(FAM.importado, k)})*s_plazo_nacional`, v: plazo(k), formato: 'uno' }))
  linea(FAM.seguridad, 'Stock de seguridad con un solo centro, días', (k) => ({ f: `s_z_cd*s_cv_nacional*SQRT(${c(FAM.plazo, k)}/7)*7`, v: t.seguridad[k], formato: 'uno' }))
  linea(FAM.ciclo, 'Stock de ciclo, días', (k) => ({
    f: `${c(FAM.importado, k)}*s_ciclo_importado+(1-${c(FAM.importado, k)})*s_ciclo_nacional`,
    v: CASO.familias[k].importado * s.ciclo_importado + (1 - CASO.familias[k].importado) * s.ciclo_nacional,
    formato: 'uno',
  }))
  return h
}

function hojaTiendas(): Hoja {
  const h = new Hoja('Tiendas')
  h.anchos = [18, 16, 10, 13, 11, ...CASO.familias.map(() => 12), 13, 12, 12, 10, ...CASO.centros.map(() => 11)]
  h.fijas = [TI.fila, 1]
  h.poner(0, 0, { v: 'Tiendas', aspecto: 'titulo' })
  h.poner(1, 0, { v: 'Demanda: lo que vendería cada tienda en un año si nunca le faltara nada, en MM$. Las distancias son por carretera.', aspecto: 'nota' })
  h.fila(2, TI.demanda, ['Demanda por familia, MM$', ...Array<null>(NF - 1).fill(null)], { aspecto: 'seccion' })
  h.fila(2, TI.km, ['km desde cada centro', ...Array<null>(NC - 1).fill(null)], { aspecto: 'seccion' })
  h.fila(
    3,
    0,
    ['Tienda', 'Zona', 'm²', 'Barcaza, $ por viaje', 'Barcaza, días', ...CASO.familias.map((x) => x.nombre), 'Demanda, MM$', 'Volumen, m³', 'Importado', 'Margen', ...CASO.centros.map((c) => c.nombre)],
    { aspecto: 'encabezado' },
  )
  CASO.tiendas.forEach((t, j) => {
    const f = TI.fila + j
    const demandas = `${ref(f, TI.demanda)}:${ref(f, TI.demanda + NF - 1)}`
    h.fila(f, 0, [
      t.nombre,
      t.zona,
      { v: t.m2, formato: 'entero' },
      { v: t.barcaza, formato: 'entero', aspecto: 'dato' },
      { v: t.barcazaDias, formato: 'uno', aspecto: 'dato' },
      ...t.mezcla.map((m): Celda => ({ v: Math.round(m * t.demanda * 100) / 100, formato: 'uno', aspecto: 'dato' })),
      { f: `SUM(${demandas})`, v: t.demanda, formato: 'uno' },
      { f: `SUMPRODUCT(${demandas},${familia('m3')})`, v: t.volumen, formato: 'entero' },
      { f: `SUMPRODUCT(${demandas},${familia('m3')},${familia('importado')})/${ref(f, TI.volumen)}`, v: t.importado, formato: 'pct' },
      { f: `SUMPRODUCT(${demandas},${familia('margen')})/${ref(f, TI.total)}`, v: t.margen, formato: 'pct' },
      ...CASO.centros.map((c): Celda => ({ v: c.km[j], formato: 'entero', aspecto: 'dato' })),
    ])
  })
  return h
}

function hojaCentros(t: Tabla, nueva: number[]): Hoja {
  const { s } = t
  const h = new Hoja('Centros')
  h.anchos = [22, 14, ...CASO.puertos.map(() => 13), 14, ...CASO.puertos.map(() => 14), 15, 16, 15, 9, 9]
  h.fijas = [CE.fila, 1]
  h.poner(0, 0, { v: 'Centros y puertos', aspecto: 'titulo' })
  h.poner(1, 0, { v: 'En las dos últimas columnas se elige qué centros están abiertos: 1 es abierto y 0 es cerrado. Santiago tiene que quedar en 1.', aspecto: 'nota' })
  h.fila(2, CE.puertos, ['km a cada puerto', ...Array<null>(NP - 1).fill(null)], { aspecto: 'seccion' })
  h.fila(2, CE.costo, ['Traer un m³ importado, $', ...Array<null>(NP - 1).fill(null)], { aspecto: 'seccion' })
  h.fila(2, CE.hoy, ['¿Abierto?', null], { aspecto: 'seccion' })
  h.fila(
    3,
    0,
    ['Centro', 'Arriendo, UF/m² al mes', ...CASO.puertos.map((p) => p.nombre), 'km a proveedores nacionales', ...CASO.puertos.map((p) => p.nombre), 'El más barato, $/m³', 'Puerto que usa', 'Traer un m³ nacional, $', 'Hoy', 'Nueva'],
    { aspecto: 'encabezado' },
  )
  CASO.centros.forEach((c, i) => {
    const f = CE.fila + i
    const costos = `${ref(f, CE.costo)}:${ref(f, CE.costo + NP - 1)}`
    h.fila(f, 0, [
      c.nombre,
      { v: c.arriendo, formato: 'cuatro', aspecto: 'dato' },
      ...c.kmPuerto.map((k): Celda => ({ v: k, formato: 'entero', aspecto: 'dato' })),
      { v: c.kmNacional, formato: 'entero', aspecto: 'dato' },
      ...CASO.puertos.map(
        (p, q): Celda => ({
          f: `(${ref(RECARGO + q, 1, true)}*s_dolar+s_contenedor_fijo+tarifa_km*2*${ref(f, CE.puertos + q)})/s_contenedor_m3`,
          v: (p.recargo * s.dolar + s.contenedor_fijo + tarifaKm(s) * 2 * c.kmPuerto[q]) / s.contenedor_m3,
          formato: 'entero',
        }),
      ),
      { f: `MIN(${costos})`, v: t.entrada[i][0], formato: 'entero' },
      { f: `INDEX($${letra(CE.costo)}$4:$${letra(CE.costo + NP - 1)}$4,MATCH(${ref(f, CE.mejor)},${costos},0))`, v: CASO.puertos[t.puerto[i]].nombre },
      { f: `(s_carga+tarifa_km*(1+s_retorno)*${ref(f, CE.nacional)})/carga_util`, v: t.entrada[i][1], formato: 'entero' },
      { v: i ? 0 : 1, formato: 'entero', aspecto: 'dato' },
      { v: nueva.includes(i) ? 1 : 0, formato: 'entero', aspecto: 'clave' },
    ])
  })
  h.fila(RECARGO - 1, 0, ['Puerto', 'Flete de más, USD por contenedor'], { aspecto: 'encabezado' })
  CASO.puertos.forEach((p, q) => h.fila(RECARGO + q, 0, [p.nombre, { v: p.recargo, formato: 'entero', aspecto: 'dato' }]))
  return h
}

/** Un año completo de una red: las tiendas, los centros y el resultado. `abiertos` es la columna de Centros que la define. */
function hojaEscenario(nombre: string, titulo: string, t: Tabla, r: Resultado, porDistancia: boolean, abiertos: number, m2Hoy?: { ref: string; v: number }): Hoja {
  const { s } = t
  const tKm = tarifaKm(s)
  const h = new Hoja(nombre)
  h.anchos = [34, 10, ...Array<number>(NC).fill(10), ...Array<number>(ES.kmAnual - ES.mejor + 1).fill(11.5)]
  h.fijas = [ES.fila, 1]
  h.poner(0, 0, { v: titulo, aspecto: 'titulo' })
  h.poner(1, 0, { v: 'Cada tienda se abastece del centro abierto que deja la mercadería más barata en su puerta. MM$ al año.', aspecto: 'nota' })
  h.fila(2, 0, ['Stock de seguridad según la distancia (1) o igual en todas (0)', { v: porDistancia ? 1 : 0, formato: 'entero', aspecto: 'dato' }])
  const politica = ref(2, 1, true)
  h.fila(3, ES.costo, ['Costo de abastecerla desde cada centro, MM$ al año', ...Array<null>(NC - 1).fill(null)], { aspecto: 'seccion' })
  h.fila(3, ES.newton, ['Factor de seguridad: aproximaciones sucesivas (Newton)', ...Array<null>(PASOS - 1).fill(null)], { aspecto: 'seccion' })
  h.fila(
    4,
    0,
    [
      'Tienda', 'Viajes por semana', ...CASO.centros.map((c) => c.nombre), 'El menor', 'Centro n.º', 'km', 'Días para reponer', 'Días entre pedidos', 'Desviación de la demanda, días', 'Pérdida objetivo',
      ...Array.from({ length: PASOS }, (_, i) => String(i)), 'Factor usado', 'Faltante por pedido, días', 'Disponibilidad', 'Venta perdida', 'Venta', 'Contribución', 'Transporte', 'Importación y proveedores',
      'Inventario en tienda y en ruta', 'km al año',
    ], // prettier-ignore
    { aspecto: 'encabezado' },
  )
  CASO.tiendas.forEach((x, j) => {
    const f = ES.fila + j
    const a: Atencion = r.tiendas[j]
    const ti = (c: number) => `Tiendas!$${letra(c)}$${TI.fila + j + 1}`
    const c = (q: number) => ref(f, q)
    const viaje = `(${c(ES.entrega)}-s_preparacion)`
    const recorrido = (km: string) => `52*${c(ES.viajes)}*(s_carga+tarifa_km*(1+s_retorno)*${km}+${ti(TI.barcaza)})/1000000`
    const traer = (fila: string) => `${ti(TI.volumen)}*(${ti(TI.importado)}*INDEX(${rango('Centros', CE.fila, CE.mejor, CE.fila + NC - 1, CE.mejor)},${fila})+(1-${ti(TI.importado)})*INDEX(${rango('Centros', CE.fila, CE.entradaNacional, CE.fila + NC - 1, CE.entradaNacional)},${fila}))/1000000`
    // los pasos de Newton, también acá, para dejar el valor de cada celda
    const objetivo = ((1 / s.meta_disponible - 1) * a.diasPedido) / (a.diasSeguridad / zDe(a, s, porDistancia))
    const pasos = [objetivo < 0.39894 ? 0 : -3]
    for (let k = 1; k < PASOS; k++) pasos.push(pasos[k - 1] + (perdidaNormal(pasos[k - 1]) - objetivo) / acumulada(-pasos[k - 1]))
    const z = zDe(a, s, porDistancia)
    const desviacion = a.diasSeguridad / z
    h.fila(f, 0, [
      x.nombre,
      { f: `MAX(s_viajes_min,${ti(TI.volumen)}/52/carga_util)`, v: a.viajesSemana, formato: 'dos' },
      ...CASO.centros.map(
        (q, i): Celda => ({
          f: `IF(Centros!$${letra(abiertos)}$${CE.fila + i + 1}=1,${recorrido(ti(TI.km + i))}+${traer(String(i + 1))},1E+9)`,
          v: r.centros.includes(i) ? (52 * a.viajesSemana * (s.carga + tKm * (1 + s.retorno) * q.km[j] + x.barcaza) + x.volumen * (x.importado * t.entrada[i][0] + (1 - x.importado) * t.entrada[i][1])) / 1e6 : 1e9,
          formato: 'uno',
        }),
      ),
      { f: `MIN(${c(ES.costo)}:${c(ES.costo + NC - 1)})`, v: a.costo, formato: 'uno' },
      { f: `MATCH(${c(ES.mejor)},${c(ES.costo)}:${c(ES.costo + NC - 1)},0)`, v: a.centro + 1, formato: 'entero' },
      { f: `INDEX(Tiendas!$${letra(TI.km)}$${TI.fila + j + 1}:$${letra(TI.km + NC - 1)}$${TI.fila + j + 1},${c(ES.centro)})`, v: a.km, formato: 'entero' },
      { f: `s_preparacion+${c(ES.km)}/s_km_dia+${ti(TI.barcazaDias)}`, v: a.diasEntrega, formato: 'dos' },
      { f: `7/MAX(1,MIN(3,ROUND(${c(ES.viajes)}/2,0)))`, v: a.diasPedido, formato: 'dos' },
      { f: `SQRT(s_cv_diario^2*(${c(ES.entrega)}+${c(ES.pedido)})+(s_cv_viaje*${viaje})^2)`, v: desviacion, formato: 'dos' },
      { f: `(1/s_meta_disponible-1)*${c(ES.pedido)}/${c(ES.desviacion)}`, v: objetivo, formato: 'cuatro' },
      ...pasos.map((v, k): Celda => {
        if (!k) return { f: `IF(${c(ES.objetivo)}<0.39894,0,-3)`, v, formato: 'cuatro' }
        const p = c(ES.newton + k - 1)
        return { f: `${p}+(${normalPhi(p)}-${p}*(1-NORMSDIST(${p}))-${c(ES.objetivo)})/(1-NORMSDIST(${p}))`, v, formato: 'cuatro' }
      }),
      { f: `IF(${politica}=1,${c(ES.newton + PASOS - 1)},s_seguridad_dias/${c(ES.desviacion)})`, v: z, formato: 'cuatro' },
      { f: `${c(ES.desviacion)}*(${normalPhi(c(ES.z))}-${c(ES.z)}*(1-NORMSDIST(${c(ES.z)})))`, v: desviacion * perdidaNormal(z), formato: 'cuatro' },
      { f: `s_disponible_cd*${c(ES.pedido)}/(${c(ES.pedido)}+${c(ES.faltante)})`, v: a.disponibilidad, formato: 'pct' },
      { f: `${ti(TI.total)}*(1-${c(ES.disponible)})*s_venta_perdida`, v: a.ventaPerdida, formato: 'uno' },
      { f: `(${ti(TI.total)}-${c(ES.perdida)})*(1+s_online*s_online_dia*(${ti(TI.km)}-${c(ES.km)})/s_km_dia)`, v: a.venta, formato: 'uno' },
      { f: `${c(ES.venta)}*(${ti(TI.margen)}-s_tienda_variable)`, v: a.margen, formato: 'uno' },
      { f: recorrido(c(ES.km)), v: a.transporte, formato: 'uno' },
      { f: traer(c(ES.centro)), v: a.entrada, formato: 'uno' },
      { f: `${ti(TI.total)}*(1-${ti(TI.margen)})/365*(${c(ES.z)}*${c(ES.desviacion)}+${c(ES.pedido)}/2+${viaje})`, v: a.inventario, formato: 'uno' },
      { f: `52*${c(ES.viajes)}*${c(ES.km)}*2`, v: a.kmAnual, formato: 'entero' },
    ])
  })
  const totales = ES.fila + NT
  h.poner(totales, 0, { v: 'Total', aspecto: 'total' })
  const suma = (k: keyof Atencion) => r.tiendas.reduce((q, a) => q + a[k], 0)
  for (const [col, k] of [
    [ES.perdida, 'ventaPerdida'], [ES.venta, 'venta'], [ES.margen, 'margen'], [ES.transporte, 'transporte'], [ES.entrada, 'entrada'], [ES.inventario, 'inventario'], [ES.kmAnual, 'kmAnual'],
  ] as const) // prettier-ignore
    h.poner(totales, col, { f: `SUM(${ref(ES.fila, col)}:${ref(totales - 1, col)})`, v: suma(k), formato: 'entero', aspecto: 'total' })

  // ---- los centros
  h.fila(CC.fila - 2, 0, ['Los centros', ...Array<null>(CC.manejo).fill(null)], { aspecto: 'seccion' })
  h.fila(
    CC.fila - 1,
    0,
    ['Centro', '¿Abierto?', ...CASO.familias.map((x) => `Demanda de ${x.nombre.toLowerCase()}`), 'Inventario, MM$', 'Volumen guardado, m³', 'Volumen que pasa, m³ al año', 'Tamaño, m²', 'm² que paga', 'Arriendo', 'Equipo y sistemas', 'Recepción y picking'],
    { aspecto: 'encabezado' },
  )
  const totalFamilia = CC.fila + NC
  const demanda = CASO.centros.map((_, i) => CASO.familias.map((_f, k) => r.tiendas.reduce((q, a) => q + (a.centro === i ? CASO.tiendas[a.tienda].demanda * CASO.tiendas[a.tienda].mezcla[k] : 0), 0)))
  const total = CASO.familias.map((_, k) => demanda.reduce((a, d) => a + d[k], 0))
  CASO.centros.forEach((q, i) => {
    const f = CC.fila + i
    const c = (x: number) => ref(f, x)
    const fila = `${c(CC.demanda)}:${c(CC.demanda + NF - 1)}`
    const todas = `$${letra(CC.demanda)}$${totalFamilia + 1}:$${letra(CC.demanda + NF - 1)}$${totalFamilia + 1}`
    // la seguridad crece con la raíz al repartir una familia: d · días / √(d / total) = días · √(d · total)
    const dias = `(${familia('seguridad')}*SQRT(${fila}*${todas})+${fila}*${familia('ciclo')})`
    const k = r.centros.indexOf(i)
    const abierto = k >= 0
    const por = (peso: (n: number) => number) =>
      CASO.familias.reduce((a, x, n) => a + (peso(n) / 365) * (t.seguridad[n] * Math.sqrt(demanda[i][n] * total[n]) + demanda[i][n] * (x.importado * s.ciclo_importado + (1 - x.importado) * s.ciclo_nacional)), 0)
    const m2 = abierto ? r.m2[k] : 0
    const paga = !i && m2Hoy ? m2 + (1 - s.recuperable) * Math.max(0, m2Hoy.v - m2) : m2
    const flujo = abierto ? r.volumen[k] : 0
    h.fila(f, 0, [
      q.nombre,
      { f: `Centros!$${letra(abiertos)}$${CE.fila + i + 1}`, v: abierto ? 1 : 0, formato: 'entero' },
      ...CASO.familias.map(
        (_, n): Celda => ({
          f: `SUMIF($${letra(ES.centro)}$${ES.fila + 1}:$${letra(ES.centro)}$${ES.fila + NT},${i + 1},Tiendas!$${letra(TI.demanda + n)}$${TI.fila + 1}:$${letra(TI.demanda + n)}$${TI.fila + NT})`,
          v: demanda[i][n],
          formato: 'entero',
        }),
      ),
      { f: `SUMPRODUCT((1-${familia('margen')})/365*${dias})`, v: por((n) => 1 - CASO.familias[n].margen), formato: 'uno' },
      { f: `SUMPRODUCT(${familia('m3')}/365*${dias})`, v: por((n) => CASO.familias[n].m3), formato: 'entero' },
      { f: `SUMPRODUCT(${fila},${familia('m3')})`, v: flujo, formato: 'entero' },
      { f: `IF(${c(1)}=1,s_m2_base+${c(CC.guardado)}/s_m3_por_m2+${c(CC.flujo)}/365*s_m2_por_flujo,0)`, v: m2, formato: 'entero' },
      { f: !i && m2Hoy ? `${c(CC.m2)}+(1-s_recuperable)*MAX(0,${m2Hoy.ref}-${c(CC.m2)})` : c(CC.m2), v: paga, formato: 'entero' },
      { f: `${c(CC.paga)}*(Centros!$${letra(CE.arriendo)}$${CE.fila + i + 1}+s_gasto_comun)*s_uf*12/1000000`, v: (paga * (q.arriendo + s.gasto_comun) * s.uf * 12) / 1e6, formato: 'uno' },
      { f: `${c(1)}*s_fijo_cd${i ? '' : '*s_fijo_cd_base'}`, v: abierto ? s.fijo_cd * (i ? 1 : s.fijo_cd_base) : 0, formato: 'uno' },
      { f: `${c(CC.flujo)}*s_manejo_m3/1000000`, v: (flujo * s.manejo_m3) / 1e6, formato: 'uno' },
    ])
  })
  h.poner(totalFamilia, 0, { v: 'Total', aspecto: 'total' })
  h.poner(totalFamilia, 1, { v: null, aspecto: 'total' })
  const valores: Record<number, number> = { [CC.arriendo]: r.arriendo, [CC.fijo]: r.fijo, [CC.manejo]: r.manejo, [CC.inventario]: r.inventario - suma('inventario') }
  for (let c = CC.demanda; c <= CC.manejo; c++) {
    if ([CC.guardado, CC.flujo, CC.m2, CC.paga].includes(c)) {
      h.poner(totalFamilia, c, { v: null, aspecto: 'total' })
      continue
    }
    h.poner(totalFamilia, c, { f: `SUM(${ref(CC.fila, c)}:${ref(totalFamilia - 1, c)})`, v: c < CC.inventario ? total[c - CC.demanda] : valores[c], formato: 'entero', aspecto: 'total' })
  }

  // ---- el resultado
  h.fila(RE.fila - 1, 0, ['Un año de esta red, MM$', null], { aspecto: 'encabezado' })
  const de = (k: (typeof LINEAS)[number]) => ref(RE.fila + LINEAS.indexOf(k), 1)
  const formulas: Record<(typeof LINEAS)[number], string> = {
    ventas: ref(totales, ES.venta),
    contribucion: ref(totales, ES.margen),
    transporte: ref(totales, ES.transporte),
    entrada: ref(totales, ES.entrada),
    arriendo: ref(totalFamilia, CC.arriendo),
    fijo: ref(totalFamilia, CC.fijo),
    manejo: ref(totalFamilia, CC.manejo),
    inventario: `${ref(totales, ES.inventario)}+${ref(totalFamilia, CC.inventario)}`,
    mantener: `s_mantener*${de('inventario')}`,
    logistica: `${de('transporte')}+${de('entrada')}+${de('arriendo')}+${de('fijo')}+${de('manejo')}+${de('mantener')}`,
    resultado: `${de('contribucion')}-${de('logistica')}`,
    ventaPerdida: ref(totales, ES.perdida),
  }
  LINEAS.forEach((k, i) => h.fila(RE.fila + i, 0, [NOMBRES_LINEA[k], { f: formulas[k], v: r[k], formato: 'uno' }], { aspecto: k === 'resultado' || k === 'logistica' ? 'total' : 'normal' }))
  return h
}

/** El factor z que usó la tienda: sus días de seguridad sobre la desviación. */
function zDe(a: Atencion, s: Supuestos, porDistancia: boolean): number {
  const viaje = a.diasEntrega - s.preparacion
  const desviacion = Math.sqrt(s.cv_diario ** 2 * (a.diasEntrega + a.diasPedido) + (s.cv_viaje * viaje) ** 2)
  return porDistancia ? a.diasSeguridad / desviacion : s.seguridad_dias / desviacion
}

const deEscenario = (hoja: string, k: (typeof LINEAS)[number]) => `${hoja}!$B$${RE.fila + LINEAS.indexOf(k) + 1}`

/** El flujo de caja de las dos decisiones, una bajo la otra. */
function hojaFlujo(s: Supuestos, stock: Evaluacion, centros: Evaluacion): { hoja: Hoja; van: string[]; tir: string[] } {
  const h = new Hoja('Flujo')
  const n = centros.flujo.length - 1
  h.anchos = [44, ...Array<number>(n + 1).fill(12)]
  h.fijas = [0, 1]
  h.poner(0, 0, { v: 'Flujo de caja, MM$ corrientes', aspecto: 'titulo' })
  const van: string[] = []
  const tir: string[] = []
  const bloque = (f0: number, titulo: string, e: Evaluacion, de: string, a: string, conObra: boolean) => {
    const filas = abrirFlujo(e, s)
    h.fila(f0, 0, [titulo, ...filas.map((x) => ({ v: x.anio, formato: 'entero' as const }))], { aspecto: 'encabezado' })
    const F = { operacion: f0 + 4, depreciacion: f0 + 5, impuesto: f0 + 6, inversion: f0 + 7, puesta: f0 + 8, capital: f0 + 9, flujo: f0 + 10, descontado: f0 + 11, acumulado: f0 + 12 }
    const mejora = ref(f0 + 1, 1, true)
    const inversion = ref(f0 + 2, 1, true)
    const capital = ref(f0 + 3, 1, true)
    h.fila(f0 + 1, 0, ['Mejora de un año, a precios de hoy', { f: `${deEscenario(a, 'resultado')}-${deEscenario(de, 'resultado')}`, v: e.mejoraAnual, formato: 'uno' }])
    const nuevos = `SUM(${rango('Centros', CE.fila + 1, CE.nueva, CE.fila + NC - 1, CE.nueva)})`
    const m2Nuevos = `SUM(Nueva!$${letra(CC.m2)}$${CC.fila + 2}:$${letra(CC.m2)}$${CC.fila + NC})`
    h.fila(f0 + 2, 0, ['Inversión', { f: conObra ? `(s_capex_fijo*${nuevos}+s_capex_m2*${m2Nuevos})*s_uf/1000000*(1+s_contingencia)` : '0', v: e.inversion, formato: 'uno' }])
    h.fila(f0 + 3, 0, ['Más inventario', { f: `${deEscenario(a, 'inventario')}-${deEscenario(de, 'inventario')}`, v: e.capitalTrabajo, formato: 'uno' }])
    const lineas: [string, number, (i: number) => string | null, (i: number) => number][] = [
      ['Mejora de la operación', F.operacion, (i) => (i ? `${mejora}*((1+s_crecimiento)*(1+s_inflacion))^${i}${i === 1 && conObra ? '*s_rampa' : ''}` : null), (i) => filas[i].operacion],
      ['Depreciación (no es plata: baja el impuesto)', F.depreciacion, (i) => (i ? `${inversion}/${n}` : null), (i) => filas[i].depreciacion],
      ['Impuesto', F.impuesto, (i) => (i ? `-(${ref(F.operacion, i + 1)}-${ref(F.depreciacion, i + 1)})*s_impuesto` : `-${ref(F.puesta, 1)}*s_impuesto`), (i) => filas[i].impuesto],
      ['Inversión', F.inversion, (i) => (i ? null : `-${inversion}`), (i) => filas[i].inversion],
      ['Puesta en marcha', F.puesta, (i) => (i ? null : conObra ? `-s_puesta_en_marcha*${nuevos}` : '0'), (i) => filas[i].puesta],
      ['Inventario (vuelve al final)', F.capital, (i) => (i === 0 ? `-${capital}` : i === n ? capital : null), (i) => filas[i].capital],
      [
        'Flujo de caja',
        F.flujo,
        (i) => `${ref(F.operacion, i + 1)}+${ref(F.impuesto, i + 1)}+${ref(F.inversion, i + 1)}+${ref(F.puesta, i + 1)}+${ref(F.capital, i + 1)}`,
        (i) => filas[i].flujo,
      ],
      ['Flujo descontado', F.descontado, (i) => `${ref(F.flujo, i + 1)}/(1+s_tasa)^${i}`, (i) => filas[i].descontado],
      ['Acumulado sin descontar', F.acumulado, (i) => (i ? `${ref(F.acumulado, i)}+${ref(F.flujo, i + 1)}` : ref(F.flujo, 1)), (i) => filas[i].acumulado],
    ]
    for (const [nombre, f, formula, valor] of lineas)
      h.fila(
        f,
        0,
        [
          nombre,
          ...filas.map((_, i): Celda => {
            const x = formula(i)
            return x === null ? { v: 0, formato: 'uno' } : { f: x, v: valor(i), formato: 'uno' }
          }),
        ],
        { aspecto: f === F.flujo ? 'total' : 'normal' },
      )
    const r = f0 + 14
    const flujos = `${ref(F.flujo, 2)}:${ref(F.flujo, n + 1)}`
    h.fila(r, 0, ['Valor actual neto (VAN)', { f: `NPV(s_tasa,${flujos})+${ref(F.flujo, 1)}`, v: e.van, formato: 'uno' }], { aspecto: 'clave' })
    h.fila(r + 1, 0, ['Tasa interna de retorno (TIR)', { f: `IFERROR(IRR(${ref(F.flujo, 1)}:${ref(F.flujo, n + 1)},0.2),"no tiene")`, v: e.tir ?? 'no tiene', formato: 'pct' }], { aspecto: 'clave' })
    van.push(`Flujo!$B$${r + 1}`)
    tir.push(`Flujo!$B$${r + 2}`)
    return r + 4
  }
  const sigue = bloque(2, '1. Repartir el stock según la distancia', stock, 'Hoy', 'Base', false)
  bloque(sigue, '2. Abrir los centros nuevos', centros, 'Base', 'Nueva', true)
  return { hoja: h, van, tir }
}

function hojaResumen(p: Proyecto, hoy: Resultado, van: string[], tir: string[]): Hoja {
  const h = new Hoja('Resumen')
  const nuevos = nombresDe(p.opcion.centros)
  h.anchos = [52, 18, 18, 18]
  h.poner(0, 0, { v: 'Mostrador: ¿conviene abrir otro centro de distribución?', aspecto: 'titulo' })
  h.poner(1, 0, { v: 'Caso DEMO: Casa Coigüe es una cadena inventada de 37 tiendas. Distancias, puertos y costos salen de fuentes públicas (hoja Supuestos).', aspecto: 'nota' })
  h.poner(2, 0, { v: `Red evaluada: Santiago con ${nuevos.join(', ')}. Para probar otra, cambia la columna Nueva de la hoja Centros.`, aspecto: 'nota' })
  h.fila(4, 0, ['Las dos decisiones', 'VAN, MM$', 'TIR', 'Mejora al año, MM$'], { aspecto: 'encabezado' })
  const mejora = (de: string, a: string) => `${deEscenario(a, 'resultado')}-${deEscenario(de, 'resultado')}`
  h.fila(5, 0, ['1. Repartir el stock según la distancia', { f: van[0], v: p.soloStock.van, formato: 'entero' }, { f: tir[0], v: p.soloStock.tir ?? 'no tiene', formato: 'pct' }, { f: mejora('Hoy', 'Base'), v: p.soloStock.mejoraAnual, formato: 'entero' }])
  h.fila(6, 0, ['2. Abrir los centros nuevos', { f: van[1], v: p.opcion.evaluacion.van, formato: 'entero' }, { f: tir[1], v: p.opcion.evaluacion.tir ?? 'no tiene', formato: 'pct' }, { f: mejora('Base', 'Nueva'), v: p.opcion.evaluacion.mejoraAnual, formato: 'entero' }])
  h.fila(7, 0, ['Las dos', { f: 'B6+B7', v: p.total.van, formato: 'entero' }, null, { f: 'D6+D7', v: p.total.mejoraAnual, formato: 'entero' }], { aspecto: 'total' })
  h.fila(9, 0, ['Un año, MM$', 'Hoy', 'Con el stock repartido', 'Con los centros nuevos'], { aspecto: 'encabezado' })
  const nueva = p.opcion.resultado
  LINEAS.forEach((k, i) =>
    h.fila(10 + i, 0, [NOMBRES_LINEA[k], ...([['Hoy', hoy], ['Base', p.base], ['Nueva', nueva]] as const).map(([hoja, r]): Celda => ({ f: deEscenario(hoja, k), v: r[k], formato: 'entero' }))], { aspecto: k === 'resultado' || k === 'logistica' ? 'total' : 'normal' }),
  )
  const f = 10 + LINEAS.length
  h.fila(f, 0, [
    'Costo logístico, % de la venta',
    ...['B', 'C', 'D'].map((c, i): Celda => {
      const r = [hoy, p.base, nueva][i]
      return { f: `${c}${11 + LINEAS.indexOf('logistica')}/${c}${11 + LINEAS.indexOf('ventas')}`, v: r.logistica / r.ventas, formato: 'pct2' }
    }),
  ])
  return h
}

function hojaRedes(opciones: Opcion[]): Hoja {
  const h = new Hoja('Las 512 redes')
  h.anchos = [70, 12, 14, 12, 16, 18, 16, 16]
  h.fijas = [3, 1]
  h.poner(0, 0, { v: 'Las 512 redes, de la que más vale a la que menos', aspecto: 'titulo' })
  h.poner(1, 0, { v: 'Valores calculados por la app con estos supuestos; esta hoja no tiene fórmulas.', aspecto: 'nota' })
  h.fila(2, 0, ['Centros nuevos', 'Cuántos', 'VAN, MM$', 'TIR', 'Inversión, MM$', 'Más inventario, MM$', 'Mejora al año, MM$', 'Logística, % venta'], { aspecto: 'encabezado' })
  const orden = [...opciones].sort((a, b) => b.evaluacion.van - a.evaluacion.van)
  orden.forEach((o, i) => {
    const e = o.evaluacion
    h.fila(3 + i, 0, [
      nombresDe(o.centros).join(', ') || 'Ninguno: solo Santiago',
      { v: o.centros.length - 1, formato: 'entero' },
      { v: e.van, formato: 'entero' },
      { v: e.tir, formato: 'pct' },
      { v: e.inversion + e.puestaEnMarcha, formato: 'entero' },
      { v: e.capitalTrabajo, formato: 'entero' },
      { v: e.mejoraAnual, formato: 'entero' },
      { v: o.resultado.logistica / o.resultado.ventas, formato: 'pct2' },
    ])
  })
  return h
}

function hojaSensibilidad(palancas: Palanca[], van: number): Hoja {
  const h = new Hoja('Sensibilidad')
  h.anchos = [56, 22, 12, 12, 16, 16, 14]
  h.fijas = [3, 1]
  h.poner(0, 0, { v: 'Qué supuesto mueve más el VAN de los centros nuevos', aspecto: 'titulo' })
  h.poner(1, 0, { v: `Valores calculados por la app, moviendo un supuesto a la vez. VAN de partida: ${Math.round(van).toLocaleString('es-CL')} MM$.`, aspecto: 'nota' })
  h.fila(2, 0, ['Supuesto', 'Unidad', 'Mínimo', 'Máximo', 'VAN con el mínimo', 'VAN con el máximo', 'Recorrido'], { aspecto: 'encabezado' })
  palancas.forEach((p, i) => {
    const formato = p.unidad.startsWith('%') ? 'pct2' : p.max >= 100 ? 'entero' : 'dos'
    h.fila(3 + i, 0, [p.nombre, p.unidad, { v: p.min, formato }, { v: p.max, formato }, { v: p.vanMin, formato: 'entero' }, { v: p.vanMax, formato: 'entero' }, { v: Math.abs(p.vanMax - p.vanMin), formato: 'entero' }])
  })
  return h
}

export function hojasModelo(p: Proyecto, hoy: Resultado, tablaHoy: Tabla, opciones: Opcion[], palancas: Palanca[]): { hojas: Hoja[]; nombres: Record<string, string> } {
  const s = p.tabla.s
  const nombres: Record<string, string> = {}
  const nueva = evaluar(p.tabla, p.opcion.centros, hoy.m2[0])
  const m2Hoy = { ref: `Hoy!$${letra(CC.m2)}$${CC.fila + 1}`, v: hoy.m2[0] }
  const { hoja: flujo, van, tir } = hojaFlujo(s, p.soloStock, p.opcion.evaluacion)
  const hojas = [
    hojaResumen(p, hoy, van, tir),
    hojaSupuestos(s, nombres),
    flujo,
    hojaCentros(p.tabla, p.opcion.centros),
    hojaTiendas(),
    hojaFamilias(p.tabla),
    hojaEscenario('Hoy', 'Hoy: un centro y el mismo stock en todas las tiendas', tablaHoy, hoy, false, CE.hoy),
    hojaEscenario('Base', 'Un centro, con el stock según la distancia', p.tabla, p.base, p.stock, CE.hoy),
    hojaEscenario('Nueva', 'La red nueva', p.tabla, nueva, p.stock, CE.nueva, m2Hoy),
    hojaSensibilidad(palancas, p.opcion.evaluacion.van),
    hojaRedes(opciones),
  ]
  return { hojas, nombres }
}

export function modeloExcel(p: Proyecto, hoy: Resultado, tablaHoy: Tabla, opciones: Opcion[], palancas: Palanca[]): Uint8Array {
  const { hojas, nombres } = hojasModelo(p, hoy, tablaHoy, opciones, palancas)
  return libro(hojas, nombres)
}
