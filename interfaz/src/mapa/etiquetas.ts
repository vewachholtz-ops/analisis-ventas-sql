// Los nombres sobre el mapa: texto de verdad (HTML) que sigue a su lugar, sin encimarse. No atrapan el mouse: así la
// rueda y el arrastre funcionan también encima de un nombre.
import { Vector3 } from 'three'
import { arriba } from './geo'

export interface Etiqueta {
  id: string
  texto: string
  clase: string
  /** Las de número más bajo se quedan con el lugar. */
  prioridad: number
  /** Dónde va, y a cuántos píxeles de ahí. */
  en: () => Vector3
  corre?: [number, number]
  /** Se muestra solo si la cámara está más cerca que esto (km). */
  hasta?: number
}

/** Izquierda, arriba, derecha y abajo. */
export type Caja = [number, number, number, number]

interface Puesta extends Etiqueta {
  el: HTMLElement
  ancho: number
  alto: number
  visible: boolean
  x: number
  y: number
}

export class Etiquetas {
  private puestas: Puesta[] = []

  constructor(private readonly caja: HTMLElement) {}

  poner(lista: Etiqueta[]): void {
    const antes = new Map(this.puestas.map((p) => [p.id, p]))
    this.puestas = lista
      .map((e) => {
        const ya = antes.get(e.id)
        antes.delete(e.id)
        const el = ya?.el ?? document.createElement('span')
        if (!ya) this.caja.append(el)
        if (el.textContent !== e.texto) el.textContent = e.texto
        el.className = `etiqueta ${e.clase}`
        return { ...e, el, ancho: el.offsetWidth, alto: el.offsetHeight, visible: ya?.visible ?? false, x: 0, y: 0 }
      })
      .sort((a, b) => a.prioridad - b.prioridad)
    for (const p of antes.values()) p.el.remove()
    this.puestas.forEach((p) => p.el.classList.toggle('visible', p.visible))
  }

  /** Vuelve a medir los textos (cuando llega la tipografía). */
  medir(): void {
    for (const p of this.puestas) [p.ancho, p.alto] = [p.el.offsetWidth, p.el.offsetHeight]
  }

  /** `tapas` son los paneles que van sobre el mapa: ahí abajo no se escribe. */
  mover(proyectar: (p: Vector3) => [number, number, boolean], ancho: number, alto: number, distancia: number, tapas: Caja[] = []): void {
    const ocupados: Caja[] = [...tapas]
    for (const p of this.puestas) {
      let ve = !(p.hasta && distancia > p.hasta)
      if (ve) {
        const [x, y, delante] = proyectar(p.en())
        const [dx, dy] = p.corre ?? [0, -4]
        const a = x + dx - p.ancho / 2
        const b = y + dy - p.alto
        const caja: Caja = [a - 3, b - 1, a + p.ancho + 3, b + p.alto + 1]
        ve = delante && a > 4 && b > 4 && a + p.ancho < ancho - 4 && b + p.alto < alto - 4 && !ocupados.some((o) => caja[0] < o[2] && caja[2] > o[0] && caja[1] < o[3] && caja[3] > o[1])
        if (ve) {
          ocupados.push(caja)
          p.x = x
          p.y = y
          p.el.style.transform = `translate(${Math.round(a)}px, ${Math.round(b)}px)`
        }
      }
      if (ve !== p.visible) {
        p.visible = ve
        p.el.classList.toggle('visible', ve)
      }
    }
  }

  /** La etiqueta visible que está bajo ese punto, si hay. */
  bajo(x: number, y: number): string | null {
    for (const p of this.puestas) {
      if (!p.visible) continue
      const [dx, dy] = p.corre ?? [0, -4]
      const a = p.x + dx - p.ancho / 2
      const b = p.y + dy - p.alto
      if (x >= a - 3 && x <= a + p.ancho + 3 && y >= b - 2 && y <= b + p.alto + 2) return p.id
    }
    return null
  }
}

/** Un punto del suelo mira a la cámara si no está al otro lado del borde de la Tierra. */
export function miraACamara(p: Vector3, camara: Vector3): boolean {
  return arriba(p).dot(camara.clone().sub(p)) > 0
}
