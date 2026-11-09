import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Inbox, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useDemanda, useEliminarSolicitud, useGuardarSolicitud } from '@/api/control'
import { useAreas } from '@/api/hooks'
import { useEmpresaMap, useUsuarioMap } from '@/api/lookups'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { TextArea } from '@/components/ui/Field'
import { Card, PageHeader, Table, Td, Th } from '@/components/ui/Layout'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { ProyectoFormModal } from '@/features/proyectos/ProyectoFormModal'
import { SolicitudModal, tonoEstado } from '@/features/solicitudes/SolicitudModal'
import { formatDate } from '@/lib/format'
import type { EstadoDemanda, Solicitud } from '@/types/api'

type Bandeja = 'evaluacion' | 'aprobadas' | 'rechazadas'
const bandejaDe = (e: EstadoDemanda): Bandeja => e === 'En Ejecución' ? 'aprobadas' : e === 'Rechazado' ? 'rechazadas' : 'evaluacion'

/** Solicitudes de proyecto: toda persona registra las suyas; Gerentes y Administrador las evalúan. Al aprobar una se
 * asignan su líder y sus áreas, y nace el proyecto. */
export default function Solicitudes() {
  const { gestionaEquipo } = usePermisos()
  const { sesion } = useAuth()
  const q = useDemanda()
  const { map: empresas } = useEmpresaMap()
  const { map: usuarios } = useUsuarioMap()
  const areas = useAreas()
  const eliminar = useEliminarSolicitud()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [bandeja, setBandeja] = useState<Bandeja>('evaluacion')
  const [nueva, setNueva] = useState(false)
  const [editando, setEditando] = useState<Solicitud | null>(null)
  const [aprobando, setAprobando] = useState<Solicitud | null>(null)
  const [rechazando, setRechazando] = useState<Solicitud | null>(null)
  const [borrando, setBorrando] = useState<Solicitud | null>(null)

  // Enlaces desde «Solicitar proyecto» (?nueva=1) y desde la campana (?id=).
  const idEnlace = Number(params.get('id')) || null
  const pideNueva = params.has('nueva')
  useEffect(() => {
    if (pideNueva) {
      setNueva(true)
      setParams({}, { replace: true })
    } else if (idEnlace && q.data) {
      const s = q.data.find((x) => x.id_solicitud === idEnlace)
      if (s) { setBandeja(bandejaDe(s.estado_demanda)); setEditando(s) }
      setParams({}, { replace: true })
    }
  }, [pideNueva, idEnlace, q.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const todas = [...(q.data ?? [])].sort((a, b) => b.fecha_solicitud.localeCompare(a.fecha_solicitud))
  const cuenta = (b: Bandeja) => todas.filter((s) => bandejaDe(s.estado_demanda) === b).length
  const lista = todas.filter((s) => bandejaDe(s.estado_demanda) === bandeja)
  const editable = (s: Solicitud) => gestionaEquipo || (s.estado_demanda === 'Solicitado' && s.id_usuario_solicitante === sesion?.id_usuario)

  return (
    <>
      <PageHeader title="Solicitudes de proyecto"
        description={gestionaEquipo
          ? 'Evalúa lo que registra la DTI. Al aprobar una solicitud asignas su líder y sus áreas, y se crea el proyecto.'
          : 'Registra un proyecto para que lo evalúen los Gerentes y la Dirección, y sigue aquí el estado de los tuyos.'}
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setNueva(true)}>Nueva solicitud</Button>} />
      <Card>
        <Tabs label="Estado de las solicitudes" value={bandeja} onChange={setBandeja} tabs={[
          { id: 'evaluacion', label: 'En evaluación', count: cuenta('evaluacion'), tone: gestionaEquipo && cuenta('evaluacion') > 0 ? 'warn' : undefined },
          { id: 'aprobadas', label: 'Aprobadas', count: cuenta('aprobadas') },
          { id: 'rechazadas', label: 'Rechazadas', count: cuenta('rechazadas') },
        ]} />
        <div role="tabpanel" id={`panel-${bandeja}`} aria-labelledby={`tab-${bandeja}`}>
          {q.isPending ? <div className="p-5"><Skeleton className="h-32" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
            : lista.length === 0 ? <EmptyState icon={<Inbox className="size-6" />} title="Sin solicitudes" description={bandeja === 'evaluacion' ? 'No hay solicitudes por evaluar.' : 'Aún no hay solicitudes en esta bandeja.'} /> : (
              <Table>
                <thead><tr><Th>Solicitud</Th><Th>Solicitó</Th><Th>Fecha de registro</Th><Th>{bandeja === 'rechazadas' ? 'Motivo' : 'Estado'}</Th><Th /></tr></thead>
                <tbody>
                  {lista.map((s) => (
                    <tr key={s.id_solicitud}>
                      <Td className="max-w-72">
                        <button type="button" className="block max-w-full truncate text-left font-medium hover:text-brand" onClick={() => setEditando(s)}>{s.titulo}</button>
                        <span className="block truncate text-xs text-muted">{empresas.get(s.id_empresa)?.nombre_empresa} · {areas.data?.find((a) => a.id_area === s.id_area)?.nombre_area}</span>
                      </Td>
                      <Td>{usuarios.get(s.id_usuario_solicitante)?.nombre}</Td>
                      <Td className="whitespace-nowrap">{formatDate(s.fecha_solicitud)}</Td>
                      <Td className={bandeja === 'rechazadas' ? 'max-w-80 text-sm' : undefined}>
                        {bandeja === 'rechazadas' ? s.notas_analisis : <Badge tone={tonoEstado[s.estado_demanda]} dot>{s.estado_demanda === 'Solicitado' ? 'En evaluación' : s.estado_demanda}</Badge>}
                      </Td>
                      <Td className="text-right whitespace-nowrap">
                        {s.id_proyecto ? <Link to={`/proyectos/${s.id_proyecto}`} className="text-sm text-brand hover:underline">Ver proyecto</Link> : <>
                          {gestionaEquipo && bandeja === 'evaluacion' && <>
                            <Button size="sm" variant="primary" icon={<Check className="size-4" />} onClick={() => setAprobando(s)}>Aprobar</Button>{' '}
                            <IconButton label="Rechazar" onClick={() => setRechazando(s)}><X className="size-4" /></IconButton>
                          </>}
                          {editable(s) && <IconButton label="Editar" onClick={() => setEditando(s)}><Pencil className="size-4" /></IconButton>}
                          {editable(s) && <IconButton label="Eliminar" onClick={() => setBorrando(s)}><Trash2 className="size-4" /></IconButton>}
                        </>}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
        </div>
      </Card>

      {nueva && <SolicitudModal onClose={() => setNueva(false)} />}
      {editando && <SolicitudModal solicitud={editando} onClose={() => setEditando(null)} />}
      {aprobando && <ProyectoFormModal solicitud={aprobando} onClose={() => setAprobando(null)} onSaved={(p) => navigate(`/proyectos/${p.id_proyecto}`)} />}
      {rechazando && <RechazarDialog solicitud={rechazando} onClose={() => setRechazando(null)} />}
      <ConfirmDialog open={!!borrando} title="Eliminar solicitud" danger confirmLabel="Eliminar" loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrando(null)}
        onConfirm={() => borrando && eliminar.mutate(borrando.id_solicitud, { onSuccess: () => { toast.success('Solicitud eliminada'); setBorrando(null) } })}>
        <p>Se eliminará «{borrando?.titulo}».{gestionaEquipo && ' Si no procede, mejor recházala: así quien la registró ve el motivo.'}</p>
      </ConfirmDialog>
    </>
  )
}

function RechazarDialog({ solicitud, onClose }: { solicitud: Solicitud; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarSolicitud()
  const [motivo, setMotivo] = useState(solicitud.notas_analisis ?? '')
  const [faltaMotivo, setFaltaMotivo] = useState(false)
  return (
    <ConfirmDialog open title="Rechazar solicitud" danger confirmLabel="Rechazar" loading={guardar.isPending} error={guardar.error} onClose={onClose}
      onConfirm={() => {
        setFaltaMotivo(!motivo.trim())
        if (!motivo.trim()) return
        guardar.mutate({ id_solicitud: solicitud.id_solicitud, estado_demanda: 'Rechazado', notas_analisis: motivo.trim() }, {
          onSuccess: () => { toast.success('Solicitud rechazada'); onClose() },
        })
      }}>
      <p className="mb-3">«{solicitud.titulo}» no se convertirá en proyecto. Quien la registró verá el motivo.</p>
      <TextArea label="Motivo" required rows={3} data-autofocus value={motivo} error={faltaMotivo ? 'Indica el motivo' : undefined}
        onChange={(e) => setMotivo(e.target.value)} />
    </ConfirmDialog>
  )
}
