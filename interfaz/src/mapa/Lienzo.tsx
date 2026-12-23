// El mapa en 3D dentro de React: crea la escena, la mantiene al día con la red elegida y traduce el mouse a «esta tienda»
// o «este centro».
import { type RefObject, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import { CASO } from '../caso/datos'
import type { Derivado } from '../caso/estado'
import { useTema } from '../lib/tema'
import type { Vista } from './camara'
import { type Caja, type Etiqueta, Etiquetas, miraACamara } from './etiquetas'
import { Escena, vistaInicial } from './escena'

export interface Cosa {
  tipo: 'tienda' | 'centro' | 'puerto'
  i: number
}

export interface Mando {
  irA: (c: Cosa | null) => void
  /** Vuela a una vista cualquiera; en un mapa parado (el del teléfono), con el norte arriba. Con `alzar`, el lugar queda
   * esos km más allá del centro de la pantalla, para que no lo tape un panel de abajo. */
  volar: (v: Pick<Vista, 'lon' | 'lat' | 'distancia' | 'inclinacion'>, ms: number, alzar?: number) => void
  acercar: (factor: number) => void
  girar: () => void
  escena: () => Escena | null
}

/** Las ciudades que se nombran primero cuando no caben todas. */
const PRINCIPALES = ['SCL', 'ANF', 'CCP', 'PUQ', 'ARI', 'PMC', 'LSC', 'IQQ', 'ZCO', 'GXQ', 'CPO', 'YAI', 'TAL', 'ZAL', 'KNA', 'CJC', 'WCA', 'ZOS']

export function Lienzo({
  d,
  elegida,
  sobre,
  alPasar,
  alTocar,
  mando,
  detenido,
  corrido,
  alEstarListo,
}: {
  d: Derivado
  elegida: Cosa | null
  /** Lo que se resalta porque el mouse está encima, acá o en los paneles. */
  sobre: Cosa | null
  alPasar: (c: Cosa | null, x: number, y: number) => void
  alTocar: (c: Cosa | null) => void
  mando: RefObject<Mando | null>
  /** El puerto detenido, si hay. */
  detenido: number | null
  /** Píxeles que hay que correr el mapa hacia la izquierda y hacia arriba para que no lo tapen los paneles. */
  corrido: [number, number]
  alEstarListo: (error?: string) => void
}) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const capa = useRef<HTMLDivElement>(null)
  const escena = useRef<Escena | null>(null)
  const etiquetas = useRef<Etiquetas | null>(null)
  const [, version] = useTema()
  const [lista, setLista] = useState(false)
  const anterior = useRef<number[] | null>(null)
  const ultimos = useRef({ alPasar, alTocar, alEstarListo })
  useLayoutEffect(() => {
    ultimos.current = { alPasar, alTocar, alEstarListo }
  })

  useEffect(() => {
    const c = lienzo.current!
    const caja = c.parentElement!
    const calma = matchMedia('(prefers-reduced-motion: reduce)').matches
    const chica = Math.min(screen.width, screen.height) < 700
    let e: Escena
    try {
      e = new Escena(c, CASO, { calma, fina: !chica })
    } catch {
      ultimos.current.alEstarListo('Este navegador no puede mostrar el mapa en 3D: WebGL está apagado o no lo tiene.')
      return
    }
    e.viva = !calma
    escena.current = e
    const ets = new Etiquetas(capa.current!)
    etiquetas.current = ets
    document.fonts?.ready.then(() => {
      ets.medir()
      e.pedir()
    })
    let ppp = Math.min(devicePixelRatio, 2)
    const medir = () => {
      const [w, h] = [caja.clientWidth, caja.clientHeight]
      if (w && h) e.tamano(w, h, ppp)
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(caja)

    const p = new Vector3()
    const proyectar = (q: Vector3): [number, number, boolean] => {
      p.copy(q).project(e.camara.camara)
      return [((p.x + 1) / 2) * caja.clientWidth, ((1 - p.y) / 2) * caja.clientHeight, p.z < 1 && miraACamara(q, e.camara.camara.position)]
    }
    let tapas: Caja[] = []
    let medidas = 0
    e.alDibujar = () => {
      const { distancia } = e.camara.vista
      if (performance.now() - medidas > 400) {
        medidas = performance.now()
        const m = c.getBoundingClientRect()
        tapas = [...document.querySelectorAll('[data-tapa]')].map((x) => {
          const r = x.getBoundingClientRect()
          return [r.left - m.left, r.top - m.top, r.right - m.left, r.bottom - m.top]
        })
      }
      ets.mover(proyectar, caja.clientWidth, caja.clientHeight, distancia, tapas)
    }

    // ---- el mouse: qué hay cerca del cursor
    const buscar = (x: number, y: number): Cosa | null => {
      const id = ets.bajo(x, y)
      if (id) {
        const [tipo, i] = id.split('-')
        return { tipo: tipo as Cosa['tipo'], i: Number(i) }
      }
      let mejor: Cosa | null = null
      let cerca = 20
      const probar = (q: Vector3, c2: Cosa, gana = 0) => {
        const [a, b, delante] = proyectar(q)
        const dist = Math.hypot(a - x, b - y) - gana
        if (delante && dist < cerca) [cerca, mejor] = [dist, c2]
      }
      e.centros?.anclas.forEach((a, i) => probar(a.pos, { tipo: 'centro', i }, 5))
      e.centros?.puertos.forEach((a, i) => probar(a.pos, { tipo: 'puerto', i }))
      e.tiendas?.anclas.forEach((a, i) => {
        probar(a.pos, { tipo: 'tienda', i }, 2)
        probar(p.copy(a.pos).lerp(e.tiendas!.puntas[i], 0.6).clone(), { tipo: 'tienda', i }, 4)
      })
      return mejor
    }
    const señales = new AbortController()
    const op = { signal: señales.signal }
    const lugar = (ev: PointerEvent): [number, number] => {
      const r = c.getBoundingClientRect()
      return [ev.clientX - r.left, ev.clientY - r.top]
    }
    c.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.buttons || ev.pointerType === 'touch') return
        const [x, y] = lugar(ev)
        const q = buscar(x, y)
        c.style.cursor = q ? 'pointer' : 'grab'
        ultimos.current.alPasar(q, x, y)
      },
      op,
    )
    c.addEventListener('pointerleave', () => ultimos.current.alPasar(null, 0, 0), op)
    c.addEventListener(
      'click',
      (ev) => {
        if (e.camara.movido > 6) return
        ultimos.current.alTocar(buscar(...lugar(ev as PointerEvent)))
      },
      op,
    )
    e.camara.alMover = () => ultimos.current.alPasar(null, 0, 0)

    // ---- el reloj: se detiene si la pestaña no se ve, y baja la resolución si el computador no alcanza
    let ultimo = performance.now()
    let pedido = 0
    let lento = 0
    const cuadro = (t: number) => {
      pedido = requestAnimationFrame(cuadro)
      const dt = (t - ultimo) / 1000
      // si solo se mueven los camiones, 30 cuadros por segundo bastan y el computador descansa
      if (!e.apurada && dt < 0.03) return
      ultimo = t
      const dibujo = e.cuadro(Math.min(0.2, dt))
      if (!dibujo || dt > 0.5) return
      lento = lento * 0.95 + (dt > 0.034 ? 0.05 : 0)
      if (lento > 0.7 && ppp > 0.75) {
        ppp = Math.max(0.75, ppp * 0.75)
        lento = 0
        medir()
      }
    }
    pedido = requestAnimationFrame(cuadro)
    let vigente = true
    e.cargar().then(
      () => {
        if (!vigente) return
        setLista(true)
        ultimos.current.alEstarListo()
      },
      (error: Error) => vigente && ultimos.current.alEstarListo(`No se pudo cargar el mapa: ${error.message}. Prueba recargando la página.`),
    )
    // para las pruebas y para sacar fotos
    ;(window as unknown as { mapa3d?: Escena }).mapa3d = e
    return () => {
      vigente = false
      cancelAnimationFrame(pedido)
      señales.abort()
      observador.disconnect()
      e.botar()
      escena.current = null
      setLista(false)
      anterior.current = null
    }
  }, [])

  useImperativeHandle(mando, () => ({
    irA: (c) => {
      const e = escena.current
      if (!e) return
      const inicial = vistaInicial(e.camara.camara.aspect)
      if (!c) return e.camara.irA(inicial)
      const q = c.tipo === 'tienda' ? CASO.tiendas[c.i] : c.tipo === 'centro' ? CASO.centros[c.i] : CASO.puertos[c.i]
      const v: Vista = { ...inicial, lon: q.lon, lat: q.lat, distancia: 420, inclinacion: 38 }
      e.camara.irA(v, 2200)
    },
    volar: (v, ms, alzar = 0) => {
      const e = escena.current
      if (!e) return
      const { rumbo } = vistaInicial(e.camara.camara.aspect)
      const r = (rumbo * Math.PI) / 180
      const lat = v.lat - (Math.cos(r) * alzar) / 111
      const lon = v.lon - (Math.sin(r) * alzar) / (111 * Math.cos((v.lat * Math.PI) / 180))
      e.camara.irA({ ...v, lon, lat, rumbo }, ms)
    },
    acercar: (f) => escena.current?.camara.acercar(f),
    girar: () => {
      const e = escena.current
      if (!e) return
      const v = e.camara.vista
      const parado = Math.abs(((v.rumbo % 360) + 360) % 360) < 1
      e.camara.irA(parado ? vistaInicial(2) : { lon: -71.4, lat: -37.6, distancia: 8000, rumbo: 0, inclinacion: 74 })
    },
    escena: () => escena.current,
  }))

  useEffect(() => {
    escena.current?.tema(document.documentElement.classList.contains('dark'))
  }, [version, lista])

  // la red: la onda sale del centro que se abrió, o del que se cerró; la primera vez sale de Santiago
  useEffect(() => {
    const e = escena.current
    if (!e || !lista) return
    const antes = anterior.current
    const cambio = antes && [...d.red.centros.filter((c) => !antes.includes(c)), ...antes.filter((c) => !d.red.centros.includes(c))]
    e.poner(d.tabla, d.red, antes === null ? 0 : cambio?.length ? cambio[0] : null)
    anterior.current = d.red.centros
  }, [d.tabla, d.red, lista])

  // al abrirse, de una vez; después, el mapa se corre con el panel
  const [aLaIzquierda, haciaArriba] = corrido
  useEffect(() => {
    escena.current?.correr(aLaIzquierda, haciaArriba, anterior.current === null || undefined)
  }, [aLaIzquierda, haciaArriba, lista])

  useEffect(() => {
    const e = escena.current
    if (!e?.tiendas || !e.centros || !e.trafico) return
    const r = sobre ?? elegida
    e.tiendas.resaltada = r?.tipo === 'tienda' ? r.i : -1
    e.centros.resaltado = r?.tipo === 'centro' ? r.i : -1
    e.trafico.cerrados = new Set(detenido === null ? [] : [detenido])
    e.pedir()
  }, [sobre, elegida, detenido, lista])

  // los nombres
  useEffect(() => {
    const e = escena.current
    const ets = etiquetas.current
    if (!e?.tiendas || !e.centros || !ets) return
    const abiertos = new Set(d.red.centros)
    const r = sobre ?? elegida
    const nombres: Etiqueta[] = []
    CASO.centros.forEach((c, i) => {
      const suya = r?.tipo === 'centro' && r.i === i
      const en = () => e.centros!.anclas[i].pos
      if (!abiertos.has(i)) {
        // donde podría ir otra: un signo más que se puede tocar
        nombres.push({ id: `centro-${i}`, texto: '+', clase: `posible${suya ? ' elegida' : ''}`, prioridad: suya ? -2 : 1, en, fila: true })
        return
      }
      const n = d.red.tiendas.filter((t) => t.centro === i).length
      nombres.push({
        id: `centro-${i}`,
        texto: `Bodega ${c.nombre}`,
        nota: i ? (n ? `atiende ${n} ${n === 1 ? 'tienda' : 'tiendas'}` : 'quedaría vacía') : undefined,
        clase: i || abiertos.size === 1 ? 'de-centro' : 'de-centro base',
        // la nueva manda; la de Santiago va corrida al norte, porque al lado está el signo de Talca
        prioridad: suya ? -2 : i ? -1 : 0,
        en,
        corre: i ? [0, 48] : [-14, 32],
        otros: i ? [[0, 66]] : [[-70, 32]],
      })
    })
    CASO.tiendas.forEach((t, i) => {
      const suya = r?.tipo === 'tienda' && r.i === i
      const orden = PRINCIPALES.indexOf(t.id)
      nombres.push({
        id: `tienda-${i}`,
        texto: t.nombre,
        clase: suya ? 'de-tienda elegida' : 'de-tienda',
        prioridad: suya ? -3 : orden >= 0 ? 10 + orden : 60 + i,
        en: () => e.tiendas!.puntas[i],
        hasta: suya ? undefined : orden >= 0 ? (orden < 11 ? undefined : 2600) : 1500,
      })
    })
    CASO.puertos.forEach((q, i) => {
      const suyo = r?.tipo === 'puerto' && r.i === i
      nombres.push({
        id: `puerto-${i}`,
        texto: detenido === i ? `Puerto ${q.nombre}: detenido` : `Puerto ${q.nombre}`,
        clase: detenido === i ? 'de-puerto detenido' : 'de-puerto',
        prioridad: detenido === i ? -1 : suyo ? -2 : 40 + i,
        en: () => e.centros!.puertos[i].pos,
        corre: [detenido === i ? -66 : 0, i === d.tabla.puerto[0] ? 58 : 34],
        hasta: suyo || detenido === i ? undefined : 1700,
      })
    })
    ets.poner(nombres)
    e.pedir()
  }, [d.red, d.tabla, sobre, elegida, detenido, lista])

  return (
    <>
      <canvas
        ref={lienzo}
        tabIndex={0}
        aria-label="Mapa en 3D de Chile con las tiendas, las bodegas, los puertos y las rutas. Con las flechas se mueve; con más y menos se acerca y se aleja."
        className={`block size-full cursor-grab touch-none outline-none transition-opacity duration-700 active:cursor-grabbing motion-reduce:transition-none ${lista ? '' : 'opacity-0'}`}
      />
      <div ref={capa} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
    </>
  )
}
