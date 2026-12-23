// Las vistas que hay en la consola, con sus columnas. Las crean sql/00_limpieza.sql (crudo, lineas, ventas,
// cancelaciones, nombres), 02_abc_productos.sql (abc) y 03_rfm_clientes.sql (rfm).
export interface Vista {
  nombre: string
  descripcion: string
  columnas: [nombre: string, tipo: string][]
}

const LINEA: [string, string][] = [
  ['factura', 'VARCHAR'],
  ['codigo', 'VARCHAR'],
  ['descripcion', 'VARCHAR'],
  ['cantidad', 'BIGINT'],
  ['fecha', 'TIMESTAMP'],
  ['precio', 'DOUBLE'],
  ['cliente', 'BIGINT'],
  ['pais', 'VARCHAR'],
]

export const VISTAS: Vista[] = [
  {
    nombre: 'lineas',
    descripcion: 'Las líneas de producto válidas. Las cancelaciones tienen monto negativo: sum(monto) da la venta neta.',
    columnas: [...LINEA, ['monto', 'DOUBLE'], ['es_cancelacion', 'BOOLEAN']],
  },
  { nombre: 'ventas', descripcion: 'Las líneas que son ventas.', columnas: [...LINEA, ['monto', 'DOUBLE'], ['es_cancelacion', 'BOOLEAN']] },
  { nombre: 'cancelaciones', descripcion: 'Las líneas de facturas «C».', columnas: [...LINEA, ['monto', 'DOUBLE'], ['es_cancelacion', 'BOOLEAN']] },
  { nombre: 'nombres', descripcion: 'Un nombre por producto: la descripción más frecuente de cada código.', columnas: [['codigo', 'VARCHAR'], ['descripcion', 'VARCHAR']] },
  {
    nombre: 'abc',
    descripcion: 'Cada producto del último año completo con su clase A, B o C.',
    columnas: [
      ['ranking', 'BIGINT'],
      ['codigo', 'VARCHAR'],
      ['descripcion', 'VARCHAR'],
      ['ventas', 'DOUBLE'],
      ['unidades', 'HUGEINT'],
      ['acum', 'DOUBLE'],
      ['clase', 'VARCHAR'],
    ],
  },
  {
    nombre: 'rfm',
    descripcion: 'Cada cliente identificado con sus puntajes de 1 a 5 y su segmento.',
    columnas: [
      ['cliente', 'BIGINT'],
      ['recencia_dias', 'BIGINT'],
      ['frecuencia', 'BIGINT'],
      ['monto', 'DOUBLE'],
      ['r', 'INTEGER'],
      ['f', 'INTEGER'],
      ['m', 'INTEGER'],
      ['segmento', 'VARCHAR'],
    ],
  },
  { nombre: 'crudo', descripcion: 'Las dos hojas del Excel tal cual, sin limpiar.', columnas: [...LINEA, ['hoja', 'VARCHAR']] },
]

/** Para el autocompletado del editor: vista → columnas. */
/** Las tablas del caso de Casa Coigüe (src/mostrador/base.py). */
export const TABLAS_CASO: Vista[] = [
  {
    nombre: 'ventas',
    descripcion: 'Una fila por semana, tienda y producto: lo que se vendió, los días que faltó y el stock al cierre. 576.960 filas.',
    columnas: [['semana', 'DATE'], ['tienda_id', 'VARCHAR'], ['sku', 'VARCHAR'], ['unidades', 'INTEGER'], ['precio', 'INTEGER'], ['dias_sin_stock', 'INTEGER'], ['stock', 'INTEGER']],
  },
  {
    nombre: 'tiendas',
    descripcion: 'Las 37 tiendas, con sus km al centro de Santiago y los días que demora reponerlas.',
    columnas: [['tienda_id', 'VARCHAR'], ['tienda', 'VARCHAR'], ['zona', 'VARCHAR'], ['m2', 'INTEGER'], ['apertura', 'DATE'], ['km', 'INTEGER'], ['dias_entrega', 'DOUBLE']],
  },
  {
    nombre: 'productos',
    descripcion: 'Los 160 productos, con su costo en pesos y los m³ que ocupa una unidad.',
    columnas: [['sku', 'VARCHAR'], ['producto', 'VARCHAR'], ['familia', 'VARCHAR'], ['origen', 'VARCHAR'], ['costo', 'INTEGER'], ['m3', 'DOUBLE']],
  },
  {
    nombre: 'despachos',
    descripcion: 'Los camiones que salieron cada día del centro a cada tienda.',
    columnas: [['fecha', 'DATE'], ['tienda_id', 'VARCHAR'], ['camiones', 'INTEGER'], ['m3', 'DOUBLE'], ['km', 'INTEGER'], ['costo', 'DOUBLE']],
  },
  {
    nombre: 'contenedores',
    descripcion: 'Las importaciones que salieron del puerto y los días que esperaron ahí.',
    columnas: [['fecha', 'DATE'], ['puerto', 'VARCHAR'], ['familia', 'VARCHAR'], ['contenedores', 'DOUBLE'], ['dias_en_puerto', 'INTEGER'], ['costo', 'DOUBLE']],
  },
  {
    nombre: 'resultados',
    descripcion: 'El estado de resultados por semana, en millones de pesos. Los costos son negativos.',
    columnas: [['semana', 'DATE'], ['cuenta', 'VARCHAR'], ['monto', 'DOUBLE']],
  },
]

/** Lo que sugiere el editor al escribir. */
export const ESQUEMA: Record<string, string[]> = {}
for (const v of [...VISTAS, ...TABLAS_CASO]) ESQUEMA[v.nombre] = [...new Set([...(ESQUEMA[v.nombre] ?? []), ...v.columnas.map(([c]) => c)])]
