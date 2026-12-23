// Los nombres sobre el mapa: texto de verdad (HTML) que sigue a su lugar, sin encimarse. No atrapan el mouse: así la
// rueda y el arrastre funcionan también encima de un nombre.
import { Vector3 } from 'three'
import { arriba } from './geo'

export interface Etiqueta {
  id: string
  texto: string
  /** Una segunda línea, más chica. */
  nota?: string
  clase: string
  /** Las de número más bajo se quedan con el lugar. */
  prioridad: number
  /** Dónde va, y a cuántos píxeles de ahí. */
  en: () => Vector3
  corre?: [number, number]
  /** Otros lugares donde ponerla, si en el suyo no cabe. */
  otros?: [number, number][]
  /** Las de una misma fila se corren de lado lo justo para no encimarse. */
  fila?: boolean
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
  /** Su esquina de arriba a la izquierda. */
  x: number
  y: number
}

/** Los centros que quedan más cerca de los deseados sin que las cajas se topen. Van ordenados de menor a mayor. */
export function repartir(deseados: number[], anchos: number[]): number[] {
  const grupos: { desde: number; n: number; ancho: number; inicio: number; suma: number }[] = []
  deseados.forEach((x, i) => {
    let g = { desde: i, n: 1, ancho: anchos[i], inicio: x - anchos[i] / 2, suma: x - anchos[i] / 2 }
    for (let antes = grupos[grupos.length - 1]; antes && antes.inicio + antes.ancho > g.inicio; antes = grupos[grupos.length - 1]) {
      grupos.pop()
      // cada caja querría que su grupo partiera en otro lado: parte en el promedio
      const suma = antes.suma + g.suma - antes.ancho * g.n
      g = { desde: antes.desde, n: antes.n + g.n, ancho: antes.ancho + g.ancho, inicio: suma / (antes.n + g.n), suma }
    }
    grupos.push(g)
  })
  const centros: number[] = []
  for (const g of grupos) {
    let x = g.inicio
    for (let i = g.desde; i < g.desde + g.n; i++) {
      centros.push(x + anchos[i] / 2)
      x += anchos[i]
    }
  }
  return centros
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
        if (ya?.texto !== e.texto || ya.nota !== e.nota) {
          el.textContent = e.texto
          if (e.nota) el.append(Object.assign(document.createElement('small'), { textContent: e.nota }))
        }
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
    const fila = this.enFila(proyectar)
    for (const p of this.puestas) {
      let ve = false
      if (!p.hasta || distancia <= p.hasta) {
        const [x, y, delante] = proyectar(p.en())
        const enSuFila = fila.get(p)
        const lugares = enSuFila ? [enSuFila] : [p.corre ?? [0, -4], ...(p.otros ?? [])].map(([dx, dy]) => [x + dx - p.ancho / 2, y + dy - p.alto])
        for (const [a, b] of lugares) {
          const caja: Caja = [a - 3, b - 1, a + p.ancho + 3, b + p.alto + 1]
          ve = delante && a > 4 && b > 4 && a + p.ancho < ancho - 4 && b + p.alto < alto - 4 && !ocupados.some((o) => caja[0] < o[2] && caja[2] > o[0] && caja[1] < o[3] && caja[3] > o[1])
          if (!ve) continue
          ocupados.push(caja)
          p.x = a
          p.y = b
          p.el.style.transform = `translate(${Math.round(a)}px, ${Math.round(b)}px)`
          break
        }
      }
      if (ve !== p.visible) {
        p.visible = ve
        p.el.classList.toggle('visible', ve)
      }
    }
  }

  /** Dónde van las de la fila: hacia el mar y repartidas a lo largo de la costa, esté Chile acostado o de pie. */
  private enFila(proyectar: (p: Vector3) => [number, number, boolean]): Map<Puesta, [number, number]> {
    const q = this.puestas.filter((p) => p.fila).map((p) => ({ p, en: proyectar(p.en()) }))
    if (!q.length) return new Map()
    const largo = (k: 0 | 1) => Math.max(...q.map((o) => o.en[k])) - Math.min(...q.map((o) => o.en[k]))
    const k = largo(0) >= largo(1) ? 0 : 1
    q.sort((a, b) => a.en[k] - b.en[k])
    const centros = repartir(
      q.map((o) => o.en[k]),
      q.map((o) => (k ? o.p.alto + 4 : o.p.ancho + 7)),
    )
    return new Map(q.map(({ p, en }, i) => [p, k ? [en[0] - 14 - p.ancho, centros[i] - p.alto / 2] : [centros[i] - p.ancho / 2, en[1] + 21]]))
  }

  /** La etiqueta visible que está bajo ese punto, si hay. */
  bajo(x: number, y: number): string | null {
    for (const p of this.puestas) {
      if (!p.visible) continue
      if (x >= p.x - 3 && x <= p.x + p.ancho + 3 && y >= p.y - 2 && y <= p.y + p.alto + 2) return p.id
    }
    return null
  }
}

/** Un punto del suelo mira a la cámara si no está al otro lado del borde de la Tierra. */
export function miraACamara(p: Vector3, camara: Vector3): boolean {
  return arriba(p).dot(camara.clone().sub(p)) > 0
}
