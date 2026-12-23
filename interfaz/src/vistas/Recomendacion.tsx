// La recomendación en una página, como se le llevaría a un directorio: primero la respuesta, después el porqué, el riesgo
// y los pasos. Los números salen del modelo; si los supuestos cambian lo suficiente, cambia también lo que recomienda.
import { Printer } from 'lucide-react'
import { type ReactNode, useMemo } from 'react'
import { CASO, nombresDe } from '../caso/datos'
import { LAMINAS } from '../caso/diagnostico'
import { cambiar, consultaDe, proyectoDe, useCaso } from '../caso/estado'
import { pedirEstres, pedirRiesgo, useCalculo } from '../caso/hilo'
import { promedio, type Resultado } from '../caso/modelo'
import { umbral, ventaParaSumar } from '../caso/riesgo'
import { anios, dias, lista, millones, millonesJustos, mm, porciento } from '../caso/textos'
import { Boton } from '../componentes/ui'
import { NB, numero } from '../lib/formato'

const cuenta = (nombre: string, k: string) => Number(LAMINAS.resultado.publicada.find((f) => f.cuenta === nombre)![k])
const SAN_ANTONIO = CASO.puertos.findIndex((p) => p.id === 'SAI')
const ANTOFAGASTA = CASO.centros.findIndex((c) => c.id === 'ANF')

/** Días para reponer cada zona, según lo que vende cada tienda. */
function porZona(r: Resultado): Map<string, number> {
  const suma = new Map<string, [number, number]>()
  for (const t of r.tiendas) {
    const z = CASO.tiendas[t.tienda].zona
    const [a, b] = suma.get(z) ?? [0, 0]
    suma.set(z, [a + t.diasEntrega * t.venta, b + t.venta])
  }
  return new Map([...suma].map(([z, [a, b]]) => [z, a / b]))
}

export function Recomendacion() {
  const d = useCaso()
  const p = useMemo(() => proyectoDe({ ...d, mascara: d.mejorConStock.mascara, stock: true }), [d])
  const e = p.opcion.evaluacion
  const abre = p.mascara !== 0
  const nuevos = nombresDe(p.opcion.centros)
  const donde = lista(nuevos)
  const uno = nuevos.length === 1
  const s = d.supuestos

  const ebitda = cuenta('EBITDA', 'actual')
  const venta = cuenta('Ventas', 'actual')
  const margenHoy = ebitda / venta
  const margenNuevo = (ebitda + p.total.mejoraAnual) / (venta + p.opcion.resultado.ventas - d.hoy.ventas)

  const { valor: riesgo } = useCalculo(pedirRiesgo, { supuestos: s, mascara: p.mascara, stock: true, cuantos: 1000 })
  const { valor: puerto } = useCalculo(pedirEstres, {
    supuestos: s,
    redes: [
      { centros: [0], stock: false },
      { centros: p.opcion.centros, stock: true },
    ],
    puerto: SAN_ANTONIO,
    duracion: 14,
  })
  const buenos = riesgo && Math.round((100 * riesgo.van.filter((v) => v > 0).length) / riesgo.van.length)
  const diesel = useMemo(() => (abre ? umbral(s, 'diesel', p.mascara, true) : null), [s, p.mascara, abre])
  const equipo = useMemo(() => (abre ? umbral(s, 'fijo_cd', p.mascara, true) : null), [s, p.mascara, abre])
  const norte = useMemo(() => (abre && !p.opcion.centros.includes(ANTOFAGASTA) ? ventaParaSumar(s, p.mascara, ANTOFAGASTA, ['Norte grande']) : null), [s, p, abre])

  const pagada = p.total.inversion + p.total.puestaEnMarcha + Math.max(0, p.total.capitalTrabajo)
  const [zonasHoy, zonasNueva] = [porZona(d.hoy), porZona(p.opcion.resultado)]
  // qué parte de lo importado deja de pasar por San Antonio
  const importado = p.opcion.resultado.tiendas.map((t) => ({ puerto: p.tabla.puerto[t.centro], m3: CASO.tiendas[t.tienda].volumen * CASO.tiendas[t.tienda].importado }))
  const porOtro = importado.reduce((a, x) => a + (x.puerto === SAN_ANTONIO ? 0 : x.m3), 0) / importado.reduce((a, x) => a + x.m3, 0)
  const nuevo = CASO.centros[p.opcion.centros[1] ?? 0]
  const suPuerto = p.tabla.puerto[p.opcion.centros[1] ?? 0]
  const masCerca = [...zonasHoy].map(([z, hoy]) => ({ z, baja: hoy - zonasNueva.get(z)! })).filter((x) => x.baja > 0.05)
  const m2 = p.opcion.resultado.m2.slice(1).reduce((a, b) => a + b, 0)

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3 print:hidden">
        <Boton onClick={() => print()}>
          <Printer aria-hidden />
          Imprimir o guardar en PDF
        </Boton>
        <p className="text-[15px] text-tinta-suave">
          {d.cambiados.length ? `Escrita con ${d.cambiados.length} ${d.cambiados.length === 1 ? 'supuesto cambiado' : 'supuestos cambiados'}.` : 'Con los supuestos de partida.'} Si los mueves, la recomendación se vuelve a
          escribir.
        </p>
      </div>

      <article className="memo mx-auto max-w-[60rem] rounded-lg border bg-superficie px-6 py-8 sm:px-12 sm:py-11 print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header>
          <p className="flex flex-wrap justify-between gap-x-6 text-[14px] text-tinta-suave">
            <span>Para el directorio de Casa Coigüe</span>
            <span>Diciembre de 2026. Caso DEMO, empresa inventada</span>
          </p>
          <h1 className="letrero mt-3 border-t-4 border-vial pt-4 text-[2.2rem] sm:text-[2.7rem]">
            {abre ? `Repartir el stock ahora y abrir ${uno ? `un centro en ${donde}` : `centros en ${donde}`} en 2027` : 'Repartir el stock ahora y no abrir más centros por el momento'}
          </h1>
          <p className="mt-3 text-[1.1rem] leading-relaxed">
            {abre ? (
              <>
                Las dos decisiones valen <strong className="font-semibold">{millonesJustos(p.total.van)}</strong> a diez años, piden {millones(pagada)} y suben el margen EBITDA de {porciento(margenHoy)} a {porciento(margenNuevo)}. La
                primera no necesita obras. La segunda rinde {porciento(e.tir ?? 0)} al año y se recupera en {anios(e.recuperacion ?? 0)}.
              </>
            ) : (
              <>
                Repartirlo vale <strong className="font-semibold">{millones(p.soloStock.van)}</strong> a diez años y no necesita obras. Con estos supuestos, ninguna de las 511 redes con más centros mejora la de hoy.
              </>
            )}
          </p>
        </header>

        <div className="mt-7 grid gap-x-9 gap-y-6 md:grid-cols-3 print:grid-cols-3">
          <Razon titulo="El problema es la distancia">
            La venta creció {porciento(venta / cuenta('Ventas', 'anterior') - 1, 0)} y el EBITDA cayó {porciento(1 - ebitda / cuenta('EBITDA', 'anterior'), 0)}. Llevar la mercadería a las tiendas costó {millones(-cuenta('Transporte a tiendas', 'cambio'))} más, porque el diésel subió
            y las seis tiendas nuevas quedan, en promedio, a {numero(Number(LAMINAS.nuevas.publicada[1].km_promedio))} kilómetros. Todas guardan unos cinco días de stock, así que a las lejanas les faltan más productos.
          </Razon>
          <Razon titulo={abre ? `${uno ? nuevos[0] : 'Esta red'} le gana a las otras 510` : 'Ningún centro se paga'}>
            {abre ? (
              <>
                {uno && suPuerto !== SAN_ANTONIO && (
                  <>
                    Queda a {numero(nuevo.kmPuerto[suPuerto])} kilómetros del puerto de {CASO.puertos[suPuerto].nombre}.{' '}
                  </>
                )}
                Atendería {numero(p.opcion.resultado.tiendas.filter((t) => t.centro > 0).length)} tiendas, ahorra {millones(p.base.transporte - p.opcion.resultado.transporte)} al año en camiones y acorta la espera de{' '}
                {lista(masCerca.map((x) => (x.z === 'Sur' ? 'el sur' : x.z === 'Austral' ? 'la zona austral' : x.z.toLowerCase().startsWith('norte') ? `el ${x.z.toLowerCase()}` : x.z)))} en hasta {dias(Math.max(...masCerca.map((x) => x.baja)))}. Sumar un
                tercer centro no se paga.
              </>
            ) : (
              <>El arriendo, la gente y el inventario repetido cuestan más que los camiones que se ahorran, en cualquiera de las nueve ciudades posibles.</>
            )}
          </Razon>
          <Razon titulo={buenos === null ? 'El riesgo' : abre ? `Aguanta en ${buenos} de cada 100 futuros` : `Abrir falla en ${100 - buenos} de cada 100 futuros`}>
            {abre ? (
              <>
                Ningún supuesto por sí solo lo da vuelta.{diesel !== null && <> El diésel tendría que bajar de ${numero(diesel)} el litro.</>}
                {puerto && (
                  <>
                    {' '}
                    Además protege: si San Antonio se detiene dos semanas, se dejan de vender {millones(puerto[1].ventaPerdida)} en vez de {millones(puerto[0].ventaPerdida)}, porque el {porciento(porOtro, 0)} de lo importado ya no pasa por ahí.
                  </>
                )}
              </>
            ) : (
              <>Para que conviniera abrir tendría que subir el diésel o crecer bastante la venta fuera de Santiago.</>
            )}
          </Razon>
        </div>

        <div className="mt-8 grid gap-x-9 gap-y-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:grid-cols-2">
          <section>
            <h2 className="text-[16px] font-semibold">Días para reponer, hoy y con la red nueva</h2>
            <table className="cifras mt-2 w-full text-[14.5px]">
              <tbody>
                {[...zonasHoy].map(([z, hoy]) => {
                  const nuevo = zonasNueva.get(z)!
                  const baja = nuevo < hoy - 0.05
                  return (
                    <tr key={z}>
                      <th className="w-[7.4rem] py-[3px] pr-3 text-right font-normal text-tinta-suave">{z}</th>
                      <td className="py-[3px]">
                        <span className="relative block h-4">
                          <span className="absolute inset-y-0 left-0 rounded-r-[2px] bg-[var(--contexto)]" style={{ width: `${(hoy / 8) * 100}%` }} />
                          <span className="absolute inset-y-0 left-0 rounded-r-[2px]" style={{ width: `${(nuevo / 8) * 100}%`, background: baja ? 'var(--vial)' : 'var(--contexto)' }} />
                        </span>
                      </td>
                      <td className="w-[5.6rem] py-[3px] pl-3 whitespace-nowrap">{baja ? `${numero(hoy, 1)} → ${numero(nuevo, 1)}` : numero(hoy, 1)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="mt-2 text-[13.5px] text-tinta-tenue">
              Promedio de la cadena: de {dias(promedio(d.hoy, 'diasEntrega'))} a {dias(promedio(p.opcion.resultado, 'diasEntrega'))}. Productos disponibles: de {porciento(promedio(d.hoy, 'disponibilidad'))} a{' '}
              {porciento(promedio(p.opcion.resultado, 'disponibilidad'))}.
            </p>
          </section>
          <section>
            <h2 className="text-[16px] font-semibold">Los números, en millones de pesos</h2>
            <table className="cifras mt-2 w-full text-[14.5px]">
              <thead>
                <tr className="border-b text-[13.5px] text-tinta-tenue">
                  <th />
                  <th className="pb-1 pl-3 text-right font-normal">Stock</th>
                  {abre && <th className="pb-1 pl-3 text-right font-normal">{uno ? nuevos[0] : 'Centros'}</th>}
                  {abre && <th className="pb-1 pl-3 text-right font-normal">Juntos</th>}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['Obras y puesta en marcha', (x) => (x.inversion ? mm(x.inversion + x.puestaEnMarcha) : '0')],
                    ['Más inventario', (x) => mm(x.capitalTrabajo)],
                    ['Mejora al año', (x) => mm(x.mejoraAnual)],
                    ['VAN a diez años', (x) => mm(x.van)],
                    ['TIR', (x) => (x.tir === null ? '—' : porciento(x.tir, x.tir > 1 ? 0 : 1))],
                  ] as [string, (x: typeof e) => string][]
                ).map(([nombre, ver]) => (
                  <tr key={nombre} className="border-b last:border-0">
                    <th className="py-1.5 pr-2 text-left font-normal text-tinta-suave">{nombre}</th>
                    <td className="py-1.5 pl-3 text-right whitespace-nowrap">{ver(p.soloStock)}</td>
                    {abre && <td className="py-1.5 pl-3 text-right whitespace-nowrap">{ver(e)}</td>}
                    {abre && <td className="py-1.5 pl-3 text-right font-semibold whitespace-nowrap">{ver(p.total)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <div className="mt-8 grid gap-x-9 gap-y-7 border-t pt-6 md:grid-cols-2 print:grid-cols-2">
          <section>
            <h2 className="text-[16px] font-semibold">Qué hacer</h2>
            <ol className="mt-2 space-y-2 text-[15px] leading-snug">
              <Paso cuando="Enero">Cambiar la regla de reposición: cada tienda guarda stock según lo que demora su camión. Partir por Punta Arenas, Coyhaique y el norte grande.</Paso>
              {abre && (
                <>
                  <Paso cuando="Febrero a abril">
                    Licitar {uno ? 'una bodega' : 'las bodegas'} de unos {numero(Math.round(m2 / 100) * 100)}
                    {NB}m² en {donde} y cotizar el flete marítimo directo a ese puerto. Aprobar la inversión solo con esas ofertas en la mano.
                  </Paso>
                  <Paso cuando="Mayo a julio">Habilitar racks, grúas y sistemas. Contratar y capacitar al equipo.</Paso>
                  <Paso cuando="Agosto">Marcha blanca con las tiendas más cercanas. El resto del sur entra en septiembre, antes de la temporada alta.</Paso>
                </>
              )}
            </ol>
          </section>
          <section>
            <h2 className="text-[16px] font-semibold">Qué vigilar</h2>
            <ul className="mt-2 space-y-2 text-[15px] leading-snug">
              {abre ? (
                <>
                  {diesel !== null && equipo !== null && (
                    <li>
                      <strong className="font-semibold">Antes de firmar:</strong> no seguir si el diésel cae bajo ${numero(diesel)} o si el equipo y los sistemas {uno ? 'del centro' : 'de cada centro'} cuestan más de {millones(equipo)} al año.
                    </li>
                  )}
                  {norte !== null && (
                    <li>
                      <strong className="font-semibold">Un centro en Antofagasta:</strong> hoy no se paga. Empieza a pagarse si la venta del norte grande crece {porciento(norte, 0)}.
                    </li>
                  )}
                </>
              ) : (
                <li>
                  <strong className="font-semibold">Volver a mirar</strong> si el diésel sube o si abren más tiendas al sur de Chillán.
                </li>
              )}
              <li>
                <strong className="font-semibold">Punta Arenas:</strong> de cada $100 que vende, llegar cuesta ${numero(Number(LAMINAS.servir.publicada[0].transporte_por_100))} y no cubre sus costos. Ninguna red lo arregla: hay que negociar la barcaza o cambiar el surtido.
              </li>
            </ul>
          </section>
        </div>

        <footer className="mt-7 border-t pt-4 text-[13.5px] leading-snug text-tinta-tenue">
          Se compararon 512 redes con un modelo de costos, inventario y servicio, revisado contra una simulación día por día. Las ventas son simuladas; las distancias, el diésel y el bloqueo del puerto son reales, y los demás costos son supuestos con su rango y su fuente. Vicente Wachholtz
          Reyes, github.com/vewachholtz-ops/analisis-ventas-sql
        </footer>
      </article>

      <p className="mt-6 text-center text-[15px] print:hidden">
        <a href={`#mapa${consultaDe({ mascara: p.mascara, stock: true, supuestos: s })}`} onClick={() => cambiar({ mascara: p.mascara, stock: true })} className="font-medium text-acento hover:underline">
          Ver esta red en el mapa
        </a>
      </p>
    </>
  )
}

function Razon({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="letrero text-[1.4rem] leading-[1.12]">{titulo}</h2>
      <p className="mt-1.5 text-[15px] leading-normal text-tinta-suave print:text-tinta">{children}</p>
    </section>
  )
}

function Paso({ cuando, children }: { cuando: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[6.4rem_minmax(0,1fr)] gap-3">
      <span className="font-semibold">{cuando}</span>
      <span>{children}</span>
    </li>
  )
}

