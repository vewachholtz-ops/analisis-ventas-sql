// Lo que comparten las vistas del caso: el encabezado con la conclusión y el cuadro donde va cada gráfico.
import type { ReactNode } from 'react'
import { cn } from '../lib/utiles'

export function Encabezado({ titulo, children, acciones }: { titulo: ReactNode; children?: ReactNode; acciones?: ReactNode }) {
  return (
    <header className="max-w-[56rem]">
      <h1 className="letrero text-[2.4rem] sm:text-[3.1rem]">{titulo}</h1>
      {children && <div className="mt-3 max-w-[64ch] text-[1.12rem] leading-relaxed text-tinta-suave">{children}</div>}
      {acciones && <div className="mt-5 flex flex-wrap items-center gap-3">{acciones}</div>}
    </header>
  )
}

export function Bloque({ titulo, texto, children, className, id }: { titulo: ReactNode; texto?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn('mt-14 min-w-0 scroll-mt-20', className)}>
      <h2 className="letrero max-w-[34ch] text-[1.75rem] leading-[1.1] sm:text-[1.95rem]">{titulo}</h2>
      {texto && <div className="mt-2 max-w-[66ch] leading-relaxed text-tinta-suave">{texto}</div>}
      <div className="mt-5">{children}</div>
    </section>
  )
}

export function Cuadro({ children, nota, className }: { children: ReactNode; nota?: ReactNode; className?: string }) {
  return (
    <figure className={cn('min-w-0 rounded-lg border bg-superficie', className)}>
      <div className="p-4 sm:p-5">{children}</div>
      {nota && <figcaption className="border-t px-4 py-2.5 text-[13.5px] text-tinta-tenue sm:px-5">{nota}</figcaption>}
    </figure>
  )
}

/** Un color del tema y lo que significa. */
export type Clave = ['vial' | 'dato' | 'contexto', string]

export function Leyenda({ claves }: { claves: Clave[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
      {claves.map(([tono, texto]) => (
        <li key={texto} className="flex items-center gap-2">
          <span aria-hidden className="size-3 rounded-[2px]" style={{ background: `var(--${tono})` }} />
          {texto}
        </li>
      ))}
    </ul>
  )
}

/** Una tabla ancha: en el teléfono se corre de lado, y la sombra del borde avisa que sigue. */
export function TablaAncha({ etiqueta, children, className }: { etiqueta: string; children: ReactNode; className?: string }) {
  return (
    <div role="region" aria-label={etiqueta} tabIndex={0} className={cn('deslizable relative overflow-x-auto rounded-lg border', className)}>
      {children}
    </div>
  )
}

/** El cierre de cada vista: qué sigue. */
export function Siguiente({ titulo, texto, href, boton }: { titulo: string; texto: string; href: string; boton: string }) {
  return (
    <section className="mt-16 rounded-lg bg-tinta px-6 py-7 text-fondo sm:px-9 dark:bg-hundida dark:text-tinta print:hidden">
      <h2 className="letrero max-w-[30ch] text-[1.9rem] sm:text-[2.2rem]">{titulo}</h2>
      <p className="mt-2.5 max-w-[62ch] text-[1.05rem] leading-relaxed opacity-85">{texto}</p>
      <a href={href} className="mt-4 inline-flex h-10 items-center rounded-md bg-vial px-4 font-semibold text-sobre-vial hover:brightness-95">
        {boton}
      </a>
    </section>
  )
}
