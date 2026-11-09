import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'
import { MenuOpciones, Popover, type Opcion } from '@/components/ui/Popover'
import { cn } from '@/lib/cn'

/** Píldora de un filtro de barra: discreta (borde punteado) sin valor; con valor, en el color de marca. */
export const clasesFiltro = (activo: boolean) => cn(
  'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap transition-colors',
  'focus-visible:ring-4 focus-visible:ring-[var(--ring)] focus-visible:outline-none',
  activo ? 'border-brand/40 bg-brand-soft text-fg' : 'border-dashed border-border-strong text-muted hover:border-solid hover:bg-surface-2 hover:text-fg',
)

/** Filtro de un solo valor: «Semáforo» sin elegir; «Semáforo: Rojo ×» elegido. La × lo quita. */
export function FiltroMenu({ etiqueta, icono, value, opciones, onChange, buscar }: {
  etiqueta: string
  icono?: ReactNode
  value: string
  opciones: Opcion<string>[]
  onChange: (v: string) => void
  /** Con búsqueda dentro del menú (listas largas). */
  buscar?: boolean
}) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const elegida = opciones.find((o) => o.valor === value)
  return (
    <span className={cn(clasesFiltro(!!value), 'p-0')}>
      <button type="button" aria-haspopup="listbox" aria-expanded={!!ancla}
        aria-label={elegida ? `${etiqueta}: ${elegida.label}. Cambiar` : `Filtrar por ${etiqueta.toLowerCase()}`}
        onClick={(e) => setAncla(ancla ? null : e.currentTarget)}
        className={cn('inline-flex h-full min-w-0 items-center gap-1.5 rounded-full focus:outline-none', value ? 'pr-1 pl-3' : 'px-3')}>
        {icono}
        <span className={value ? 'text-muted' : undefined}>{etiqueta}{value && ':'}</span>
        {elegida && <span className="max-w-40 truncate font-medium">{elegida.label}</span>}
        {!value && <ChevronDown className="size-3.5" aria-hidden />}
      </button>
      {value && (
        <button type="button" aria-label={`Quitar el filtro de ${etiqueta.toLowerCase()}`} onClick={() => onChange('')}
          className="mr-1 rounded-full p-0.5 text-muted hover:bg-brand/15 hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          <X className="size-3.5" aria-hidden />
        </button>
      )}
      {ancla && (
        <MenuOpciones anchor={ancla} opciones={opciones} actual={value} label={etiqueta} buscar={buscar} width={260}
          onElegir={onChange} onClose={() => setAncla(null)} />
      )}
    </span>
  )
}

/** Filtro de varios valores (cumple con cualquiera): «Departamentos: Procesos, Infraestructura ×». */
export function FiltroMultiple({ etiqueta, icono, value, opciones, onChange }: {
  etiqueta: string
  icono?: ReactNode
  value: string[]
  opciones: Opcion<string>[]
  onChange: (v: string[]) => void
}) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const elegidas = opciones.filter((o) => value.includes(o.valor))
  const activo = elegidas.length > 0
  const alternar = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
  return (
    <span className={cn(clasesFiltro(activo), 'p-0')}>
      <button type="button" aria-haspopup="dialog" aria-expanded={!!ancla}
        aria-label={activo ? `${etiqueta}: ${elegidas.map((o) => o.label).join(', ')}. Cambiar` : `Filtrar por ${etiqueta.toLowerCase()}`}
        onClick={(e) => setAncla(ancla ? null : e.currentTarget)}
        className={cn('inline-flex h-full min-w-0 items-center gap-1.5 rounded-full focus:outline-none', activo ? 'pr-1 pl-3' : 'px-3')}>
        {icono}
        <span className={activo ? 'text-muted' : undefined}>{etiqueta}{activo && ':'}</span>
        {activo && <span className="max-w-56 truncate font-medium">{elegidas.map((o) => o.label).join(', ')}</span>}
        {!activo && <ChevronDown className="size-3.5" aria-hidden />}
      </button>
      {activo && (
        <button type="button" aria-label={`Quitar el filtro de ${etiqueta.toLowerCase()}`} onClick={() => onChange([])}
          className="mr-1 rounded-full p-0.5 text-muted hover:bg-brand/15 hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
          <X className="size-3.5" aria-hidden />
        </button>
      )}
      {ancla && (
        <Popover anchor={ancla} onClose={() => setAncla(null)} label={etiqueta} width={260}>
          <div role="group" aria-label={etiqueta} className="p-1">
            {opciones.map((o) => (
              <label key={o.valor} className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-surface-2">
                <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={value.includes(o.valor)} onChange={() => alternar(o.valor)} />
                <span className="min-w-0 flex-1">
                  {o.contenido ?? <span className="block truncate">{o.label}</span>}
                  {o.ayuda && <span className="block truncate text-xs text-muted">{o.ayuda}</span>}
                </span>
              </label>
            ))}
          </div>
          <p className="border-t border-border px-3 py-2 text-xs text-muted">Muestra los que tengan cualquiera de los elegidos.</p>
        </Popover>
      )}
    </span>
  )
}

/** Búsqueda por texto que espera a que se deje de escribir (`espera` ms) antes de aplicar el filtro. */
export function BuscarTexto({ value, onChange, placeholder, label, espera = 300, className }: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  label: string
  espera?: number
  className?: string
}) {
  const [texto, setTexto] = useState(value)
  const aplicado = useRef(value)
  const cambiar = useRef(onChange)
  useEffect(() => { cambiar.current = onChange })
  // Si el valor cambia desde fuera (p. ej. «Limpiar filtros»), se refleja en la caja.
  useEffect(() => {
    if (value !== aplicado.current) { aplicado.current = value; setTexto(value) }
  }, [value])
  useEffect(() => {
    if (texto === aplicado.current) return
    const t = setTimeout(() => { aplicado.current = texto; cambiar.current(texto) }, espera)
    return () => clearTimeout(t)
  }, [texto, espera])

  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={placeholder} aria-label={label}
        onKeyDown={(e) => { if (e.key === 'Escape' && texto) { e.preventDefault(); setTexto('') } }}
        className="h-9 w-full rounded-lg border border-border-strong bg-surface pr-8 pl-9 text-sm text-fg placeholder:text-muted/70
          focus:border-brand focus:ring-4 focus:ring-[var(--ring)] focus:outline-none [&::-webkit-search-cancel-button]:hidden" />
      {texto && (
        <button type="button" aria-label="Borrar la búsqueda" onClick={() => setTexto('')}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-fg">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  )
}
