import { ChevronRight } from 'lucide-react'

/** Las fases de una plantilla, en orden y numeradas, en una línea compacta bajo su selector. */
export function FlujoFases({ etapas }: { etapas: { nombre: string }[] }) {
  if (!etapas.length) return <p className="text-xs text-muted">Sin fases.</p>
  return (
    <ol aria-label={`${etapas.length} fases`} className="flex flex-wrap items-center gap-x-1 gap-y-1.5 text-xs">
      {etapas.map((e, i) => (
        <li key={`${i}-${e.nombre}`} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="size-3 text-muted/60" aria-hidden />}
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-2/60 py-0.5 pr-2 pl-1 text-fg">
            <span className="grid size-4 place-items-center rounded bg-surface text-[10px] font-semibold text-muted tabular-nums">{i + 1}</span>
            {e.nombre}
          </span>
        </li>
      ))}
    </ol>
  )
}
