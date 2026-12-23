// Lo que se puede elegir: las nueve ciudades donde podría ir la segunda bodega, de norte a sur, y aparte repartir mejor el
// stock sin abrir nada. Cada una muestra cuánto ganaría o perdería, antes de tocarla.
import { House } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { CANDIDATOS } from '../caso/datos'
import { aporte, cambiar, type Derivado, elegidas, STOCK, valorSola } from '../caso/estado'
import { ganaria, nombreDe } from '../caso/relato'
import { millonesJustos, mmDelta } from '../caso/textos'
import { cn, useMedia } from '../lib/utiles'
import type { Cosa } from './Lienzo'

/** Entre qué ciudades está Santiago, de norte a sur. */
const ANTES_DE_SANTIAGO = CANDIDATOS.indexOf('TAL')

export function Elegir({
  className,
  d,
  combina,
  conBarras,
  sobre,
  alPasar,
  alElegir,
  alSeparar,
}: {
  className?: string
  d: Derivado
  /** Se suma a lo elegido, en vez de reemplazarlo: cada cifra es lo que agrega o quita. */
  combina: boolean
  conBarras: boolean
  sobre: Cosa | null
  alPasar: (c: Cosa | null) => void
  alElegir: (id: string) => void
  alSeparar: () => void
}) {
  const ancha = useMedia('(min-width: 64rem)')
  const actuales = elegidas(d)
  // al combinar, el stock va primero y cada ciudad se suma encima: así las cifras de lo elegido suman el total
  const valor = (id: string) => (combina && !(id === STOCK && d.stock) ? aporte(d, id) : valorSola(d, id))
  const valores = [...CANDIDATOS, STOCK].map(valor)
  const [max, min] = [Math.max(0, ...valores), Math.min(0, ...valores)]
  const props = (id: string) => {
    const v = valor(id)
    const elegida = actuales.includes(id)
    const i = CANDIDATOS.indexOf(id) + 1
    return {
      v,
      elegida,
      nombre: nombreDe(id),
      cerca: sobre?.tipo === 'centro' && sobre.i === i,
      escala: [min, max] as [number, number],
      boton: {
        type: 'button' as const,
        'aria-pressed': elegida,
        'aria-label': `${nombreDe(id)}: ${combina ? `${v >= 0 ? 'suma' : 'resta'} ${millonesJustos(Math.abs(v))}` : ganaria(v)}`,
        onClick: () => alElegir(id),
        onPointerEnter: () => alPasar(i ? { tipo: 'centro', i } : null),
        onPointerLeave: () => alPasar(null),
        onFocus: () => alPasar(i ? { tipo: 'centro', i } : null),
        onBlur: () => alPasar(null),
      },
    }
  }
  const aHoy = () => cambiar({ mascara: 0, stock: false })
  const [norte, sur] = [CANDIDATOS.slice(0, ANTES_DE_SANTIAGO), CANDIDATOS.slice(ANTES_DE_SANTIAGO)]

  const aviso = combina && (
    <p className="text-[14.5px] leading-snug text-tinta-suave">
      Cada cifra es lo que sumaría o restaría a lo que ya elegiste.{' '}
      <button type="button" className="font-medium text-acento hover:underline" onClick={alSeparar}>
        Volver a comparar de a una
      </button>
    </p>
  )

  if (!ancha)
    return (
      <div className={className}>
        {aviso || <Titulo>Cuánto ganaría o perdería en diez años con otra bodega en cada ciudad</Titulo>}
        <p className="text-[13.5px] text-tinta-tenue">Millones de pesos, de norte a sur</p>
        <ul className="mt-2">
          {CANDIDATOS.map((id) => (
            <Renglon key={id} {...props(id)} />
          ))}
        </ul>
        <Titulo className="mt-5">O sin abrir nada</Titulo>
        <ul className="mt-2">
          <Renglon {...props(STOCK)} />
        </ul>
      </div>
    )

  const alto = 'h-[84px] bajo:h-[66px]'
  const cero = `${(max / (max - min || 1)) * 100}%`
  return (
    <div className="cifras grid gap-x-1 [grid-template-columns:4.4rem_repeat(10,minmax(0,1fr))_1px_8.6rem] xl:gap-x-2 xl:[grid-template-columns:4.4rem_repeat(10,minmax(0,1fr))_1px_minmax(9.5rem,1.75fr)]">
      {aviso && <div className="col-span-full mb-1 border-t pt-2">{aviso}</div>}
      {conBarras && (
        <>
          <Titulo className="col-span-11 mb-1">Lo que ganaría o perdería en diez años con otra bodega en cada ciudad</Titulo>
          <span />
          <Titulo className="mb-1 pl-2">O sin abrir nada</Titulo>
        </>
      )}
      <div className="flex flex-col text-[13px] leading-tight">
        {conBarras && (
          <div className={cn('relative', alto)} aria-hidden>
            <span className="absolute right-0 -translate-y-full pb-1 text-dato" style={{ top: cero }}>
              ganaría
            </span>
            <span className="absolute right-0 pt-1 text-baya" style={{ top: cero }}>
              perdería
            </span>
          </div>
        )}
        <span className="mt-1.5 flex h-[42px] items-center justify-end text-right text-tinta-tenue">
          {combina ? 'suma o resta' : 'millones en diez años'}
        </span>
      </div>
      {norte.map((id) => (
        <Columna key={id} {...props(id)} conBarras={conBarras} alto={alto} />
      ))}
      <button
        type="button"
        onClick={aHoy}
        aria-pressed={!actuales.length}
        aria-label="Santiago, la bodega de hoy: volver al punto de partida"
        className="group flex flex-col rounded-md"
      >
        {conBarras && (
          <span className={cn('relative block w-full', alto)} aria-hidden>
            <Linea en={cero} />
            <span className="absolute left-1/2 flex size-6 -translate-1/2 items-center justify-center rounded-md bg-tinta text-fondo" style={{ top: cero }}>
              <House className="size-3.5" />
            </span>
          </span>
        )}
        <Ficha nombre="Santiago" className={actuales.length ? 'border-tinta bg-superficie' : 'border-tinta bg-tinta text-fondo'}>
          hoy
        </Ficha>
      </button>
      {sur.map((id) => (
        <Columna key={id} {...props(id)} conBarras={conBarras} alto={alto} />
      ))}
      <span aria-hidden className="mx-0 bg-linea" />
      <Columna {...props(STOCK)} conBarras={conBarras} alto={alto} className="ml-2" />
    </div>
  )
}

function Titulo({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('text-[15px] leading-snug font-semibold', className)}>{children}</h2>
}

/** El cero, de lado a lado: cada columna pone su pedazo y tapa el espacio entre ellas. */
function Linea({ en }: { en: string }) {
  return <span className="absolute -inset-x-1 h-px bg-[var(--eje)]" style={{ top: en }} />
}

interface PropsOpcion {
  v: number
  nombre: string
  elegida: boolean
  cerca: boolean
  escala: [number, number]
  boton: ButtonHTMLAttributes<HTMLButtonElement>
}

/** El nombre y la cifra, con cara de botón. */
function Ficha({ nombre, children, className }: { nombre: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn('mt-1.5 flex h-[42px] w-full flex-col items-center justify-center rounded-md border leading-tight transition-colors', className)}>
      <span className="letrero text-[14px] whitespace-nowrap xl:text-[15.5px]">{nombre}</span>
      <span className="text-[13.5px]">{children}</span>
    </span>
  )
}

function Columna({ v, nombre, elegida, cerca, escala: [min, max], boton, conBarras, alto, className }: PropsOpcion & { conBarras: boolean; alto: string; className?: string }) {
  const total = max - min || 1
  const cero = (max / total) * 100
  const largo = (Math.abs(v) / total) * 100
  return (
    <button {...boton} className={cn('group flex min-w-0 flex-col rounded-md', className)}>
      {conBarras && (
        <span className={cn('relative block w-full', alto)} aria-hidden>
          <Linea en={`${cero}%`} />
          <span
            className={cn('absolute left-1/2 w-[46%] max-w-9 min-w-5 -translate-x-1/2 transition-[filter] group-hover:brightness-110', v >= 0 ? 'rounded-t-[3px] bg-dato' : 'rounded-b-[3px] bg-baya')}
            style={{ top: `${v >= 0 ? cero - largo : cero}%`, height: `max(2px, ${largo}%)` }}
          />
        </span>
      )}
      <Ficha
        nombre={nombre}
        className={cn(
          elegida ? 'border-tinta bg-vial text-sobre-vial dark:border-vial' : 'border-[var(--eje)] bg-superficie group-hover:border-tinta group-hover:bg-hundida',
          cerca && !elegida && 'border-tinta bg-hundida',
        )}
      >
        <span className={cn('font-semibold', !elegida && (v >= 0 ? 'text-acento' : 'text-baya'))}>{mmDelta(v)}</span>
      </Ficha>
    </button>
  )
}

/** En el teléfono, una fila por ciudad con su barra a cada lado del cero. */
function Renglon({ v, nombre, elegida, escala: [min, max], boton }: PropsOpcion) {
  const total = max - min || 1
  const cero = (-min / total) * 100
  const largo = (Math.abs(v) / total) * 100
  return (
    <li>
      <button {...boton} className={cn('cifras grid h-11 w-full grid-cols-[7.4rem_minmax(0,1fr)_4.2rem] items-center gap-2 border-b px-2 text-left', elegida && 'rounded-md border-transparent bg-vial text-sobre-vial')}>
        <span className="letrero text-[16.5px] leading-[1.05]">{nombre}</span>
        <span className="relative h-4" aria-hidden>
          <span className="absolute -inset-y-3 w-px bg-[var(--eje)]" style={{ left: `${cero}%` }} />
          <span className={cn('absolute inset-y-0', v >= 0 ? 'rounded-r-[3px] bg-dato' : 'rounded-l-[3px] bg-baya')} style={{ left: `${v >= 0 ? cero : cero - largo}%`, width: `max(2px, ${largo}%)` }} />
        </span>
        <span className={cn('text-right text-[15.5px] font-semibold', !elegida && (v >= 0 ? 'text-acento' : 'text-baya'))}>{mmDelta(v)}</span>
      </button>
    </li>
  )
}
