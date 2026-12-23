// El mapa en 3D completo: junta el relieve, las rutas y las piezas, y dibuja solo cuando algo cambió.
import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import type { Caso } from '../caso/datos'
import type { Resultado, Tabla } from '../caso/modelo'
import { Camara, type Vista } from './camara'
import { Caminos } from './caminos'
import { crearCielo } from './cielo'
import { type Mirada, Centros, Tiendas, Trafico } from './objetos'
import { Rutas } from './rutas'
import { crearCompartido, exageracion, Terreno } from './terreno'

export const TONOS = {
  claro: { bruma: '#d9e6ea', bajo: '#dfeaed', alto: '#a9c6d3' },
  oscuro: { bruma: '#0c1c2b', bajo: '#0c1a28', alto: '#060d16' },
}

/** En una pantalla ancha, Chile acostado y visto desde el mar; en una alta, de pie. */
export function vistaInicial(aspecto: number): Vista {
  if (aspecto < 1.05) return { lon: -71, lat: -38.4, distancia: 8000, rumbo: 0, inclinacion: 68 }
  return { lon: -69.7, lat: -36.9, distancia: 4700 * Math.max(1, 1.71 / aspecto), rumbo: 90, inclinacion: 44 }
}

export class Escena {
  readonly escena = new Scene()
  readonly camara: Camara
  readonly render: WebGLRenderer
  readonly compartido = crearCompartido()
  readonly terreno: Terreno
  tiendas: Tiendas | null = null
  centros: Centros | null = null
  trafico: Trafico | null = null
  private rutas: Rutas | null = null
  private caminos: Caminos | null = null
  private readonly cielo = crearCielo(this.compartido)
  private pendiente = true
  private red: { tabla: Tabla; resultado: Resultado } | null = null
  private onda = { t: 9, lon: 0, lat: 0 }
  private oscuro = false
  /** Cuándo llegó el relieve: desde ahí la cordillera se levanta. */
  private nace = Infinity
  private medidas = { w: 1, h: 1 }
  /** Cuántos píxeles está corrido el mapa para que no lo tapen los paneles, y hacia dónde va. */
  private corrido = { x: 0, y: 0, haciaX: 0, haciaY: 0 }
  /** Con la animación en pausa solo se dibuja cuando algo cambia. */
  viva = true
  /** La cámara se mueve o algo está cambiando: hay que dibujar lo más seguido posible. */
  apurada = true
  /** Se llama después de cada cuadro, para mover las etiquetas. */
  alDibujar: () => void = () => {}

  constructor(
    readonly lienzo: HTMLCanvasElement,
    private readonly caso: Caso,
    private readonly op: { calma: boolean; fina: boolean },
  ) {
    this.render = new WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' })
    const c = new PerspectiveCamera(32, 1.6, 10, 20000)
    this.camara = new Camara(c, lienzo, vistaInicial(lienzo.clientWidth / Math.max(1, lienzo.clientHeight)), op.calma)
    this.terreno = new Terreno(this.compartido, Math.min(8, this.render.capabilities.getMaxAnisotropy()), op.fina)
    this.escena.add(this.cielo.malla, this.terreno.grupo)
  }

  /** Resuelve cuando ya se puede mostrar; las imágenes grandes siguen llegando después. */
  async cargar(): Promise<void> {
    await new Promise<void>((listo, falla) => {
      let primera = true
      const alturas = this.terreno.cargar(() => {
        this.pendiente = true
        if (!primera) return
        primera = false
        Caminos.bajar().then((c) => {
          this.caminos = c
          const alto = this.terreno.altura
          this.rutas = new Rutas(c, alto, this.compartido)
          this.tiendas = new Tiendas(this.caso, alto, this.compartido)
          this.centros = new Centros(this.caso, alto, this.compartido)
          this.trafico = new Trafico(this.caso, c, alto, this.compartido)
          this.tiendas.tema(this.oscuro)
          this.escena.add(this.rutas.malla, this.tiendas.grupo, this.centros.grupo, this.trafico.grupo)
          if (this.red) this.poner(this.red.tabla, this.red.resultado, null, true)
          this.nace = performance.now()
          listo()
        }, falla)
      })
      alturas.catch(falla)
    })
  }

  tema(oscuro: boolean): void {
    this.oscuro = oscuro
    const t = oscuro ? TONOS.oscuro : TONOS.claro
    this.compartido.uNoche.value = oscuro ? 1 : 0
    this.compartido.uBruma.value.set(t.bruma)
    this.cielo.tonos(t)
    this.tiendas?.tema(oscuro)
    this.pendiente = true
  }

  tamano(w: number, h: number, ppp: number): void {
    this.medidas = { w, h }
    this.render.setPixelRatio(ppp)
    this.render.setSize(w, h, false)
    this.camara.camara.aspect = w / h
    this.encuadrar()
    this.camara.aplicar()
    this.pendiente = true
  }

  /** Corre el mapa esos píxeles hacia la izquierda y hacia arriba, sin mover la cámara: es para hacerle lugar a un panel. */
  correr(x: number, y: number, deInmediato = this.op.calma): void {
    this.corrido.haciaX = x
    this.corrido.haciaY = y
    if (deInmediato) {
      this.corrido.x = x
      this.corrido.y = y
      this.encuadrar()
    }
    this.pendiente = true
  }

  private encuadrar(): void {
    const { w, h } = this.medidas
    this.camara.camara.setViewOffset(w, h, this.corrido.x, this.corrido.y, w, h)
  }

  /** Avanza el corrimiento; dice si le falta. */
  private correrse(dt: number): boolean {
    const c = this.corrido
    const [dx, dy] = [c.haciaX - c.x, c.haciaY - c.y]
    if (!dx && !dy) return false
    const k = Math.hypot(dx, dy) < 0.4 ? 1 : 1 - Math.exp(-dt * 7)
    c.x += dx * k
    c.y += dy * k
    this.encuadrar()
    return k < 1
  }

  /** Muestra otra red. `cambio` es el centro que se acaba de abrir o cerrar. */
  poner(tabla: Tabla, resultado: Resultado, cambio: number | null, deInmediato = this.op.calma): void {
    this.red = { tabla, resultado }
    if (!this.caminos || !this.rutas || !this.tiendas || !this.centros || !this.trafico) return
    this.rutas.poner(this.caminos.flujos(tabla, resultado), deInmediato)
    this.tiendas.poner(resultado, cambio === null ? null : this.centros.anclas[cambio], deInmediato)
    this.centros.poner(resultado.centros, deInmediato)
    this.trafico.poner(tabla, resultado)
    if (cambio !== null && !deInmediato && resultado.centros.includes(cambio)) {
      const c = this.caso.centros[cambio]
      this.onda = { t: -0.35, lon: c.lon, lat: c.lat }
    }
    this.pendiente = true
  }

  pedir(): void {
    this.pendiente = true
  }

  /** De 0 a 1 mientras la cordillera se levanta desde el nivel del mar. */
  private subida(): number {
    if (this.op.calma) return 1
    const t = Math.max(0, Math.min(1, (performance.now() - this.nace - 250) / 1900))
    return 1 - (1 - t) ** 3
  }

  /** km que ocupa un píxel a la altura de ese punto. */
  kmPx = (p: Vector3): number => {
    const c = this.camara.camara
    const e = c.matrixWorldInverse.elements
    const fondo = -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14])
    return (Math.max(1, fondo) * 2 * Math.tan((c.fov * Math.PI) / 360)) / this.medidas.h
  }

  /** Si ese lugar está de este lado del horizonte. */
  private seVe = (p: Vector3, u: Vector3): boolean => {
    const c = this.camara.camara.position
    return (c.x - p.x) * u.x + (c.y - p.y) * u.y + (c.z - p.z) * u.z > 0
  }

  cuadro(dt: number): boolean {
    const corre = this.correrse(dt)
    const movio = this.camara.actualizar(dt)
    this.apurada = movio || corre || this.pendiente
    // mientras baja el relieve basta un cuadro, que deja listos los sombreadores
    if (!this.apurada && (!this.viva || this.nace === Infinity)) return false
    this.pendiente = false
    const d = this.camara.vista.distancia
    const cerca = Math.max(0, Math.min(1, 1 - Math.log(d / 220) / Math.log(4300 / 220)))
    const sube = this.subida()
    const m: Mirada = { kmPx: this.kmPx, seVe: this.seVe, cerca, exagera: (this.compartido.uExagera.value = exageracion(d) * sube) }
    if (this.viva) this.compartido.uTiempo.value += dt
    const kmPx = (d * 2 * Math.tan((this.camara.camara.fov * Math.PI) / 360)) / this.medidas.h
    this.terreno.actualizar(this.camara.camara, d)
    let sigue = corre || (sube < 1 && this.nace < Infinity)
    if (this.rutas) sigue = this.rutas.actualizar(dt, this.medidas.w, this.medidas.h, kmPx) || sigue
    if (this.tiendas) sigue = this.tiendas.actualizar(dt, m) || sigue
    if (this.centros) sigue = this.centros.actualizar(dt, m) || sigue
    this.trafico?.actualizar(this.viva ? dt : 0, m, kmPx)
    if (this.onda.t < 2.4) {
      this.onda.t += dt
      const t = Math.max(0, this.onda.t)
      this.compartido.uOnda.value.set(this.onda.lon, this.onda.lat, 40 + t * 900, this.onda.t < 0 ? 0 : Math.max(0, 1 - t / 2.2) * 0.75)
      sigue = true
    }
    if (sigue) this.pendiente = true
    this.render.render(this.escena, this.camara.camara)
    this.alDibujar()
    return true
  }

  botar(): void {
    this.camara.botar()
    this.terreno.botar()
    this.trafico?.botar()
    this.render.dispose()
  }
}
