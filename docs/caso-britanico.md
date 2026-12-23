# El caso británico: un millón de ventas reales

Antes de Casa Coigüe, este repo partió con [Online Retail II](https://doi.org/10.24432/C5CG6D): las ventas de una tienda
online del Reino Unido entre diciembre de 2009 y diciembre de 2011, publicadas por UCI con licencia CC BY 4.0. Sigue acá
porque son datos reales, con los problemas de los datos reales, y sus ocho consultas se pueden correr en
[la app](https://vewachholtz-ops.github.io/analisis-ventas-sql/#caso-uci). Todo está en libras esterlinas.

## Hallazgos

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../resultados/ventas-mensuales-oscuro.png">
  <img alt="Ventas netas por mes de diciembre de 2009 a noviembre de 2011: entre 480 y 850 mil libras la mayor parte del año, con un máximo de 1,4 millones cada noviembre" src="../resultados/ventas-mensuales-claro.png">
</picture>

| Pregunta | Respuesta | Consulta |
|---|---|---|
| ¿Cuánto se vendió? | 18,98 millones de libras netas en dos años, después de descontar 0,72 millones cancelados | [`00_limpieza.sql`](../sql/00_limpieza.sql) |
| ¿Creció el negocio? | Casi nada: +1,8 % el segundo año (9,35 contra 9,19 millones) | [`01_ventas_mensuales.sql`](../sql/01_ventas_mensuales.sql) |
| ¿Qué tan estacional es? | Septiembre a noviembre hacen el 36 y el 38 % de las ventas de cada año; noviembre solo, el 15 % | [`01_ventas_mensuales.sql`](../sql/01_ventas_mensuales.sql) |
| ¿Cuántos productos importan? | En el último año completo, el 22 % de los productos hace el 80 % de las ventas (clase A) y el 53 % solo hace el 5 % (clase C) | [`02_abc_productos.sql`](../sql/02_abc_productos.sql) |
| ¿Quiénes son los clientes clave? | 1 de cada 4 clientes identificados (los "Campeones") hace el 69 % de las ventas con cliente identificado, o el 60 % del total (el 13,5 % de las ventas no tiene código de cliente) | [`03_rfm_clientes.sql`](../sql/03_rfm_clientes.sql) |
| ¿Vuelven los clientes nuevos? | Solo 1 de cada 5 compra de nuevo al mes siguiente | [`04_cohortes.sql`](../sql/04_cohortes.sql) |
| ¿Qué se cancela? | Un solo pedido de 80.995 unidades de *PAPER CRAFT, LITTLE BIRDIE* (168 mil libras), anulado el mismo día | [`05_devoluciones.sql`](../sql/05_devoluciones.sql) |
| ¿Dónde se vende? | En el último año completo, 84,5 % en el Reino Unido; Países Bajos y Australia tienen pocos clientes con pedidos promedio de 2.400 a 3.000 libras | [`06_paises.sql`](../sql/06_paises.sql) |
| ¿Qué se compra junto? | Productos de la misma colección: dos habitaciones de la casa de muñecas *Poppy's Playhouse* aparecen juntas en un pedido 33 veces más que si fuera al azar | [`07_canasta.sql`](../sql/07_canasta.sql) |

"Último año completo" es de diciembre de 2010 a noviembre de 2011.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../resultados/curva-abc-oscuro.png">
  <img alt="Curva ABC: el 22 % de los productos acumula el 80 % de las ventas y el 47 %, el 95 %" src="../resultados/curva-abc-claro.png">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../resultados/rfm-oscuro.png">
  <img alt="Segmentos RFM de los clientes identificados: los Campeones son el 24 % de los clientes y hacen el 69 % de sus ventas; los Inactivos son el 28 % y hacen el 4 %" src="../resultados/rfm-claro.png">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../resultados/cohortes-oscuro.png">
  <img alt="Retención por cohorte en los 12 meses siguientes a la primera compra: entre 6 y 33 % para las cohortes de enero a noviembre de 2010, más alta para diciembre de 2009" src="../resultados/cohortes-claro.png">
</picture>

**Ojo con la cohorte de diciembre de 2009:** el dataset parte ese mes, así que esa cohorte junta a todos los clientes que ya compraban antes. Por eso retiene más (35 % al mes siguiente, contra 20 % en promedio para las cohortes de enero a noviembre de 2010).

## La limpieza importa

Antes de cualquier análisis, [`00_limpieza.sql`](../sql/00_limpieza.sql) aplica cinco reglas:

1. **Días repetidos:** la hoja 2010-2011 del Excel repite del 1 al 9 de diciembre de 2010, que ya están en la hoja 2009-2010. Se usan una sola vez.
2. **Ajustes contables:** las facturas que empiezan con `A` son ajustes de deuda, no ventas.
3. **Precio cero:** son muestras y ajustes de inventario.
4. **Códigos que no son productos:** `POST` (envío), `M` (manual), `DOT`, `BANK CHARGES` y similares. Se exige el patrón de producto: 5 dígitos y letras opcionales.
5. **Cancelaciones (facturas que empiezan con `C`):** se restan de las ventas en vez de ignorarse. (Las cohortes y la canasta usan las compras sin descontar cancelaciones: un pedido anulado igual cuenta como visita.)

La regla 5 cambia los resultados. El caso más claro está en [`05_devoluciones.sql`](../sql/05_devoluciones.sql): un solo pedido de 80.995 unidades de *PAPER CRAFT, LITTLE BIRDIE* (168 mil libras) se canceló el mismo día. Si solo se suman las ventas, ese producto aparece entre los más vendidos con una demanda que nunca existió, y diciembre de 2011 se ve 40 % más grande de lo que fue.

## Técnicas de SQL que usa

- **Funciones de ventana:** acumulados para la curva ABC (`sum() OVER (ORDER BY … ROWS UNBOUNDED PRECEDING)`), quintiles para RFM con `rank()` para que dos clientes empatados reciban el mismo puntaje (con `ntile()` el empate se reparte al azar y el resultado cambia entre corridas), retención relativa a la cohorte (`first_value() OVER (PARTITION BY …)`) y un nombre por producto con `QUALIFY row_number() …`.
- **Agregaciones condicionales** con `FILTER (WHERE …)` para separar ventas y cancelaciones en una sola pasada.
- **CTEs encadenadas** y **vistas** que reutilizan la limpieza en todas las consultas.
- **Autojoin** para encontrar pares de productos en el mismo pedido (análisis de canasta con soporte, confianza y lift).
- **Comparación interanual por fecha** (`LEFT JOIN … ON mes = mes - INTERVAL 12 MONTH`), que no se rompe si falta un mes, a diferencia de `lag(…, 12)`.

## Cómo se corre

```bash
uv sync
uv run ventas                       # la primera vez descarga los datos (45 MB); después, unos 8 segundos
uv run python scripts/datos_web.py  # la copia de los datos para la app
```

Cada archivo de `sql/` también se puede correr solo en el CLI de DuckDB, después de crear la vista `crudo`:

```sql
CREATE VIEW crudo AS SELECT * FROM 'datos/online_retail_ii.parquet';
.read sql/00_limpieza.sql
.read sql/02_abc_productos.sql
```

## Analizar mis ventas

[La misma herramienta](https://vewachholtz-ops.github.io/analisis-ventas-sql/#mis-ventas) corre estas ocho consultas sobre un CSV o
un Excel propio, dentro del navegador: el archivo no se sube a ninguna parte. Las columnas elegidas se convierten a una
tabla con la misma forma (`factura`, `fecha`, `codigo`, `cantidad`, `precio`, `cliente`, `pais`), las fechas fijas del
dataset pasan a ser el primer y el último mes del archivo, y el mínimo de pedidos para la canasta crece con su tamaño.
Trae un ejemplo chileno, las ventas inventadas de una papelería, que arma
[`scripts/ventas_ejemplo.py`](../scripts/ventas_ejemplo.py).

## Cómo se verifica

- [`tests/test_sql.py`](../tests/test_sql.py) arma un dataset de 15 líneas con un caso de cada regla de limpieza y compara
  cada consulta con un resultado calculado a mano: totales, clases ABC, puntajes RFM con empates, retención y lift.
- [`tests/test_web.py`](../tests/test_web.py) comprueba que los datos de la app son las 1.067.371 líneas del Excel y que
  con ellos las consultas dan, carácter por carácter, los CSV de `resultados/`.
- [`tests/test_navegador.py`](../tests/test_navegador.py) las corre con DuckDB-WASM en Chromium y exige lo mismo.

Comparar el navegador con Python encontró un error real: un cliente que canceló todo lo que compró suma 0, pero en punto
flotante podía dar 0,00000000000003 y contarse como cliente con compras. Ahora `03_rfm_clientes.sql` redondea al centavo y
los dos motores dan lo mismo.

## Datos

**Online Retail II**, de Daqing Chen. UCI Machine Learning Repository, 2019. <https://doi.org/10.24432/C5CG6D>. Licencia
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). El Excel no se sube al repo (`uv run ventas` lo descarga); la
app incluye una copia de las mismas líneas, sin cambios, en `interfaz/public/datos/`.
