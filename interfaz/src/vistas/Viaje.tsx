// El viaje de un contenedor: seis paradas, del barco al mostrador, con las cifras del modelo. Es la historia que explica
// por qué la distancia cuesta tanto.
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { type RefObject, useEffect } from 'react'
import { CASO } from '../caso/datos'
import { LAMINAS } from '../caso/diagnostico'
import { cambiar, type Derivado } from '../caso/estado'
import { tarifaKm } from '../caso/modelo'
import { dias, millones } from '../caso/textos'
import { Boton } from '../componentes/ui'
import { NB, numero } from '../lib/formato'
import type { Vista } from '../mapa/camara'
import type { Mando } from '../mapa/Lienzo'

interface Parada {
  titulo: string
  texto: string
  vista: Pick<Vista, 'lon' | 'lat' | 'distancia' | 'inclinacion'>
  ms: number
}

/** El viaje de hoy, con todo saliendo de Santiago. */
export function paradas(d: Derivado): Parada[] {
  const s = d.supuestos
  const { hoy, tablaHoy } = d
  const tienda = (id: string) => hoy.tiendas[CASO.tiendas.findIndex((t) => t.id === id)]
  const importado = CASO.tiendas.reduce((a, t) => a + t.volumen * t.importado, 0)
  const contenedores = importado / s.contenedor_m3
  const [temuco, pa] = [tienda('ZCO'), tienda('PUQ')]
  const natales = CASO.tiendas.find((t) => t.id === 'PUQ')!
  const acarreo = s.contenedor_m3 * tablaHoy.entrada[0][0]
  // lo que de verdad costó en el último año, el mismo número del diagnóstico
  const porCien = Number(LAMINAS.servir.publicada.find((f) => f.tienda === 'Punta Arenas')!.transporte_por_100)
  return [
    {
      titulo: 'Un contenedor viene de Asia',
      texto: `Trae ${numero(s.contenedor_m3)}${NB}m³ de lavadoras, taladros o platos. Entre que se pide y llega pasan unos ${numero(s.plazo_importado)} días, y cerca de un mes es de mar.`,
      vista: { lon: -78.6, lat: -31.6, distancia: 1500, inclinacion: 38 },
      ms: 3200,
    },
    {
      titulo: 'Entra por San Antonio',
      texto: `Como los ${numero(Math.round(contenedores / 100) * 100)} contenedores que la cadena trae al año: todos por el mismo puerto. Retirarlo, llevarlo a Santiago y devolverlo vacío cuesta unos $${numero(Math.round(acarreo / 1e4) * 1e4)}.`,
      vista: { lon: -71.62, lat: -33.58, distancia: 170, inclinacion: 32 },
      ms: 3600,
    },
    {
      titulo: 'Se abre en el centro de distribución',
      texto: `${numero(Math.round(hoy.m2[0] / 100) * 100)}${NB}m² en Quilicura abastecen a las ${CASO.tiendas.length} tiendas, de Arica a Punta Arenas. Acá la caja espera su turno.`,
      vista: { lon: -70.72, lat: -33.42, distancia: 190, inclinacion: 33 },
      ms: 2600,
    },
    {
      titulo: 'Sube a un camión por la Ruta 5',
      texto: `Hasta Temuco son ${numero(temuco.km)}${NB}km y ${dias(temuco.diasEntrega)} desde que la tienda pide. Cada kilómetro cuesta $${numero(tarifaKm(s))}, y buena parte de la vuelta también se paga.`,
      vista: { lon: -72.2, lat: -36.6, distancia: 720, inclinacion: 36 },
      ms: 3600,
    },
    {
      titulo: 'Cruza los canales en barcaza',
      texto: `No hay camino por Chile hasta Magallanes. De Puerto Montt a Puerto Natales, la barcaza agrega ${dias(natales.barcazaDias)} con la espera del zarpe y ${millones(natales.barcaza / 1e6)} por camión, ida y vuelta.`,
      vista: { lon: -73.9, lat: -46.6, distancia: 1150, inclinacion: 40 },
      ms: 3600,
    },
    {
      titulo: 'Y llega al mostrador en Punta Arenas',
      texto: `${dias(pa.diasEntrega)} después de pedirlo, si no faltó antes. De cada $100 que paga el cliente, $${numero(porCien)} se fueron en traerlo desde Santiago.`,
      vista: { lon: -71.3, lat: -53.1, distancia: 330, inclinacion: 34 },
      ms: 3400,
    },
  ]
}

export function Viaje({ d, i, ir, mando }: { d: Derivado; i: number; ir: (i: number | null) => void; mando: RefObject<Mando | null> }) {
  const lista = paradas(d)
  const p = lista[i]
  const ultima = i === lista.length - 1
  useEffect(() => {
    // la primera parada es sobre un barco de verdad: donde vaya en ese momento
    const barco = i ? null : mando.current?.escena()?.trafico?.unBarco()
    if (barco) mando.current?.volar({ lon: barco[0], lat: barco[1], distancia: 330, inclinacion: 23 }, p.ms, 38)
    else mando.current?.volar(p.vista, p.ms)
    // solo al cambiar de parada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ir(null)
      else if (e.key === 'ArrowRight' && !ultima) ir(i + 1)
      else if (e.key === 'ArrowLeft' && i) ir(i - 1)
      else return
      e.stopPropagation()
      e.preventDefault()
    }
    addEventListener('keydown', tecla, true)
    return () => removeEventListener('keydown', tecla, true)
  }, [i, ir, ultima])
  return (
    <section
      data-tapa
      aria-label="El viaje de un contenedor"
      className="rounded-lg border bg-superficie p-5 md:max-lg:col-span-2 lg:pointer-events-auto lg:absolute lg:bottom-8 lg:left-1/2 lg:w-[41rem] lg:-translate-x-1/2 lg:bg-panel lg:px-7 lg:py-5 lg:backdrop-blur-md"
    >
      <div className="flex items-start gap-3">
        <div aria-live="polite" className="min-h-[11rem] flex-1 sm:min-h-[5.6rem]">
          <h1 className="letrero text-[1.9rem]">{p.titulo}</h1>
          <p className="mt-1.5 text-[16.5px] leading-snug">{p.texto}</p>
        </div>
        <button type="button" onClick={() => ir(null)} aria-label="Terminar el viaje" className="-mt-1.5 -mr-3 flex size-9 shrink-0 items-center justify-center rounded-md text-tinta-suave hover:bg-hundida">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Boton onClick={() => ir(i - 1)} disabled={!i} aria-label="Parada anterior">
          <ArrowLeft aria-hidden />
        </Boton>
        {ultima ? (
          <Boton
            variante="vial"
            onClick={() => {
              ir(null)
              cambiar({ mascara: d.mejorConStock.mascara, stock: true })
            }}
          >
            ¿Y si saliera de más cerca?
          </Boton>
        ) : (
          <Boton variante="vial" onClick={() => ir(i + 1)}>
            Seguir
            <ArrowRight aria-hidden />
          </Boton>
        )}
        <ol className="ml-auto flex gap-1.5" aria-label={`Parada ${i + 1} de ${lista.length}`}>
          {lista.map((x, k) => (
            <li key={x.titulo}>
              <button type="button" onClick={() => ir(k)} aria-label={x.titulo} aria-current={k === i ? 'step' : undefined} className="flex h-6 items-center">
                <span className={k <= i ? 'h-1.5 w-4 rounded-[2px] bg-vial sm:w-7' : 'h-1.5 w-4 rounded-[2px] bg-[var(--eje)] sm:w-7'} />
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
