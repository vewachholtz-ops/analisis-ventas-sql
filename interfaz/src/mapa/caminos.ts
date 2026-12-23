// Los caminos de Chile como un grafo: por dónde va cada camión y cuántos pasan por cada tramo.
import type { Resultado, Tabla } from '../caso/modelo'

interface Archivo {
  nodos: number
  /** [nodo, nodo, km, línea en milésimas de grado] */
  tramos: [number, number, number, number[]][]
  lugares: Record<string, number>
  mar: Record<string, number[]>
}

export type Linea = [number, number][]

export interface Tramo {
  a: number
  b: number
  km: number
  linea: Linea
  mar: boolean
}

/** Un camino es una lista de tramos con su sentido: 1 va de `a` a `b`; −1, al revés. */
export type Camino = [tramo: number, sentido: 1 | -1][]

function decodificar(q: number[]): Linea {
  let [x, y] = q
  const linea: Linea = [[x / 1000, y / 1000]]
  for (let i = 2; i < q.length; i += 2) {
    x += q[i]
    y += q[i + 1]
    linea.push([x / 1000, y / 1000])
  }
  return linea
}

export class Caminos {
  readonly tramos: Tramo[]
  private readonly lugares: Record<string, number>
  private readonly vecinos: [nodo: number, tramo: number][][]
  private readonly guardados = new Map<string, Camino>()

  constructor(datos: Archivo) {
    this.lugares = datos.lugares
    this.tramos = datos.tramos.map(([a, b, km, linea]) => ({ a, b, km, linea: decodificar(linea), mar: false }))
    for (const [id, linea] of Object.entries(datos.mar))
      this.tramos.push({ a: datos.lugares['B:PMC'], b: datos.lugares[`B:${id}`], km: id === 'GXQ' ? 500 : 1500, linea: decodificar(linea), mar: true })
    this.vecinos = Array.from({ length: datos.nodos }, () => [])
    this.tramos.forEach((t, i) => {
      this.vecinos[t.a].push([t.b, i])
      this.vecinos[t.b].push([t.a, i])
    })
  }

  static async bajar(): Promise<Caminos> {
    const r = await fetch(`${import.meta.env.BASE_URL}mapa/caminos.json`)
    if (!r.ok) throw new Error('faltan las rutas')
    return new Caminos(await r.json())
  }

  /** El camino más corto entre dos lugares: «C:SCL» es un centro, «P:SAI» un puerto y «ANF» una tienda. */
  entre(desde: string, hasta: string): Camino {
    const clave = `${desde}>${hasta}`
    const ya = this.guardados.get(clave)
    if (ya) return ya
    const [ini, fin] = [this.lugares[desde], this.lugares[hasta]]
    const largo = this.vecinos.map(() => Infinity)
    const antes: ([number, number] | null)[] = this.vecinos.map(() => null)
    const listo = new Set<number>()
    largo[ini] = 0
    for (;;) {
      let x = -1
      for (let i = 0; i < largo.length; i++) if (!listo.has(i) && largo[i] < Infinity && (x < 0 || largo[i] < largo[x])) x = i
      if (x < 0 || x === fin) break
      listo.add(x)
      for (const [y, t] of this.vecinos[x]) {
        const d = largo[x] + this.tramos[t].km
        if (d < largo[y]) {
          largo[y] = d
          antes[y] = [x, t]
        }
      }
    }
    const camino: Camino = []
    for (let x = fin; x !== ini && antes[x]; x = antes[x]![0]) camino.unshift([antes[x]![1], this.tramos[antes[x]![1]].b === x ? 1 : -1])
    this.guardados.set(clave, camino)
    return camino
  }

  /** La línea completa de un camino, en el sentido en que se recorre, y si cada punto está en el mar. */
  linea(camino: Camino): { puntos: Linea; mar: boolean[] } {
    const puntos: Linea = []
    const mar: boolean[] = []
    for (const [t, sentido] of camino) {
      const { linea, mar: esMar } = this.tramos[t]
      for (let i = 0; i < linea.length; i++) {
        if (i === 0 && puntos.length) continue
        puntos.push(sentido > 0 ? linea[i] : linea[linea.length - 1 - i])
        mar.push(esMar)
      }
    }
    return { puntos, mar }
  }

  /** Camiones por semana en cada tramo (el signo dice hacia dónde van), y qué tramos se destacan: los que usan los centros
   * nuevos o, si no hay, todos. */
  flujos(tabla: Tabla, red: Resultado): { flujos: Float32Array; tonos: Float32Array } {
    const { caso, s } = tabla
    const f = new Float32Array(this.tramos.length)
    const [nuevos, todos] = [new Float32Array(this.tramos.length), new Float32Array(this.tramos.length)]
    const sumar = (centro: number, camino: Camino, n: number) => {
      for (const [t, sentido] of camino) {
        f[t] += n * sentido
        todos[t] += n
        if (centro) nuevos[t] += n
      }
    }
    for (const t of red.tiendas) sumar(t.centro, this.entre(`C:${caso.centros[t.centro].id}`, caso.tiendas[t.tienda].id), t.viajesSemana)
    red.centros.forEach((c, i) => {
      const importado = red.tiendas.reduce((a, t) => a + (t.centro === c ? caso.tiendas[t.tienda].volumen * caso.tiendas[t.tienda].importado : 0), 0)
      if (red.volumen[i] > 0) sumar(c, this.entre(`P:${caso.puertos[tabla.puerto[c]].id}`, `C:${caso.centros[c].id}`), importado / s.contenedor_m3 / 52)
    })
    const hayNuevos = red.centros.length > 1
    return { flujos: f, tonos: nuevos.map((n, i) => (!hayNuevos || n > todos[i] / 2 ? 1 : 0)) }
  }
}
