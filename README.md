<div align="center">

# Mostrador

**¿Le conviene a una cadena de 37 tiendas abrir un segundo centro de distribución? ¿Dónde, y cuánto vale?**

Un caso DEMO de logística, finanzas y estrategia, del puerto al mostrador, sobre un Chile en 3D.

[**Abrir la app**](https://vewachholtz-ops.github.io/analisis-ventas-sql/) | [**La recomendación en una página**](https://vewachholtz-ops.github.io/analisis-ventas-sql/#recomendacion) | [Cómo está hecho](#cómo-está-hecho) | [Qué es real y qué no](#qué-es-real-y-qué-no) | [Correrlo](#correrlo-en-tu-computador)

[![Pruebas](https://github.com/vewachholtz-ops/analisis-ventas-sql/actions/workflows/ci.yml/badge.svg)](https://github.com/vewachholtz-ops/analisis-ventas-sql/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/modelo-Python-0b5e87)
![TypeScript y three.js](https://img.shields.io/badge/app-TypeScript%20y%20three.js-0b5e87)
![DuckDB](https://img.shields.io/badge/SQL-DuckDB-0b5e87)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-40555e)](LICENSE)

</div>

<a href="https://vewachholtz-ops.github.io/analisis-ventas-sql/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/mapa-oscuro.webp">
    <img alt="La app pregunta dónde conviene una segunda bodega, sobre un Chile en 3D. En Antofagasta no conviene: casi todo lo que ahorra en camiones se va en llevar la mercadería y mantener otra bodega. En Concepción sí, y junto con repartir mejor el stock ganaría 10.217 millones de pesos" src="docs/mapa-claro.webp">
  </picture>
</a>

## El caso

Casa Coigüe es una cadena inventada de tiendas para el hogar, de Arica a Punta Arenas, con un solo centro de distribución en Santiago. En 2026 vendió 11 % más y ganó 5 % menos: creció hacia los extremos, el diésel subió y llevar la mercadería a las tiendas pasó de 9.335 a 13.791 millones de pesos.

La respuesta son dos decisiones, y la primera no necesita obras:

| Millones de pesos | Repartir el stock según la distancia | Abrir un centro en Concepción | Las dos |
|---|---:|---:|---:|
| Obras y puesta en marcha | 0 | 3.342 | 3.342 |
| Más inventario | 642 | 3.211 | 3.853 |
| Mejora al año | 1.138 | 1.599 | 2.736 |
| VAN a diez años | **6.112** | **4.105** | **10.217** |
| TIR | 141 % | 20,6 % | 32,6 % |

Concepción les gana a las otras 510 redes posibles con nueve ciudades candidatas. Crea valor en 88 de cada 100 futuros sorteados y, si el puerto de San Antonio se detiene dos semanas, se dejan de vender 216 millones en vez de 366.

## Qué se puede hacer

- **Elegir dónde iría la segunda bodega.** Cada ciudad muestra cuánto ganaría o perdería en diez años. Al tocar una, el mapa cambia y la app responde tres preguntas: para qué serviría, qué deja cada año y si alcanza a pagarse.
- **Ver qué tendría que pasar para que la respuesta fuera otra.** Antofagasta, por ejemplo, convendría si las tiendas que atiende vendieran un 31 % más.
- **Combinar ciudades y stock.** Abrir dos bodegas gana menos que abrir solo Concepción, y abrir tres o más siempre resta.
- **Seguir un contenedor** desde el Pacífico hasta el mostrador de Punta Arenas, con lo que cuesta y demora cada tramo.
- **Detener San Antonio** 9, 14 o 21 días y ver cuándo llega el hueco a las tiendas.
- **Mover cualquiera de los 49 supuestos** y ver si la recomendación aguanta.
- **Bajar el modelo en Excel**, con más de 5.000 fórmulas vivas, para revisarlo o cambiarlo ahí.
- **Correr las consultas SQL** en el navegador, sobre 590 mil filas, y escribir otras.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://vewachholtz-ops.github.io/analisis-ventas-sql/#diagnostico"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/diagnostico-oscuro.webp"><img alt="Diagnóstico: cada lámina tiene su conclusión, su gráfico y su consulta SQL" src="docs/diagnostico-claro.webp"></picture></a>
      <p><b>Diagnóstico.</b> Ocho láminas, cada una con su conclusión, su gráfico y la consulta SQL que la respalda.</p>
    </td>
    <td width="50%" valign="top">
      <a href="https://vewachholtz-ops.github.io/analisis-ventas-sql/#opciones"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/opciones-oscuro.webp"><img alt="Opciones: las 511 redes con más centros según su valor actual neto; solo cuatro crean valor" src="docs/opciones-claro.webp"></picture></a>
      <p><b>Opciones.</b> Las 512 redes comparadas: solo cuatro valen más que la de hoy, y un tercer centro ya no se paga.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <a href="https://vewachholtz-ops.github.io/analisis-ventas-sql/#negocio?red=CCP&stock=1"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/negocio-oscuro.webp"><img alt="Caso de negocio: el flujo de caja a diez años y cuánto pesa cada supuesto en el valor" src="docs/negocio-claro.webp"></picture></a>
      <p><b>Caso de negocio.</b> Flujo de caja, VAN, TIR, qué supuesto pesa más y mil futuros sorteados.</p>
    </td>
    <td valign="top">
      <a href="https://vewachholtz-ops.github.io/analisis-ventas-sql/#recomendacion"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/recomendacion-oscuro.webp"><img alt="Recomendación: la respuesta, las razones, los números, los pasos y qué vigilar, en una página" src="docs/recomendacion-claro.webp"></picture></a>
      <p><b>Recomendación.</b> La respuesta, las razones y los pasos en una página que se puede imprimir.</p>
    </td>
  </tr>
</table>

## Cómo está hecho

**El modelo de red** ([`modelo.py`](src/mostrador/modelo.py)). Para cada combinación de centros elige qué centro abastece a cada tienda y por qué puerto entra lo importado. Después calcula camiones, días para reponer, stock de seguridad (con la función de pérdida de la normal), venta perdida, metros de bodega e inventario repetido, y arma el flujo de caja a diez años con impuesto, depreciación, capital de trabajo y una marcha blanca. Son fórmulas, sin azar: las 512 redes se recalculan en unos milisegundos cada vez que se mueve un supuesto. Están explicadas en [docs/modelo.md](docs/modelo.md).

**La simulación** ([`simulacion.py`](src/mostrador/simulacion.py)). Día por día, 37 tiendas y 160 productos: demanda con estaciones y azar, pedidos, camiones, contenedores y puertos que se detienen. Comprueba las fórmulas del modelo, inventa los dos años de datos del diagnóstico y mide el cierre de San Antonio.

**El riesgo** ([`riesgo.ts`](interfaz/src/caso/riesgo.ts)). Cuánto mueve el resultado cada supuesto por sí solo, en qué valor cambiaría la decisión y mil futuros con todos los supuestos sorteados a la vez. En cada futuro se vuelven a comparar las 512 redes.

**El SQL** ([`sql/caso/`](sql/caso/)). Ocho consultas en DuckDB: estado de resultados, causas del alza del transporte, costo de servir a cada tienda, quiebres de stock contra distancia con su regresión, y el efecto del bloqueo.

**La app** ([`interfaz/`](interfaz/)). React, three.js, Observable Plot y DuckDB-WASM. Es una página estática: el modelo, la simulación, el Excel y el SQL corren en el navegador. El relieve es el de verdad, con datos de NOAA y NASA horneados con sol y sombras por [`relieve.py`](scripts/relieve.py); de noche se prenden las luces de las ciudades.

## Cómo se verifica

El modelo está escrito dos veces, en Python y en TypeScript, y las pruebas exigen que den lo mismo.

| Qué | Contra qué |
|---|---|
| El modelo de la app | El de Python: 16 redes cifra por cifra y el orden de las mejores de las 512 |
| La simulación de la app | La de Python, día por día, con San Antonio detenido |
| Las fórmulas del modelo | Un año simulado: la venta calza en menos de 1 %, los camiones en menos de 5 % y la disponibilidad queda entre 1 y 3 puntos más baja en las fórmulas, que son algo pesimistas |
| Las explicaciones del mapa | Las partes suman la mejora del año en las nueve ciudades, y con la venta que da vuelta la respuesta el valor es cero |
| El Excel | LibreOffice lo recalcula desde cero, sin los valores guardados |
| Las ocho consultas | Dan lo publicado en [`resultados/caso/`](resultados/caso/) en Python y en el navegador |
| La app | Chromium recorre el mapa, las cinco vistas, la consola y el teléfono |

GitHub Actions corre todo en cada cambio.

## Qué es real y qué no

| Real, con su fuente | Inventado o estimado |
|---|---|
| Las distancias por carretera, los puertos y el relieve | La empresa, sus tiendas, sus productos y sus ventas |
| El diésel, la UF y el dólar de diciembre de 2026 | El equipo, la inversión y los plazos de un centro |
| El rendimiento, la ocupación y el costo por kilómetro de un camión | Lo que se paga por la vuelta vacía |
| El arriendo de bodegas en Santiago y el costo de capital del retail chileno | El arriendo en las otras ciudades, a partir de avisos |
| [El bloqueo de San Antonio](https://www.df.cl/regiones/valparaiso/camioneros-mantienen-paro-en-san-antonio-y-amenazan-con-bloquear), del 28 de octubre al 6 de noviembre de 2026 | Cuánto se notó en las tiendas |

De los 49 supuestos, 10 tienen fuente pública y 39 son míos. Cada uno muestra en la app su rango y de dónde sale, y están en [`supuestos.json`](caso/supuestos.json).

Lo que el modelo deja fuera: cada tienda se abastece de un solo centro, no hay traslados entre centros y la demanda crece igual en todo Chile. Para decidir de verdad habría que cotizar la bodega y el flete directo a San Vicente, y calibrar el pronóstico con las ventas reales.

## Correrlo en tu computador

Requiere [uv](https://docs.astral.sh/uv/) y [Node.js](https://nodejs.org/) 22.

```bash
uv sync
uv run python -m mostrador.referencia    # las mejores redes, según el modelo
uv run python -m mostrador.base          # inventa los dos años de datos
uv run python -m mostrador.diagnostico   # corre las ocho consultas
uv run pytest                            # las pruebas

cd interfaz
npm ci
npm test                                 # que la app dé lo mismo que Python
npm run dev                              # la app en http://localhost:5173
```

Las pruebas en el navegador necesitan la app construida con DuckDB incluido: `VITE_DUCKDB=local npm run build` dentro de `interfaz/` y `uv run playwright install chromium`.

## Las herramientas que siguen

El repo partió como un análisis de ventas con SQL, y eso sigue en el menú «Herramientas»: una [consola](https://vewachholtz-ops.github.io/analisis-ventas-sql/#consola) para escribir consultas, [un análisis de tus propias ventas](https://vewachholtz-ops.github.io/analisis-ventas-sql/#mis-ventas) desde un CSV o Excel que no sale de tu computador, y [el caso británico](docs/caso-britanico.md), con un millón de ventas reales.

## Estructura

```
caso/               # tiendas, centros, puertos, productos, distancias y supuestos
src/mostrador/      # el modelo, la simulación, la base DEMO y el diagnóstico
sql/caso/           # las ocho consultas; sus resultados, en resultados/caso/
interfaz/src/caso/  # el mismo modelo en TypeScript, el riesgo y el Excel
interfaz/src/mapa/  # el Chile en 3D
scripts/            # arman las distancias y el relieve
src/ventas/, sql/   # el caso británico
tests/              # las pruebas
```

Los datos, las imágenes y el código de terceros están en [TERCEROS.md](TERCEROS.md). Licencia MIT.
