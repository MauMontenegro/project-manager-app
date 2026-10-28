import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FolderPlus, Inbox, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCapacidadPortafolio, useDemanda, useEliminarSolicitud, useGuardarSolicitud } from '@/api/control'
import { useAreas, useEmpresas } from '@/api/hooks'
import { useEmpresaMap, useUsuarioMap } from '@/api/lookups'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { Card, CardHeader, PageHeader, Table, Td, Th } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { etiquetaMes, serie } from '@/features/control/comun'
import { ProyectoFormModal } from '@/features/proyectos/ProyectoFormModal'
import { Columnas, Leyenda } from '@/features/reportes/graficas'
import { cn } from '@/lib/cn'
import { emptyToNull, formatDate, formatHours, formatMoney as dinero, formatNumber, num } from '@/lib/format'
import {
  DEPARTAMENTOS_PROYECTO, ESTADOS_DEMANDA, type DepartamentoProyecto, type EstadoDemanda, type Solicitud,
} from '@/types/api'

const tonoEstado: Record<EstadoDemanda, 'neutral' | 'info' | 'brand' | 'warn' | 'ok' | 'danger'> = {
  Solicitado: 'neutral', Analizado: 'info', Priorizado: 'brand', 'Esperando Capacidad': 'warn', Planeado: 'info',
  'En Ejecución': 'ok', Rechazado: 'danger',
}
const CRITERIOS = [
  { campo: 'valor_negocio', etiqueta: 'Valor de negocio', peso: 35 },
  { campo: 'urgencia', etiqueta: 'Urgencia', peso: 25 },
  { campo: 'riesgo_no_hacer', etiqueta: 'Riesgo de no hacerlo', peso: 20 },
  { campo: 'alineacion_estrategica', etiqueta: 'Alineación estratégica', peso: 20 },
] as const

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
      {editando && <SolicitudModal solicitud={editando === 'nueva' ? undefined : editando} onClose={() => setEditando(null)} />}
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

function SolicitudModal({ solicitud, onClose }: { solicitud?: Solicitud; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarSolicitud()
  const { gestionaEquipo } = usePermisos()
  const { sesion } = useAuth()
  const empresas = useEmpresas()
  const [v, setV] = useState({
    titulo: solicitud?.titulo ?? '', descripcion: solicitud?.descripcion_necesidad ?? '',
    id_empresa: solicitud ? String(solicitud.id_empresa) : '', id_area: solicitud ? String(solicitud.id_area) : '',
    departamento: (solicitud?.departamento ?? '') as DepartamentoProyecto | '', horas: solicitud?.horas_estimadas ?? '',
    fecha: solicitud?.fecha_deseada ?? '', beneficio: solicitud?.beneficio_anual_estimado ?? '',
    valor_negocio: String(solicitud?.valor_negocio ?? ''), urgencia: String(solicitud?.urgencia ?? ''),
    riesgo_no_hacer: String(solicitud?.riesgo_no_hacer ?? ''), alineacion_estrategica: String(solicitud?.alineacion_estrategica ?? ''),
    notas: solicitud?.notas_analisis ?? '', estado: (solicitud?.estado_demanda ?? 'Solicitado') as EstadoDemanda,
  })
  const areas = useAreas(v.id_empresa ? Number(v.id_empresa) : undefined)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const n = (s: string) => (s === '' ? null : Number(s))
  const soloLectura = !!solicitud && !gestionaEquipo && (solicitud.estado_demanda !== 'Solicitado' || solicitud.id_usuario_solicitante !== sesion?.id_usuario)
  const valido = v.titulo.trim() && v.descripcion.trim() && v.id_empresa && v.id_area
  const enviar = () => guardar.mutate({
    id_solicitud: solicitud?.id_solicitud, titulo: v.titulo.trim(), descripcion_necesidad: v.descripcion.trim(),
    id_empresa: Number(v.id_empresa), id_area: Number(v.id_area), departamento: v.departamento || null,
    horas_estimadas: n(String(v.horas)), fecha_deseada: v.fecha || null, beneficio_anual_estimado: n(String(v.beneficio)),
    ...(gestionaEquipo && {
      valor_negocio: n(v.valor_negocio), urgencia: n(v.urgencia), riesgo_no_hacer: n(v.riesgo_no_hacer),
      alineacion_estrategica: n(v.alineacion_estrategica), notas_analisis: emptyToNull(v.notas.trim()),
      ...(solicitud && solicitud.estado_demanda !== 'En Ejecución' && { estado_demanda: v.estado }),
    }),
  }, { onSuccess: () => { toast.success(solicitud ? 'Solicitud actualizada' : 'Solicitud registrada'); onClose() } })

  return (
    <Modal open onClose={onClose} size="lg" title={solicitud ? 'Solicitud de proyecto' : 'Nueva solicitud de proyecto'}
      footer={<>
        <Button onClick={onClose} disabled={guardar.isPending}>{soloLectura ? 'Cerrar' : 'Cancelar'}</Button>
        {!soloLectura && <Button variant="primary" disabled={!valido} loading={guardar.isPending} onClick={enviar}>{solicitud ? 'Guardar' : 'Registrar'}</Button>}
      </>}>
      <fieldset disabled={soloLectura} className="space-y-4">
        <TextField label="Título" required data-autofocus value={v.titulo} onChange={set('titulo')} maxLength={200} />
        <TextArea label="Necesidad" required rows={3} value={v.descripcion} onChange={set('descripcion')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Empresa solicitante" required value={v.id_empresa} onChange={(e) => setV({ ...v, id_empresa: e.target.value, id_area: '' })}>
            <option value="">Selecciona…</option>
            {empresas.data?.map((e) => <option key={e.id_empresa} value={e.id_empresa}>{e.nombre_empresa}</option>)}
          </SelectField>
          <SelectField key={`${v.id_empresa}-${areas.isSuccess}`} label="Área" required value={v.id_area} onChange={set('id_area')} disabled={!v.id_empresa}>
            <option value="">Selecciona…</option>
            {areas.data?.map((a) => <option key={a.id_area} value={a.id_area}>{a.nombre_area}</option>)}
          </SelectField>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <SelectField label="Departamento DTI" value={v.departamento} onChange={set('departamento')}>
            <option value="">Por asignar</option>
            {DEPARTAMENTOS_PROYECTO.map((d) => <option key={d}>{d}</option>)}
          </SelectField>
          <TextField label="Horas estimadas" type="number" min={0} value={v.horas} onChange={set('horas')} />
          <TextField label="Fecha deseada" type="date" value={v.fecha} onChange={set('fecha')} />
          <TextField label="Beneficio anual" type="number" min={0} value={v.beneficio} onChange={set('beneficio')} hint={v.beneficio ? dinero(v.beneficio) : undefined} />
        </div>
        {gestionaEquipo && (
          <div className="space-y-4 rounded-lg border border-border bg-surface-2/40 p-4">
            <p className="text-sm font-medium">Análisis y priorización</p>
            <div className="grid gap-4 sm:grid-cols-4">
              {CRITERIOS.map((c) => (
                <SelectField key={c.campo} label={`${c.etiqueta} (${c.peso} %)`} value={v[c.campo]} onChange={set(c.campo)}>
                  <option value="">—</option>
                  {[1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>{x}</option>)}
                </SelectField>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <SelectField label="Estado" value={v.estado} onChange={set('estado')} disabled={!solicitud || solicitud.estado_demanda === 'En Ejecución'}>
                {ESTADOS_DEMANDA.filter((e) => e !== 'En Ejecución' || solicitud?.estado_demanda === 'En Ejecución').map((e) => <option key={e}>{e}</option>)}
              </SelectField>
              <TextField label="Notas del análisis" value={v.notas} onChange={set('notas')} />
            </div>
          </div>
        )}
        <FormError error={guardar.error} />
      </fieldset>
    </Modal>
  )
}
