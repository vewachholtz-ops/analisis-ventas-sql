// Las herramientas de SQL: analizar un archivo propio, la consola y el caso británico con datos reales. La dirección
// elige cuál.
import { BookOpen, Check, Menu, SquareTerminal, Upload, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useEstadoDuckDB, useFuente } from './lib/duckdb'
import { cn } from './lib/utiles'
import { INDICE, Informe } from './secciones/Informe'
import { Portada } from './secciones/Portada'

// la consola (CodeMirror y DuckDB) y «Usar mis ventas» se bajan solo si alguien los abre
const Consola = lazy(() => import('./consola/Consola').then((m) => ({ default: m.Consola })))
const MisVentas = lazy(() => import('./misdatos/MisVentas').then((m) => ({ default: m.MisVentas })))

/** La sección del informe que se está leyendo, para marcarla en el índice. */
function useSeccionActiva(activo: boolean) {
  const [id, setId] = useState('caso-uci')
  useEffect(() => {
    if (!activo) return
    const elementos = ['caso-uci', ...INDICE.map((s) => s.id)].map((i) => document.getElementById(i)).filter(Boolean) as HTMLElement[]
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) if (e.isIntersecting) setId(e.target.id)
      },
      { rootMargin: '-25% 0px -70% 0px' },
    )
    elementos.forEach((e) => observador.observe(e))
    return () => observador.disconnect()
  }, [activo])
  return id
}

export function Herramientas({ hash }: { hash: string }) {
  const enConsola = hash.startsWith('#consola')
  const enMisVentas = hash.startsWith('#mis-ventas')
  const pagina = enConsola ? 'consola' : enMisVentas ? 'mis-ventas' : 'informe'
  const consulta = new URLSearchParams(enConsola ? (hash.split('?')[1] ?? '') : '')
  const sql = consulta.get('sql') ?? undefined
  // los enlaces de antes traen una consulta sin decir la base: eran sobre las ventas británicas
  const base = consulta.get('base') === 'caso' || !sql ? 'caso' : 'ventas'
  const activa = useSeccionActiva(pagina === 'informe')
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    setMenu(false)
    if (pagina !== 'informe') return void scrollTo(0, 0)
    const destino = hash.length > 1 ? document.getElementById(hash.slice(1)) : null
    if (destino) destino.scrollIntoView()
    else if (!hash) scrollTo(0, 0)
  }, [hash, pagina])

  useEffect(() => {
    document.title = `${pagina === 'consola' ? 'Consola SQL' : pagina === 'mis-ventas' ? 'Analizar mis ventas' : 'Caso británico'} · Mostrador`
  }, [pagina])

  return (
    <div className="mx-auto flex max-w-[88rem]">
      <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 flex-col overflow-y-auto border-r px-5 py-6 lg:flex">
        <Indice activa={pagina === 'informe' ? activa : pagina} />
        <div className="mt-auto space-y-5 pt-8">
          <EstadoSql />
          <Credito />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-14 z-20 flex h-12 items-center gap-3 border-b bg-fondo/90 px-4 backdrop-blur lg:hidden">
          <span className="text-[15px] font-semibold">Herramientas de SQL</span>
          <button
            onClick={() => setMenu((m) => !m)}
            aria-expanded={menu}
            aria-controls="menu-movil"
            aria-label={menu ? 'Cerrar el índice' : 'Abrir el índice'}
            className="ml-auto inline-flex size-9 items-center justify-center rounded-md text-tinta-suave hover:bg-hundida"
          >
            {menu ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </header>
        {menu && (
          <div id="menu-movil" className="fixed inset-x-0 top-[6.5rem] bottom-0 z-10 overflow-y-auto border-t bg-fondo px-4 pt-4 pb-10 lg:hidden">
            <Indice activa={pagina === 'informe' ? activa : pagina} />
            <div className="mt-8 space-y-5">
              <EstadoSql />
              <Credito />
            </div>
          </div>
        )}

        <main className={cn('mx-auto px-4 pt-8 sm:px-8 lg:px-14 lg:pt-14', pagina === 'informe' ? 'max-w-[60rem]' : 'max-w-[80rem]')}>
          {pagina === 'consola' ? (
            <Suspense fallback={<p className="pt-2 text-tinta-tenue">Abriendo la consola…</p>}>
              <Consola sqlInicial={sql} baseInicial={base} />
            </Suspense>
          ) : pagina === 'mis-ventas' ? (
            <Suspense fallback={<p className="pt-2 text-tinta-tenue">Abriendo…</p>}>
              <MisVentas />
            </Suspense>
          ) : (
            <>
              <Portada />
              <Informe />
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function Indice({ activa }: { activa: string }) {
  const enlace = (marcado: boolean) =>
    cn('flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[15px] leading-snug text-tinta-suave transition-colors hover:bg-hundida hover:text-tinta', marcado && 'bg-hundida font-semibold text-tinta')
  const enInforme = activa !== 'consola' && activa !== 'mis-ventas'
  return (
    <nav aria-label="Índice" className="space-y-0.5">
      <a href="#consola" className={enlace(activa === 'consola')} aria-current={activa === 'consola' ? 'page' : undefined}>
        <SquareTerminal className="size-[18px] shrink-0 text-acento" aria-hidden />
        Consola SQL
      </a>
      <a href="#mis-ventas" className={enlace(activa === 'mis-ventas')} aria-current={activa === 'mis-ventas' ? 'page' : undefined}>
        <Upload className="size-[18px] shrink-0 text-acento" aria-hidden />
        Analizar mis ventas
      </a>
      <a href="#caso-uci" className={enlace(activa === 'caso-uci')} aria-current={activa === 'caso-uci' ? 'location' : undefined}>
        <BookOpen className="size-[18px] shrink-0 text-acento" aria-hidden />
        Caso británico
      </a>
      {enInforme && (
        <ol className="ml-[1.35rem] space-y-0.5 border-l pl-2.5">
          {INDICE.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className={cn(enlace(activa === s.id), 'py-1.5 text-[14px]')} aria-current={activa === s.id ? 'location' : undefined}>
                {s.titulo}
              </a>
            </li>
          ))}
        </ol>
      )}
    </nav>
  )
}

function EstadoSql() {
  const e = useEstadoDuckDB()
  const fuente = useFuente()
  return (
    <div className="text-[12.5px] leading-snug">
      <p className="font-medium text-tinta">SQL en tu navegador</p>
      {fuente.tipo === 'mios' && <p className="mt-0.5 text-tinta-suave">Con tus datos: {fuente.config.archivo}</p>}
      <p className={cn('mt-0.5 text-tinta-tenue', e.fase === 'error' && 'text-baya')} role="status">
        {e.fase === 'sin-cargar' && 'DuckDB se carga cuando corres la primera consulta.'}
        {e.fase === 'cargando' && `${e.paso}${e.avance !== undefined ? ` ${Math.round(e.avance * 100)} %` : ''}…`}
        {e.fase === 'lista' && (
          <span className="inline-flex items-center gap-1 text-acento">
            <Check className="size-3.5" aria-hidden />
            Listo: DuckDB {e.version.replace(/^v/, '')}
          </span>
        )}
        {e.fase === 'error' && `No cargó: ${e.mensaje}`}
      </p>
    </div>
  )
}

function Credito() {
  return (
    <p className="text-[12px] leading-snug text-tinta-tenue">
      Ejemplo chileno: datos simulados. Caso británico:{' '}
      <a href="https://doi.org/10.24432/C5CG6D" target="_blank" rel="noreferrer" className="underline decoration-[var(--eje)] underline-offset-2 hover:text-tinta">
        Online Retail II
      </a>{' '}
      (Daqing Chen, UCI), licencia CC BY 4.0.
    </p>
  )
}
