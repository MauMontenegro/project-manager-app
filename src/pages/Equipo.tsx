import { AvisoEquipoTrabajo, useEquipoTrabajoActivo } from '@/features/equipos-trabajo/EquipoTrabajoActivo'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, BookMarked, Gauge, Plus, UserCheck, Users } from 'lucide-react'
import { useCapacidad } from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { Card, PageHeader } from '@/components/ui/Layout'
import { Tabs } from '@/components/ui/Tabs'
import { DisponibilidadTab } from '@/features/equipo/DisponibilidadTab'
import { PersonasTab } from '@/features/equipo/PersonasTab'
import { UsuarioFormModal } from '@/features/usuarios/UsuarioFormModal'
import { cn } from '@/lib/cn'
import { bandaSemana } from '@/lib/capacidad'
import { num } from '@/lib/format'
import type { Usuario } from '@/types/api'

type Vista = 'personas' | 'disponibilidad'
const VISTAS: Vista[] = ['personas', 'disponibilidad']

export default function Equipo() {
  const permisos = usePermisos()
  const [params, setParams] = useSearchParams()
  const vista = (VISTAS.find((v) => v === params.get('vista')) ?? 'personas') as Vista
  const setVista = (v: Vista) => setParams(v === 'personas' ? {} : { vista: v }, { replace: true })
  const [editing, setEditing] = useState<Usuario | 'new' | null>(null)
  const navigate = useNavigate()

  // Una sola consulta de la semana actual alimenta KPIs y tabla.
  const semana = useCapacidad({ semanas: 1 })
  const capacidad = useMemo(() => new Map((semana.data ?? []).map((c) => [c.id_usuario, c])), [semana.data])
  // Departamento y skill se comparten entre pestañas: al ir de un KPI a Disponibilidad sigue la misma selección.
  const [departamento, setDepartamento] = useState('')
  const [skill, setSkill] = useState('')
  // Quiénes muestra la pestaña con sus filtros (null: aún cargando).
  const [visibles, setVisibles] = useState<number[] | null>(null)
  const onVisibles = useCallback((ids: number[] | null) => setVisibles(ids), [])
  // Con un equipo de trabajo activo, los KPIs y las listas son de sus personas.
  const { id: equipoActivo, miembros } = useEquipoTrabajoActivo()
  const kpis = useMemo(() => {
    const delEquipo = (semana.data ?? []).filter((c) => equipoActivo == null || miembros.has(c.id_usuario))
    const elegidos = new Set(visibles)
    const semanas = delEquipo.filter((c) => elegidos.has(c.id_usuario)).map((c) => c.semanas[0])
    const disponibles = semanas.reduce((a, s) => a + num(s.horas_disponibles), 0)
    const asignadas = semanas.reduce((a, s) => a + num(s.horas_asignadas), 0)
    return {
      total: semanas.length,
      totalEquipo: delEquipo.length,
      utilizacion: disponibles > 0 ? Math.round((asignadas / disponibles) * 100) : null,
      sobreasignados: semanas.filter((s) => bandaSemana(s) === 'sobrecarga').length,
      libres: semanas.filter((s) => bandaSemana(s) === 'disponible').length,
      horasLibres: Math.max(0, Math.round(disponibles - asignadas)),
    }
  }, [semana.data, equipoActivo, miembros, visibles])
  const cargando = semana.isPending || visibles === null
  const filtrado = kpis.total !== kpis.totalEquipo

  return (
    <>
      <PageHeader title="Equipo" description="Personas, recursos externos y activos de la DTI, y cuánta capacidad tienen."
        actions={<>
          {permisos.gestionaEquipo && (
            <Button icon={<BookMarked className="size-4" />} onClick={() => navigate('/configuracion?seccion=puestos')}>Puestos y skills</Button>
          )}
          {permisos.gestionaEquipo && (
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Nuevo recurso</Button>
          )}
        </>} />

      <AvisoEquipoTrabajo que="las personas" />
      {/* Una sola franja de indicadores: se lee de un vistazo sin competir con la lista. */}
      <Card className="mb-6 grid grid-cols-2 divide-border overflow-hidden lg:grid-cols-4 lg:divide-x max-lg:[&>*:nth-child(odd)]:border-r max-lg:[&>*:nth-child(-n+2)]:border-b">
        <Kpi icon={<Users className="size-4" />} label="Recursos activos" value={kpis.total} loading={cargando}
          sub={filtrado ? `de ${kpis.totalEquipo} en total` : undefined} />
        <Kpi icon={<Gauge className="size-4" />} label="Utilización esta semana" loading={cargando}
          value={kpis.utilizacion === null ? '—' : `${kpis.utilizacion} %`} sub="Asignado vs. capacidad planificable" />
        <Kpi icon={<AlertTriangle className="size-4" />} label="Sobreasignados" value={kpis.sobreasignados} loading={cargando}
          tone={kpis.sobreasignados > 0 ? 'danger' : undefined} sub={kpis.sobreasignados > 0 ? 'Más del 100 % de su capacidad' : 'Nadie por encima del 100 %'}
          onClick={kpis.sobreasignados > 0 ? () => setVista('disponibilidad') : undefined} />
        <Kpi icon={<UserCheck className="size-4" />} label="Con disponibilidad" value={kpis.libres} loading={cargando}
          tone="ok" sub={`≈ ${kpis.horasLibres} h libres ${filtrado ? 'en la selección' : 'en el equipo'}`} onClick={() => setVista('disponibilidad')} />
      </Card>

      <div className="mb-4">
        <Tabs label="Vistas del equipo" value={vista} onChange={setVista}
          tabs={[{ id: 'personas', label: 'Personas' }, { id: 'disponibilidad', label: 'Disponibilidad' }]} />
      </div>
      <div role="tabpanel" id={`panel-${vista}`} aria-labelledby={`tab-${vista}`}>
        {vista === 'personas' && <PersonasTab capacidad={capacidad} onEdit={setEditing} onVisibles={onVisibles}
          departamento={departamento} setDepartamento={setDepartamento} skill={skill} setSkill={setSkill} />}
        {vista === 'disponibilidad' && <DisponibilidadTab onVisibles={onVisibles}
          departamento={departamento} setDepartamento={setDepartamento} skill={skill} setSkill={setSkill} />}
      </div>

      {editing && <UsuarioFormModal usuario={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function Kpi({ icon, label, value, sub, tone, loading, onClick }: {
  icon: ReactNode; label: string; value: ReactNode; sub?: string; tone?: 'danger' | 'ok'; loading?: boolean; onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick}
      className={cn('flex h-full w-full flex-col gap-0.5 border-border px-4 py-3 text-left',
        onClick && 'transition-colors hover:bg-surface-2/60 focus-visible:ring-4 focus-visible:ring-[var(--ring)] focus-visible:outline-none focus-visible:ring-inset')}>
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted">{icon}{label}</span>
      {loading ? <span className="my-1 h-6 w-14 animate-pulse rounded bg-surface-2" /> : (
        <span className={cn('text-xl font-semibold tracking-tight tabular-nums text-fg', tone === 'danger' && 'text-danger')}>{value}</span>
      )}
      {sub && <span className="truncate text-xs text-muted">{sub}</span>}
    </Tag>
  )
}
