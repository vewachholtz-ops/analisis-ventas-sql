// Acomoda los puntos de una nube sin que se tapen: lo usa el gráfico de las 512 redes.
import type { Opcion } from '../caso/modelo'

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
