// La cámara: siempre mira un punto del mapa, desde una distancia, un rumbo y una inclinación. Arrastrar mueve el mapa
// con el dedo, el botón derecho (o Ctrl) gira e inclina, y la rueda acerca hacia donde apunta el cursor.
import { type PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'
import { arriba, lonLat, punto, rumbos, tocar } from './geo'

export interface Vista {
  lon: number
  lat: number
  /** km de la cámara al punto que mira. */
  distancia: number
  /** Hacia dónde mira: 0 = el norte arriba, 90 = el este arriba, con Chile acostado. */
  rumbo: number
  /** Grados sobre el horizonte: 90 = desde arriba. */
  inclinacion: number
}

const LIMITES = { lon: [-100, -64], lat: [-56.5, -17], distancia: [90, 8200], inclinacion: [16, 89] } as const
const entre = (x: number, [a, b]: readonly [number, number]) => Math.max(a, Math.min(b, x))
const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export class Camara {
  vista: Vista
  /** Se avisa cuando la persona mueve el mapa con la mano. */
  alMover: () => void = () => {}
  private viaje: { desde: Vista; hasta: Vista; t: number; ms: number; fin?: () => void } | null = null
  private zoom: { meta: number; ancla: Vector3 | null; x: number; y: number } | null = null
  private readonly punteros = new Map<number, { x: number; y: number }>()
  private agarrado: [number, number] | null = null
  private giro = false
  private readonly rayo = new Raycaster()
  private quieta = false
  private readonly soltar: () => void
  movido = 0

  constructor(
    readonly camara: PerspectiveCamera,
    private readonly lienzo: HTMLElement,
    inicial: Vista,
    /** Sin inercia ni vuelos para quien pide menos movimiento. */
    public calma: boolean,
  ) {
    this.vista = { ...inicial }
    const señales = new AbortController()
    const op = { signal: señales.signal }
    lienzo.addEventListener('pointerdown', this.baja, op)
    lienzo.addEventListener('pointermove', this.mueve, op)
    for (const e of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) lienzo.addEventListener(e, this.sube, op)
    lienzo.addEventListener('wheel', this.rueda, { ...op, passive: false })
    lienzo.addEventListener('contextmenu', (e) => e.preventDefault(), op)
    lienzo.addEventListener('dblclick', (e) => this.acercar(0.45, e.clientX, e.clientY), op)
    lienzo.addEventListener('keydown', this.tecla, op)
    this.soltar = () => señales.abort()
    this.aplicar()
  }

  botar(): void {
    this.soltar()
  }

  aplicar(): void {
    const { lon, lat, distancia, rumbo, inclinacion } = this.vista
    const p = punto(lon, lat)
    const u = arriba(p)
    const { este, norte } = rumbos(lon, lat)
    const r = (rumbo * Math.PI) / 180
    const i = (inclinacion * Math.PI) / 180
    const f = norte.multiplyScalar(Math.cos(r)).addScaledVector(este, Math.sin(r))
    this.camara.position.copy(p).addScaledVector(f, -Math.cos(i) * distancia).addScaledVector(u, Math.sin(i) * distancia)
    this.camara.up.copy(f).multiplyScalar(Math.sin(i)).addScaledVector(u, Math.cos(i))
    this.camara.lookAt(p)
    this.camara.near = distancia * 0.02
    this.camara.far = distancia + 16000
    this.camara.updateProjectionMatrix()
    this.camara.updateMatrixWorld()
    this.quieta = false
  }

  /** Avanza los vuelos y el zoom; dice si la cámara cambió desde la última vez. */
  actualizar(dt: number): boolean {
    if (this.viaje) {
      const v = this.viaje
      v.t = Math.min(1, v.t + (dt * 1000) / v.ms)
      const k = suave(v.t)
      const mezcla = (a: number, b: number) => a + (b - a) * k
      // al alejarse mucho, sube en el camino: se ve de dónde a dónde va
      const salto = Math.hypot(v.hasta.lat - v.desde.lat, v.hasta.lon - v.desde.lon) * 111
      const alto = Math.max(0, salto * 0.9 - Math.max(v.desde.distancia, v.hasta.distancia)) * Math.sin(Math.PI * k)
      this.vista = {
        lon: mezcla(v.desde.lon, v.hasta.lon),
        lat: mezcla(v.desde.lat, v.hasta.lat),
        distancia: Math.exp(mezcla(Math.log(v.desde.distancia), Math.log(v.hasta.distancia))) + alto,
        rumbo: mezcla(v.desde.rumbo, v.hasta.rumbo),
        inclinacion: mezcla(v.desde.inclinacion, v.hasta.inclinacion),
      }
      this.aplicar()
      if (v.t >= 1) {
        this.viaje = null
        v.fin?.()
      }
    } else if (this.zoom) {
      const z = this.zoom
      const k = this.calma ? 1 : 1 - Math.exp(-dt * 11)
      const d = this.vista.distancia
      this.vista.distancia = Math.exp(Math.log(d) + (Math.log(z.meta) - Math.log(d)) * k)
      this.aplicar()
      if (z.ancla) this.llevar(lonLat(z.ancla), z.x, z.y)
      if (Math.abs(this.vista.distancia / z.meta - 1) < 0.002) this.zoom = null
    }
    const cambio = !this.quieta
    this.quieta = true
    return cambio
  }

  irA(hasta: Vista, ms = 1600, fin?: () => void): void {
    this.zoom = null
    // por el lado corto
    const desde = { ...this.vista }
    while (hasta.rumbo - desde.rumbo > 180) desde.rumbo += 360
    while (hasta.rumbo - desde.rumbo < -180) desde.rumbo -= 360
    if (this.calma) {
      this.viaje = null
      this.vista = { ...hasta }
      this.aplicar()
      fin?.()
    } else this.viaje = { desde, hasta: { ...hasta }, t: 0, ms, fin }
  }

  get volando(): boolean {
    return this.viaje !== null
  }

  acercar(factor: number, x?: number, y?: number): void {
    this.viaje = null
    const desde = this.zoom?.meta ?? this.vista.distancia
    const meta = entre(desde * factor, LIMITES.distancia)
    const c = this.lienzo.getBoundingClientRect()
    const cx = x ?? c.left + c.width / 2
    const cy = y ?? c.top + c.height / 2
    this.zoom = { meta, ancla: x === undefined ? null : this.enMapa(cx, cy), x: cx, y: cy }
    this.quieta = false
    this.alMover()
  }

  /** El lugar del mapa que está bajo ese punto de la pantalla. */
  enMapa(x: number, y: number): Vector3 | null {
    const c = this.lienzo.getBoundingClientRect()
    this.rayo.setFromCamera(new Vector2(((x - c.left) / c.width) * 2 - 1, 1 - ((y - c.top) / c.height) * 2), this.camara)
    return tocar(this.rayo.ray.origin, this.rayo.ray.direction)
  }

  /** Corre el mapa para que ese lugar quede bajo ese punto de la pantalla. */
  private llevar([lon, lat]: [number, number], x: number, y: number): void {
    for (let i = 0; i < 2; i++) {
      const p = this.enMapa(x, y)
      if (!p) return
      const [a, b] = lonLat(p)
      const paso = Math.max(1.5, this.vista.distancia / 400)
      this.vista.lon = entre(this.vista.lon + entre(lon - a, [-paso, paso]), LIMITES.lon)
      this.vista.lat = entre(this.vista.lat + entre(lat - b, [-paso, paso]), LIMITES.lat)
      this.aplicar()
    }
  }

  private readonly baja = (e: PointerEvent) => {
    this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.lienzo.setPointerCapture(e.pointerId)
    this.viaje = null
    this.zoom = null
    this.movido = 0
    this.giro = e.button === 2 || e.ctrlKey || e.shiftKey
    const p = this.enMapa(e.clientX, e.clientY)
    this.agarrado = p && lonLat(p)
  }

  private readonly mueve = (e: PointerEvent) => {
    const antes = this.punteros.get(e.pointerId)
    if (!antes) return
    const dx = e.clientX - antes.x
    const dy = e.clientY - antes.y
    if (!dx && !dy) return
    this.movido += Math.abs(dx) + Math.abs(dy)
    if (this.punteros.size === 2) {
      const otro = [...this.punteros.entries()].find(([id]) => id !== e.pointerId)![1]
      const a = Math.hypot(antes.x - otro.x, antes.y - otro.y)
      const b = Math.hypot(e.clientX - otro.x, e.clientY - otro.y)
      const giro = Math.atan2(e.clientY - otro.y, e.clientX - otro.x) - Math.atan2(antes.y - otro.y, antes.x - otro.x)
      const medio = [(e.clientX + otro.x) / 2, (e.clientY + otro.y) / 2] as const
      const ancla = this.enMapa(...medio)
      this.vista.distancia = entre((this.vista.distancia * a) / Math.max(20, b), LIMITES.distancia)
      this.vista.rumbo -= (Math.atan2(Math.sin(giro), Math.cos(giro)) * 180) / Math.PI
      this.aplicar()
      if (ancla) this.llevar(lonLat(ancla), ...medio)
    } else if (this.giro) {
      this.vista.rumbo += dx * 0.22
      this.vista.inclinacion = entre(this.vista.inclinacion + dy * 0.18, LIMITES.inclinacion)
      this.aplicar()
    } else if (this.agarrado) this.llevar(this.agarrado, e.clientX, e.clientY)
    this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.alMover()
  }

  private readonly sube = (e: PointerEvent) => {
    this.punteros.delete(e.pointerId)
    // al soltar un dedo, el otro sigue desde donde está
    const [resto] = this.punteros.values()
    const p = resto && this.enMapa(resto.x, resto.y)
    this.agarrado = p ? lonLat(p) : null
  }

  private readonly rueda = (e: WheelEvent) => {
    e.preventDefault()
    const paso = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY
    this.acercar(Math.exp(entre(paso, [-240, 240]) * 0.0016), e.clientX, e.clientY)
  }

  private readonly tecla = (e: KeyboardEvent) => {
    const flechas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
    const f = flechas[e.key]
    if (f) {
      const r = (this.vista.rumbo * Math.PI) / 180
      const paso = this.vista.distancia / 1400
      this.viaje = null
      this.vista.lon = entre(this.vista.lon + (f[0] * Math.cos(r) + f[1] * Math.sin(r)) * paso, LIMITES.lon)
      this.vista.lat = entre(this.vista.lat + (f[1] * Math.cos(r) - f[0] * Math.sin(r)) * paso, LIMITES.lat)
      this.aplicar()
    } else if (e.key === '+' || e.key === '=') this.acercar(0.7)
    else if (e.key === '-') this.acercar(1.4)
    else return
    e.preventDefault()
    this.alMover()
  }
}
