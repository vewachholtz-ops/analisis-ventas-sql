// Un escritor de Excel mínimo: hojas con números, textos y fórmulas, formatos, nombres definidos y paneles fijos. Cada
// fórmula lleva también su valor ya calculado, para que se vea aunque el programa que lo abra no recalcule.
import { strToU8, zipSync } from 'fflate'

export type Formato = 'entero' | 'uno' | 'dos' | 'cuatro' | 'pct' | 'pct2' | 'texto' | 'general'
export type Aspecto = 'normal' | 'dato' | 'titulo' | 'encabezado' | 'seccion' | 'total' | 'nota' | 'clave'

export interface Celda {
  v?: number | string | null
  /** Sin el signo igual. */
  f?: string
  formato?: Formato
  /** `dato` es lo que se puede cambiar: va en azul, como se acostumbra en los modelos financieros. */
  aspecto?: Aspecto
}

const FORMATOS: Record<Formato, number> = { general: 0, entero: 3, uno: 164, dos: 4, cuatro: 165, pct: 166, pct2: 10, texto: 49 }
const ASPECTOS: Record<Aspecto, { fuente: number; relleno: number; borde: number; ajusta?: boolean; centro?: boolean }> = {
  normal: { fuente: 0, relleno: 0, borde: 0 },
  dato: { fuente: 1, relleno: 0, borde: 0 },
  titulo: { fuente: 2, relleno: 0, borde: 0 },
  encabezado: { fuente: 3, relleno: 2, borde: 0, ajusta: true },
  seccion: { fuente: 4, relleno: 3, borde: 0 },
  total: { fuente: 4, relleno: 0, borde: 1 },
  nota: { fuente: 5, relleno: 0, borde: 0 },
  clave: { fuente: 4, relleno: 4, borde: 0 },
}
const estilos = (Object.keys(ASPECTOS) as Aspecto[]).flatMap((a) => (Object.keys(FORMATOS) as Formato[]).map((f) => `${a}/${f}`))

const escapar = (s: string) =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** 0 → A, 26 → AA */
export function letra(c: number): string {
  let s = ''
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}
/** Fila y columna desde cero → «B7» o «$B$7». */
export const ref = (fila: number, columna: number, fija = false) => (fija ? `$${letra(columna)}$${fila + 1}` : `${letra(columna)}${fila + 1}`)

export class Hoja {
  private readonly filas = new Map<number, Map<number, Celda>>()
  anchos: number[] = []
  /** Cuántas filas y columnas quedan fijas al desplazarse. */
  fijas: [number, number] = [0, 0]

  constructor(readonly nombre: string) {}

  poner(fila: number, columna: number, c: Celda | number | string | null): this {
    let f = this.filas.get(fila)
    if (!f) this.filas.set(fila, (f = new Map()))
    f.set(columna, typeof c === 'object' && c !== null ? c : { v: c })
    return this
  }

  /** Varias celdas seguidas con el mismo aspecto. */
  fila(fila: number, desde: number, celdas: (Celda | number | string | null)[], comun: Partial<Celda> = {}): this {
    celdas.forEach((c, i) => this.poner(fila, desde + i, { ...comun, ...(typeof c === 'object' && c !== null ? c : { v: c }) }))
    return this
  }

  celda(fila: number, columna: number): Celda | undefined {
    return this.filas.get(fila)?.get(columna)
  }

  todas(): [number, number, Celda][] {
    return [...this.filas].flatMap(([f, cs]) => [...cs].map(([c, x]): [number, number, Celda] => [f, c, x]))
  }

  xml(): string {
    const filas = [...this.filas]
      .sort((a, b) => a[0] - b[0])
      .map(([f, cs]) => {
        const celdas = [...cs]
          .sort((a, b) => a[0] - b[0])
          .map(([c, x]) => {
            const s = estilos.indexOf(`${x.aspecto ?? 'normal'}/${x.formato ?? 'general'}`)
            const lugar = `r="${ref(f, c)}" s="${s}"`
            const texto = typeof x.v === 'string'
            if (x.f !== undefined) return `<c ${lugar}${texto ? ' t="str"' : ''}><f>${escapar(x.f)}</f>${x.v === null || x.v === undefined ? '' : `<v>${texto ? escapar(x.v as string) : x.v}</v>`}</c>`
            if (x.v === null || x.v === undefined) return `<c ${lugar}/>`
            return texto ? `<c ${lugar} t="inlineStr"><is><t xml:space="preserve">${escapar(x.v as string)}</t></is></c>` : `<c ${lugar}><v>${x.v}</v></c>`
          })
          .join('')
        return `<row r="${f + 1}">${celdas}</row>`
      })
      .join('')
    const [ff, fc] = this.fijas
    const panel =
      ff || fc
        ? `<pane${fc ? ` xSplit="${fc}"` : ''}${ff ? ` ySplit="${ff}"` : ''} topLeftCell="${ref(ff, fc)}" activePane="${ff && fc ? 'bottomRight' : ff ? 'bottomLeft' : 'topRight'}" state="frozen"/>`
        : ''
    const anchos = this.anchos.length ? `<cols>${this.anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('')}</cols>` : ''
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView showGridLines="0" workbookViewId="0">${panel}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${anchos}<sheetData>${filas}</sheetData></worksheet>`
  }
}

const ESTILOS = () => {
  const fuente = (extra: string, color = 'FF10242C', tamano = 11) => `<font>${extra}<sz val="${tamano}"/><color rgb="${color}"/><name val="Calibri"/><family val="2"/></font>`
  const relleno = (c: string) => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`
  const xfs = estilos
    .map((e) => {
      const [a, f] = e.split('/') as [Aspecto, Formato]
      const x = ASPECTOS[a]
      const alinea = x.ajusta ? '<alignment vertical="center" wrapText="1"/>' : ''
      return `<xf numFmtId="${FORMATOS[f]}" fontId="${x.fuente}" fillId="${x.relleno}" borderId="${x.borde}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${alinea ? ' applyAlignment="1"' : ''}>${alinea}</xf>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="#,##0.0000"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts><fonts count="6">${fuente('')}${fuente('', 'FF0B5EC2')}${fuente('<b/>', 'FF10242C', 16)}${fuente('<b/>', 'FFFFFFFF')}${fuente('<b/>')}${fuente('<i/>', 'FF5B6E76')}</fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${relleno('FF10242C')}${relleno('FFE6ECEE')}${relleno('FFFFE9A8')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF10242C"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${estilos.length}">${xfs}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
}

/** `nombres` son los nombres definidos: «s_diesel» → «Supuestos!$C$5». */
export function libro(hojas: Hoja[], nombres: Record<string, string>): Uint8Array {
  const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  const relaciones = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const xml = (cuerpo: string) => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${cuerpo}`)
  const archivos: Record<string, Uint8Array> = {
    '[Content_Types].xml': xml(
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipo}.worksheet+xml"/>`).join('')}</Types>`,
    ),
    '_rels/.rels': xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relaciones}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': xml(
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${relaciones}"><sheets>${hojas.map((h, i) => `<sheet name="${escapar(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${Object.entries(nombres)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([n, r]) => `<definedName name="${n}">${escapar(r)}</definedName>`)
        .join('')}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': xml(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${relaciones}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${relaciones}/styles" Target="styles.xml"/></Relationships>`,
    ),
    'xl/styles.xml': strToU8(ESTILOS()),
  }
  hojas.forEach((h, i) => (archivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(h.xml())))
  return zipSync(archivos, { level: 6 })
}
