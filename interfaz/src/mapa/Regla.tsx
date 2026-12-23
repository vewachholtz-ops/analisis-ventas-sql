// La regla de norte a sur: una barra por tienda con sus días de entrega, y debajo los diez lugares donde puede haber un
// centro. Tocar uno lo abre o lo cierra.
import { useLayoutEffect, useRef, useState } from 'react'
import { CASO } from '../caso/datos'
import { alternarCentro, type Derivado } from '../caso/estado'
import { dias } from '../caso/textos'
import { cn } from '../lib/utiles'
import type { Cosa } from './Lienzo'
import { tramoDias } from './objetos'

/** En qué barra va cada centro: la de la tienda de su ciudad. Santiago, en Quilicura. */
const LUGAR = CASO.centros.map((c, i) => CASO.tiendas.findIndex((t) => t.id === (i ? c.id : 'QUI')))
const MAXIMO = 9
/** Los nombres van en dos filas para no toparse. */
const BAJO = new Set(['ANF', 'YAI', 'LSQ'])

export function Regla({ d, sobre, alPasar, alTocar }: { d: Derivado; sobre: Cosa | null; alPasar: (c: Cosa | null) => void; alTocar: (c: Cosa) => void }) {
  const caja = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(0)
  useLayoutEffect(() => {
    const o = new ResizeObserver(() => setAncho(caja.current?.clientWidth ?? 0))
    o.observe(caja.current!)
    return () => o.disconnect()
  }, [])
  const paso = ancho / CASO.tiendas.length
  const abiertos = new Set(d.red.centros)
  const t = sobre?.tipo === 'tienda' ? sobre.i : null
  // en una pantalla angosta los diez lugares no caben bajo su barra: van en una lista
  const cabe = paso >= 18
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <h2 className="text-[15px] font-semibold">
          {t === null ? 'Días que demora reponer cada tienda, de norte a sur' : `${CASO.tiendas[t].nombre}: ${dias(d.red.tiendas[t].diasEntrega)}`}
          {t !== null && d.red.tiendas[t].diasEntrega < d.hoy.tiendas[t].diasEntrega - 0.05 && (
            <span className="font-normal text-tinta-suave">, hoy {dias(d.hoy.tiendas[t].diasEntrega)}</span>
          )}
        </h2>
        <ul className="flex flex-wrap gap-x-3 text-[13px] whitespace-nowrap text-tinta-suave" aria-label="Colores">
          {['menos de 2,6', 'hasta 3,6', 'hasta 5', 'más de 5 días'].map((x, i) => (
            <li key={x} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px]" style={{ background: `var(--d${i + 1})` }} aria-hidden />
              {x}
            </li>
          ))}
        </ul>
      </div>
      <div ref={caja} className="relative mt-1.5" onPointerLeave={() => alPasar(null)}>
        <div className="flex h-[74px] items-end border-b border-[var(--eje)] bajo:h-[52px]">
          {CASO.tiendas.map((x, i) => {
            const hoy = d.hoy.tiendas[i].diasEntrega
            const ahora = d.red.tiendas[i].diasEntrega
            return (
              <button
                key={x.id}
                type="button"
                tabIndex={-1}
                aria-label={`${x.nombre}: ${dias(ahora)}`}
                onPointerEnter={() => alPasar({ tipo: 'tienda', i })}
                onClick={() => alTocar({ tipo: 'tienda', i })}
                className="group relative h-full flex-1"
              >
                <span
                  aria-hidden
                  className="absolute inset-x-[14%] bottom-0 rounded-t-[2px] border border-b-0 border-dashed border-[var(--tinta-tenue)] opacity-60"
                  style={{ height: `${(hoy / MAXIMO) * 100}%` }}
                />
                <span
                  aria-hidden
                  className={cn('absolute inset-x-[14%] bottom-0 rounded-t-[2px] transition-[height,background-color] duration-700', t === i && 'outline-2 outline-tinta')}
                  style={{ height: `${(ahora / MAXIMO) * 100}%`, background: `var(--d${tramoDias(ahora)})` }}
                />
              </button>
            )
          })}
        </div>
        {!cabe && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {CASO.centros.map((c, i) => (
              <li key={c.id}>
                <button
                  type="button"
                  aria-pressed={abiertos.has(i)}
                  disabled={i === 0}
                  onClick={() => alternarCentro(c.id)}
                  className={cn('flex h-9 items-center gap-1.5 rounded-md border pr-3 pl-2 text-[14.5px]', abiertos.has(i) ? 'border-transparent bg-vial font-semibold text-sobre-vial' : 'bg-superficie', i === 0 && 'bg-tinta text-fondo')}
                >
                  <Signo abierto={abiertos.has(i)} />
                  {c.nombre}
                </button>
              </li>
            ))}
          </ul>
        )}
        {cabe && (
          <div className="relative h-[62px]">
            {CASO.centros.map((c, i) => {
              const abierto = abiertos.has(i)
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={abierto}
                  disabled={i === 0}
                  title={i === 0 ? 'El centro que existe hoy' : abierto ? `Cerrar el centro de ${c.nombre}` : `Abrir un centro en ${c.nombre}`}
                  onPointerEnter={() => alPasar({ tipo: 'centro', i })}
                  onFocus={() => alPasar({ tipo: 'centro', i })}
                  onBlur={() => alPasar(null)}
                  onClick={() => alternarCentro(c.id)}
                  className="group pointer-events-none absolute top-[5px] flex w-24 -translate-x-1/2 flex-col items-center"
                  style={{ left: (LUGAR[i] + 0.5) * paso }}
                >
                  <span
                    className={cn(
                      'pointer-events-auto flex size-[22px] items-center justify-center rounded-md border-2 transition-colors',
                      abierto ? 'border-tinta bg-vial text-sobre-vial dark:border-vial' : 'border-[var(--tinta-tenue)] bg-superficie text-tinta-suave group-hover:border-tinta group-hover:bg-vial group-hover:text-sobre-vial',
                      i === 0 && 'border-tinta bg-tinta text-fondo dark:border-tinta dark:bg-tinta',
                    )}
                  >
                    <Signo abierto={abierto} />
                  </span>
                  <span className={cn('letrero pointer-events-auto pt-0.5 text-[14.5px] leading-tight whitespace-nowrap', BAJO.has(c.id) && paso < 76 && 'pt-[17px]', abierto ? 'text-tinta' : 'font-medium text-tinta-suave')}>
                    {c.nombre}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function Signo({ abierto }: { abierto: boolean }) {
  return (
    <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden>
      {abierto ? <path d="M1.5 10.5V4.6L6 1.8l4.5 2.8v5.9M4 10.5V7h4v3.5" /> : <path d="M6 2v8M2 6h8" />}
    </svg>
  )
}
