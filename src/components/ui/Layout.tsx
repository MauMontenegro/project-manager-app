import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  // Sin borde ni sombra: la hoja se separa de la mesa por contraste de fondo, no por un marco.
  return <section className={cn('rounded-xl bg-surface', className)}>{children}</section>
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3">
      <div>
        <h2 className="text-sm font-semibold tracking-tight text-fg">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function PageHeader({ title, description, actions, back }: {
  title: string; description?: string; actions?: ReactNode; back?: ReactNode
}) {
  return (
    <div className="mb-6">
      {back && <div className="mb-3">{back}</div>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  )
}

export function ProgressBar({ value, tone = 'info', label }: { value: number; tone?: 'info' | 'ok' | 'warn' | 'danger'; label: string }) {
  const pct = Math.max(0, Math.min(100, value))
  const color = { info: 'bg-info', ok: 'bg-ok', warn: 'bg-warn', danger: 'bg-danger' }[tone]
  return (
    <div
      role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500', color)} style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')
  return (
    <span
      aria-hidden
      className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-medium text-fg', className)}
    >
      {initials}
    </span>
  )
}

export function DescriptionList({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="font-mono text-xs text-muted">{i.label}</dt>
          <dd className="mt-1 text-sm text-fg">{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Tabla responsiva con scroll horizontal en móvil. */
export function Table({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    // `relative`: los elementos absolutos (p. ej. `sr-only`) quedan dentro del área con scroll
    // y no ensanchan la página en móvil.
    <div className="relative overflow-x-auto">
      {/* Filas limpias: sin rejilla tipo hoja de cálculo; la fila se ilumina al pasar y la última no lleva línea. */}
      <table className={cn('w-full text-left text-sm [&_tbody_tr]:transition-colors [&_tbody_tr]:duration-150 [&_tbody_tr:hover]:bg-surface-2/50 [&_tbody_tr:last-child>td]:border-b-0', className)} style={style}>{children}</table>
    </div>
  )
}
export const Th = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <th scope="col" className={cn('border-b border-border px-4 pt-3 pb-2 font-mono text-xs font-normal whitespace-nowrap text-muted', className)}>{children}</th>
)
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <td className={cn('border-b border-border/60 px-4 py-3.5 align-middle', className)}>{children}</td>
)
