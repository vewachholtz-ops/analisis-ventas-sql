// La página: el caso en cinco vistas (mapa, diagnóstico, opciones, negocio y recomendación) y, aparte, las herramientas
// de SQL. La dirección dice cuál se ve.
import { ChevronDown, Moon, Sun } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { consultaDe, useCaso } from './caso/estado'
import { cambiarTema, useTema } from './lib/tema'
import { cn } from './lib/utiles'
import { Mapa } from './vistas/Mapa'

const Diagnostico = lazy(() => import('./vistas/Diagnostico').then((m) => ({ default: m.Diagnostico })))
const Opciones = lazy(() => import('./vistas/Opciones').then((m) => ({ default: m.Opciones })))
const Negocio = lazy(() => import('./vistas/Negocio').then((m) => ({ default: m.Negocio })))
const Recomendacion = lazy(() => import('./vistas/Recomendacion').then((m) => ({ default: m.Recomendacion })))
const Herramientas = lazy(() => import('./Herramientas').then((m) => ({ default: m.Herramientas })))

export const REPO = 'https://github.com/vewachholtz-ops/analisis-ventas-sql'
const VISTAS = [
  { id: 'mapa', nombre: 'Mapa' },
  { id: 'diagnostico', nombre: 'Diagnóstico' },
  { id: 'opciones', nombre: 'Opciones' },
  { id: 'negocio', nombre: 'Caso de negocio' },
  { id: 'recomendacion', nombre: 'Recomendación' },
] as const
type IdVista = (typeof VISTAS)[number]['id'] | 'herramientas'

const TITULOS: Record<IdVista, string> = {
  mapa: 'Mostrador: del puerto al mostrador',
  diagnostico: 'Diagnóstico · Mostrador',
  opciones: 'Opciones · Mostrador',
  negocio: 'Caso de negocio · Mostrador',
  recomendacion: 'Recomendación · Mostrador',
  herramientas: 'Herramientas de SQL · Mostrador',
}

function useHash() {
  return useSyncExternalStore(
    (o) => {
      addEventListener('hashchange', o)
      return () => removeEventListener('hashchange', o)
    },
    () => location.hash,
  )
}

export function App() {
  const hash = useHash()
  const id = hash.slice(1).split('?')[0]
  const vista: IdVista = !id || id === 'inicio' ? 'mapa' : (VISTAS.find((v) => v.id === id)?.id ?? 'herramientas')
  useEffect(() => {
    document.title = TITULOS[vista]
    if (vista !== 'herramientas') scrollTo(0, 0)
  }, [vista])
  return (
    <>
      <Cabecera vista={vista} />
      {vista === 'mapa' ? (
        <main>
          <Mapa />
        </main>
      ) : (
        <Suspense fallback={<p className="px-6 pt-12 text-tinta-tenue">Abriendo…</p>}>
          {vista === 'herramientas' ? (
            <Herramientas hash={hash} />
          ) : (
            <main className="mx-auto max-w-[76rem] px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
              {vista === 'diagnostico' ? <Diagnostico /> : vista === 'opciones' ? <Opciones /> : vista === 'negocio' ? <Negocio /> : <Recomendacion />}
            </main>
          )}
          <Pie />
        </Suspense>
      )}
    </>
  )
}

function Cabecera({ vista }: { vista: IdVista }) {
  const d = useCaso()
  const q = consultaDe(d)
  const [, version] = useTema()
  const oscuro = version >= 0 && document.documentElement.classList.contains('dark')
  const activa = useRef<HTMLAnchorElement>(null)
  // en el teléfono las pestañas se corren de lado: que se vea la que está abierta
  useEffect(() => {
    activa.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [vista])
  return (
    <header className="sticky top-0 z-30 flex h-14 items-stretch border-b bg-superficie print:hidden">
      <a href={`#mapa${q}`} className="flex shrink-0 items-center gap-2.5 pr-3 pl-4 lg:pl-5" aria-label="Mostrador, ir al mapa">
        <img src="./mostrador.svg" alt="" className="size-8" />
        <span className="hidden leading-none sm:block">
          <span className="letrero block text-[1.4rem]">Mostrador</span>
          <span className="block text-[12.5px] text-tinta-tenue">Caso DEMO de Casa Coigüe</span>
        </span>
      </a>
      <nav aria-label="El caso" className="flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none] max-lg:[mask-image:linear-gradient(90deg,transparent,#000_12px,#000_calc(100%-24px),transparent)] sm:ml-3 lg:ml-6">
        {VISTAS.map((v) => (
          <a
            key={v.id}
            ref={vista === v.id ? activa : undefined}
            href={`#${v.id}${q}`}
            aria-current={vista === v.id ? 'page' : undefined}
            className={cn(
              'flex shrink-0 items-center border-b-[3px] border-transparent px-3 pt-[3px] text-[15.5px] text-tinta-suave hover:text-tinta lg:px-4',
              vista === v.id && 'border-vial font-semibold text-tinta',
            )}
          >
            {v.nombre}
          </a>
        ))}
      </nav>
      <Mas activa={vista === 'herramientas'} />
      <button
        type="button"
        onClick={() => cambiarTema(oscuro ? 'claro' : 'oscuro')}
        aria-label={oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
        title={oscuro ? 'Tema claro' : 'Tema oscuro'}
        className="flex w-12 shrink-0 items-center justify-center text-tinta-suave hover:bg-hundida hover:text-tinta lg:mr-2"
      >
        {oscuro ? <Sun className="size-[19px]" aria-hidden /> : <Moon className="size-[19px]" aria-hidden />}
      </button>
    </header>
  )
}

const ENLACES = [
  { href: '#consola', titulo: 'Consola SQL', texto: 'Tus consultas sobre los datos del caso' },
  { href: '#mis-ventas', titulo: 'Analizar mis ventas', texto: 'Sube un CSV o Excel; no sale de tu computador' },
  { href: '#caso-uci', titulo: 'Caso británico', texto: 'Un millón de ventas reales de 2009 a 2011' },
  { href: REPO, titulo: 'Código en GitHub', texto: 'El modelo, las consultas y las pruebas' },
]

function Mas({ activa }: { activa: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!abierto) return
    const cerrar = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !caja.current?.contains(e.target as Node)) setAbierto(false)
    }
    addEventListener('pointerdown', cerrar)
    addEventListener('keydown', cerrar)
    return () => {
      removeEventListener('pointerdown', cerrar)
      removeEventListener('keydown', cerrar)
    }
  }, [abierto])
  return (
    <div ref={caja} className="relative flex shrink-0">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls="menu-herramientas"
        onClick={() => setAbierto((a) => !a)}
        className={cn('flex items-center gap-1 border-b-[3px] border-transparent px-3 pt-[3px] text-[15.5px] text-tinta-suave hover:text-tinta', activa && 'border-vial font-semibold text-tinta')}
      >
        <span className="hidden sm:inline">Herramientas</span>
        <span className="sm:hidden">Más</span>
        <ChevronDown className="size-4" aria-hidden />
      </button>
      {abierto && (
        <ul id="menu-herramientas" className="absolute top-full right-0 z-40 mt-1 w-72 rounded-lg border bg-superficie p-1.5 shadow-lg">
          {ENLACES.map((e) => (
            <li key={e.href}>
              <a
                href={e.href}
                onClick={() => setAbierto(false)}
                {...(e.href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
                className="block rounded-md px-3 py-2 hover:bg-hundida"
              >
                <span className="block text-[15px] font-semibold">{e.titulo}</span>
                <span className="block text-[13.5px] text-tinta-suave">{e.texto}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Pie() {
  return (
    <footer className="mx-auto max-w-[76rem] px-4 text-[14px] text-tinta-tenue sm:px-8 print:hidden">
      <div className="flex flex-wrap gap-x-8 gap-y-2 border-t py-7">
        <p className="max-w-[62ch]">
          Hecho por Vicente Wachholtz Reyes. Casa Coigüe y sus ventas son inventadas. Las distancias, los puertos y el diésel son reales, y cada supuesto dice de dónde sale.
        </p>
        <p className="flex flex-wrap gap-x-5 gap-y-1 sm:ml-auto">
          <a href={REPO} target="_blank" rel="noreferrer" className="hover:text-tinta hover:underline">
            Código en GitHub
          </a>
          <a href="./licencias.txt" className="hover:text-tinta hover:underline">
            Licencias y fuentes de datos
          </a>
        </p>
      </div>
    </footer>
  )
}
