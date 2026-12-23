// El diagnóstico: ocho láminas, cada una con su conclusión, su gráfico y la consulta SQL que la respalda.
import { BarChart3, Check, CircleAlert, Code2, Play, SquarePen, Table2 } from 'lucide-react'
import { lazy, type ReactNode, Suspense, useState } from 'react'
import { comprobacionDe, comprobar, comprobarTodas, IDS, type IdLamina, LAMINAS, useComprobacion } from '../caso/diagnostico'
import { consultaDe, useCaso } from '../caso/estado'
import { Grafico } from '../componentes/Grafico'
import { Tabla } from '../componentes/Tabla'
import { Boton } from '../componentes/ui'
import type { Fila } from '../lib/datos'
import { useEstadoDuckDB } from '../lib/duckdb'
import { NB, numero, pct, segundos } from '../lib/formato'
import { cn } from '../lib/utiles'
import * as dibujos from './graficosDiagnostico'
import { type Clave, Encabezado, Leyenda, Siguiente } from './piezas'

const SqlVista = lazy(() => import('../componentes/EditorSql').then((m) => ({ default: m.SqlVista })))

const cuenta = (nombre: string) => LAMINAS.resultado.publicada.find((f) => f.cuenta === nombre)!
const x = (f: Fila, k: string) => Number(f[k])
const plata = (mm: number) => `$${numero(mm)}${NB}millones`

/** Las cifras de los textos salen de los resultados publicados: si cambian los datos, cambian solas. */
function contenido(): { id: IdLamina; titulo: string; texto: ReactNode; dibujar: (ancho: number) => SVGSVGElement | HTMLElement; etiqueta: string; leyenda?: Clave[]; nota?: string }[] {
  const [venta, ebitda, transporte] = [cuenta('Ventas'), cuenta('EBITDA'), cuenta('Transporte a tiendas')]
  const [siempre, nuevas] = LAMINAS.nuevas.publicada
  const [viajes, largo, precio] = LAMINAS.transporte.publicada
  const alza = x(viajes, 'efecto') + x(largo, 'efecto') + x(precio, 'efecto')
  const servir = LAMINAS.servir.publicada
  const [pa, ultimo] = [servir[0], servir[servir.length - 1]]
  const q = LAMINAS.quiebres.publicada[0]
  const stock = LAMINAS.stock.publicada
  const [lejos, cerca] = [stock[0], stock[stock.length - 1]]
  const perdida = LAMINAS.perdida.publicada
  const total = perdida.reduce((a, f) => a + x(f, 'perdida'), 0)
  const importada = perdida.filter((f) => f.origen === 'importado').reduce((a, f) => a + x(f, 'perdida'), 0)
  const blanca = perdida.find((f) => f.familia === 'Línea blanca')!
  const semanas = LAMINAS.bloqueo.publicada
  const peor = semanas.reduce((a, b) => (x(b, 'sin_stock_importado') > x(a, 'sin_stock_importado') ? b : a))
  const antes = semanas.filter((f) => String(f.semana) < '2026-10-26')
  const normal = antes.reduce((a, f) => a + x(f, 'sin_stock_importado'), 0) / antes.length
  const crece = 100 * (x(venta, 'actual') / x(venta, 'anterior') - 1)
  const cae = -100 * (x(ebitda, 'actual') / x(ebitda, 'anterior') - 1)
  return [
    {
      id: 'resultado',
      titulo: `Se vendió ${pct(crece, 0)} más y se ganó ${pct(cae, 0)} menos: el transporte se llevó la diferencia`,
      texto: (
        <>
          El margen EBITDA bajó de {pct((100 * x(ebitda, 'anterior')) / x(venta, 'anterior'), 1)} a {pct((100 * x(ebitda, 'actual')) / x(venta, 'actual'), 1)} de la venta. Casi todo se explica por una cuenta: llevar la mercadería a las tiendas
          pasó de {plata(-x(transporte, 'anterior'))} a {plata(-x(transporte, 'actual'))}.
        </>
      ),
      dibujar: dibujos.resultado,
      etiqueta: 'Cambio de cada cuenta entre 2025 y 2026, en puntos de la venta. El transporte a tiendas resta 0,91 puntos; ninguna otra cuenta mueve más de 0,25.',
      nota: 'Cambio de cada cuenta entre 2025 y 2026, en puntos de la venta.',
    },
    {
      id: 'nuevas',
      titulo: `Seis tiendas lejanas trajeron ${pct(x(nuevas, 'pct_del_crecimiento'), 0)} del crecimiento, y con él casi toda la cuenta de camiones`,
      texto: (
        <>
          Calama, Coronel, Villarrica, Castro, Coyhaique y Punta Arenas quedan en promedio a {numero(x(nuevas, 'km_promedio'))}
          {NB}km de Santiago. Llegar a ellas cuesta {pct(x(nuevas, 'transporte_pct_venta'), 1)} de lo que venden; a las demás, {pct(x(siempre, 'transporte_pct_venta'), 1)}.
        </>
      ),
      dibujar: dibujos.nuevas,
      etiqueta: 'Qué parte de las tiendas, la venta, el crecimiento y el alza del transporte corresponde a las seis tiendas abiertas en 2025 y 2026.',
      leyenda: [
        ['vial', 'Las 6 tiendas nuevas'],
        ['contexto', 'Las 31 de siempre'],
      ],
    },
    {
      id: 'transporte',
      titulo: `El kilómetro subió ${pct(100 * (x(precio, 'ahora') / x(precio, 'antes') - 1), 0)} por el diésel, y además los viajes se alargaron`,
      texto: (
        <>
          De los {plata(alza)} de alza, {plata(x(precio, 'efecto'))} son precio: un camión pasó de costar ${numero(x(precio, 'antes'))} a ${numero(x(precio, 'ahora'))} por kilómetro. El viaje medio creció de{' '}
          {numero(x(largo, 'antes'))} a {numero(x(largo, 'ahora'))}
          {NB}km. Contra el diésel no se puede hacer nada; contra los kilómetros, sí.
        </>
      ),
      dibujar: dibujos.transporte,
      etiqueta: 'Del costo de transporte de 2025 al de 2026: más camiones, viajes más largos y kilómetro más caro.',
      nota: 'Millones de pesos al año.',
    },
    {
      id: 'servir',
      titulo: `De cada $100 que vende Punta Arenas, $${numero(x(pa, 'transporte_por_100'))} se van en llegar`,
      texto: (
        <>
          Después de pagar el transporte le quedan ${numero(x(pa, 'queda_por_100'), 0)} de margen, que no alcanzan ni para la gente de la tienda. En {String(ultimo.tienda)} quedan ${numero(x(ultimo, 'queda_por_100'), 0)}. Por tierra,
          cada mil kilómetros cuestan entre $5 y $6; con barcaza, mucho más.
        </>
      ),
      dibujar: dibujos.servir,
      etiqueta: 'Lo que cuesta el transporte por cada 100 pesos de venta en cada tienda, según su distancia a Santiago.',
      nota: 'Pesos de transporte por cada $100 de venta en 2026. El tamaño es la venta; en amarillo, las tiendas nuevas.',
    },
    {
      id: 'quiebres',
      titulo: `Cada día más de viaje deja ${numero(x(q, 'puntos_por_dia'), 1)} puntos más de góndola vacía`,
      texto: (
        <>
          La distancia explica {pct(100 * x(q, 'r2'), 0)} de la diferencia entre tiendas. En Punta Arenas falta uno de cada cuatro productos; en Las Condes, uno de cada doce.
        </>
      ),
      dibujar: dibujos.quiebres,
      etiqueta: 'Porcentaje del tiempo sin stock de cada tienda contra los días que demora reponerla, con su recta de regresión.',
      nota: 'Porcentaje de los días de 2026 en que un producto estuvo sin stock, promedio de los 160.',
    },
    {
      id: 'stock',
      titulo: 'Todas guardan unos cinco días de stock, demore dos o demore siete el camión',
      texto: (
        <>
          La regla de reposición es una sola para todo Chile. A {String(cerca.zona)} le sobra colchón: {numero(x(cerca, 'dias_de_stock'), 1)} días de stock para una espera de {numero(x(cerca, 'dias_entrega'), 1)}. En la zona{' '}
          {String(lejos.zona).toLowerCase()} el stock se acaba antes de que llegue el camión. Esto se arregla sin invertir en obras.
        </>
      ),
      dibujar: dibujos.stock,
      etiqueta: 'Días de stock y días de reposición por zona. El stock casi no cambia entre zonas; la demora, sí.',
      leyenda: [
        ['vial', 'Días que demora reponer'],
        ['dato', 'Días de stock que guarda'],
      ],
    },
    {
      id: 'perdida',
      titulo: `Por no tener el producto se pierden ${plata(Math.round(total / 100) * 100)} al año, y tres de cada cuatro pesos son importados`,
      texto: (
        <>
          Lo importado ({pct((100 * importada) / total, 0)} de la pérdida) tarda 80 días en llegar y entra por un solo puerto. La línea blanca sola pierde {plata(x(blanca, 'perdida_familia'))}: es lo que más falta y lo más caro.
        </>
      ),
      dibujar: dibujos.perdida,
      etiqueta: 'Venta perdida al año por familia de productos, separada en importado y nacional.',
      leyenda: [
        ['dato', 'Importado'],
        ['contexto', 'Nacional'],
      ],
      nota: 'Venta perdida en 2026, en millones de pesos.',
    },
    {
      id: 'bloqueo',
      titulo: 'Todo lo importado entra por San Antonio, y en noviembre se notó',
      texto: (
        <>
          En los nueve días de bloqueo no salió ningún contenedor. La semana siguiente faltó {pct(x(peor, 'sin_stock_importado'), 0)} de los productos importados, contra {pct(normal, 0)} en una semana normal. Lo nacional casi no se
          movió.
        </>
      ),
      dibujar: dibujos.bloqueo,
      etiqueta: 'Porcentaje de productos importados y nacionales sin stock por semana, entre septiembre y diciembre de 2026, con el bloqueo de San Antonio marcado.',
      nota: 'Porcentaje de días sin stock, por semana. El bloqueo real de San Antonio fue del 28 de octubre al 6 de noviembre de 2026.',
    },
  ]
}

export function Diagnostico() {
  const d = useCaso()
  const e = useComprobacion()
  const listas = IDS.filter((i) => comprobacionDe(e, i).fase === 'lista').length
  const corriendo = IDS.some((i) => comprobacionDe(e, i).fase === 'corriendo')
  const laminas = contenido()
  return (
    <>
      <Encabezado
        titulo="Casa Coigüe creció hacia los extremos con una red pensada para Santiago"
        acciones={
          <>
            <Boton onClick={() => void comprobarTodas()} disabled={corriendo}>
              <Play aria-hidden />
              {corriendo ? `Corriendo ${listas + 1} de 8` : listas === 8 ? 'Volver a correr las ocho' : 'Correr las ocho en tu navegador'}
            </Boton>
            <a href="#consola" className="inline-flex items-center gap-1.5 text-[15px] font-medium text-acento hover:underline">
              <SquarePen className="size-4" aria-hidden />
              Hacer tus propias consultas
            </a>
          </>
        }
      >
        Dos años de ventas, camiones y contenedores en ocho consultas. Las ventas son simuladas; el diésel, las distancias y el bloqueo de San Antonio siguen lo que pasó de verdad. Cada lámina muestra su SQL y se puede volver
        a correr acá mismo.
      </Encabezado>

      <ol className="ruta mt-10">
        {laminas.map((l, i) => (
          <Lamina key={l.id} {...l} numero={i + 1} />
        ))}
      </ol>

      <Siguiente
        titulo="Hay dos arreglos: repartir mejor el stock y acercar la mercadería al sur"
        texto="El primero no necesita obras. El segundo es un centro nuevo, y con nueve ciudades posibles hay 511 maneras de hacerlo. El paso siguiente es compararlas todas."
        href={`#opciones${consultaDe(d)}`}
        boton="Ver las opciones"
      />
    </>
  )
}

function Lamina({
  id,
  numero: n,
  titulo,
  texto,
  dibujar,
  etiqueta,
  leyenda,
  nota,
}: ReturnType<typeof contenido>[number] & { numero: number }) {
  const [vista, setVista] = useState<'grafico' | 'tabla' | 'sql'>('grafico')
  const c = LAMINAS[id]
  return (
    <li id={`lamina-${n}`} className="relative grid gap-x-12 gap-y-4 pb-14 pl-12 sm:pl-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <span aria-hidden className="letrero absolute top-0.5 left-0 flex size-9 items-center justify-center rounded-md bg-vial text-[1.35rem] text-sobre-vial">
        {n}
      </span>
      <div>
        <h2 className="letrero text-[1.65rem] leading-[1.1] sm:text-[1.8rem]">{titulo}</h2>
        <p className="mt-2.5 max-w-[56ch] leading-relaxed text-tinta-suave">{texto}</p>
      </div>
      <figure className="min-w-0 self-start rounded-lg border bg-superficie">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-2 py-1.5">
          <div className="flex" role="tablist" aria-label="Qué mostrar">
            {(
              [
                ['grafico', BarChart3, 'Gráfico'],
                ['tabla', Table2, 'Tabla'],
                ['sql', Code2, 'SQL'],
              ] as const
            ).map(([k, Icono, s]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={vista === k}
                onClick={() => setVista(k)}
                className={cn('inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[14px] text-tinta-suave hover:text-tinta', vista === k && 'bg-hundida font-semibold text-tinta')}
              >
                <Icono className="size-4" aria-hidden />
                {s}
              </button>
            ))}
          </div>
          <Comprobacion id={id} />
        </div>
        <div className="p-4 sm:p-5">
          {vista === 'grafico' ? (
            <>
              {leyenda && <Leyenda claves={leyenda} />}
              <Grafico dibujar={dibujar} etiqueta={etiqueta} />
            </>
          ) : vista === 'tabla' ? (
            <div className="max-h-[26rem] overflow-auto">
              <Tabla filas={c.publicada} etiqueta={titulo} />
            </div>
          ) : (
            <div className="space-y-3">
              <Suspense fallback={<pre className="max-h-[28rem] overflow-auto rounded-md bg-hundida/60 p-3 font-mono text-[13px]">{c.sql.trim()}</pre>}>
                <SqlVista codigo={c.sql} />
              </Suspense>
              <a href={`#consola?base=caso&sql=${encodeURIComponent(c.sql.trim())}`} className="inline-flex items-center gap-1.5 text-[14.5px] font-medium text-acento hover:underline">
                <SquarePen className="size-4" aria-hidden />
                Editarla en la consola
              </a>
            </div>
          )}
        </div>
        {nota && vista === 'grafico' && <figcaption className="border-t px-4 py-2.5 text-[13.5px] text-tinta-tenue sm:px-5">{nota}</figcaption>}
      </figure>
    </li>
  )
}

function Comprobacion({ id }: { id: IdLamina }) {
  const c = comprobacionDe(useComprobacion(), id)
  const duckdb = useEstadoDuckDB()
  if (c.fase === 'lista')
    return (
      <p role="status" className={cn('flex items-center gap-1.5 pr-2 text-[13.5px]', c.distinta ? 'text-baya' : 'text-acento')}>
        {c.distinta ? <CircleAlert className="size-4 shrink-0" aria-hidden /> : <Check className="size-4 shrink-0" aria-hidden />}
        {c.distinta ? `Da distinto: ${c.distinta}` : `Corrió en ${segundos(c.ms)} y da lo mismo`}
      </p>
    )
  if (c.fase === 'error')
    return (
      <p role="alert" className="flex items-center gap-1.5 pr-2 text-[13.5px] text-baya">
        <CircleAlert className="size-4 shrink-0" aria-hidden />
        {c.mensaje}
      </p>
    )
  return (
    <Boton variante="fantasma" tamano="sm" onClick={() => void comprobar(id)} disabled={c.fase === 'corriendo'}>
      <Play aria-hidden />
      {c.fase === 'corriendo' ? (duckdb.fase === 'cargando' ? `${duckdb.paso}${duckdb.avance !== undefined ? ` ${Math.round(duckdb.avance * 100)} %` : ''}` : 'Corriendo') : 'Correr en tu navegador'}
    </Boton>
  )
}
