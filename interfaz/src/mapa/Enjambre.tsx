// Las 512 redes posibles de una mirada: cada punto es una combinación de centros, puesta según lo que vale.
import { useMemo, useRef, useState } from 'react'
import { nombresDe } from '../caso/datos'
import { cambiar, type Derivado } from '../caso/estado'
import type { Opcion } from '../caso/modelo'
import { lista, millones } from '../caso/textos'
import { enteros } from '../lib/formato'
import { cn } from '../lib/utiles'

interface Punto {
  o: Opcion
  x: number
  y: number
}

/** Acomoda los puntos sin que se tapen: cada uno se corre hacia arriba o abajo lo justo. */
export function acomodar(opciones: Opcion[], ancho: number, alto: number, radio: number, desde: number, hasta: number): Punto[] {
  const x = (v: number) => radio + ((Math.max(desde, v) - desde) / (hasta - desde)) * (ancho - 2 * radio)
  const puestos: Punto[] = []
  const paso = radio * 2 + 0.6
  const orden = [...opciones].sort((a, b) => a.evaluacion.van - b.evaluacion.van)
  let inicio = 0
  for (const o of orden) {
    const px = x(o.evaluacion.van)
    while (puestos[inicio] && puestos[inicio].x < px - paso) inicio++
    const cerca = puestos.slice(inicio)
    let y = NaN
    for (let k = 0; k < 80; k++) {
      const q = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (paso * 0.5)
      if (Math.abs(q) > alto / 2 - radio) break
      if (!cerca.some((p) => (p.x - px) ** 2 + (p.y - q) ** 2 < paso * paso - 0.01)) {
        y = q
        break
      }
    }
    // donde ya no cabe nadie, encima de los otros pero dentro de la franja
    if (Number.isNaN(y)) y = (((o.mascara * 0.618) % 1) - 0.5) * (alto - 2 * radio)
    puestos.push({ o, x: px, y })
  }
  return puestos.map((p) => ({ ...p, y: p.y + alto / 2 }))
}

export function Enjambre({ d, ancho = 330, alto = 104 }: { d: Derivado; ancho?: number; alto?: number }) {
  const [sobre, setSobre] = useState<Punto | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const { puntos, desde, hasta } = useMemo(() => {
    const vans = d.opciones.map((o) => o.evaluacion.van)
    const hasta2 = Math.max(...vans, 500) * 1.04
    const desde2 = Math.min(...vans)
    return { puntos: acomodar(d.opciones, ancho - 5, alto, 2.5, desde2, hasta2), desde: desde2, hasta: hasta2 }
  }, [d.opciones, ancho, alto])
  const cero = 2.5 + ((0 - desde) / (hasta - desde)) * (ancho - 10)
  const ganan = d.opciones.filter((o) => o.evaluacion.van > 0.5).length
  const elegido = puntos.find((p) => p.o.mascara === d.mascara)!
  const buscar = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    const [x, y] = [((e.clientX - r.left) / r.width) * ancho, ((e.clientY - r.top) / r.height) * alto]
    let mejor: Punto | null = null
    let cerca = 90
    for (const p of puntos) {
      const q = (p.x - x) ** 2 + (p.y - y) ** 2
      if (q < cerca) [cerca, mejor] = [q, p]
    }
    return mejor
  }
  const m = sobre ?? elegido
  const nombres = nombresDe(m.o.centros)
  return (
    <div className="shrink-0" style={{ width: ancho }}>
      <h2 className="text-[15px] font-semibold">
        {ganan === 0 ? `Ninguna de las ${puntos.length - 1} redes con más centros crea valor` : `${enteros(ganan)} de las ${puntos.length - 1} redes con más centros ${ganan === 1 ? 'crea' : 'crean'} valor`}
      </h2>
      <svg
        ref={svg}
        viewBox={`0 0 ${ancho} ${alto}`}
        width={ancho}
        height={alto}
        role="img"
        aria-label={`Las 512 combinaciones de centros según su valor actual neto: ${ganan} valen más que no abrir ninguno.`}
        className="mt-1 block cursor-pointer touch-manipulation"
        onPointerMove={(e) => setSobre(buscar(e))}
        onPointerLeave={() => setSobre(null)}
        onClick={(e) => {
          const p = buscar(e)
          if (p) cambiar({ mascara: p.o.mascara })
        }}
      >
        <line x1={cero} x2={cero} y1={2} y2={alto - 2} stroke="var(--tinta-tenue)" strokeDasharray="2 3" />
        {puntos.map((p) => (
          <circle key={p.o.mascara} cx={p.x} cy={p.y} r={2.5} fill={p.o.evaluacion.van > 0.5 ? 'var(--dato)' : 'var(--contexto)'} />
        ))}
        {sobre && <circle cx={sobre.x} cy={sobre.y} r={4.5} fill="none" stroke="var(--tinta)" strokeWidth={1.5} />}
        <circle cx={elegido.x} cy={elegido.y} r={5} fill="var(--vial)" stroke="var(--tinta)" strokeWidth={1.6} />
      </svg>
      <div className="relative h-4 text-[12.5px] text-tinta-tenue">
        <span className="absolute left-0">VAN de {millones(desde)}</span>
        <span className="absolute -translate-x-1/2" style={{ left: cero }}>
          0
        </span>
      </div>
      <p className="mt-1.5 text-[13.5px] leading-snug text-tinta-suave" aria-live="polite">
        <span className={cn('font-medium text-tinta')}>{nombres.length ? `Santiago con ${lista(nombres)}` : 'Solo Santiago'}</span>
        {nombres.length ? `: VAN ${millones(m.o.evaluacion.van)}` : ': el punto de partida'}
      </p>
    </div>
  )
}
