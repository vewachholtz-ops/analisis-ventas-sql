// Qué pasa con lo elegido, en tres respuestas: para qué serviría, qué deja cada año y si alcanza a pagarse. La del medio
// es una cascada: lo que se ahorra, lo que se va comiendo cada gasto y lo que queda.
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cambiar, consultaDe, type Derivado, elegidas, STOCK, sumar } from '../caso/estado'
import { mejorCiudad, type Parte, partes, siguientePaso } from '../caso/porque'
import { type Contraste, nombreDe, paraQue, queCambiaria, sePaga } from '../caso/relato'
import { millonesJustos, mm, mmDelta } from '../caso/textos'
import { Boton, estiloBoton } from '../componentes/ui'
import { cn } from '../lib/utiles'
import { tramoDias } from './objetos'

export function PorQue({ d, combina, setCombina, alElegir }: { d: Derivado; combina: boolean; setCombina: (v: boolean) => void; alElegir: (id: string) => void }) {
  const actuales = elegidas(d)
  const { texto, contraste } = paraQue(d)
  const cambiaria = queCambiaria(d)
  return (
    <section aria-label="Por qué" aria-live="polite" className="relative grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_minmax(0,18.5rem)] xl:grid-cols-[minmax(16rem,1fr)_minmax(0,2.4fr)_minmax(25.5rem,1.35fr)]">
      <div>
        <Pregunta>¿Para qué serviría?</Pregunta>
        <p className="mt-1.5 text-[15px] leading-snug">{texto}</p>
        {contraste && <AntesYDespues {...contraste} />}
      </div>
      <div className="min-w-0">
        <Pregunta>
          ¿Qué deja cada año? <span className="font-sans text-[13.5px] font-normal text-tinta-tenue">En millones de pesos</span>
        </Pregunta>
        <Cascada key={actuales.join()} partes={partes(d.hoy, d.red)} queda={d.total.mejoraAnual} soloStock={!d.mascara} />
      </div>
      <div className="lg:pr-7">
        <Pregunta>¿Alcanza a pagarse?</Pregunta>
        <p className="mt-1.5 text-[15px] leading-snug">{sePaga(d)}</p>
        {cambiaria && <p className="mt-1.5 text-[15px] leading-snug text-tinta-suave">{cambiaria}</p>}
        <Pasos d={d} combina={combina} setCombina={setCombina} alElegir={alElegir} />
      </div>
      <button
        type="button"
        onClick={() => {
          setCombina(false)
          cambiar({ mascara: 0, stock: false })
        }}
        aria-label="Quitar y volver a hoy"
        title="Quitar y volver a hoy"
        className="absolute -top-1.5 -right-2 flex size-9 items-center justify-center rounded-md text-tinta-suave hover:bg-hundida hover:text-tinta"
      >
        <X className="size-5" aria-hidden />
      </button>
    </section>
  )
}

const Pregunta = ({ children }: { children: ReactNode }) => <h2 className="letrero text-[1.3rem]">{children}</h2>

/** Lo que conviene hacer ahora, y las salidas de siempre. */
function Pasos({ d, combina, setCombina, alElegir }: { d: Derivado; combina: boolean; setCombina: (v: boolean) => void; alElegir: (id: string) => void }) {
  const paso = siguientePaso(d)
  const mejor = mejorCiudad(d)
  const nombre = paso && nombreDe(paso.id)
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
      {!paso ? (
        <a href={`#recomendacion${consultaDe(d)}`} className={estiloBoton('vial')}>
          Leer la recomendación
        </a>
      ) : paso.tipo === 'cambiar' ? (
        <Boton
          variante="vial"
          onClick={() => {
            setCombina(false)
            cambiar({ mascara: 0, stock: false })
            alElegir(mejor!)
          }}
        >
          {elegidas(d).includes(paso.id) ? `Dejar solo ${nombre}: ${millonesJustos(paso.total)}` : `Ver ${nombre}, la que más gana`}
        </Boton>
      ) : (
        <Boton
          variante="vial"
          className="h-auto min-h-9 max-w-full shrink py-1 text-left leading-tight whitespace-normal"
          onClick={() => {
            setCombina(true)
            sumar(paso.id)
          }}
        >
          {paso.tipo === 'quitar' ? 'Quitar ' : paso.id === STOCK ? 'Además, ' : 'Sumar '}
          {paso.id === STOCK ? 'repartir mejor el stock' : nombre}: total {millonesJustos(paso.total)}
        </Boton>
      )}
      {!combina && (
        <button type="button" className="rounded-sm text-[14.5px] font-medium text-acento hover:underline" onClick={() => setCombina(true)}>
          {d.mascara ? 'Combinar con otra' : 'Combinar con una bodega'}
        </button>
      )}
    </div>
  )
}

function AntesYDespues({ que, hoy, despues, ver, enDias }: Contraste) {
  const max = Math.max(hoy, despues)
  return (
    <figure className="cifras mt-2.5">
      <figcaption className="text-[13.5px] text-tinta-tenue">{que}</figcaption>
      {(
        [
          ['Hoy', hoy],
          ['Después', despues],
        ] as const
      ).map(([cuando, x]) => (
        <div key={cuando} className="mt-1 grid grid-cols-[3.5rem_minmax(0,1fr)_4rem] items-center gap-2 text-[14.5px]">
          <span className="text-tinta-suave">{cuando}</span>
          <span className="h-3 rounded-r-[3px] transition-[width] duration-500" style={{ width: `${(x / max) * 100}%`, background: enDias ? `var(--d${tramoDias(x)})` : cuando === 'Hoy' ? 'var(--contexto)' : 'var(--dato)' }} />
          <span className="font-semibold">{ver(x)}</span>
        </div>
      ))}
    </figure>
  )
}

/** Cómo se llama cada parte, según sume o reste. */
function rotulo({ id, monto }: Parte, soloStock: boolean): string {
  if (id === 'camiones') return monto >= 0 ? 'Ahorra en camiones' : 'Gasta más en camiones'
  if (id === 'venta') return monto >= 0 ? 'Vende más' : 'Vende menos'
  if (id === 'traer') return monto > 0 ? 'Ahorra en traer la mercadería' : 'Llevar la mercadería allá'
  return soloStock ? 'Guardar más stock' : monto > 0 ? 'Ahorra en bodegas' : 'Mantener otra bodega'
}

function Cascada({ partes: todas, queda, soloStock }: { partes: Parte[]; queda: number; soloStock: boolean }) {
  // lo que no cambia no se dibuja
  const visibles = todas.filter((p) => Math.abs(p.monto) >= 0.5)
  let lleva = 0
  const pasos = visibles.map((p) => {
    const desde = lleva
    lleva += p.monto
    return { nombre: rotulo(p, soloStock), desde, hasta: lleva, texto: mmDelta(p.monto), tono: p.monto >= 0 ? 'bg-dato' : 'bg-baya' }
  })
  const barras = [...pasos, { nombre: 'Queda cada año', desde: 0, hasta: queda, texto: mm(queda), tono: queda >= 0 ? 'bg-tinta' : 'bg-baya' }]
  const max = Math.max(0, ...barras.flatMap((b) => [b.desde, b.hasta]))
  const min = Math.min(0, ...barras.flatMap((b) => [b.desde, b.hasta]))
  const y = (v: number) => ((max - v) / (max - min || 1)) * 100
  return (
    <div
      role="img"
      aria-label={`${pasos.map((p) => `${p.nombre}: ${p.texto}`).join('. ')}. Queda cada año: ${mm(queda)} millones de pesos.`}
      className="cifras mt-1 grid"
      style={{ gridTemplateColumns: `repeat(${barras.length}, minmax(0, 1fr))`, maxWidth: barras.length < 5 ? `${barras.length * 9.5}rem` : undefined }}
    >
      {barras.map((b, i) => {
        const [arriba, abajo] = [y(Math.max(b.desde, b.hasta)), y(Math.min(b.desde, b.hasta))]
        const ultima = i === barras.length - 1
        return (
          <div key={b.nombre} className="min-w-0">
            <div className="relative mt-5 h-[96px] bajo:h-[78px]">
              {!ultima && <span className="absolute left-1/2 w-full border-t border-dashed border-[var(--eje)]" style={{ top: `${y(b.hasta)}%` }} />}
              <span className="absolute inset-x-0 h-px bg-[var(--eje)]" style={{ top: `${y(0)}%` }} />
              <span
                className={cn('crece absolute left-1/2 w-[58%] max-w-16 -translate-x-1/2 rounded-[2px]', b.tono)}
                style={{ top: `${arriba}%`, height: `max(2px, ${abajo - arriba}%)`, transformOrigin: b.hasta >= b.desde ? 'bottom' : 'top', animationDelay: `${i * 110}ms` }}
              />
              <span className={cn('absolute inset-x-0 -translate-y-full pb-0.5 text-center text-[14px] font-semibold', ultima && 'text-[15.5px]')} style={{ top: `${arriba}%` }}>
                {b.texto}
              </span>
            </div>
            <p className={cn('mt-1 px-0.5 text-center text-[13.5px] leading-[1.15] text-balance text-tinta-suave', ultima && 'font-semibold text-tinta')}>{b.nombre}</p>
          </div>
        )
      })}
    </div>
  )
}
