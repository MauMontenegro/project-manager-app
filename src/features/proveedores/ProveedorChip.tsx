import { Building2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/cn'
import type { EstadoPago } from '@/types/api'

/** Marca una tarea (o un dato) como trabajo de un proveedor externo. */
export function ProveedorChip({ nombre, className }: { nombre: string; className?: string }) {
  return (
    <span title={`La realiza el proveedor ${nombre}`}
      className={cn('inline-flex max-w-full min-w-0 items-center gap-1 rounded bg-info-soft px-1.5 py-px text-xs font-medium text-info', className)}>
      <Building2 className="size-3 shrink-0" aria-hidden /><span className="truncate">{nombre}</span>
    </span>
  )
}

const tonoPago = { Programado: 'neutral', Liberado: 'warn', Pagado: 'ok' } as const
const ayudaPago: Record<EstadoPago, string> = {
  Programado: 'Se libera al aprobarse su entregable',
  Liberado: 'Ya se puede pagar',
  Pagado: 'Pago registrado',
}

export function EstadoPagoBadge({ estado }: { estado: EstadoPago }) {
  return <span title={ayudaPago[estado]}><Badge tone={tonoPago[estado]} dot>{estado}</Badge></span>
}
