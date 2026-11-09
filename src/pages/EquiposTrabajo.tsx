import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Boxes, Check, Filter, Plus } from 'lucide-react'
import { useEquiposTrabajo } from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Avatar, Card, PageHeader, Table, Td, Th } from '@/components/ui/Layout'
import { cn } from '@/lib/cn'
import { EquipoTrabajoFormModal } from '@/features/equipos-trabajo/EquipoTrabajoFormModal'
import { useEquipoTrabajoActivo } from '@/features/equipos-trabajo/EquipoTrabajoActivo'
import { DEPARTAMENTOS, type EquipoTrabajo } from '@/types/api'

const MAX_AVATARES = 5

export default function EquiposTrabajo() {
  const q = useEquiposTrabajo()
  const { gestionaEquipo } = usePermisos()
  const [creando, setCreando] = useState(false)
  const nuevo = gestionaEquipo && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreando(true)}>Nuevo equipo de trabajo</Button>

  return (
    <>
      <PageHeader title="Equipos de trabajo"
        description="Agrupan a personas de cualquier departamento y los proyectos que atienden. Usa uno como filtro para ver toda la app desde ese frente."
        actions={nuevo} />

      <Card>
        {q.isPending ? <div className="space-y-3 p-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
          : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
          : q.data.length === 0 ? (
            <EmptyState icon={<Boxes className="size-6" />} title="Aún no hay equipos de trabajo"
              description="Crea uno por cada frente que atiende la DTI (p. ej. Servicios Corporativos, Combustibles) y asígnale personas y proyectos."
              action={nuevo} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Equipo</Th>
                  <Th className="hidden md:table-cell">Personas</Th>
                  <Th className="text-right">Proyectos abiertos</Th>
                  <Th className="text-right">En riesgo</Th>
                  <Th className="text-right">Pausas</Th>
                  <Th className="w-40"><span className="sr-only">Filtro de la app</span></Th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((e) => <FilaEquipo key={e.id_equipo_trabajo} e={e} />)}
              </tbody>
            </Table>
          )}
      </Card>
      {creando && <EquipoTrabajoFormModal onClose={() => setCreando(false)} />}
    </>
  )
}

function FilaEquipo({ e }: { e: EquipoTrabajo }) {
  const { id, elegir } = useEquipoTrabajoActivo()
  const activo = id === e.id_equipo_trabajo
  // «2 Procesos · 1 Infraestructura», en el orden de la DTI.
  const porDepto = new Map<string, number>()
  for (const m of e.miembros) porDepto.set(m.departamento ?? 'Sin departamento', (porDepto.get(m.departamento ?? 'Sin departamento') ?? 0) + 1)
  const deptos = [...porDepto].sort(([a], [b]) => orden(a) - orden(b))

  return (
    // La fila entera lleva al detalle (el enlace del nombre la cubre); el botón de filtro queda por encima.
    <tr className={cn('group relative hover:bg-surface-2/50', activo && 'bg-brand-soft/40 hover:bg-brand-soft/60')}>
      <Td>
        <div className="flex items-center gap-3">
          <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: e.color }} aria-hidden />
          <div className="min-w-0">
            <Link to={`/equipos-trabajo/${e.id_equipo_trabajo}`}
              className="font-medium text-fg after:absolute after:inset-0 hover:text-brand hover:underline">{e.nombre}</Link>
            <p className="max-w-md truncate text-xs text-muted">{e.descripcion || 'Sin descripción'}</p>
          </div>
        </div>
      </Td>
      <Td className="hidden md:table-cell">
        {e.miembros.length === 0 ? <span className="text-sm text-warn">Sin personas</span> : (
          <div className="flex items-center gap-2.5">
            <div className="flex -space-x-1.5">
              {e.miembros.slice(0, MAX_AVATARES).map((m) => (
                <span key={m.id_usuario} title={m.nombre} className="rounded-full ring-2 ring-surface"><Avatar name={m.nombre} className="size-6 text-[10px]" /></span>
              ))}
            </div>
            <div className="min-w-0 text-xs">
              <p className="font-medium text-fg tabular-nums">{e.miembros.length} {e.miembros.length === 1 ? 'persona' : 'personas'}</p>
              <p className="max-w-56 truncate text-muted" title={deptos.map(([d, n]) => `${n} ${d}`).join(' · ')}>
                {deptos.map(([d, n]) => `${n} ${d}`).join(' · ')}
              </p>
            </div>
          </div>
        )}
      </Td>
      <Td className="text-right font-medium tabular-nums">{e.proyectos_abiertos}</Td>
      <Td className={cn('text-right tabular-nums', e.proyectos_en_riesgo > 0 ? 'font-semibold text-danger' : 'text-muted')}>{e.proyectos_en_riesgo}</Td>
      <Td className={cn('text-right tabular-nums', e.bloqueos_abiertos > 0 ? 'font-semibold text-warn' : 'text-muted')}>{e.bloqueos_abiertos}</Td>
      <Td className="text-right">
        <button type="button" aria-pressed={activo} onClick={() => elegir(activo ? null : e.id_equipo_trabajo)}
          title={activo ? 'Dejar de filtrar la app por este equipo' : 'Ver toda la app solo con este equipo'}
          className={cn(
            'relative z-10 inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap transition',
            'focus-visible:ring-4 focus-visible:ring-[var(--ring)] focus-visible:outline-none',
            activo
              ? 'border-brand/40 bg-brand-soft font-medium text-brand'
              // Sin activar, el botón aparece al pasar por la fila (en pantallas con puntero).
              : 'border-border-strong text-muted hover:bg-surface hover:text-fg [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100',
          )}>
          {activo ? <Check className="size-3.5" aria-hidden /> : <Filter className="size-3.5" aria-hidden />}
          {activo ? 'Filtrando la app' : 'Usar como filtro'}
        </button>
      </Td>
    </tr>
  )
}

const orden = (d: string) => {
  const i = (DEPARTAMENTOS as readonly string[]).indexOf(d)
  return i === -1 ? DEPARTAMENTOS.length : i
}
