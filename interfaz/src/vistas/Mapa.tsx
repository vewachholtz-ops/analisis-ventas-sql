// La primera vista: Chile en 3D con la red de hoy. Se abren y cierran centros, y la frase, las cifras y las barras cambian.
import { ChevronRight, Compass, House, Minus, Play, Plus, X } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { CASO } from '../caso/datos'
import { alternarCentro, cambiar, consultaDe, type Derivado, useCaso } from '../caso/estado'
import { DIA_CIERRE, type EfectoCierre, INICIO } from '../caso/estres'
import { pedirEstres, useCalculo } from '../caso/hilo'
import { promedio, type Resultado, type Tabla } from '../caso/modelo'
import { dias, frase, mm, millones, millonesJustos, porciento } from '../caso/textos'
import { Boton } from '../componentes/ui'
import { NB, numero } from '../lib/formato'
import { cn, useMedia } from '../lib/utiles'
import { Enjambre } from '../mapa/Enjambre'
import { type Cosa, Lienzo, type Mando } from '../mapa/Lienzo'
import { Regla } from '../mapa/Regla'
import { Viaje } from './Viaje'

const SAN_ANTONIO = CASO.puertos.findIndex((p) => p.id === 'SAI')
const igual = (a: Cosa | null, b: Cosa | null) => a?.tipo === b?.tipo && a?.i === b?.i

/** Camiones que habría en ruta en un momento cualquiera: los km del año repartidos en el avance de un camión. */
const enRuta = (r: Resultado, t: Tabla) => r.km / 365 / t.s.km_dia

export function Mapa() {
  const d = useCaso()
  const mando = useRef<Mando | null>(null)
  const [elegida, setElegida] = useState<Cosa | null>(null)
  const [sobre, setSobre] = useState<Cosa | null>(null)
  const [globo, setGlobo] = useState<[number, number] | null>(null)
  const [estado, setEstado] = useState<'cargando' | 'listo' | { error: string }>('cargando')
  const [cierre, setCierre] = useState<number | null>(null)
  const [cerca, setCerca] = useState(false)
  const [viaje, setViaje] = useState<number | null>(null)
  const bajo = useMedia('(min-width: 64rem) and (max-height: 800px)')

  const pasar = (c: Cosa | null, x = 0, y = 0) => {
    if (!igual(c, sobre)) setSobre(c)
    setGlobo(c && x ? [x, y] : null)
  }
  const tocar = (c: Cosa | null) => {
    // tocar un lugar vacío abre el centro ahí mismo
    if (c?.tipo === 'centro' && c.i > 0 && !d.red.centros.includes(c.i)) alternarCentro(CASO.centros[c.i].id)
    setElegida(c)
    setGlobo(null)
  }
  const ir = (c: Cosa) => {
    setElegida(c)
    mando.current?.irA(c)
  }
  const viajar = (i: number | null) => {
    if (viaje === null && i !== null) {
      // el viaje cuenta cómo es hoy
      setElegida(null)
      setCierre(null)
      cambiar({ mascara: 0, stock: false })
    }
    if (i === null) mando.current?.irA(null)
    setViaje(i)
  }

  return (
    <div className="relative lg:h-[calc(100dvh-3.5rem)] lg:min-h-[600px] lg:overflow-hidden">
      <div className={`sticky top-14 z-0 ${typeof estado === 'object' ? 'h-44' : 'h-[56dvh] min-h-[340px]'} overflow-hidden bg-linear-to-b from-[#a9c6d3] to-[#dfeaed] lg:absolute lg:inset-0 lg:h-auto dark:from-[#060d16] dark:to-[#0c1a28]`}>
        {typeof estado === 'object' ? (
          <div role="alert" className="flex h-full flex-col items-center justify-center px-8 text-center text-[15px]">
            <p>{estado.error}</p>
            <p className="text-tinta-suave">Los números de esta página y el resto del caso funcionan igual.</p>
          </div>
        ) : (
          <Lienzo
            d={d}
            elegida={elegida}
            sobre={sobre}
            alPasar={pasar}
            alTocar={tocar}
            mando={mando}
            detenido={cierre === null ? null : SAN_ANTONIO}
            alEstarListo={(error) => setEstado(error ? { error } : 'listo')}
            alAcercar={setCerca}
          />
        )}
        {estado === 'cargando' && (
          <p role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center text-[15px] text-tinta-suave">
            Levantando la cordillera…
          </p>
        )}
        {sobre && globo && <Globo d={d} c={sobre} en={globo} />}
        <div hidden={typeof estado === 'object'} className="absolute right-3 bottom-3 grid gap-px overflow-hidden rounded-md border bg-linea [&[hidden]]:hidden lg:right-auto lg:bottom-[14.25rem] lg:left-5 lg:grid-cols-2 bajo:bottom-[12.9rem]">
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
      </div>

      <div className="relative z-10 flex flex-col gap-4 bg-fondo px-4 pt-5 pb-10 lg:pointer-events-none lg:absolute lg:inset-0 lg:block lg:bg-transparent lg:p-0">
        {viaje !== null ? (
          <Viaje d={d} i={viaje} ir={viajar} mando={mando} />
        ) : (
          <>
            <Frase d={d} cierre={cierre} setCierre={setCierre} alMejorar={() => setElegida(null)} alViajar={typeof estado === 'object' ? undefined : () => viajar(0)} conFondo={cerca} />
            <aside
              data-tapa
              aria-label="Cifras de la red"
              className="rounded-lg border bg-superficie p-4 lg:pointer-events-auto lg:absolute lg:top-5 lg:right-5 lg:max-h-[calc(100%-17rem)] lg:w-[318px] bajo:max-h-[calc(100%-15.6rem)] bajo:py-3 lg:overflow-y-auto lg:bg-panel lg:backdrop-blur-md"
            >
              {cierre !== null ? (
                <Cierre d={d} duracion={cierre} setDuracion={setCierre} />
              ) : elegida ? (
                <Ficha d={d} c={elegida} cerrar={() => setElegida(null)} />
              ) : (
                <Cifras d={d} />
              )}
            </aside>
            <section
              data-tapa
              aria-label="Centros y tiendas"
              className="order-first rounded-lg border bg-superficie p-4 lg:pointer-events-auto lg:absolute lg:inset-x-5 lg:bottom-5 lg:flex lg:gap-7 lg:bg-panel lg:px-5 lg:pt-3.5 lg:pb-2.5 lg:backdrop-blur-md"
            >
              <Regla d={d} sobre={sobre} alPasar={(c) => pasar(c)} alTocar={ir} />
              <div className="mt-4 lg:mt-0 lg:hidden lg:border-l lg:pl-7 xl:block">
                <Enjambre d={d} alto={bajo ? 82 : 104} />
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- la frase

function Frase({
  d,
  cierre,
  setCierre,
  alMejorar,
  alViajar,
  conFondo,
}: {
  d: Derivado
  cierre: number | null
  setCierre: (n: number | null) => void
  alMejorar: () => void
  /** Sin mapa no hay viaje que mostrar. */
  alViajar?: () => void
  /** Si el relieve pasa por detrás, la frase necesita un fondo para leerse. */
  conFondo: boolean
}) {
  const f = frase(d)
  const enMejor = d.stock && d.mascara === d.mejorConStock.mascara
  const enHoy = !d.stock && d.mascara === 0
  return (
    <section data-tapa className="order-first lg:absolute lg:top-5 lg:left-5 lg:max-w-[39.5rem]" aria-live="polite">
      <div className={cn('transition-colors duration-300 lg:w-fit lg:rounded-lg lg:px-2 lg:pt-1 lg:pb-1.5', conFondo && 'lg:bg-panel lg:px-4 lg:pt-3 lg:pb-3 lg:backdrop-blur-md')}>
        <h1 className="letrero text-[2.1rem] sm:text-[2.5rem] lg:text-[2.75rem] bajo:text-[2.4rem]">{f.titulo}</h1>
        <p className="mt-2.5 max-w-[52ch] text-[16.5px] leading-snug text-tinta-suave lg:text-tinta bajo:mt-1.5">{f.detalle}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 lg:pointer-events-auto lg:pl-2">
        {!enMejor && (
          <Boton
            variante="vial"
            onClick={() => {
              alMejorar()
              cambiar({ mascara: d.mejorConStock.mascara, stock: true })
            }}
          >
            Probar la mejor red
          </Boton>
        )}
        {!enHoy && (
          <Boton
            className="lg:bg-panel"
            onClick={() => {
              alMejorar()
              cambiar({ mascara: 0, stock: false })
            }}
          >
            Volver a hoy
          </Boton>
        )}
        <Boton className="lg:bg-panel" aria-pressed={cierre !== null} onClick={() => setCierre(cierre === null ? 14 : null)}>
          {cierre === null ? '¿Y si se detiene San Antonio?' : 'Reabrir San Antonio'}
        </Boton>
        {enHoy && alViajar && (
          <Boton className="lg:bg-panel" onClick={alViajar}>
            <Play aria-hidden />
            El viaje de un contenedor
          </Boton>
        )}
      </div>
      <label className="mt-2 flex min-h-9 w-fit lg:ml-2 cursor-pointer items-center gap-2.5 rounded-md text-[15px] lg:pointer-events-auto lg:border lg:bg-panel lg:px-3">
        <input type="checkbox" role="switch" checked={d.stock} onChange={(e) => cambiar({ stock: e.target.checked })} className="peer sr-only" />
        <span
          aria-hidden
          className="relative h-5 w-9 shrink-0 rounded-full border border-[var(--tinta-tenue)] bg-superficie transition-colors peer-checked:border-tinta peer-checked:bg-vial peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-acento after:absolute after:top-[2px] after:left-[2px] after:size-3.5 after:rounded-full after:bg-[var(--tinta-tenue)] after:transition-transform peer-checked:after:translate-x-4 peer-checked:after:bg-[#10242c]"
        />
        Cada tienda guarda stock según lo que demora su camión
      </label>
    </section>
  )
}

// ---------------------------------------------------------------- hoy y con esta red

export function filasCifras(d: Derivado): { nombre: string; hoy: number; red: number; ver: (x: number) => string; menosEsMejor: boolean }[] {
  const { hoy, red } = d
  const parte = (r: Resultado) => r.logistica / r.ventas
  return [
    { nombre: 'Logística, % de la venta', hoy: parte(hoy), red: parte(red), ver: (x) => porciento(x, 2), menosEsMejor: true },
    { nombre: 'Días para reponer', hoy: promedio(hoy, 'diasEntrega'), red: promedio(red, 'diasEntrega'), ver: (x) => numero(x, 1), menosEsMejor: true },
    { nombre: 'Productos disponibles', hoy: promedio(hoy, 'disponibilidad'), red: promedio(red, 'disponibilidad'), ver: (x) => porciento(x, 1), menosEsMejor: false },
    { nombre: 'Venta perdida, MM$', hoy: hoy.ventaPerdida, red: red.ventaPerdida, ver: (x) => mm(x), menosEsMejor: true },
    { nombre: 'Inventario, MM$', hoy: hoy.inventario, red: red.inventario, ver: (x) => mm(x), menosEsMejor: true },
    { nombre: 'Camiones en ruta', hoy: enRuta(hoy, d.tablaHoy), red: enRuta(red, d.tabla), ver: (x) => numero(x), menosEsMejor: true },
  ]
}

function Cifras({ d }: { d: Derivado }) {
  const cambio = d.mascara !== 0 || d.stock
  const e = d.total
  return (
    <>
      <table className="cifras w-full text-[14.5px]">
        <thead>
          <tr className="text-[13px] text-tinta-tenue">
            <th className="pb-1 text-left font-normal">Un año de Casa Coigüe</th>
            <th className="pb-1 text-right font-normal">Hoy</th>
            {cambio && <th className="pb-1 pl-3 text-right font-medium text-tinta">Esta red</th>}
          </tr>
        </thead>
        <tbody>
          {filasCifras(d).map((f) => {
            const [a, b] = [f.ver(f.hoy), f.ver(f.red)]
            const mejor = a === b ? null : f.red < f.hoy === f.menosEsMejor
            return (
              <tr key={f.nombre} className="border-t">
                <th className="py-1 pr-2 text-left font-normal text-tinta-suave">{f.nombre}</th>
                <td className={cn('py-1 text-right whitespace-nowrap', cambio ? 'text-tinta-tenue' : 'font-semibold')}>{a}</td>
                {cambio && <td className={cn('py-1 pl-3 text-right font-semibold whitespace-nowrap', mejor === false && 'text-baya', mejor && 'text-acento')}>{b}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
      {cambio ? (
        <div className="mt-2 border-t-2 border-tinta pt-2">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-[14.5px] text-tinta-suave">Valor de todo el cambio</span>
            <span className={cn('cifras text-[17px] font-semibold', e.van < 0 && 'text-baya')}>{millonesJustos(e.van)}</span>
          </p>
          {d.stock && d.mascara !== 0 && (
            <p className="mt-0.5 text-[13.5px] leading-snug text-tinta-suave">
              {millones(d.soloStock.van)} del stock y {millones(d.centros.van)} {d.red.centros.length === 2 ? 'del centro nuevo' : 'de los centros nuevos'}
            </p>
          )}
          <a href={`#negocio${consultaDe(d)}`} className="mt-1 inline-flex items-center gap-0.5 text-[14.5px] font-medium text-acento hover:underline">
            Ver el caso de negocio
            <ChevronRight className="size-4" aria-hidden />
          </a>
        </div>
      ) : (
        <p className="mt-3 border-t pt-2.5 text-[13.5px] leading-snug text-tinta-suave bajo:hidden">
          Casa Coigüe es una cadena inventada de {CASO.tiendas.length} tiendas para el hogar. Las distancias, los puertos y el diésel son reales, y cada supuesto dice de dónde sale.
        </p>
      )}
    </>
  )
}

// ---------------------------------------------------------------- la ficha de una tienda, un centro o un puerto

function Ficha({ d, c, cerrar }: { d: Derivado; c: Cosa; cerrar: () => void }) {
  const filas: [string, string, string?][] = []
  let titulo = ''
  let bajada = ''
  let accion: ReactNode = null
  if (c.tipo === 'tienda') {
    const t = CASO.tiendas[c.i]
    const [h, r] = [d.hoy.tiendas[c.i], d.red.tiendas[c.i]]
    titulo = t.nombre
    bajada = `${numero(t.m2)}${NB}m² de tienda. La abastece el centro de ${CASO.centros[r.centro].nombre}, a ${numero(r.km)}${NB}km${t.barcaza ? ' y un tramo en barcaza' : ''}.`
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
    titulo = c.i ? `Centro ${q.nombre}` : 'Centro Santiago'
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
    } else {
      bajada = `En ${q.lugar}. Bodega a ${numero(q.arriendo, 3)}${NB}UF/m² al mes.`
      const solo = d.opciones[d.mascara | (1 << (c.i - 1))].evaluacion.van - d.centros.van
      filas.push([solo >= 0 ? 'Sumarlo crea' : 'Sumarlo destruye', millones(Math.abs(solo))])
    }
    if (c.i)
      accion = (
        <Boton variante={k >= 0 ? 'contorno' : 'vial'} className="mt-3" onClick={() => alternarCentro(q.id)}>
          {k >= 0 ? 'Cerrar este centro' : 'Abrir un centro acá'}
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

function Cierre({ d, duracion, setDuracion }: { d: Derivado; duracion: number; setDuracion: (n: number) => void }) {
  const esHoy = d.mascara === 0 && !d.stock
  const { valor: listo, error } = useCalculo(pedirEstres, {
    supuestos: d.supuestos,
    redes: [{ centros: [0], stock: false }, ...(esHoy ? [] : [{ centros: d.red.centros, stock: d.stock }])],
    puerto: SAN_ANTONIO,
    duracion,
  })
  return (
    <>
      <h2 className="letrero text-[1.65rem]">San Antonio detenido</h2>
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
    titulo = `Centro ${CASO.centros[c.i].nombre}`
    const n = d.red.tiendas.filter((t) => t.centro === c.i).length
    texto = d.red.centros.includes(c.i) ? `Abastece ${n} ${n === 1 ? 'tienda' : 'tiendas'}` : 'Toca para abrir un centro acá'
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
