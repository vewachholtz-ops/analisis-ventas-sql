// La primera vista: Chile en 3D con todo saliendo de Santiago, y una pregunta: dónde conviene una segunda bodega. Abajo
// están las ciudades con lo que ganaría o perdería cada una; al elegir una, el mapa muestra a quién atendería y el panel
// explica para qué serviría, qué deja cada año y si alcanza a pagarse.
import { Compass, House, Minus, Play, Plus, X } from 'lucide-react'
import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from 'react'
import { CASO } from '../caso/datos'
import { cambiar, type Derivado, elegidas, elegir, sumar, useCaso, valorSola } from '../caso/estado'
import { DIA_CIERRE, type EfectoCierre, INICIO } from '../caso/estres'
import { pedirEstres, useCalculo } from '../caso/hilo'
import { mejorCiudad } from '../caso/porque'
import { ganaria, titular } from '../caso/relato'
import { dias, mm, millones, porciento } from '../caso/textos'
import { Boton } from '../componentes/ui'
import { NB, numero } from '../lib/formato'
import { cn, useMedia } from '../lib/utiles'
import { Elegir } from '../mapa/Elegir'
import { type Cosa, Lienzo, type Mando } from '../mapa/Lienzo'
import { PorQue } from '../mapa/PorQue'
import { Viaje } from './Viaje'

const SAN_ANTONIO = CASO.puertos.findIndex((p) => p.id === 'SAI')
/** A qué altura de la pantalla queda la franja de Chile en la vista inicial, de 0 a 1. */
const FRANJA = 0.57
const igual = (a: Cosa | null, b: Cosa | null) => a?.tipo === b?.tipo && a?.i === b?.i

export function Mapa() {
  const d = useCaso()
  const mando = useRef<Mando | null>(null)
  const [mirada, setMirada] = useState<Cosa | null>(null)
  const [sobre, setSobre] = useState<Cosa | null>(null)
  const [globo, setGlobo] = useState<[number, number] | null>(null)
  const [estado, setEstado] = useState<'cargando' | 'listo' | { error: string }>('cargando')
  const [cierre, setCierre] = useState<number | null>(null)
  const [viaje, setViaje] = useState<number | null>(null)
  const actuales = elegidas(d)
  const [quiereCombinar, setCombina] = useState(actuales.length > 1)
  const combina = quiereCombinar && actuales.length > 0
  const ancha = useMedia('(min-width: 64rem)')
  // con la explicación abierta en una ventana baja no sobra ni una línea
  const apretado = useMedia('(min-width: 64rem) and (max-height: 800px)') && actuales.length > 0
  const sinMapa = typeof estado === 'object'

  // el mapa se corre para que Chile quede al medio de lo que dejan libre el texto de arriba y el panel de abajo
  const [todo, portada, abajo] = [useRef<HTMLDivElement>(null), useRef<HTMLElement>(null), useRef<HTMLDivElement>(null)]
  const [sube, setSube] = useState(0)
  useLayoutEffect(() => {
    if (!ancha || !portada.current || !abajo.current || !todo.current) return setSube(0)
    const medir = () => {
      const [t, p, a] = [todo.current!, portada.current!, abajo.current!].map((x) => x.getBoundingClientRect())
      setSube(Math.round(Math.max(-30, Math.min(280, t.height * FRANJA - (p.bottom - t.top + a.top - t.top) / 2))))
    }
    const o = new ResizeObserver(medir)
    for (const x of [todo, portada, abajo]) o.observe(x.current!)
    return () => o.disconnect()
  }, [ancha, viaje === null])

  const alElegir = (id: string) => {
    if (combina) sumar(id)
    else elegir(id)
    setMirada(null)
    // en el teléfono la lista queda más abajo que la explicación
    if (!ancha) scrollTo({ top: 0, behavior: 'smooth' })
  }
  const pasar = (c: Cosa | null, x = 0, y = 0) => {
    if (!igual(c, sobre)) setSobre(c)
    setGlobo(c && x ? [x, y] : null)
  }
  const tocar = (c: Cosa | null) => {
    setGlobo(null)
    if (c?.tipo === 'centro' && !d.red.centros.includes(c.i)) alElegir(CASO.centros[c.i].id)
    else setMirada(c)
  }
  const viajar = (i: number | null) => {
    if (viaje === null && i !== null) {
      // el viaje cuenta cómo es hoy
      setMirada(null)
      setCierre(null)
      cambiar({ mascara: 0, stock: false })
    }
    if (i === null) mando.current?.irA(null)
    setViaje(i)
  }
  const controles = <Controles mando={mando} />

  return (
    <div ref={todo} className="relative lg:h-[calc(100dvh-3.5rem)] lg:min-h-[590px] lg:overflow-hidden">
      <div className={`sticky top-14 z-0 ${sinMapa ? 'h-44' : 'h-[50dvh] min-h-[320px] md:h-[42dvh] md:min-h-[300px]'} overflow-hidden bg-linear-to-b from-[#a9c6d3] to-[#dfeaed] lg:absolute lg:inset-0 lg:h-auto dark:from-[#060d16] dark:to-[#0c1a28]`}>
        {sinMapa ? (
          <div role="alert" className="flex h-full flex-col items-center justify-center px-8 text-center text-[15px]">
            <p>{estado.error}</p>
            <p className="text-tinta-suave">Los números de esta página y el resto del caso funcionan igual.</p>
          </div>
        ) : (
          <Lienzo
            d={d}
            elegida={mirada}
            sobre={sobre}
            alPasar={pasar}
            alTocar={tocar}
            mando={mando}
            detenido={cierre === null ? null : SAN_ANTONIO}
            corrido={[0, sube]}
            alEstarListo={(error) => setEstado(error ? { error } : 'listo')}
          />
        )}
        {estado === 'cargando' && (
          <p role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center text-[15px] text-tinta-suave">
            Levantando la cordillera…
          </p>
        )}
        {sobre && globo && <Globo d={d} c={sobre} en={globo} />}
        {!sinMapa && <div className="absolute right-3 bottom-3 lg:hidden">{controles}</div>}
      </div>

      {/* en una ventana mediana, la lista de ciudades va al lado de la explicación; en el teléfono, debajo */}
      <div className="relative z-10 flex flex-col gap-6 bg-fondo px-4 pt-5 pb-10 md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:grid-rows-[repeat(4,auto)_1fr] md:max-lg:gap-x-9 md:max-lg:px-6 lg:pointer-events-none lg:absolute lg:inset-0 lg:block lg:bg-transparent lg:p-0">
        {viaje !== null ? (
          <Viaje d={d} i={viaje} ir={viajar} mando={mando} />
        ) : (
          <>
            <Portada
              caja={portada}
              d={d}
              alMejor={() => {
                const id = mejorCiudad(d)
                if (id) alElegir(id)
              }}
            />
            {cierre !== null || mirada ? (
              <aside
                data-tapa
                aria-label={cierre !== null ? 'San Antonio detenido' : 'Detalle'}
                className="order-first rounded-lg border bg-superficie p-4 lg:pointer-events-auto lg:absolute lg:top-5 lg:right-5 lg:z-20 lg:max-h-[calc(100%-2.5rem)] lg:w-[318px] lg:overflow-y-auto lg:shadow-lg bajo:py-3"
              >
                {cierre !== null ? <Cierre d={d} duracion={cierre} setDuracion={setCierre} /> : mirada && <Ficha d={d} c={mirada} cerrar={() => setMirada(null)} alElegir={alElegir} />}
              </aside>
            ) : (
              <div data-tapa className="order-last flex flex-wrap gap-2 lg:pointer-events-auto lg:absolute lg:top-5 lg:right-5 lg:flex-col lg:items-end">
                {!actuales.length && !sinMapa && (
                  <Boton className="lg:bg-panel" onClick={() => viajar(0)}>
                    <Play aria-hidden />
                    El viaje de un contenedor
                  </Boton>
                )}
                <Boton className="lg:bg-panel" onClick={() => setCierre(14)}>
                  ¿Y si se detiene San Antonio?
                </Boton>
                {apretado && !sinMapa && controles}
              </div>
            )}
            <div ref={abajo} className="flex flex-col gap-6 md:max-lg:contents lg:absolute lg:inset-x-5 lg:bottom-5 lg:gap-3">
              {!sinMapa && !apretado && (
                <div className="order-last flex items-end justify-between gap-4 lg:order-first">
                  <div className="pointer-events-auto max-lg:hidden">{controles}</div>
                  <LeyendaDias />
                </div>
              )}
              <section data-tapa aria-label="Dónde abrir" className="grid gap-4 md:max-lg:contents lg:pointer-events-auto lg:rounded-lg lg:border lg:bg-panel lg:px-5 lg:pt-3.5 lg:pb-3 lg:backdrop-blur-md bajo:gap-3 bajo:pt-3">
                {/* con el puerto detenido se mira otra cosa: cuánto aguanta cada red */}
                {cierre !== null && <p className="text-[15px] font-semibold">Toca otra ciudad y mira cuánto aguanta esa red con San Antonio detenido.</p>}
                {actuales.length > 0 && cierre === null && <PorQue d={d} combina={combina} setCombina={setCombina} alElegir={alElegir} />}
                <Elegir className="md:max-lg:col-start-2 md:max-lg:row-start-1 md:max-lg:row-end-[-1]" d={d} combina={combina} conBarras={!actuales.length && cierre === null} sobre={sobre} alPasar={(c) => pasar(c)} alElegir={alElegir} alSeparar={() => setCombina(false)} />
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- la pregunta, o la respuesta de lo que se eligió

function Portada({
  caja,
  d,
  alMejor,
}: {
  caja: RefObject<HTMLElement | null>
  d: Derivado
  alMejor: () => void
}) {
  const t = titular(d)
  const hayMejor = mejorCiudad(d) !== null
  return (
    <section ref={caja} data-tapa className="lg:absolute lg:top-5 lg:left-5 lg:max-w-[min(44rem,calc(100%-19rem))]" aria-live="polite">
      <div className="lg:w-fit lg:rounded-lg lg:bg-panel lg:px-5 lg:pt-3.5 lg:pb-4 lg:backdrop-blur-md bajo:pt-2.5 bajo:pb-3">
        <h1 className="letrero text-[2.1rem] sm:text-[2.5rem] lg:text-[2.6rem] bajo:text-[2.3rem]">{t.titulo}</h1>
        <p className="mt-2 max-w-[56ch] text-[16.5px] leading-snug bajo:mt-1.5">{t.detalle}</p>
        {t.invita && <p className="mt-2 max-w-[56ch] text-[16.5px] leading-snug font-semibold bajo:mt-1.5">{t.invita}</p>}
        {t.invita && hayMejor && (
          <Boton variante="vial" className="mt-3 lg:pointer-events-auto bajo:mt-2.5" onClick={alMejor}>
            Ver dónde conviene más
          </Boton>
        )}
      </div>
    </section>
  )
}

function LeyendaDias() {
  return (
    <div className="text-[13.5px] text-tinta-suave lg:rounded-md lg:border lg:bg-panel lg:px-3 lg:py-1.5 lg:backdrop-blur-md" data-tapa>
      <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
        <span className="text-tinta">Cada barra del mapa es una tienda, y su alto, lo que demora su pedido:</span>
        {['menos de 2,6 días', 'hasta 3,6', 'hasta 5', 'más de 5'].map((x, i) => (
          <span key={x} className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="size-2.5 rounded-[2px]" style={{ background: `var(--d${i + 1})` }} aria-hidden />
            {x}
          </span>
        ))}
      </p>
    </div>
  )
}

function Controles({ mando }: { mando: RefObject<Mando | null> }) {
  return (
    <div data-tapa className="grid gap-px overflow-hidden rounded-md border bg-linea lg:grid-cols-4 bajo:grid-cols-4">
      {(
        [
          [Plus, 'Acercar', () => mando.current?.acercar(0.6)],
          [Minus, 'Alejar', () => mando.current?.acercar(1.65)],
          [House, 'Ver todo Chile', () => mando.current?.irA(null)],
          [Compass, 'Girar: el norte arriba o a la izquierda', () => mando.current?.girar()],
        ] as const
      ).map(([Icono, texto, hacer]) => (
        <button key={texto} type="button" title={texto} aria-label={texto} onClick={hacer} className="flex size-9 items-center justify-center bg-superficie text-tinta-suave hover:bg-hundida hover:text-tinta">
          <Icono className="size-[18px]" aria-hidden />
        </button>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- la ficha de una tienda, un centro o un puerto

function Ficha({ d, c, cerrar, alElegir }: { d: Derivado; c: Cosa; cerrar: () => void; alElegir: (id: string) => void }) {
  const filas: [string, string, string?][] = []
  let titulo = ''
  let bajada = ''
  let accion: ReactNode = null
  if (c.tipo === 'tienda') {
    const t = CASO.tiendas[c.i]
    const [h, r] = [d.hoy.tiendas[c.i], d.red.tiendas[c.i]]
    titulo = t.nombre
    bajada = `${numero(t.m2)}${NB}m² de tienda. La abastece la bodega de ${CASO.centros[r.centro].nombre}, a ${numero(r.km)}${NB}km${t.barcaza ? ' y un tramo en barcaza' : ''}.`
    filas.push(
      ['Días para reponer', numero(h.diasEntrega, 1), numero(r.diasEntrega, 1)],
      ['Camiones por semana', numero(h.viajesSemana, 1), numero(r.viajesSemana, 1)],
      ['Stock de seguridad, días', numero(h.diasSeguridad, 1), numero(r.diasSeguridad, 1)],
      ['Productos disponibles', porciento(h.disponibilidad), porciento(r.disponibilidad)],
      ['Venta al año, MM$', mm(h.venta), mm(r.venta)],
      ['Venta perdida, MM$', mm(h.ventaPerdida), mm(r.ventaPerdida)],
      ['Transporte, % de la venta', porciento(h.transporte / h.venta), porciento(r.transporte / r.venta)],
    )
  } else if (c.tipo === 'centro') {
    const q = CASO.centros[c.i]
    const k = d.red.centros.indexOf(c.i)
    titulo = `Bodega ${q.nombre}`
    const suyas = d.red.tiendas.filter((t) => t.centro === c.i)
    if (k >= 0) {
      const puerto = CASO.puertos[d.tabla.puerto[c.i]]
      bajada = `En ${q.lugar}. Abastece ${suyas.length} ${suyas.length === 1 ? 'tienda' : 'tiendas'} y recibe sus importaciones por ${puerto.nombre}.`
      filas.push(
        ['Tamaño', `${numero(d.red.m2[k])}${NB}m²`],
        ['Mercadería que mueve', `${numero(d.red.volumen[k] / 365)}${NB}m³ al día`],
        ['Arriendo', `${numero(q.arriendo, 3)}${NB}UF/m² al mes`],
        ['Distancia a su puerto', `${numero(q.kmPuerto[d.tabla.puerto[c.i]])}${NB}km`],
        ['Venta que atiende, MM$', mm(suyas.reduce((a, t) => a + t.venta, 0))],
      )
    }
    if (c.i && k >= 0)
      accion = (
        <Boton className="mt-3" onClick={() => alElegir(q.id)}>
          Quitar esta bodega
        </Boton>
      )
  } else {
    const q = CASO.puertos[c.i]
    titulo = `Puerto ${q.nombre}`
    const usan = d.red.centros.filter((x) => d.tabla.puerto[x] === c.i)
    const contenedores = usan.reduce((a, x) => a + d.red.tiendas.filter((t) => t.centro === x).reduce((b, t) => b + CASO.tiendas[t.tienda].volumen * CASO.tiendas[t.tienda].importado, 0), 0) / d.tabla.s.contenedor_m3
    bajada = usan.length ? `Por acá entran las importaciones de ${usan.map((x) => CASO.centros[x].nombre).join(' y ')}.` : 'Con esta red no se usa.'
    if (usan.length) filas.push(['Contenedores por semana', numero(contenedores / 52)])
    filas.push(['Flete de más sobre San Antonio', q.recargo ? `US$${NB}${numero(q.recargo)} por contenedor` : 'ninguno'])
  }
  const compara = filas.some((f) => f[2] !== undefined && f[2] !== f[1])
  return (
    <>
      <div className="flex items-start gap-2">
        <h2 className="letrero text-[1.65rem]">{titulo}</h2>
        <button type="button" onClick={cerrar} aria-label="Cerrar la ficha" className="-mt-1 -mr-1.5 ml-auto flex size-8 shrink-0 items-center justify-center rounded-md text-tinta-suave hover:bg-hundida">
          <X className="size-[18px]" aria-hidden />
        </button>
      </div>
      <p className="mt-1 text-[14.5px] leading-snug text-tinta-suave">{bajada}</p>
      <table className="cifras mt-3 w-full text-[14.5px]">
        {compara && (
          <thead>
            <tr className="text-[13px] text-tinta-tenue">
              <th />
              <th className="text-right font-normal">Hoy</th>
              <th className="pl-3 text-right font-medium text-tinta">Esta red</th>
            </tr>
          </thead>
        )}
        <tbody>
          {filas.map(([nombre, a, b]) => (
            <tr key={nombre} className="border-t">
              <th className="py-[5px] pr-2 text-left font-normal text-tinta-suave">{nombre}</th>
              <td className={cn('py-[5px] text-right', compara ? 'whitespace-nowrap text-tinta-tenue' : 'font-semibold')}>{a}</td>
              {compara && <td className="py-[5px] pl-3 text-right font-semibold whitespace-nowrap">{b ?? a}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {accion}
    </>
  )
}

// ---------------------------------------------------------------- el puerto detenido

function Cierre({ d, duracion, setDuracion }: { d: Derivado; duracion: number; setDuracion: (n: number | null) => void }) {
  const esHoy = d.mascara === 0 && !d.stock
  const { valor: listo, error } = useCalculo(pedirEstres, {
    supuestos: d.supuestos,
    redes: [{ centros: [0], stock: false }, ...(esHoy ? [] : [{ centros: d.red.centros, stock: d.stock }])],
    puerto: SAN_ANTONIO,
    duracion,
  })
  return (
    <>
      <div className="flex items-start gap-2">
        <h2 className="letrero text-[1.65rem]">San Antonio detenido</h2>
        <button type="button" onClick={() => setDuracion(null)} aria-label="Reabrir San Antonio" title="Reabrir San Antonio" className="-mt-1 -mr-1.5 ml-auto flex size-8 shrink-0 items-center justify-center rounded-md text-tinta-suave hover:bg-hundida">
          <X className="size-[18px]" aria-hidden />
        </button>
      </div>
      <div className="mt-2 flex items-center gap-2 text-[14.5px]">
        <span className="text-tinta-suave">Durante</span>
        <div role="radiogroup" aria-label="Días detenido" className="flex overflow-hidden rounded-md border">
          {[9, 14, 21].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={duracion === n} onClick={() => setDuracion(n)} className={cn('h-8 border-r px-3 last:border-0', duracion === n ? 'bg-tinta font-semibold text-fondo' : 'bg-superficie hover:bg-hundida')}>
              {n} días
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p className="mt-3 text-[14.5px] text-baya">No se pudo simular: {error}</p>
      ) : !listo ? (
        <p role="status" className="mt-3 text-[14.5px] text-tinta-suave">
          Simulando 100 días en {CASO.tiendas.length} tiendas, con 160 productos…
        </p>
      ) : (
        <>
          <p className="mt-3 text-[15.5px] leading-snug">
            Hoy se dejan de vender <strong className="font-semibold">{millones(Math.max(0, listo[0].ventaPerdida))}</strong>.
            {listo[1] && (
              <>
                {' '}
                Con esta red, <strong className="font-semibold">{millones(Math.max(0, listo[1].ventaPerdida))}</strong>.
              </>
            )}
          </p>
          <Baja efectos={listo} duracion={duracion} />
          <p className="mt-2 text-[13.5px] leading-snug text-tinta-suave">
            {duracion === 9 ? 'Es lo que duró el bloqueo de octubre y noviembre de 2026. ' : ''}
            {listo[1] && listo[1].ventaPerdida < listo[0].ventaPerdida * 0.85
              ? 'Parte de las importaciones ya no pasa por San Antonio, así que el golpe es menor.'
              : 'Las tiendas aguantan unos días con lo que hay en el centro. El hueco llega después, cuando el puerto ya reabrió.'}
          </p>
        </>
      )}
    </>
  )
}

/** Cuánto baja la disponibilidad cada día por el cierre: hoy en gris y esta red en azul. */
function Baja({ efectos, duracion }: { efectos: EfectoCierre[]; duracion: number }) {
  const [w, h, izq, abajo, arriba] = [284, 124, 26, 18, 6]
  const [sobre, setSobre] = useState<number | null>(null)
  const n = efectos[0].baja.length
  const max = Math.max(2, Math.ceil(Math.max(...efectos.flatMap((e) => e.baja))))
  const x = (i: number) => izq + (i / (n - 1)) * (w - izq - 2)
  const y = (v: number) => arriba + (Math.max(0, v) / max) * (h - abajo - arriba)
  const linea = (v: number[]) => v.map((q, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(q).toFixed(1)}`).join('')
  const colores = ['var(--tinta-tenue)', 'var(--dato)']
  const fecha = (i: number) => {
    const f = new Date(Date.parse(INICIO) + i * 86_400_000)
    return `${f.getUTCDate()} ${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][f.getUTCMonth()]}`
  }
  return (
    <figure className="mt-3">
      <figcaption className="text-[13px] leading-snug text-tinta-suave">
        Puntos que baja la disponibilidad por el cierre
        <span className="cifras flex gap-3">
          {efectos.map((e, k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span aria-hidden className="h-0.5 w-3" style={{ background: colores[k] }} />
              {k ? 'esta red' : 'hoy'}
              {sobre !== null && `, ${numero(Math.max(0, e.baja[sobre]), 1)}`}
            </span>
          ))}
          {sobre !== null && <span className="ml-auto text-tinta">{fecha(sobre)}</span>}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="mt-1 block w-full"
        role="img"
        aria-label={`La disponibilidad baja hasta ${numero(Math.max(...efectos[0].baja), 1)} puntos con la red de hoy${efectos[1] ? ` y ${numero(Math.max(...efectos[1].baja), 1)} con esta red` : ''}.`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const i = Math.round((((e.clientX - r.left) / r.width) * w - izq) / ((w - izq - 2) / (n - 1)))
          setSobre(Math.max(0, Math.min(n - 1, i)))
        }}
        onPointerLeave={() => setSobre(null)}
      >
        <rect x={x(DIA_CIERRE)} width={x(DIA_CIERRE + duracion) - x(DIA_CIERRE)} y={arriba} height={h - abajo - arriba} fill="var(--baya)" opacity={0.15} />
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line x1={izq} x2={w - 2} y1={y(v)} y2={y(v)} stroke={v ? 'var(--grilla)' : 'var(--eje)'} />
            <text x={izq - 5} y={y(v) + 4} textAnchor="end" fontSize={11.5} fill="var(--tinta-tenue)">
              {v ? `−${numero(v, v % 1 ? 1 : 0)}` : '0'}
            </text>
          </g>
        ))}
        {efectos.map((e, k) => (
          <path key={k} d={linea(e.baja)} fill="none" stroke={colores[k]} strokeWidth={k ? 2.2 : 1.8} strokeLinejoin="round" />
        ))}
        {[0, 34, 68, 99].map((i) => (
          <text key={i} x={x(i)} y={h - 3} textAnchor={i ? (i > 90 ? 'end' : 'middle') : 'start'} fontSize={11.5} fill="var(--tinta-tenue)">
            {fecha(i)}
          </text>
        ))}
        {sobre !== null && <line x1={x(sobre)} x2={x(sobre)} y1={arriba} y2={h - abajo} stroke="var(--tinta)" strokeWidth={1} />}
      </svg>
    </figure>
  )
}

// ---------------------------------------------------------------- el globo que sigue al mouse

function Globo({ d, c, en: [x, y] }: { d: Derivado; c: Cosa; en: [number, number] }) {
  let titulo = ''
  let texto = ''
  if (c.tipo === 'tienda') {
    const [h, r] = [d.hoy.tiendas[c.i], d.red.tiendas[c.i]]
    titulo = CASO.tiendas[c.i].nombre
    texto = r.diasEntrega < h.diasEntrega - 0.05 ? `Se repone en ${dias(r.diasEntrega)}; hoy, en ${numero(h.diasEntrega, 1)}` : `Se repone en ${dias(r.diasEntrega)}`
  } else if (c.tipo === 'centro') {
    const abierta = d.red.centros.includes(c.i)
    titulo = `${abierta ? 'Bodega ' : ''}${CASO.centros[c.i].nombre}`
    const n = d.red.tiendas.filter((t) => t.centro === c.i).length
    const sola = ganaria(valorSola(d, CASO.centros[c.i].id))
    texto = abierta ? `Atiende ${n} ${n === 1 ? 'tienda' : 'tiendas'}` : `Una bodega acá ${sola}. Toca para ver por qué.`
  } else {
    titulo = `Puerto ${CASO.puertos[c.i].nombre}`
    texto = d.red.centros.some((q) => d.tabla.puerto[q] === c.i) ? 'Por acá entran importaciones' : 'Con esta red no se usa'
  }
  return (
    <div className="pointer-events-none absolute z-20 w-max max-w-[230px] rounded-md border bg-superficie px-3 py-2 shadow-lg" style={{ left: x, top: y, transform: `translate(${x > 260 ? 'calc(-100% - 14px)' : '14px'}, -50%)` }}>
      <p className="text-[14.5px] font-semibold">{titulo}</p>
      <p className="text-[13.5px] leading-snug text-tinta-suave">{texto}</p>
    </div>
  )
}
