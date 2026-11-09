import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FolderPlus, Inbox, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCapacidadPortafolio, useDemanda, useEliminarSolicitud } from '@/api/control'
import { useEmpresaMap, useUsuarioMap } from '@/api/lookups'
import { usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { SelectField } from '@/components/ui/Field'
import { Card, CardHeader, PageHeader, Table, Td, Th } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { etiquetaMes, serie } from '@/features/control/comun'
import { ProyectoFormModal } from '@/features/proyectos/ProyectoFormModal'
import { CRITERIOS, SolicitudModal, tonoEstado } from '@/features/solicitudes/SolicitudModal'
import { Columnas, Leyenda } from '@/features/reportes/graficas'
import { cn } from '@/lib/cn'
import { formatDate, formatHours, formatNumber, num } from '@/lib/format'
import type { Solicitud } from '@/types/api'

/** Portafolio: demanda priorizada por puntaje y demanda vs. capacidad de cada departamento. */
export default function Portafolio() {
  const { gestionaEquipo } = usePermisos()
  const q = useDemanda()
  const { map: empresas } = useEmpresaMap()
  const { map: usuarios } = useUsuarioMap()
  const eliminar = useEliminarSolicitud()
  const navigate = useNavigate()
  const toast = useToast()
  const [editando, setEditando] = useState<Solicitud | 'nueva' | null>(null)
  const [convirtiendo, setConvirtiendo] = useState<Solicitud | null>(null)
  const [borrando, setBorrando] = useState<Solicitud | null>(null)
  const [verCerradas, setVerCerradas] = useState(false)
  const lista = (q.data ?? []).filter((s) => verCerradas || !['En Ejecución', 'Rechazado'].includes(s.estado_demanda))

  return (
    <>
      <PageHeader title="Portafolio" description="Solicitudes de proyecto priorizadas por puntaje y la capacidad de cada departamento para atenderlas."
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditando('nueva')}>Nueva solicitud</Button>} />
      <div className="space-y-6">
        {gestionaEquipo && <CapacidadCard />}
        <Card>
          <CardHeader title="Demanda" subtitle={`Puntaje = ${CRITERIOS.map((c) => `${c.peso} % ${c.etiqueta.toLowerCase()}`).join(' + ')} (cada criterio de 1 a 5).`}
            action={<label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={verCerradas} onChange={(e) => setVerCerradas(e.target.checked)} />Ver en ejecución y rechazadas</label>} />
          {q.isPending ? <div className="p-5"><Skeleton className="h-32" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
            : lista.length === 0 ? <EmptyState icon={<Inbox className="size-6" />} title="Sin solicitudes" description="Registra las necesidades de las áreas para priorizarlas contra la capacidad." /> : (
              <Table>
                <thead><tr><Th className="w-10">#</Th><Th>Solicitud</Th><Th>Departamento</Th><Th className="text-right">Horas</Th><Th>Fecha deseada</Th><Th className="w-40">Puntaje</Th><Th>Estado</Th><Th /></tr></thead>
                <tbody>
                  {lista.map((s, i) => (
                    <tr key={s.id_solicitud}>
                      <Td className="text-muted tabular-nums">{s.puntaje !== null ? i + 1 : '—'}</Td>
                      <Td className="max-w-80">
                        <span className="block font-medium">{s.titulo}</span>
                        <span className="block truncate text-xs text-muted">{empresas.get(s.id_empresa)?.nombre_empresa} · {usuarios.get(s.id_usuario_solicitante)?.nombre} · {formatDate(s.fecha_solicitud)}</span>
                      </Td>
                      <Td>{s.departamento ?? <span className="text-muted">Por asignar</span>}</Td>
                      <Td className="text-right tabular-nums">{s.horas_estimadas !== null ? formatHours(s.horas_estimadas) : '—'}</Td>
                      <Td className="whitespace-nowrap">{formatDate(s.fecha_deseada)}</Td>
                      <Td>
                        {s.puntaje !== null ? (
                          <span className="flex items-center gap-2">
                            <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden><span className="block h-full rounded-full bg-brand" style={{ width: `${num(s.puntaje)}%` }} /></span>
                            <span className="w-9 text-right text-xs font-semibold tabular-nums">{formatNumber(s.puntaje, 0)}</span>
                          </span>
                        ) : <span className="text-xs text-muted">Sin evaluar</span>}
                      </Td>
                      <Td><Badge tone={tonoEstado[s.estado_demanda]} dot>{s.estado_demanda}</Badge></Td>
                      <Td className="text-right whitespace-nowrap">
                        {s.id_proyecto ? <Link to={`/proyectos/${s.id_proyecto}`} className="text-sm text-brand hover:underline">Ver proyecto</Link> : <>
                          {gestionaEquipo && ['Priorizado', 'Planeado', 'Esperando Capacidad'].includes(s.estado_demanda) && (
                            <IconButton label="Crear proyecto" onClick={() => setConvirtiendo(s)}><FolderPlus className="size-4" /></IconButton>
                          )}
                          <IconButton label="Editar" onClick={() => setEditando(s)}><Pencil className="size-4" /></IconButton>
                          <IconButton label="Eliminar" onClick={() => setBorrando(s)}><Trash2 className="size-4" /></IconButton>
                        </>}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
        </Card>
      </div>
      {editando && <SolicitudModal analisis solicitud={editando === 'nueva' ? undefined : editando} onClose={() => setEditando(null)} />}
      {convirtiendo && <ProyectoFormModal solicitud={convirtiendo} onClose={() => setConvirtiendo(null)} onSaved={(p) => navigate(`/proyectos/${p.id_proyecto}`)} />}
      <ConfirmDialog open={!!borrando} title="Eliminar solicitud" danger confirmLabel="Eliminar" loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrando(null)}
        onConfirm={() => borrando && eliminar.mutate(borrando.id_solicitud, { onSuccess: () => { toast.success('Solicitud eliminada'); setBorrando(null) } })}>
        <p>Se eliminará «{borrando?.titulo}». Si no procede, mejor márcala como Rechazada.</p>
      </ConfirmDialog>
    </>
  )
}

function CapacidadCard() {
  const [meses, setMeses] = useState(6)
  const q = useCapacidadPortafolio(meses)
  return (
    <Card>
      <CardHeader title="Demanda vs. capacidad"
        subtitle="Por departamento y mes: horas planificables de su gente (sin ausencias), lo comprometido en tareas abiertas y la demanda en cartera (priorizada, esperando capacidad o planeada)."
        action={<SelectField label="Horizonte" value={String(meses)} onChange={(e) => setMeses(Number(e.target.value))}>
          {[3, 6, 12].map((m) => <option key={m} value={m}>{m} meses</option>)}
        </SelectField>} />
      {q.isPending ? <div className="p-5"><Skeleton className="h-48" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <div className="grid gap-6 p-5 lg:grid-cols-3">
          {q.data.map((d) => {
            const etiquetas = d.meses.map((m) => etiquetaMes(m.mes))
            const m = serie(etiquetas, [
              { etiqueta: 'Comprometido', color: 'var(--series-1)', valores: d.meses.map((x) => num(x.comprometido)) },
              { etiqueta: 'Demanda', color: 'var(--series-2)', valores: d.meses.map((x) => num(x.demanda)) },
              { etiqueta: 'Libre', color: 'var(--series-otros)', valores: d.meses.map((x) => Math.max(0, num(x.capacidad) - num(x.comprometido) - num(x.demanda))) },
            ], 'h', 'Horas', true)
            const exceso = d.meses.filter((x) => num(x.comprometido) + num(x.demanda) > num(x.capacidad))
            return (
              <div key={d.departamento}>
                <h3 className="text-sm font-semibold">{d.departamento}</h3>
                <p className={cn('mb-2 text-xs', exceso.length ? 'text-danger' : 'text-muted')}>
                  {d.personas} personas · {exceso.length ? `sin capacidad en ${exceso.map((x) => etiquetaMes(x.mes)).join(', ')}` : 'con capacidad en el horizonte'}
                </p>
                <Leyenda series={m.series} />
                <Columnas m={m} />
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
