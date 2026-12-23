# Datos y código de terceros

## El mapa

Lo que va en `interfaz/public/mapa/` sale de fuentes de dominio público, recortadas, mezcladas y recoloreadas por
`scripts/relieve.py` y `scripts/red.py`:

| Fuente | Qué aporta |
|---|---|
| [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), NASA Earth Observatory (Reto Stöckli), noviembre de 2004 | El color de la tierra |
| [Black Marble 2016](https://svs.gsfc.nasa.gov/30876), NASA Goddard: Miguel Román (datos VIIRS) y Joshua Stevens (imagen) | Las luces de las ciudades en el tema oscuro |
| [ETOPO 2022, 15 segundos de arco](https://doi.org/10.25921/fd45-gt74), NOAA National Centers for Environmental Information | Las alturas de Chile |
| [Topografía de Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/), NASA Earth Observatory (Jesse Allen), con datos de GEBCO | Las alturas de los alrededores |
| [Natural Earth 1:10m](https://www.naturalearthdata.com/) | Costas, lagos, profundidades y caminos |

NASA, NOAA y Natural Earth no respaldan este trabajo.

## Los supuestos del caso

Cada supuesto de `caso/supuestos.json` lleva su fuente, y la app la muestra al lado. Los que no tienen fuente pública
son del autor y así están marcados. Casa Coigüe, sus tiendas, sus productos y sus ventas son inventados.

## Los datos británicos

**Online Retail II** — Daqing Chen (2012), UCI Machine Learning Repository, <https://doi.org/10.24432/C5CG6D>.
Licencia [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).

La app web incluye una copia de estos datos en `interfaz/public/datos/online_retail_ii.arrow.gz`: las mismas
1.067.371 líneas de las dos hojas del Excel original, con las columnas renombradas al español (`factura`, `codigo`,
`descripcion`, `cantidad`, `fecha`, `precio`, `cliente`, `pais`, `hoja`), ordenadas por fecha y guardadas en formato
Arrow comprimido con gzip. No se agregó, quitó ni corrigió ninguna línea; la limpieza la hacen las consultas de `sql/`.

`interfaz/public/datos/ventas-ejemplo.csv` (las ventas de una papelería para probar «Analizar mis ventas») son datos
inventados por `scripts/ventas_ejemplo.py`; van con la licencia MIT del repositorio.

## Código incluido en la app web

| Paquete | Licencia | Para qué |
|---|---|---|
| [three.js](https://threejs.org/) | MIT | El mapa en 3D |
| [React](https://react.dev/) | MIT | La interfaz |
| [Observable Plot](https://github.com/observablehq/plot) | ISC | Los gráficos |
| [DuckDB-WASM](https://github.com/duckdb/duckdb-wasm) | MIT | La base de datos que corre las consultas en el navegador |
| [CodeMirror](https://codemirror.net/) | MIT | El editor de SQL |
| [fflate](https://github.com/101arrowz/fflate) | MIT | Escribir el Excel del modelo y abrir los que sube cada persona |
| [d3-dsv](https://github.com/d3/d3-dsv) | ISC | Leer y escribir CSV |
| [Lucide](https://lucide.dev/) | ISC | Los íconos |
| [Barlow](https://github.com/jpt/barlow) | SIL Open Font License 1.1 | La tipografía, inspirada en los letreros de las carreteras de California |
| [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) | SIL Open Font License 1.1 | La tipografía del código |

El texto completo de cada licencia se publica junto a la app, en `licencias.txt`.
