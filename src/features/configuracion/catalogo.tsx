import { useState, type ReactNode } from 'react'
import { Plus, Search } from 'lucide-react'
import { cn } from '@/lib/cn'

/** Piezas comunes de los catálogos de Configuración: una tarjeta con filas, una barra con búsqueda y la acción
 * principal, acciones de fila que aparecen al pasar el cursor y una fila final para agregar en línea. */

export const sinAcentos = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Acciones de una fila: visibles al pasar el cursor o al enfocar la fila (la fila lleva `group`); en pantallas
 * táctiles siempre visibles. */
export const ACCIONES_FILA = 'flex shrink-0 items-center transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100'

/** Búsqueda, conteo y acciones a la derecha. */
export function BarraCatalogo({ busqueda, onBusqueda, placeholder, conteo, children }: {
  busqueda?: string; onBusqueda?: (v: string) => void; placeholder?: string; conteo?: ReactNode; children?: ReactNode
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      {onBusqueda && (
        <label className="relative w-full max-w-xs">
          <span className="sr-only">{placeholder}</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" value={busqueda} onChange={(e) => onBusqueda(e.target.value)} placeholder={placeholder}
            className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-[var(--ring)] focus:outline-none" />
        </label>
      )}
      {conteo && <span className="text-sm text-muted tabular-nums">{conteo}</span>}
      {children && <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

/** Fila final de una lista para agregar un elemento escribiendo su nombre (Enter agrega). `inicio`: control previo
 * al nombre, p. ej. el color de una etiqueta. */
export function FilaNueva({ placeholder, maxLength = 100, pendiente, inicio, onAgregar }: {
  placeholder: string; maxLength?: number; pendiente?: boolean; inicio?: ReactNode
  onAgregar: (nombre: string, limpiar: () => void) => void
}) {
  const [nombre, setNombre] = useState('')
  const enviar = () => { if (nombre.trim() && !pendiente) onAgregar(nombre.trim(), () => setNombre('')) }
  return (
    <form className="flex items-center gap-2 border-t border-border px-5 py-2" onSubmit={(e) => { e.preventDefault(); enviar() }}>
      {inicio ?? <Plus className="size-4 shrink-0 text-muted" aria-hidden />}
      <input aria-label={placeholder} value={nombre} maxLength={maxLength} placeholder={placeholder} onChange={(e) => setNombre(e.target.value)}
        className="h-9 min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted focus:outline-none" />
      {nombre.trim() && (
        <button type="submit" disabled={pendiente} className="rounded-md px-2.5 py-1 text-sm font-medium text-brand hover:bg-brand-soft disabled:opacity-50">
          Agregar
        </button>
      )}
    </form>
  )
}

/** Mensaje dentro de la lista cuando la búsqueda no encuentra nada. */
export function SinCoincidencias({ texto, className }: { texto: string; className?: string }) {
  return <p className={cn('px-5 py-6 text-center text-sm text-muted', className)}>Nada coincide con «{texto}».</p>
}
