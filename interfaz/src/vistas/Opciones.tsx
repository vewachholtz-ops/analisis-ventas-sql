// Las 512 redes comparadas: todas en un gráfico, los nueve lugares para un segundo centro, por qué no conviene seguir
// sumando y las diez mejores en una tabla.
import * as Plot from '@observablehq/plot'
import { MapPinned } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { CANDIDATOS, CASO, type Supuestos, nombresDe } from '../caso/datos'
import { cambiar, consultaDe, proyectoDe, useCaso } from '../caso/estado'
import { type Opcion, promedio } from '../caso/modelo'
import { anios, lista, millones, mm, porciento } from '../caso/textos'
import { Grafico } from '../componentes/Grafico'
import { Boton } from '../componentes/ui'
import { enteros, NB, numero, pct } from '../lib/formato'
import { color } from '../lib/tema'
import { cn } from '../lib/utiles'
import { acomodar } from '../mapa/acomodar'
import { Bloque, Cuadro, Encabezado, Siguiente, TablaAncha } from './piezas'

const nombre = (o: Opcion) => (o.mascara ? lista(nombresDe(o.centros)) : 'Solo Santiago, como hoy')
/** Lleva la red al mapa, con el stock según la distancia. */
function alMapa(o: Opcion, supuestos: Supuestos) {
  const e = { mascara: o.mascara, stock: true, supuestos }
  cambiar(e)
  location.hash = `#mapa${consultaDe(e)}`
}

export function Opciones() {
  const d = useCaso()
  const redes = d.opcionesStock
  const mejor = d.mejorConStock
  const ganan = redes.filter((o) => o.evaluacion.van > 0.5).length
  const ordenadas = useMemo(() => [...redes].sort((a, b) => b.evaluacion.van - a.evaluacion.van || a.centros.length - b.centros.length), [redes])
  const solos = CANDIDATOS.map((_, i) => redes[1 << i])
  const mejores = useMemo(() => Array.from({ length: CASO.centros.length }, (_, n) => ordenadas.find((o) => o.centros.length === n + 1)!), [ordenadas])
  const titulo = !mejor.mascara
    ? 'Con estos supuestos, ninguna red con más centros vale más que la de hoy'
    : `De 511 redes con más centros, solo ${ganan} ${ganan === 1 ? 'vale' : 'valen'} más que la de hoy, y la mejor abre ${lista(nombresDe(mejor.centros))}`
  const positivos = solos.filter((o) => o.evaluacion.van > 0)
  const segundos = [...solos].sort((a, b) => b.evaluacion.van - a.evaluacion.van)
  const costo = (o: Opcion, que: 'mover' | 'tener') => {
    const r = o.resultado
    return (que === 'mover' ? r.transporte + r.entrada : r.arriendo + r.fijo + r.manejo + r.mantener) / r.ventas
  }
  const tercero = mejores[2]
  return (
    <>
      <Encabezado titulo={titulo}>
        Nueve ciudades posibles dan 512 combinaciones. Cada una se calcula completa: qué centro de distribución atiende a cada tienda, por qué puerto entra lo importado, cuántos metros necesita cada bodega y cuánto stock se
        repite. Todas parten del mismo arreglo previo, el stock según la distancia, que ya deja {millones(proyectoDe(d).soloStock.van)} sin obras.
      </Encabezado>

      <Bloque
        titulo="Cada centro de más corre la nube hacia la pérdida"
        texto="Cada punto es una red, en la fila de cuántos centros abre. A la derecha de la línea, crea valor. Toca un punto para ver su detalle."
      >
        <Nube redes={redes} mejor={mejor} alMapa={(o) => alMapa(o, d.supuestos)} />
      </Bloque>

      <div className="grid gap-x-10 lg:grid-cols-2">
        <Bloque
          titulo={
            positivos.length ? `Un segundo centro se paga en ${lista(positivos.map((o) => nombresDe(o.centros)[0]))}, y en ninguna otra parte` : 'Ningún segundo centro se paga'
          }
          texto={`${nombresDe(segundos[0].centros)[0]} está al lado del puerto de San Vicente y a medio camino de las tiendas del sur. En el norte hay pocas tiendas y el arriendo es más caro.`}
        >
          <Cuadro nota="VAN de abrir un solo centro más, en millones de pesos. De norte a sur.">
            <Solos opciones={solos} />
          </Cuadro>
        </Bloque>
        <Bloque
          titulo="El tercer centro ahorra camiones, pero ya no alcanza a pagarse"
          texto={`Pasar de uno a dos centros baja el costo logístico de ${porciento(costo(mejores[0], 'mover') + costo(mejores[0], 'tener'), 2)} a ${porciento(costo(mejores[1], 'mover') + costo(mejores[1], 'tener'), 2)} de la venta. El tercero (${nombresDe(tercero.centros)[0]}) lo deja en ${porciento(costo(tercero, 'mover') + costo(tercero, 'tener'), 2)} y pide otra inversión completa.`}
        >
          <Cuadro nota="Costo logístico como porcentaje de la venta, en la mejor red con esa cantidad de centros.">
            <Curva mejores={mejores.slice(0, 7)} />
          </Cuadro>
        </Bloque>
      </div>

      <Bloque titulo="Las diez mejores, con sus números" texto="La fila gris es el punto de comparación: seguir solo con Santiago.">
        <TablaAncha etiqueta="Las diez mejores redes">
          <table className="cifras w-full text-[15px]">
            <thead>
              <tr className="border-b text-[13.5px] text-tinta-suave">
                {['Centros nuevos', 'VAN, MM$', 'TIR', 'Se recupera en', 'Inversión, MM$', 'Días para reponer', 'Logística, % venta'].map((t, i) => (
                  <th key={t} className={cn('px-4 py-2.5 align-bottom font-medium whitespace-nowrap', i ? 'text-right' : 'text-left')}>
                    {t}
                  </th>
                ))}
                <th className="w-px px-2">
                  <span className="sr-only">Ver en el mapa</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ordenadas.slice(0, 10).map((o) => {
                const e = o.evaluacion
                const r = o.resultado
                return (
                  <tr key={o.mascara} className={cn('border-b last:border-0', o === mejor && o.mascara && 'bg-vial/18 font-semibold', !o.mascara && 'bg-hundida')}>
                    <th className="px-4 py-2.5 text-left font-[inherit] font-semibold">{nombre(o)}</th>
                    <td className={cn('px-4 text-right whitespace-nowrap', e.van < -0.5 && 'text-baya')}>{mm(e.van)}</td>
                    <td className="px-4 text-right whitespace-nowrap">{e.tir === null ? '—' : porciento(e.tir)}</td>
                    <td className="px-4 text-right whitespace-nowrap">{e.recuperacion === null ? '—' : anios(e.recuperacion)}</td>
                    <td className="px-4 text-right whitespace-nowrap">{o.mascara ? mm(e.inversion + e.puestaEnMarcha) : '—'}</td>
                    <td className="px-4 text-right whitespace-nowrap">{numero(promedio(r, 'diasEntrega'), 2)}</td>
                    <td className="px-4 text-right whitespace-nowrap">{porciento(r.logistica / r.ventas, 2)}</td>
                    <td className="px-2">
                      <Boton variante="fantasma" tamano="sm" onClick={() => alMapa(o, d.supuestos)} aria-label={`Ver en el mapa: ${nombre(o)}`}>
                        <MapPinned aria-hidden />
                        Mapa
                      </Boton>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TablaAncha>
      </Bloque>

      <Siguiente
        titulo={mejor.mascara ? `${lista(nombresDe(mejor.centros))} gana. Falta ver si aguanta` : 'Con estos supuestos no conviene abrir nada'}
        texto="El caso de negocio muestra el flujo de caja, qué supuestos lo mueven y en cuántos futuros deja de convenir."
        href={`#negocio${consultaDe(d)}`}
        boton="Ver el caso de negocio"
      />
    </>
  )
}

// ---------------------------------------------------------------- las 512, por cantidad de centros

function Nube({ redes, mejor, alMapa: ver }: { redes: Opcion[]; mejor: Opcion; alMapa: (o: Opcion) => void }) {
  const [ancho, setAncho] = useState(0)
  const medir = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const o = new ResizeObserver(() => setAncho(el.clientWidth))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  const [elegida, setElegida] = useState<number>(mejor.mascara || 1)
  const [sobre, setSobre] = useState<number | null>(null)
  const [izq, der, arriba, fila] = [ancho < 560 ? 34 : 104, 14, 24, 45]
  const n = CASO.centros.length - 1
  const alto = arriba + fila * n + 26
  const { filas, desde, hasta } = useMemo(() => {
    const vans = redes.map((o) => o.evaluacion.van)
    const [a, b] = [Math.min(...vans), Math.max(...vans, 1000) * 1.12]
    const w = Math.max(100, ancho - izq - der)
    return {
      desde: a,
      hasta: b,
      filas: Array.from({ length: n }, (_, i) =>
        acomodar(
          redes.filter((o) => o.centros.length === i + 2),
          w,
          fila - 5,
          3,
          a,
          b,
        ),
      ),
    }
  }, [redes, ancho, izq, n])
  const x = (v: number) => izq + 3 + ((v - desde) / (hasta - desde)) * (ancho - izq - der - 6)
  const marcas = (ancho < 420 ? [-40000, -20000, 0] : [-40000, -30000, -20000, -10000, 0]).filter((v) => v > desde)
  const o = redes[sobre ?? elegida]
  const e = o.evaluacion
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <Cuadro nota="VAN de los centros nuevos, en millones de pesos.">
        <div ref={medir}>
          {ancho > 0 && (
            <svg width={ancho} height={alto} className="block" role="img" aria-label={`Las 511 redes con más de un centro según su VAN. ${redes.filter((q) => q.evaluacion.van > 0.5).length} son positivas.`} onPointerLeave={() => setSobre(null)}>
              {marcas.map((v) => (
                <g key={v}>
                  <line x1={x(v)} x2={x(v)} y1={arriba - 4} y2={alto - 22} stroke={v ? 'var(--grilla)' : 'var(--tinta)'} strokeWidth={v ? 1 : 1.4} />
                  <text x={x(v)} y={alto - 6} textAnchor="middle" fontSize={13} fill="var(--tinta-tenue)">
                    {v ? `−${enteros(-v)}` : '0'}
                  </text>
                </g>
              ))}
              <text x={x(0) - 7} y={arriba - 10} textAnchor="end" fontSize={13} fill="var(--tinta-tenue)">
                destruye valor
              </text>
              {ancho > 560 && (
                <text x={x(0) + 7} y={arriba - 10} fontSize={13} fill="var(--tinta-tenue)">
                  crea
                </text>
              )}
              {filas.map((puntos, i) => (
                <g key={i} transform={`translate(${izq} ${arriba + i * fila + 2})`}>
                  <text x={-10} y={fila / 2} textAnchor="end" fontSize={14} fill="var(--tinta-suave)">
                    {i + 1}
                    {ancho >= 560 && (i ? ' centros' : ' centro')}
                  </text>
                  {puntos.map((p) => (
                    <circle
                      key={p.o.mascara}
                      cx={p.x}
                      cy={p.y}
                      r={3}
                      fill={p.o.evaluacion.van > 0.5 ? 'var(--dato)' : 'var(--contexto)'}
                      className="cursor-pointer"
                      onPointerEnter={() => setSobre(p.o.mascara)}
                      onClick={() => setElegida(p.o.mascara)}
                    />
                  ))}
                  {puntos
                    .filter((p) => p.o.mascara === (sobre ?? elegida))
                    .map((p) => (
                      <circle key="elegida" cx={p.x} cy={p.y} r={6} fill="var(--vial)" stroke="var(--tinta)" strokeWidth={1.8} pointerEvents="none" />
                    ))}
                </g>
              ))}
            </svg>
          )}
        </div>
      </Cuadro>
      <div className="rounded-lg border bg-superficie p-5" aria-live="polite">
        <p className="text-[14px] text-tinta-tenue">{o === mejor ? 'La mejor de todas' : e.van > 0 ? 'Crea valor' : 'Destruye valor'}</p>
        <h3 className="letrero mt-0.5 text-[1.5rem]">{nombre(o)}</h3>
        <dl className="cifras mt-3 text-[15px]">
          {(
            [
              ['VAN', millones(e.van)],
              ['TIR', e.tir === null ? 'no tiene' : porciento(e.tir)],
              ['Inversión', millones(e.inversion + e.puestaEnMarcha)],
              ['Más resultado al año', millones(e.mejoraAnual)],
              ['Días para reponer', numero(promedio(o.resultado, 'diasEntrega'), 1)],
              ['Productos disponibles', porciento(promedio(o.resultado, 'disponibilidad'))],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-t py-1.5">
              <dt className="text-tinta-suave">{k}</dt>
              <dd className={cn('text-right font-semibold whitespace-nowrap', v.startsWith('−') && 'text-baya')}>{v}</dd>
            </div>
          ))}
        </dl>
        <Boton className="mt-3 w-full justify-center" onClick={() => ver(redes[elegida])}>
          <MapPinned aria-hidden />
          Verla en el mapa
        </Boton>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- un solo centro más

function Solos({ opciones }: { opciones: Opcion[] }) {
  const dibujar = useCallback(
    (ancho: number) => {
      const filas = opciones.map((o) => ({ ciudad: nombresDe(o.centros)[0], van: o.evaluacion.van }))
      const mejor = Math.max(...filas.map((f) => f.van))
      const [min, max] = [Math.min(0, ...filas.map((f) => f.van)), Math.max(0, mejor)]
      const aire = (max - min) * (ancho < 420 ? 0.3 : 0.16)
      return Plot.plot({
        width: ancho,
        height: 330,
        style: { fontSize: '14px', fontFamily: 'inherit', overflow: 'visible' },
        marginLeft: 104,
        marginRight: 6,
        marginTop: 2,
        marginBottom: 4,
        x: { axis: null, domain: [min - aire, max + aire] },
        y: { label: null, domain: filas.map((f) => f.ciudad), tickSize: 0, padding: 0.3 },
        marks: [
          Plot.barX(filas, { x: 'van', y: 'ciudad', fill: (f) => (f.van === mejor && f.van > 0 ? color('vial') : f.van > 0 ? color('dato') : color('contexto')) }),
          Plot.ruleX([0], { stroke: color('eje') }),
          ...[true, false].map((gana) =>
            Plot.text(
              filas.filter((f) => f.van >= 0 === gana),
              { x: 'van', y: 'ciudad', text: (f) => mm(f.van), dx: gana ? 7 : -7, textAnchor: gana ? 'start' : 'end', fill: color('tinta'), fontWeight: 600 },
            ),
          ),
        ],
      })
    },
    [opciones],
  )
  return <Grafico dibujar={dibujar} etiqueta={`VAN de abrir un solo centro más: ${opciones.map((o) => `${nombresDe(o.centros)[0]} ${mm(o.evaluacion.van)}`).join(', ')} millones de pesos.`} />
}

// ---------------------------------------------------------------- cuántos centros

function Curva({ mejores }: { mejores: Opcion[] }) {
  const dibujar = useCallback(
    (ancho: number) => {
      const filas = mejores.flatMap((o) => {
        const r = o.resultado
        const n = o.centros.length
        const mover = (100 * (r.transporte + r.entrada)) / r.ventas
        const tener = (100 * (r.arriendo + r.fijo + r.manejo + r.mantener)) / r.ventas
        return [
          { n, que: 'Total', v: mover + tener },
          { n, que: 'Mover la mercadería', v: mover },
          { n, que: 'Tener centros y stock', v: tener },
        ]
      })
      const minimo = filas.filter((f) => f.que === 'Total').reduce((a, b) => (b.v < a.v - 0.005 ? b : a))
      const tonos: Record<string, string> = { Total: color('tinta'), 'Mover la mercadería': color('dato'), 'Tener centros y stock': color('tinta-tenue') }
      const ultimo = Math.max(...filas.map((f) => f.n))
      return Plot.plot({
        width: ancho,
        height: 330,
        style: { fontSize: '14px', fontFamily: 'inherit', overflow: 'visible' },
        marginLeft: 40,
        marginRight: 20,
        marginTop: 20,
        marginBottom: 44,
        x: { label: 'centros en total', labelAnchor: 'center', labelArrow: 'none', domain: [0.8, ultimo + 0.2], ticks: ultimo - 1, tickFormat: (x: number) => (Number.isInteger(x) ? String(x) : ''), tickSize: 0, labelOffset: 38 },
        y: { label: null, domain: [0, 10.5], ticks: [0, 2, 4, 6, 8, 10], tickFormat: (y: number) => pct(y, 0), tickSize: 0 },
        marks: [
          Plot.gridY([2, 4, 6, 8, 10], { stroke: color('grilla'), strokeOpacity: 1 }),
          Plot.ruleY([0], { stroke: color('eje') }),
          Plot.line(filas, { x: 'n', y: 'v', stroke: (f) => tonos[f.que], z: 'que', strokeWidth: (f: { que: string }) => (f.que === 'Total' ? 3 : 2.2) }),
          Plot.dot([minimo], { x: 'n', y: 'v', r: 7, fill: color('vial'), stroke: color('tinta'), strokeWidth: 2 }),
          Plot.text([minimo], { x: 'n', y: 'v', text: (f) => pct(f.v, 2), dy: -18, fill: color('tinta'), fontWeight: 700 }),
          Plot.text(
            [
              { x: ultimo, y: filas.find((f) => f.n === ultimo && f.que === 'Total')!.v, s: 'Total', dy: -14 },
              { x: ultimo, y: filas.find((f) => f.n === ultimo && f.que === 'Tener centros y stock')!.v, s: 'Tener centros y stock', dy: 0 },
              { x: ultimo, y: filas.find((f) => f.n === ultimo && f.que === 'Mover la mercadería')!.v, s: 'Mover la mercadería', dy: 0 },
            ],
            { x: 'x', y: (f: { y: number; s: string }) => f.y + (f.s === 'Mover la mercadería' ? -0.75 : f.s === 'Total' ? 0.62 : 0.62), text: 's', textAnchor: 'end', fill: color('tinta'), fontWeight: 600 },
          ),
          Plot.tip(filas, Plot.pointerX({ x: 'n', y: 'v', filter: (f: { que: string }) => f.que === 'Total', title: (f: { n: number }) => [`${f.n} ${f.n === 1 ? 'centro' : 'centros'}`, ...filas.filter((g) => g.n === f.n).map((g) => `${g.que}: ${pct(g.v, 2)}`)].join('\n'), fontSize: 13.5 })),
        ],
      })
    },
    [mejores],
  )
  return <Grafico dibujar={dibujar} etiqueta={`Costo logístico según la cantidad de centros. Mover la mercadería baja y tener centros sube; el total es mínimo con ${NB}2 o 3.`} />
}
