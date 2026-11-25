import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import type { RedaccionSolicitud } from '@/types/api'

/** Pastilla de IA dentro de un campo de texto. Sin texto suficiente queda deshabilitada y `motivo` explica por qué. */
export function BotonIA({ onClick, cargando, motivo }: { onClick: () => void; cargando: boolean; motivo?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={cargando || !!motivo} aria-busy={cargando} title={motivo}
      className={cn(
        'ia-chip inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium',
        motivo && !cargando ? 'cursor-not-allowed text-muted' : 'text-fg',
      )}>
      <Sparkles className="ia-icono size-3.5 text-brand" aria-hidden />
      {cargando ? 'Redactando…' : 'Mejorar con IA'}
    </button>
  )
}

/** Propuesta de la IA bajo el campo: la persona la usa, pide otra o la descarta. Nada cambia hasta que la usa. */
export function PropuestaIA({ propuesta, onUsar, onOtra, onDescartar, cargando }: {
  propuesta: RedaccionSolicitud; onUsar: () => void; onOtra: () => void; onDescartar: () => void; cargando: boolean
}) {
  return (
    <div role="region" aria-label="Propuesta de la IA" aria-live="polite"
      className="animate-ia-revelar mt-1 rounded-lg border border-brand/30 bg-brand-soft/40 px-3.5 py-3 text-sm">
      <p className="flex items-center gap-1.5 text-xs font-medium text-brand">
        <Sparkles className="size-3.5" aria-hidden /> Propuesta de la IA
        <span className="font-normal text-muted">· revísala antes de usarla</span>
      </p>
      <p className={cn('mt-2 whitespace-pre-wrap text-fg transition-opacity', cargando && 'opacity-50')}>{propuesta.texto}</p>
      {propuesta.faltantes.length > 0 && (
        <div className="mt-3 text-xs">
          <p className="font-medium text-fg">Para que se evalúe mejor, considera agregar:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
            {propuesta.faltantes.map((f) => <li key={f}>{f}</li>)}
          </ul>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="primary" disabled={cargando} onClick={onUsar}>Usar esta versión</Button>
        <Button size="sm" loading={cargando} onClick={onOtra}>Otra versión</Button>
        <Button size="sm" variant="ghost" disabled={cargando} onClick={onDescartar}>Descartar</Button>
      </div>
    </div>
  )
}
