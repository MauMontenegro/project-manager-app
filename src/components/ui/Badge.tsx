import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type {
  EstadoEtapa, EstadoProyecto, NivelImpacto, ResponsableOrigen, Semaforo,
} from '@/types/api'

type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral' | 'brand'

/** Cada tono tiene color y forma propios (círculo, rombo, cuadro, aro), así el estado se distingue también sin color. */
const tones: Record<Tone, { text: string; mark: string }> = {
  ok: { text: 'text-ok', mark: 'size-1.5 rounded-full bg-ok' },
  warn: { text: 'text-warn', mark: 'size-[5px] rotate-45 bg-warn' },
  danger: { text: 'text-danger', mark: 'size-1.5 bg-danger' },
  info: { text: 'text-info', mark: 'size-1.5 rounded-full border border-info' },
  brand: { text: 'text-brand', mark: 'size-1.5 rounded-full bg-brand' },
  neutral: { text: 'text-muted', mark: 'size-1.5 rounded-full border border-muted' },
}

/** Estatus en mono compacta: marca geométrica + texto, sin relleno de píldora. `dot` queda por compatibilidad: la
 * marca va siempre. */
export function Badge({ tone = 'neutral', children, className }: {
  tone?: Tone; dot?: boolean; children: ReactNode; className?: string
}) {
  const t = tones[tone]
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-mono text-xs whitespace-nowrap', t.text, className)}>
      <span className={cn('shrink-0', t.mark)} aria-hidden />
      {children}
    </span>
  )
}

export const semaforoTone: Record<Semaforo, Tone> = { Verde: 'ok', Amarillo: 'warn', Rojo: 'danger' }
/** El texto acompaña siempre al color (accesibilidad para daltonismo). */
export const SemaforoBadge = ({ value }: { value: Semaforo }) => <Badge tone={semaforoTone[value]} dot>{value}</Badge>

const estadoTone: Record<EstadoProyecto, Tone> = {
  'Sin atender': 'neutral', 'En curso': 'info', 'En Revisión': 'info', Pausado: 'warn',
  Cancelado: 'danger', Finalizado: 'ok',
}
export const EstadoBadge = ({ value }: { value: EstadoProyecto }) => <Badge tone={estadoTone[value]} dot>{value}</Badge>
export const EtapaBadge = ({ value }: { value: EstadoEtapa }) => <Badge tone={estadoTone[value]}>{value}</Badge>

const impactoTone: Record<NivelImpacto, Tone> = { Alto: 'danger', Medio: 'warn', Bajo: 'ok' }
export const ImpactoBadge = ({ value }: { value: NivelImpacto }) => <Badge tone={impactoTone[value]}>Impacto {value.toLowerCase()}</Badge>

const origenTone: Record<ResponsableOrigen, Tone> = { DTI: 'brand', Cliente: 'warn', Tercero: 'neutral' }
export const OrigenBadge = ({ value }: { value: ResponsableOrigen }) => <Badge tone={origenTone[value]}>{value}</Badge>
