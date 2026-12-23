// Todos los supuestos del modelo, con su rango y su fuente. Mover uno recalcula el mapa, las opciones y el negocio.
import { ExternalLink, RotateCcw } from 'lucide-react'
import { useId, useState } from 'react'
import { GRUPOS, type Supuesto, SUPUESTOS } from '../caso/datos'
import { cambiar, ponerSupuesto, useCaso } from '../caso/estado'
import { Boton } from '../componentes/ui'
import { NB, numero } from '../lib/formato'
import { cn } from '../lib/utiles'

const esParte = (s: { unidad: string }) => s.unidad.startsWith('%')
const decimales = (s: Supuesto) => {
  const paso = (s.max - s.min) * (esParte(s) ? 100 : 1)
  return paso >= 50 ? 0 : paso >= 5 ? 1 : paso >= 0.5 ? 2 : 3
}

/** 0.65 con unidad «%» → «65 %»; 1200 con «$/litro» → «1.200 $/litro». */
export function verSupuesto(s: { unidad: string }, v: number, d?: number): string {
  if (esParte(s)) {
    const resto = s.unidad.slice(1).trim()
    return `${numero(v * 100, d ?? (Math.abs((v * 100) % 1) > 0.001 ? 1 : 0))}${NB}%${resto && resto !== 'nominal' ? ` ${resto}` : ''}`
  }
  const cifras = d ?? (v >= 100 || Number.isInteger(v) ? 0 : v >= 10 ? 1 : 2)
  return s.unidad.startsWith('$') ? `$${numero(v, cifras)}${s.unidad.slice(1).replace('/', ' por ')}` : `${numero(v, cifras)}${NB}${s.unidad}`
}

export function Supuestos() {
  const d = useCaso()
  const [grupo, setGrupo] = useState(GRUPOS[0].id)
  const g = GRUPOS.find((x) => x.id === grupo)!
  return (
    <div className="rounded-lg border bg-superficie">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-3 py-2">
        <div role="tablist" aria-label="Grupo de supuestos" className="flex flex-wrap gap-1">
          {GRUPOS.map((x) => {
            const tocados = x.supuestos.filter((s) => d.cambiados.includes(s.id)).length
            return (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={x.id === grupo}
                onClick={() => setGrupo(x.id)}
                className={cn('h-9 rounded-md px-3 text-[15px] text-tinta-suave hover:text-tinta', x.id === grupo && 'bg-hundida font-semibold text-tinta')}
              >
                {x.nombre}
                {tocados > 0 && <span className="ml-1.5 rounded-[3px] bg-vial px-1.5 py-0.5 text-[13px] text-sobre-vial">{tocados}</span>}
              </button>
            )
          })}
        </div>
        {d.cambiados.length > 0 && (
          <Boton tamano="sm" onClick={() => cambiar({ supuestos: SUPUESTOS })}>
            <RotateCcw aria-hidden />
            Volver a los de partida
          </Boton>
        )}
      </div>
      <div className="overflow-hidden">
        <ul className="-mb-px grid gap-x-10 px-5 sm:grid-cols-2 xl:grid-cols-3">
          {g.supuestos.map((s) => (
            <Perilla key={s.id} s={s} valor={d.supuestos[s.id]} />
          ))}
        </ul>
      </div>
      {g.notas && (
        <ul className="space-y-1.5 border-t bg-hundida/50 px-5 py-3.5 text-[13.5px] leading-snug text-tinta-suave">
          {g.notas.map((n) => (
            <li key={n.texto} className="max-w-[110ch]">
              {n.texto}
              {n.url && <Fuente url={n.url} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Fuente({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 whitespace-nowrap text-acento hover:underline">
      Fuente
      <ExternalLink className="size-3" aria-hidden />
    </a>
  )
}

function Perilla({ s, valor }: { s: Supuesto; valor: number }) {
  const id = useId()
  const cambiado = valor !== s.valor
  const fijo = s.max === s.min
  return (
    <li className="border-b py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[15px] leading-snug">
          {s.nombre}
        </label>
        <output className={cn('cifras shrink-0 text-[15px] font-semibold', cambiado && 'rounded-[3px] bg-vial px-1.5 text-sobre-vial')}>{verSupuesto(s, valor, esParte(s) || s.max - s.min < 50 ? undefined : decimales(s))}</output>
      </div>
      {!fijo && (
        <>
          <input
            id={id}
            type="range"
            min={s.min}
            max={s.max}
            step={(s.max - s.min) / 100}
            value={valor}
            onChange={(e) => ponerSupuesto(s.id, Math.abs(+e.target.value - s.valor) < (s.max - s.min) / 120 ? s.valor : +e.target.value)}
            className="mt-2 block h-5 w-full cursor-pointer accent-acento"
          />
          <p className="cifras flex justify-between text-[13px] text-tinta-tenue">
            <span>{verSupuesto({ unidad: esParte(s) ? '%' : '' }, s.min)}</span>
            {cambiado && (
              <button type="button" onClick={() => ponerSupuesto(s.id, s.valor)} className="text-acento hover:underline">
                volver a {verSupuesto({ unidad: esParte(s) ? '%' : '' }, s.valor)}
              </button>
            )}
            <span>{verSupuesto({ unidad: esParte(s) ? '%' : '' }, s.max)}</span>
          </p>
        </>
      )}
      <p className="mt-1.5 text-[13.5px] leading-snug text-tinta-suave">
        {s.fuente ?? 'Supuesto del caso, sin fuente pública.'}
        {s.url && <Fuente url={s.url} />}
      </p>
    </li>
  )
}
