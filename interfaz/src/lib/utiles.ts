import { useSyncExternalStore } from 'react'
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...clases: ClassValue[]) {
  return twMerge(clsx(clases))
}

/** Si se cumple una media query, y se entera cuando cambia. */
export function useMedia(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const m = matchMedia(consulta)
      m.addEventListener('change', avisar)
      return () => m.removeEventListener('change', avisar)
    },
    () => matchMedia(consulta).matches,
  )
}
