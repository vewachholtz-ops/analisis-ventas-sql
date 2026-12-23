// Lo que va sobre el relieve y cambia con la red: la columna de cada tienda, los centros que caen en su lugar, los
// puertos, los camiones en ruta y los barcos.
import { Color, Group, Vector3 } from 'three'
import type { Caso } from '../caso/datos'
import type { Resultado, Tabla } from '../caso/modelo'
import type { Caminos, Linea } from './caminos'
import { arriba, lonLat, punto, rumbos } from './geo'
import { barcaza, barco, camion, centro, columna, Copias, estela, materialEstela, materialPieza, puerto, tienda } from './piezas'
import type { Compartido } from './terreno'

/** De dónde se mira: el tamaño de un píxel en km según la distancia, y cuánto se ha acercado la cámara (0 a 1). */
export interface Mirada {
  kmPx: (p: Vector3) => number
  /** Si ese lugar está de este lado del horizonte; `u` es su vertical. */
  seVe: (p: Vector3, u: Vector3) => boolean
  cerca: number
  exagera: number
}

const mezcla = (a: number, b: number, t: number) => a + (b - a) * t
const rebote = (t: number) => {
  // cae, rebota poco y se queda
  const [n, d] = [7.5625, 2.75]
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
  return n * (t -= 2.625 / d) * t + 0.984375
}

/** Un punto fijo del suelo: guarda su vertical y su altura, y se recalcula si cambia la exageración. */
class Ancla {
  readonly arriba: Vector3
  readonly sur: Vector3
  readonly este: Vector3
  readonly pos = new Vector3()
  constructor(
    readonly lon: number,
    readonly lat: number,
    readonly alto: number,
  ) {
    this.arriba = arriba(punto(lon, lat))
    const r = rumbos(lon, lat)
    this.sur = r.norte.negate()
    this.este = r.este
  }
  en(exagera: number): Vector3 {
    return punto(this.lon, this.lat, this.alto * exagera, this.pos)
  }
}

/** Un recorrido por el mapa: puntos con su altura y los km acumulados. */
class Recorrido {
  readonly km: number[] = [0]
  readonly mar: boolean[]
  private readonly v: Vector3[]
  private readonly h: number[]
  constructor(puntos: Linea, mar: boolean[], altura: (lon: number, lat: number) => number) {
    this.mar = mar
    this.v = puntos.map(([x, y]) => arriba(punto(x, y)))
    this.h = puntos.map(([x, y], i) => (mar[i] ? 0 : altura(x, y)))
    for (let i = 1; i < puntos.length; i++) this.km.push(this.km[i - 1] + this.v[i].distanceTo(this.v[i - 1]) * 6371)
  }
  get largo(): number {
    return this.km[this.km.length - 1]
  }
  /** Deja en `p` el lugar a `km` del inicio y en `f` hacia dónde va; dice si es mar. */
  en(km: number, exagera: number, p: Vector3, f: Vector3): boolean {
    let a = 0
    let b = this.km.length - 1
    while (b - a > 1) {
      const m = (a + b) >> 1
      if (this.km[m] <= km) a = m
      else b = m
    }
    const t = Math.max(0, Math.min(1, (km - this.km[a]) / Math.max(1e-6, this.km[b] - this.km[a])))
    p.copy(this.v[a]).lerp(this.v[b], t).normalize()
    p.multiplyScalar(6371 + mezcla(this.h[a], this.h[b], t) * exagera)
    p.y -= 6371
    f.copy(this.v[b]).sub(this.v[a]).normalize()
    return this.mar[b]
  }
}

// ---------------------------------------------------------------- tiendas

/** Los cortes de días de entrega y su color. */
export const CORTES = [2.6, 3.6, 5]
export const tramoDias = (d: number) => CORTES.findIndex((c) => d < c) + 1 || CORTES.length + 1
export const COLORES_DIAS = {
  claro: ['#dbe5e9', '#f7ac00', '#ea6a22', '#bd2a42'],
  oscuro: ['#c3d3da', '#ffc02e', '#ff7f3a', '#f0465c'],
}

export class Tiendas {
  readonly grupo = new Group()
  readonly anclas: Ancla[]
  private readonly columnas: Copias
  private readonly casas: Copias
  private antes: number[]
  private dias: number[]
  private readonly espera: number[]
  private t = 1e9
  private colores = COLORES_DIAS.claro.map((c) => new Color(c))
  /** Lo que sube la punta de cada columna, para poner ahí su etiqueta. */
  readonly puntas: Vector3[]
  resaltada = -1

  constructor(caso: Caso, altura: (lon: number, lat: number) => number, compartido: Compartido) {
    const n = caso.tiendas.length
    this.anclas = caso.tiendas.map((t) => new Ancla(t.lon, t.lat, altura(t.lon, t.lat)))
    this.puntas = this.anclas.map(() => new Vector3())
    this.columnas = new Copias(columna(), materialPieza(compartido, { columna: true }), n)
    this.casas = new Copias(tienda(), materialPieza(compartido), n)
    this.dias = Array<number>(n).fill(0)
    this.antes = [...this.dias]
    this.espera = Array<number>(n).fill(0)
    this.grupo.add(this.casas.malla, this.columnas.malla)
  }

  tema(oscuro: boolean): void {
    this.colores = (oscuro ? COLORES_DIAS.oscuro : COLORES_DIAS.claro).map((c) => new Color(c))
  }

  /** `desde` es el centro que cambió: las columnas se mueven como una onda que sale de ahí. */
  poner(red: Resultado, desde: Ancla | null, deInmediato: boolean): void {
    this.antes = this.dias.map((_, i) => this.valor(i))
    red.tiendas.forEach((t) => (this.dias[t.tienda] = t.diasEntrega))
    this.anclas.forEach((a, i) => (this.espera[i] = desde ? Math.min(1.1, a.arriba.distanceTo(desde.arriba) * 2.6) : 0))
    this.t = deInmediato ? 1e9 : 0
  }

  private valor(i: number): number {
    const t = Math.max(0, Math.min(1, (this.t - this.espera[i]) / 0.7))
    return mezcla(this.antes[i], this.dias[i], t * t * (3 - 2 * t))
  }

  actualizar(dt: number, m: Mirada): boolean {
    this.t += dt
    const c = new Color()
    let n = 0
    this.anclas.forEach((a, i) => {
      const p = a.en(m.exagera)
      const km = m.kmPx(p)
      const d = this.valor(i)
      const grande = i === this.resaltada ? 1.35 : 1
      const ancho = mezcla(6.5, 11, m.cerca) * km * grande
      const alto = Math.max(1, d * mezcla(9.5, 13, m.cerca)) * km
      this.puntas[i].copy(p).addScaledVector(a.arriba, alto + 3 * km)
      if (!m.seVe(p, a.arriba)) return
      this.columnas.poner(n, p, a.arriba, a.sur, ancho, alto / ancho)
      this.columnas.teñir(n, c.copy(this.colores[tramoDias(d) - 1]))
      const casa = mezcla(0, 30, Math.max(0, (m.cerca - 0.25) / 0.75)) * km
      this.casas.poner(n++, p.clone().addScaledVector(a.este, -casa * 0.75), a.arriba, a.sur, Math.max(1e-3, casa))
    })
    this.columnas.listo(n)
    this.casas.listo(m.cerca > 0.26 ? n : 0)
    return this.t < 2.2
  }
}

// ---------------------------------------------------------------- centros y puertos

export class Centros {
  readonly grupo = new Group()
  readonly anclas: Ancla[]
  readonly puertos: Ancla[]
  private readonly naves: Copias
  private readonly fantasmas: Copias
  private readonly muelles: Copias
  private readonly llegada: number[]
  private abiertos = new Set<number>([0])
  resaltado = -1

  constructor(caso: Caso, altura: (lon: number, lat: number) => number, compartido: Compartido) {
    this.anclas = caso.centros.map((c) => new Ancla(c.lon, c.lat, altura(c.lon, c.lat)))
    this.puertos = caso.puertos.map((p) => new Ancla(p.lon, p.lat, altura(p.lon, p.lat)))
    this.naves = new Copias(centro(), materialPieza(compartido), caso.centros.length)
    this.fantasmas = new Copias(centro(), materialPieza(compartido, { fantasma: true }), caso.centros.length)
    this.muelles = new Copias(puerto(), materialPieza(compartido), caso.puertos.length)
    this.fantasmas.malla.renderOrder = 4
    this.llegada = caso.centros.map((_, i) => (i ? -1 : 10))
    this.grupo.add(this.naves.malla, this.fantasmas.malla, this.muelles.malla)
  }

  poner(abiertos: number[], deInmediato: boolean): void {
    for (const c of abiertos) if (!this.abiertos.has(c)) this.llegada[c] = deInmediato ? 10 : 0
    this.abiertos = new Set(abiertos)
  }

  actualizar(dt: number, m: Mirada): boolean {
    let mueve = false
    let n = 0
    let f = 0
    const blanco = new Color('#ffffff')
    this.anclas.forEach((a, i) => {
      const p = a.en(m.exagera).clone()
      const km = m.kmPx(p)
      const lado = mezcla(i ? 27 : 31, 84, m.cerca) * km * (m.seVe(p, a.arriba) ? 1 : 1e-4)
      if (this.abiertos.has(i)) {
        const t = (this.llegada[i] = Math.min(10, this.llegada[i] + dt))
        if (t < 0.9) mueve = true
        const cae = 1 - rebote(Math.min(1, t / 0.75))
        p.addScaledVector(a.arriba, cae * 130 * km)
        this.naves.poner(n, p, a.arriba, a.sur, lado)
        this.naves.teñir(n++, blanco)
      } else {
        const fuerte = i === this.resaltado
        this.fantasmas.poner(f, p, a.arriba, a.sur, lado * (fuerte ? 1 : 0.72))
        this.fantasmas.teñir(f++, blanco, fuerte ? 0.82 : 0.36)
      }
    })
    this.naves.listo(n)
    this.fantasmas.listo(f)
    this.puertos.forEach((a, i) => {
      const p = a.en(m.exagera)
      const km = m.kmPx(p)
      // el muelle mira al mar: hacia el oeste
      this.muelles.poner(i, p, a.arriba, a.sur, mezcla(17, 62, m.cerca) * km * (m.seVe(p, a.arriba) ? 1 : 1e-4))
    })
    this.muelles.listo(this.puertos.length)
    return mueve
  }
}

// ---------------------------------------------------------------- camiones y barcos

const MAX_CAMIONES = 90
/** Los barcos aparecen mar adentro, donde ninguna vista los ve partir, y se acercan al puerto. */
const LLEGADAS: Linea = [
  [-95, -20],
  [-84, -25],
]

export class Trafico {
  readonly grupo = new Group()
  private readonly camiones: Copias
  private readonly barcos: Copias
  private readonly barcazas: Copias
  private readonly estelas: Copias
  private rutas: { recorrido: Recorrido; peso: number }[] = []
  private viajes: { ruta: number; km: number; vuelta: boolean }[] = []
  private readonly navegaciones: Recorrido[]
  private naves: { puerto: number; km: number; fila: number; lado: number }[] = []
  private readonly guardados = new Map<string, Recorrido>()
  private readonly semilla = { v: 7 }
  /** Hacia dónde apunta la proa de un barco fondeado: al suroeste, de donde sopla casi siempre. */
  private readonly viento: Vector3
  /** Puertos detenidos. */
  cerrados = new Set<number>()
  /** Los camiones que habría en ruta en un momento cualquiera. */
  enRuta = 0

  constructor(
    private readonly caso: Caso,
    private readonly caminos: Caminos,
    private readonly altura: (lon: number, lat: number) => number,
    compartido: Compartido,
  ) {
    this.camiones = new Copias(camion(), materialPieza(compartido, {}), MAX_CAMIONES)
    this.barcos = new Copias(barco(), materialPieza(compartido), 24)
    this.barcazas = new Copias(barcaza(), materialPieza(compartido), 24)
    this.navegaciones = caso.puertos.map((p) => new Recorrido(curva([...LLEGADAS, [p.lon - 6, p.lat + 1.6], [p.lon - 0.55, p.lat + 0.05]]), Array<boolean>(41).fill(true), altura))
    const { este, norte } = rumbos(caso.puertos[0].lon, caso.puertos[0].lat)
    this.viento = norte.multiplyScalar(-0.75).addScaledVector(este, -0.66).normalize()
    this.estelas = new Copias(estela(), materialEstela(compartido), 48)
    this.estelas.malla.renderOrder = 1
    this.grupo.add(this.estelas.malla, this.camiones.malla, this.barcos.malla, this.barcazas.malla)
  }

  private azar(): number {
    this.semilla.v = (Math.imul(this.semilla.v, 1664525) + 1013904223) | 0
    return (this.semilla.v >>> 0) / 4294967296
  }

  poner(tabla: Tabla, red: Resultado): void {
    this.rutas = red.tiendas.map((t) => {
      const clave = `${t.centro}-${t.tienda}`
      let r = this.guardados.get(clave)
      if (!r) {
        const { puntos, mar } = this.caminos.linea(this.caminos.entre(`C:${this.caso.centros[t.centro].id}`, this.caso.tiendas[t.tienda].id))
        this.guardados.set(clave, (r = new Recorrido(puntos.length > 1 ? puntos : [...puntos, ...puntos], mar.length > 1 ? mar : [...mar, ...mar], this.altura)))
      }
      // tantos camiones como habría a la vez: los que salen por día por lo que tardan en ir y volver
      return { recorrido: r, peso: (t.viajesSemana / 7) * (t.km / tabla.s.km_dia) * 2 }
    })
    this.enRuta = this.rutas.reduce((a, r) => a + r.peso, 0)
    const n = Math.min(MAX_CAMIONES, Math.round(this.enRuta))
    this.semilla.v = 7
    this.viajes = Array.from({ length: n }, () => this.nuevo(this.azar()))
    this.naves = []
    const usados = new Map<number, number>()
    red.centros.forEach((c, i) => usados.set(tabla.puerto[c], (usados.get(tabla.puerto[c]) ?? 0) + red.volumen[i]))
    const total = [...usados.values()].reduce((a, b) => a + b, 0)
    for (const [p, v] of usados) {
      const k = Math.max(1, Math.round((v / total) * 5))
      for (let i = 0; i < k; i++) this.naves.push({ puerto: p, km: this.navegaciones[p].largo * ((i + 0.35) / k), fila: i, lado: 0 })
    }
  }

  private nuevo(avance: number): { ruta: number; km: number; vuelta: boolean } {
    let x = this.azar() * this.enRuta
    let i = 0
    while (i < this.rutas.length - 1 && (x -= this.rutas[i].peso) > 0) i++
    return { ruta: i, km: this.rutas[i].recorrido.largo * avance, vuelta: this.azar() < 0.5 }
  }

  actualizar(dt: number, m: Mirada, kmPxCentro: number): void {
    const p = new Vector3()
    const f = new Vector3()
    const u = new Vector3()
    let c = 0
    let b = 0
    let w = 0
    const paso = dt * 17 * kmPxCentro
    this.viajes.forEach((v, i) => {
      const r = this.rutas[v.ruta]?.recorrido
      if (!r) return
      v.km += v.vuelta ? -paso : paso
      if (v.km > r.largo || v.km < 0) {
        this.viajes[i] = { ...this.nuevo(0) }
        this.viajes[i].km = this.viajes[i].vuelta ? this.rutas[this.viajes[i].ruta].recorrido.largo : 0
        return
      }
      const mar = r.en(v.km, m.exagera, p, f)
      if (v.vuelta) f.negate()
      arriba(p, u)
      if (!m.seVe(p, u)) return
      const km = m.kmPx(p)
      if (mar) {
        this.estelas.poner(w++, p, u, f, mezcla(17, 44, m.cerca) * km)
        this.barcazas.poner(b++, p, u, f, mezcla(17, 44, m.cerca) * km)
      } else this.camiones.poner(c++, p, u, f, mezcla(13, 30, m.cerca) * km)
    })
    this.camiones.listo(c)
    this.barcazas.listo(b)
    let n = 0
    const eslora = mezcla(34, 92, m.cerca) * kmPxCentro
    const frena = 1 - Math.exp(-dt * 0.9)
    for (const nave of this.naves) {
      const r = this.navegaciones[nave.puerto]
      const cerrado = this.cerrados.has(nave.puerto)
      // si el puerto está detenido, se van quedando a la gira, repartidos frente a él y con la proa al viento
      const tope = cerrado ? r.largo - (2.5 + nave.fila * 0.52) * eslora : r.largo
      if (cerrado) nave.km += (tope - nave.km) * frena
      else if ((nave.km += paso * 0.8) >= r.largo) nave.km = 0
      nave.lado += ((cerrado ? (nave.fila % 2 ? 0.8 : -0.8) * eslora : 0) - nave.lado) * frena
      r.en(nave.km, 0, p, f)
      arriba(p, u)
      if (!m.seVe(p, u)) continue
      p.addScaledVector(new Vector3().crossVectors(u, f), nave.lado)
      if (cerrado) f.lerp(this.viento, 0.9 * Math.max(0, 1 - (tope - nave.km) / eslora)).normalize()
      const lejos = Math.min(1, (r.largo - nave.km) / (60 * kmPxCentro))
      const largo = mezcla(34, 92, m.cerca) * m.kmPx(p) * mezcla(0.55, 1, lejos)
      if (tope - nave.km > 0.1 * eslora) this.estelas.poner(w++, p, u, f, largo)
      this.barcos.poner(n++, p, u, f, largo)
    }
    this.barcos.listo(n)
    this.estelas.listo(w)
  }

  /** Dónde va el barco que está más cerca de la mitad de su viaje. */
  unBarco(): [number, number] | null {
    const avance = (n: { puerto: number; km: number }) => Math.abs(n.km / this.navegaciones[n.puerto].largo - 0.6)
    const nave = [...this.naves].sort((a, b) => avance(a) - avance(b))[0]
    if (!nave) return null
    const p = new Vector3()
    this.navegaciones[nave.puerto].en(nave.km, 0, p, new Vector3())
    return lonLat(p)
  }

  botar(): void {
    this.guardados.clear()
  }
}

/** Una curva suave por esos puntos (Bézier cúbica si son cuatro). */
function curva(p: Linea): Linea {
  const [a, b, c, d] = p
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40
    const u = 1 - t
    const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
    return [a[0] * w[0] + b[0] * w[1] + c[0] * w[2] + d[0] * w[3], a[1] * w[0] + b[1] * w[1] + c[1] * w[2] + d[1] * w[3]] as [number, number]
  })
}
