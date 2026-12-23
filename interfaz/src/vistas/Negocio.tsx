// El caso de negocio de la red elegida: de dónde sale la mejora, el flujo de caja, el riesgo y todos los supuestos.
import { FileSpreadsheet, SlidersHorizontal } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { CANDIDATOS, CASO, GRUPOS, nombresDe } from '../caso/datos'
import { cambiar, consultaDe, type Derivado, type Proyecto, proyectoDe, useCaso } from '../caso/estado'
import { abrirFlujo, type Anio } from '../caso/flujo'
import { pedirRiesgo, useCalculo } from '../caso/hilo'
import { centrosDe } from '../caso/modelo'
import { cuantil, type Palanca, tornado, umbral } from '../caso/riesgo'
import { anios, lista, millones, mm, porciento } from '../caso/textos'
import { Grafico } from '../componentes/Grafico'
import { Boton } from '../componentes/ui'
import { NB, numero } from '../lib/formato'
import { cn } from '../lib/utiles'
import { caja, cascada, futuros, palancas, pasosDe } from './graficosNegocio'
import { Bloque, Cuadro, Encabezado, Siguiente, TablaAncha } from './piezas'
import { Supuestos, verSupuesto } from './Supuestos'

const FUTUROS = 1000
const todosLosSupuestos = GRUPOS.flatMap((g) => g.supuestos)

export function Negocio() {
  const d = useCaso()
  const p = useMemo(() => proyectoDe(d), [d])
  const e = p.opcion.evaluacion
  const nuevos = nombresDe(p.opcion.centros)
  const uno = nuevos.length === 1
  const elCentro = uno ? `el centro de ${nuevos[0]}` : `los centros de ${lista(nuevos)}`
  const pasos = useMemo(() => pasosDe(p.base, p.opcion.resultado), [p])
  const filas = useMemo(() => abrirFlujo(e, d.supuestos), [e, d.supuestos])
  const peso = useMemo(() => tornado(d.supuestos, p.mascara, p.stock), [d.supuestos, p.mascara, p.stock])
  const ahorro = pasos.filter((x) => x.valor > 0).reduce((a, x) => a + x.valor, 0)
  const gasto = -pasos.filter((x) => x.valor < 0).reduce((a, x) => a + x.valor, 0)
  const pedida = e.inversion + e.puestaEnMarcha + Math.max(0, e.capitalTrabajo)
  const gana = e.van > 0
  return (
    <>
      <Encabezado
        titulo={
          gana && e.tir !== null
            ? `${uno ? `Un centro en ${nuevos[0]}` : `Abrir ${lista(nuevos)}`} rinde ${porciento(e.tir)} al año, y la plata cuesta ${porciento(d.supuestos.tasa, d.supuestos.tasa * 100 % 1 ? 1 : 0)}`
            : `${uno ? `Un centro en ${nuevos[0]}` : `Abrir ${lista(nuevos)}`} destruye ${millones(-e.van)}`
        }
        acciones={
          <>
            <BajarExcel d={d} p={p} peso={peso} />
            <a href="#supuestos" onClick={(ev) => (ev.preventDefault(), document.getElementById('supuestos')?.scrollIntoView({ behavior: 'smooth' }))} className="inline-flex h-10 items-center gap-2 rounded-md border bg-superficie px-3.5 text-[15px] font-medium hover:bg-hundida">
              <SlidersHorizontal className="size-4" aria-hidden />
              Mover los supuestos
            </a>
          </>
        }
      >
        Hay que poner {millones(pedida)}: {millones(e.inversion)} en racks, grúas y habilitación, {millones(e.puestaEnMarcha)} en la puesta en marcha
        {e.capitalTrabajo > 0 && <> y {millones(e.capitalTrabajo)} en inventario, que se recupera al final</>}. Descontado a diez años, el proyecto {gana ? 'deja' : 'pierde'} {millones(Math.abs(e.van))}
        {e.recuperacion !== null && <> y devuelve lo invertido en {anios(e.recuperacion)}</>}.
      </Encabezado>

      {!p.esMejor && (
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-[var(--vial)] bg-vial/15 px-4 py-3 text-[15px]">
          <p>
            Esta es la red que armaste en el mapa{!p.stock && ', con el mismo stock en todas las tiendas'}.{' '}
            {d.mejorConStock.mascara ? `La mejor abre ${lista(nombresDe(d.mejorConStock.centros))}.` : 'Con estos supuestos, lo mejor es no abrir ninguno.'}
          </p>
          {d.mejorConStock.mascara !== 0 && (
            <Boton tamano="sm" onClick={() => cambiar({ mascara: d.mejorConStock.mascara, stock: true })}>
              Ver la mejor
            </Boton>
          )}
        </div>
      )}

      {p.stock && (
        <Bloque
          titulo="Son dos decisiones, y la primera no necesita obras"
          texto="Repartir el stock de seguridad según lo que demora cada camión se puede hacer de inmediato y vale más que cualquier centro. Los números del centro ya la descuentan: miden lo que agrega después."
        >
          <Decisiones p={p} />
        </Bloque>
      )}

      <Bloque
        titulo={gana ? `Se paga con camiones: ahorra ${millones(ahorro)} al año y cuesta ${millones(gasto)}` : `Ahorra ${millones(ahorro)} al año y cuesta ${millones(gasto)}`}
        texto={`Un año completo de operación, a precios de hoy, contra seguir solo con Santiago.`}
      >
        <Cuadro nota="Diferencia de cada cuenta en un año, en millones de pesos.">
          <Grafico dibujar={useCallback((w: number) => cascada(pasos)(w), [pasos])} etiqueta={`Cambio de cada cuenta en un año: ${pasos.map((x) => `${x.nombre} ${mm(x.valor)}`).join(', ')}. Total ${mm(e.mejoraAnual)} millones de pesos.`} />
        </Cuadro>
      </Bloque>

      <Bloque
        titulo={e.recuperacion !== null ? `La plata vuelve ${e.recuperacion < 5 ? 'antes del quinto año' : `a los ${anios(e.recuperacion)}`}` : 'La plata no vuelve en diez años'}
        texto="Las barras son el flujo de cada año; la línea amarilla, lo que se lleva acumulado. El primer año solo se captura una parte de la mejora, y el último devuelve el inventario."
      >
        <Cuadro nota="Millones de pesos corrientes. El año 0 es la inversión.">
          <Grafico dibujar={useCallback((w: number) => caja(filas, e)(w), [filas, e])} etiqueta={`Flujo de caja a diez años: parte en ${mm(e.flujo[0])} y ${e.recuperacion !== null ? `recupera la inversión a los ${anios(e.recuperacion)}` : 'no recupera la inversión'}.`} />
        </Cuadro>
        <TablaFlujo filas={filas} tasa={d.supuestos.tasa} />
      </Bloque>

      <Riesgos d={d} p={p} peso={peso} elCentro={elCentro} />

      <Bloque
        id="supuestos"
        titulo={`Los ${todosLosSupuestos.length} supuestos, con su rango y su fuente`}
        texto="Mueve cualquiera y cambian el mapa, las 512 redes y este caso. Los que no tienen fuente pública son supuestos del caso y así están marcados."
      >
        <Supuestos />
      </Bloque>

      <Siguiente
        titulo="Falta decirlo en una página"
        texto="La recomendación junta el diagnóstico, las opciones y el caso de negocio como se los llevaría a un directorio."
        href={`#recomendacion${consultaDe(d)}`}
        boton="Ver la recomendación"
      />
    </>
  )
}

// ---------------------------------------------------------------- el Excel

function BajarExcel({ d, p, peso }: { d: Derivado; p: Proyecto; peso: Palanca[] }) {
  const [estado, setEstado] = useState<'listo' | 'armando' | 'error'>('listo')
  const bajar = async () => {
    setEstado('armando')
    try {
      const { modeloExcel } = await import('../caso/excel')
      const libro = modeloExcel(p, d.hoy, d.tablaHoy, p.stock ? d.opcionesStock : d.opciones, peso)
      const url = URL.createObjectURL(new Blob([libro as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `mostrador-${CANDIDATOS.filter((_, i) => (p.mascara >> i) & 1).join('-').toLowerCase()}.xlsx`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      setEstado('listo')
    } catch {
      setEstado('error')
    }
  }
  return (
    <Boton variante="vial" className="h-10" onClick={() => void bajar()} disabled={estado === 'armando'}>
      <FileSpreadsheet aria-hidden />
      {estado === 'armando' ? 'Armando el Excel' : estado === 'error' ? 'No se pudo armar: probar de nuevo' : 'Bajar el modelo en Excel'}
    </Boton>
  )
}

// ---------------------------------------------------------------- las dos decisiones

function Decisiones({ p }: { p: Proyecto }) {
  const e = p.opcion.evaluacion
  const filas = [
    { n: 1, nombre: 'Repartir el stock de seguridad según la distancia', ev: p.soloStock },
    { n: 2, nombre: `Abrir ${lista(nombresDe(p.opcion.centros))}`, ev: e },
  ]
  return (
    <TablaAncha etiqueta="Las dos decisiones, una por una y juntas">
      <table className="cifras w-full text-[15.5px]">
        <thead>
          <tr className="border-b text-[13.5px] text-tinta-suave">
            {['Decisión', 'Obras y puesta en marcha', 'Más inventario', 'Mejora al año', 'VAN', 'TIR'].map((t, i) => (
              <th key={t} className={cn('px-4 py-2.5 align-bottom font-medium', i ? 'text-right' : 'text-left')}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map(({ n, nombre, ev }) => (
            <tr key={n} className="border-b">
              <th className="px-4 py-3 text-left font-semibold">
                {n}. {nombre}
              </th>
              <td className="px-4 text-right whitespace-nowrap">{ev.inversion ? mm(ev.inversion + ev.puestaEnMarcha) : 'nada'}</td>
              <td className="px-4 text-right whitespace-nowrap">{mm(ev.capitalTrabajo)}</td>
              <td className="px-4 text-right whitespace-nowrap">{mm(ev.mejoraAnual)}</td>
              <td className={cn('px-4 text-right font-semibold whitespace-nowrap', ev.van < 0 && 'text-baya')}>{mm(ev.van)}</td>
              <td className="px-4 text-right whitespace-nowrap">{ev.tir === null ? '—' : porciento(ev.tir, ev.tir > 1 ? 0 : 1)}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <th className="px-4 py-3 text-left font-semibold">Las dos juntas, MM$</th>
            <td className="px-4 text-right whitespace-nowrap">{mm(p.total.inversion + p.total.puestaEnMarcha)}</td>
            <td className="px-4 text-right whitespace-nowrap">{mm(p.total.capitalTrabajo)}</td>
            <td className="px-4 text-right whitespace-nowrap">{mm(p.total.mejoraAnual)}</td>
            <td className="px-4 text-right whitespace-nowrap">{mm(p.total.van)}</td>
            <td className="px-4 text-right whitespace-nowrap">{p.total.tir === null ? '—' : porciento(p.total.tir)}</td>
          </tr>
        </tbody>
      </table>
    </TablaAncha>
  )
}

function TablaFlujo({ filas, tasa }: { filas: Anio[]; tasa: number }) {
  const lineas: [string, (f: Anio) => number, 'fuerte'?][] = [
    ['Mejora de la operación', (f) => f.operacion],
    ['Impuesto', (f) => f.impuesto],
    ['Inversión y puesta en marcha', (f) => f.inversion + f.puesta],
    ['Inventario', (f) => f.capital],
    ['Flujo de caja', (f) => f.flujo, 'fuerte'],
    ['Acumulado', (f) => f.acumulado],
    [`Descontado al ${porciento(tasa, 0)}`, (f) => f.descontado],
    ['Acumulado descontado', (f) => f.acumuladoDescontado],
  ]
  return (
    <TablaAncha etiqueta="Flujo de caja año por año" className="mt-4">
      <table className="cifras w-full border-separate border-spacing-0 text-[14.5px] leading-[22px] [&_tr:not(:last-child)>*]:border-b [&_thead_tr>*]:border-b">
        <thead>
          <tr className="text-[13.5px] text-tinta-suave">
            <th className="sticky left-0 bg-superficie px-4 py-2 text-left font-medium">Año</th>
            {filas.map((f) => (
              <th key={f.anio} className="px-3 py-2 text-right font-medium">
                {f.anio}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lineas.map(([nombre, valor, fuerte]) => (
            <tr key={nombre} className={cn(fuerte && 'bg-hundida font-semibold')}>
              <th className={cn('sticky left-0 bg-superficie px-4 py-1.5 text-left font-[inherit] whitespace-nowrap', fuerte ? 'bg-hundida' : 'font-normal')}>{nombre}</th>
              {filas.map((f) => {
                const v = valor(f)
                return (
                  <td key={f.anio} className={cn('px-3 py-1.5 text-right whitespace-nowrap', v < -0.5 && 'text-baya')}>
                    {Math.abs(v) < 0.5 ? '0' : mm(v)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </TablaAncha>
  )
}

// ---------------------------------------------------------------- el riesgo

function Riesgos({ d, p, peso, elCentro }: { d: Derivado; p: Proyecto; peso: Palanca[]; elCentro: string }) {
  const van = p.opcion.evaluacion.van
  const principales = peso.slice(0, 9)
  const solos = peso.filter((x) => Math.min(x.vanMin, x.vanMax) < 0 !== van < 0 || Math.max(x.vanMin, x.vanMax) < 0 !== van < 0)
  const quiebres = useMemo(
    () =>
      peso
        .slice(0, 12)
        .map((x) => ({ x, u: umbral(d.supuestos, x.id, p.mascara, p.stock) }))
        .filter((q): q is { x: Palanca; u: number } => q.u !== null)
        .slice(0, 6),
    [peso, d.supuestos, p.mascara, p.stock],
  )
  const lejos = (x: Palanca, u: number) => u < x.min || u > x.max
  const todosLejos = quiebres.length > 0 && quiebres.every(({ x, u }) => lejos(x, u))
  const { valor: r, error } = useCalculo(pedirRiesgo, { supuestos: d.supuestos, mascara: p.mascara, stock: p.stock, cuantos: FUTUROS })
  const malos = r ? r.van.filter((v) => v < 0).length / r.van.length : null
  const suya = r?.ganadoras.find((g) => g.mascara === p.mascara)?.parte ?? 0
  const entero = (x: number) => `${numero(x * 100)}`
  const dibujarFuturos = useCallback((w: number) => futuros(r!.van)(w), [r])
  return (
    <>
      <Bloque
        titulo={
          van < 0
            ? 'Qué tendría que cambiar para que conviniera'
            : solos.length === 0
              ? 'Ningún supuesto por sí solo lo vuelve un mal negocio'
              : `${solos.length === 1 ? 'Un supuesto puede' : `${numero(solos.length)} supuestos pueden`} dar vuelta la decisión`
        }
        texto={
          van < 0
            ? 'Cada barra mueve un supuesto entre su mínimo y su máximo razonables y deja los demás quietos.'
            : 'Cada barra mueve un supuesto entre su mínimo y su máximo razonables y deja los demás quietos. Lo que más pesa es cuánto cobra el camión por volver vacío.'
        }
      >
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Cuadro nota="VAN, en millones de pesos. Los números de las puntas son el valor del supuesto.">
            <Grafico dibujar={useCallback((w: number) => palancas(principales, van)(w), [principales, van])} etiqueta={`Sensibilidad del VAN. ${principales.map((x) => `${x.nombre}: entre ${mm(x.vanMin)} y ${mm(x.vanMax)}`).join('. ')}.`} />
          </Cuadro>
          <div className="rounded-lg border bg-superficie p-5">
            <h3 className="text-[16px] font-semibold">{van < 0 ? 'Empezaría a convenir si…' : 'Dejaría de convenir si…'}</h3>
            <ul className="mt-2 text-[15px]">
              {quiebres.map(({ x, u }) => {
                const s = todosLosSupuestos.find((q) => q.id === x.id)!
                return (
                  <li key={x.id} className="border-t py-2">
                    <span className="block text-tinta-suave">{x.nombre}</span>
                    <span className="cifras">
                      {u > d.supuestos[x.id] ? 'sube' : 'baja'} de {verSupuesto(s, d.supuestos[x.id])} a <strong className="font-semibold">{verSupuesto({ unidad: s.unidad.startsWith('%') ? '%' : s.unidad.startsWith('$') ? '$' : '' }, u)}</strong>
                    </span>
                    {!todosLejos && !lejos(x, u) && <span className="block text-[13.5px] text-baya">Podría pasar: está dentro de lo razonable</span>}
                  </li>
                )
              })}
            </ul>
            {todosLejos && <p className="border-t pt-2.5 text-[14.5px] leading-snug text-tinta-suave">Ninguno de esos valores está dentro de lo razonable.</p>}
          </div>
        </div>
      </Bloque>

      <Bloque
        titulo={malos === null ? 'Mil futuros posibles' : van >= 0 || malos < 0.5 ? `En ${entero(1 - malos)} de cada 100 futuros crea valor` : `En ${entero(malos)} de cada 100 futuros destruye valor`}
        texto={`Todos los supuestos inciertos se sortean a la vez, cada uno dentro de su rango, mil veces. En cada futuro se vuelven a comparar las 512 redes.`}
      >
        {error ? (
          <p className="text-baya">No se pudo calcular: {error}</p>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Cuadro nota="Cuántos de los mil futuros caen en cada tramo de VAN, en millones de pesos.">
              {r ? (
                <Grafico dibujar={dibujarFuturos} etiqueta={`Distribución del VAN en mil futuros: el 90 % queda entre ${mm(cuantil(r.van, 0.05))} y ${mm(cuantil(r.van, 0.95))} millones de pesos; la mitad supera ${mm(cuantil(r.van, 0.5))}.`} />
              ) : (
                <p role="status" className="flex h-[300px] items-center justify-center text-tinta-tenue">
                  Sorteando mil futuros…
                </p>
              )}
            </Cuadro>
            <div className="min-h-[14rem] rounded-lg border bg-superficie p-5">
              <h3 className="text-[16px] font-semibold">Qué red gana en cada futuro</h3>
              {r && (
                <>
                  <ul className="mt-3 space-y-2.5 text-[15px]">
                    {r.ganadoras.slice(0, 4).map((g) => (
                      <li key={g.mascara}>
                        <div className="flex justify-between gap-3">
                          <span>{g.mascara ? lista(nombresDe(centrosDe(g.mascara, CASO.centros.length - 1))) : 'No abrir ninguno'}</span>
                          <span className="cifras font-semibold">{porciento(g.parte, g.parte < 0.1 ? 1 : 0)}</span>
                        </div>
                        <div className="mt-1 h-2 rounded-[2px] bg-hundida">
                          <div className="h-full rounded-[2px]" style={{ width: `${g.parte * 100}%`, background: g.mascara === p.mascara ? 'var(--vial)' : 'var(--contexto)' }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-[14.5px] leading-snug text-tinta-suave">
                    {suya > 0.5
                      ? `Cuando ${elCentro} no conviene, casi siempre es porque no conviene abrir ninguno: el riesgo está en abrir, no en el lugar.`
                      : `${elCentro[0].toUpperCase()}${elCentro.slice(1)} gana en ${entero(suya)}${NB}de cada 100 futuros.`}
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </Bloque>
    </>
  )
}

