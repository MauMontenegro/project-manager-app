import { useState } from 'react'
import { Check, GitPullRequestArrow, Plus, Route, Stamp, Trash2, X } from 'lucide-react'
import {
  useCambios, useDecidirCambio, useEliminarCambio, useFijarLineaBase, useGuardarCambio, useHistorialFechas, useLineasBase, usePronostico,
} from '@/api/control'
import { useUsuarioMap } from '@/api/lookups'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { Card, CardHeader, Table, Td, Th } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { emptyToNull, formatDate, formatDateTime, formatHours, formatMoney as dinero, num } from '@/lib/format'
import {
  ESTADOS_FINALES, PARTIDAS, TIPOS_CAMBIO, type Cambio, type Partida, type ProyectoDetalle, type TareaPronostico, type TipoCambio,
} from '@/types/api'

/** Desfase en días hábiles, con signo en palabras: tarde, de holgura o justo a tiempo. */
const textoDesfase = (d: number | null | undefined) =>
  d == null ? '—' : d > 0 ? `${d} días hábiles tarde` : d < 0 ? `${-d} días hábiles de holgura` : 'Justo a tiempo'

/** Control del plan: fecha proyectada y ruta crítica, líneas base, control de cambios e historial de fechas. */
export function ControlTab({ p }: { p: ProyectoDetalle }) {
  const { gestionaProyecto } = usePermisos()
  const gestiona = gestionaProyecto(p) && !ESTADOS_FINALES.includes(p.estado_proyecto)
  return (
    <div className="space-y-6">
      <PronosticoCard p={p} />
      <CambiosCard p={p} gestiona={gestiona} />
      <LineasBaseCard idProyecto={p.id_proyecto} gestiona={gestiona} />
      <HistorialFechasCard p={p} />
    </div>
  )
}

function PronosticoCard({ p }: { p: ProyectoDetalle }) {
  const q = usePronostico(p.id_proyecto)
  const { map: usuarios } = useUsuarioMap()
  if (q.isPending) return <Card className="p-5"><Skeleton className="h-40" /></Card>
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
  const x = q.data
  const tarde = x.desfase_dias !== null && x.desfase_dias > 0
  const atrasadas = x.tareas.filter((t) => t.atraso > 0)
  const fila = (t: TareaPronostico) => (
    <tr key={t.id_tarea}>
      <Td>
        <span className="font-medium">{t.titulo}</span>
        <span className="block text-xs text-muted">{usuarios.get(t.id_usuario)?.nombre ?? '—'} · {t.estado}</span>
      </Td>
      <Td className="whitespace-nowrap text-muted">{formatDate(t.fin_base)}</Td>
      <Td className={cn('whitespace-nowrap font-medium', t.atraso > 0 && 'text-danger')}>{formatDate(t.fin_proyectado)}</Td>
      <Td className="text-right tabular-nums">{t.atraso > 0 ? `+${t.atraso}` : t.atraso}</Td>
      <Td className="text-right tabular-nums">{t.critica ? <Badge tone="danger">Crítica</Badge> : `${t.holgura} d`}</Td>
    </tr>
  )
  return (
    <Card>
      <CardHeader title="Pronóstico por ruta crítica"
        subtitle="Propaga atrasos por las dependencias (también entre subproyectos), en días hábiles: una tarea pendiente cuyo inicio ya pasó empieza hoy y una iniciada termina, como pronto, hoy." />
      <dl className="grid grid-cols-1 gap-px border-y border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-surface px-5 py-3"><dt className="text-xs text-muted">Fecha comprometida</dt><dd className="text-lg font-semibold">{formatDate(x.fecha_comprometida)}</dd></div>
        <div className="bg-surface px-5 py-3"><dt className="text-xs text-muted">Fin proyectado</dt><dd className={cn('text-lg font-semibold', tarde ? 'text-danger' : 'text-ok')}>{formatDate(x.fecha_proyectada)}</dd></div>
        <div className="bg-surface px-5 py-3">
          <dt className="text-xs text-muted" title="Fin actual contra la última tarea del plan original (línea base v1)">Desfase vs. plan inicial</dt>
          <dd className={cn('text-lg font-semibold', (p.desfase_dias ?? 0) > 0 && 'text-danger')}>{textoDesfase(p.desfase_dias)}</dd>
        </div>
        <div className="bg-surface px-5 py-3">
          <dt className="text-xs text-muted" title="Fin proyectado contra la fecha comprometida">Desfase vs. comprometida</dt>
          <dd className={cn('text-lg font-semibold', (p.desfase_comprometido_dias ?? 0) > 0 && 'text-danger')}>{textoDesfase(p.desfase_comprometido_dias)}</dd>
        </div>
      </dl>
      <div className="p-5">
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted uppercase"><Route className="size-3.5" aria-hidden />Ruta crítica · {x.ruta_critica.length} tareas</h3>
        {x.ruta_critica.length === 0 ? <p className="text-sm text-muted">Sin tareas abiertas en la ruta crítica.</p> : (
          <ol className="flex flex-wrap items-center gap-1.5 text-sm">
            {x.ruta_critica.map((t, i) => (
              <li key={t.id_tarea} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-muted" aria-hidden>→</span>}
                <span className="rounded-md border border-danger/40 bg-danger-soft px-2 py-1" title={`Fin proyectado ${formatDate(t.fin_proyectado)}`}>{t.titulo}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      {atrasadas.length > 0 && (
        <>
          <h3 className="border-t border-border px-5 pt-4 text-xs font-medium tracking-wide text-muted uppercase">Tareas que terminarán después de su línea base · {atrasadas.length}</h3>
          <Table>
            <thead><tr><Th>Tarea</Th><Th>Línea base</Th><Th>Fin proyectado</Th><Th className="text-right">Atraso (d háb.)</Th><Th className="text-right">Holgura</Th></tr></thead>
            <tbody>{atrasadas.sort((a, b) => b.atraso - a.atraso).slice(0, 15).map(fila)}</tbody>
          </Table>
        </>
      )}
    </Card>
  )
}

const tonoCambio = { Propuesta: 'warn', Aprobada: 'ok', Rechazada: 'danger' } as const

function CambiosCard({ p, gestiona }: { p: ProyectoDetalle; gestiona: boolean }) {
  const q = useCambios(p.id_proyecto)
  const { sesion } = useAuth()
  const { veCostos } = usePermisos()
  const decidir = useDecidirCambio(p.id_proyecto)
  const eliminar = useEliminarCambio(p.id_proyecto)
  const toast = useToast()
  const [nuevo, setNuevo] = useState(false)
  const [decision, setDecision] = useState<{ cambio: Cambio; aprobar: boolean } | null>(null)
  const [comentario, setComentario] = useState('')
  const esPO = sesion?.id_usuario != null && p.product_owner_id === sesion.id_usuario
  const decide = esPO || (p.product_owner_id === null && gestiona)
  return (
    <Card>
      <CardHeader title="Control de cambios"
        subtitle={`Se proponen con su impacto y los decide el Product Owner${p.product_owner_nombre ? ` (${p.product_owner_nombre}; quien gestiona registra su decisión)` : ''}. Aprobado: mueve fecha, horas o presupuesto y fija una nueva línea base.`}
        action={gestiona && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setNuevo(true)}>Proponer cambio</Button>} />
      {q.isPending ? <div className="p-5"><Skeleton className="h-20" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : q.data.length === 0 ? <EmptyState icon={<GitPullRequestArrow className="size-6" />} title="Sin solicitudes de cambio" description="Todo cambio al alcance, plazo o costo aprobado pasa por aquí." /> : (
          <ul className="divide-y divide-border">
            {q.data.map((c) => (
              <li key={c.id_cambio} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{c.titulo}<Badge tone={tonoCambio[c.estado]} dot>{c.estado}</Badge><Badge>{c.tipo}</Badge></p>
                  <p className="mt-0.5 text-sm text-muted">{c.descripcion}</p>
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted tabular-nums">
                    {c.impacto_dias !== 0 && <span>Plazo {c.impacto_dias > 0 ? '+' : ''}{c.impacto_dias} días hábiles</span>}
                    {num(c.impacto_horas) !== 0 && <span>Horas {num(c.impacto_horas) > 0 ? '+' : ''}{formatHours(c.impacto_horas)}</span>}
                    {c.impacto_monto !== null && num(c.impacto_monto) !== 0 && <span>{c.partida} {num(c.impacto_monto) > 0 ? '+' : ''}{dinero(c.impacto_monto)}</span>}
                    <span>Propuso {c.solicitante_nombre} · {formatDateTime(c.fecha_solicitud)}</span>
                    {c.revisado_por_nombre && <span>{c.estado === 'Aprobada' ? 'Aprobó' : 'Rechazó'} {c.revisado_por_nombre}{c.comentario_revision && `: “${c.comentario_revision}”`}</span>}
                  </p>
                </div>
                {c.estado === 'Propuesta' && (
                  <div className="flex items-center gap-1">
                    {decide && <>
                      <Button size="sm" variant="primary" icon={<Check className="size-4" />} onClick={() => { setComentario(''); setDecision({ cambio: c, aprobar: true }) }}>Aprobar</Button>
                      <Button size="sm" icon={<X className="size-4" />} onClick={() => { setComentario(''); setDecision({ cambio: c, aprobar: false }) }}>Rechazar</Button>
                    </>}
                    {gestiona && <IconButton label="Eliminar propuesta" onClick={() => eliminar.mutate(c.id_cambio, { onSuccess: () => toast.success('Propuesta eliminada') })}><Trash2 className="size-4" /></IconButton>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      {nuevo && <CambioModal idProyecto={p.id_proyecto} veCostos={veCostos} conjunto={p.es_conjunto} onClose={() => setNuevo(false)} />}
      {decision && (
        <Modal open onClose={() => setDecision(null)} title={`${decision.aprobar ? 'Aprobar' : 'Rechazar'} «${decision.cambio.titulo}»`}
          description={decision.aprobar ? 'Se aplica el impacto y se fija una nueva línea base del proyecto.' : undefined}
          footer={<>
            <Button onClick={() => setDecision(null)} disabled={decidir.isPending}>Cancelar</Button>
            <Button variant={decision.aprobar ? 'primary' : 'danger'} loading={decidir.isPending}
              onClick={() => decidir.mutate({ id_cambio: decision.cambio.id_cambio, aprobar: decision.aprobar, comentario: emptyToNull(comentario.trim()) },
                { onSuccess: () => { toast.success(decision.aprobar ? 'Cambio aprobado' : 'Cambio rechazado'); setDecision(null) } })}>
              {decision.aprobar ? 'Aprobar' : 'Rechazar'}
            </Button>
          </>}>
          <TextArea label="Comentario" value={comentario} onChange={(e) => setComentario(e.target.value)} rows={3} />
          <FormError error={decidir.error} />
        </Modal>
      )}
    </Card>
  )
}

function CambioModal({ idProyecto, veCostos, conjunto, onClose }: { idProyecto: number; veCostos: boolean; conjunto: boolean; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarCambio(idProyecto)
  const [v, setV] = useState({ titulo: '', descripcion: '', justificacion: '', tipo: 'Alcance' as TipoCambio, dias: '0', horas: '0', monto: '0', partida: 'Mano de obra' as Partida })
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const valido = v.titulo.trim() && v.descripcion.trim()
  return (
    <Modal open onClose={onClose} size="lg" title="Proponer cambio" description="Describe el cambio y su impacto estimado. Nada se aplica hasta que se aprueba."
      footer={<>
        <Button onClick={onClose} disabled={guardar.isPending}>Cancelar</Button>
        <Button variant="primary" disabled={!valido} loading={guardar.isPending} onClick={() => guardar.mutate({
          titulo: v.titulo.trim(), descripcion: v.descripcion.trim(), justificacion: emptyToNull(v.justificacion.trim()), tipo: v.tipo,
          impacto_dias: Number(v.dias) || 0, impacto_horas: Number(v.horas) || 0, impacto_monto: veCostos ? Number(v.monto) || 0 : 0, partida: v.partida,
        }, { onSuccess: () => { toast.success('Cambio propuesto'); onClose() } })}>Proponer</Button>
      </>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <TextField label="Título" required data-autofocus value={v.titulo} onChange={set('titulo')} maxLength={200} />
          <SelectField label="Tipo" value={v.tipo} onChange={set('tipo')}>{TIPOS_CAMBIO.map((t) => <option key={t}>{t}</option>)}</SelectField>
        </div>
        <TextArea label="Descripción" required rows={3} value={v.descripcion} onChange={set('descripcion')} />
        <TextArea label="Justificación" rows={2} value={v.justificacion} onChange={set('justificacion')} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Plazo (días hábiles)" type="number" value={v.dias} onChange={set('dias')} hint="Mueve la fecha comprometida" />
          <TextField label="Horas" type="number" value={v.horas} onChange={set('horas')} hint={conjunto ? 'En un conjunto se ajustan en cada subproyecto' : 'Ajusta el presupuesto de horas'} />
          {veCostos && <TextField label="Monto" type="number" step="0.01" value={v.monto} onChange={set('monto')} />}
        </div>
        {veCostos && Number(v.monto) !== 0 && (
          <SelectField label="Partida del presupuesto" value={v.partida} onChange={set('partida')} hint="Se ajusta solo si esa partida ya tiene monto">
            {PARTIDAS.map((x) => <option key={x}>{x}</option>)}
          </SelectField>
        )}
        <FormError error={guardar.error} />
      </div>
    </Modal>
  )
}

const NOMBRE_CAMPO = { fecha_tentativa: 'Tentativa', fecha_comprometida: 'Comprometida' } as const

/** Cada cambio de la fecha tentativa y la comprometida, con su motivo; en un conjunto, los de sus subproyectos. */
function HistorialFechasCard({ p }: { p: ProyectoDetalle }) {
  const q = useHistorialFechas(p.id_proyecto)
  return (
    <Card>
      <CardHeader title="Historial de fechas"
        subtitle="Cambios del fin tentativo y del comprometido. No limitan las tareas: marcan desde dónde se cuenta el desfase." />
      {q.isPending ? <div className="p-5"><Skeleton className="h-20" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : q.data.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">Aún no cambian las fechas del proyecto.</p> : (
          <Table>
            <thead><tr>
              <Th>Cuándo</Th>{p.es_conjunto && <Th>Subproyecto</Th>}<Th>Fecha</Th><Th>Cambio</Th><Th>Motivo</Th><Th>Quién</Th>
            </tr></thead>
            <tbody>
              {q.data.map((c) => (
                <tr key={c.id_cambio_fecha}>
                  <Td className="whitespace-nowrap text-muted">{formatDateTime(c.fecha)}</Td>
                  {p.es_conjunto && <Td className="max-w-48 truncate">{c.nombre_proyecto}</Td>}
                  <Td>{NOMBRE_CAMPO[c.campo]}</Td>
                  <Td className="whitespace-nowrap tabular-nums">
                    {c.fecha_anterior ? <>{formatDate(c.fecha_anterior)} → </> : <span className="text-muted">Inicial: </span>}
                    <span className="font-medium">{c.fecha_nueva ? formatDate(c.fecha_nueva) : 'Sin fecha'}</span>
                  </Td>
                  <Td className="max-w-72">
                    <span className="line-clamp-2">{c.motivo ?? <span className="text-muted">—</span>}</span>
                    {c.id_solicitud_cambio && <span className="block text-xs text-muted">Por un cambio aprobado</span>}
                  </Td>
                  <Td className="whitespace-nowrap">{c.actor_nombre}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
    </Card>
  )
}

function LineasBaseCard({ idProyecto, gestiona }: { idProyecto: number; gestiona: boolean }) {
  const q = useLineasBase(idProyecto)
  const fijar = useFijarLineaBase(idProyecto)
  const toast = useToast()
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [tareas, setTareas] = useState(true)
  const original = q.data?.versiones.at(-1)
  return (
    <Card>
      <CardHeader title="Líneas base del proyecto" subtitle="Fotos aprobadas del plan. La versión 1 es el plan original; compara contra el plan vigente."
        action={gestiona && <Button size="sm" icon={<Stamp className="size-4" />} onClick={() => { setMotivo(''); setAbierto(true) }}>Fijar línea base</Button>} />
      {q.isPending ? <div className="p-5"><Skeleton className="h-20" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : (
          <Table>
            <thead><tr><Th>Versión</Th><Th>Motivo</Th><Th>Fecha comprometida</Th><Th className="text-right">Horas</Th><Th className="text-right">Presupuesto</Th><Th className="text-right">Tareas</Th></tr></thead>
            <tbody>
              {q.data.actual && (
                <tr className="bg-brand-soft/40">
                  <Td className="font-semibold">Vigente</Td><Td className="text-muted">Plan actual (sin guardar)</Td>
                  <Td className={cn(original && q.data.actual.fecha_comprometida !== original.fecha_comprometida && 'font-semibold text-warn')}>{formatDate(q.data.actual.fecha_comprometida)}</Td>
                  <Td className="text-right tabular-nums">{formatHours(q.data.actual.horas_planeadas)}</Td>
                  <Td className="text-right tabular-nums">{q.data.actual.presupuesto_total !== null ? dinero(q.data.actual.presupuesto_total) : '—'}</Td>
                  <Td className="text-right tabular-nums">{q.data.actual.num_tareas}</Td>
                </tr>
              )}
              {q.data.versiones.map((v) => (
                <tr key={v.id_linea_base}>
                  <Td className="font-medium">v{v.version}<span className="block text-xs font-normal text-muted">{formatDateTime(v.fecha)}</span></Td>
                  <Td>{v.motivo}<span className="block text-xs text-muted">{v.registrado_por_nombre}</span></Td>
                  <Td>{formatDate(v.fecha_comprometida)}</Td>
                  <Td className="text-right tabular-nums">{formatHours(v.horas_planeadas)}</Td>
                  <Td className="text-right tabular-nums">{v.presupuesto_total !== null ? dinero(v.presupuesto_total) : '—'}</Td>
                  <Td className="text-right tabular-nums">{v.num_tareas}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      {q.data && q.data.versiones.length === 0 && <p className="px-5 pb-4 text-sm text-muted">Aún no hay línea base: fija el plan aprobado para medir contra él.</p>}
      {abierto && (
        <Modal open onClose={() => setAbierto(false)} title="Fijar línea base"
          footer={<>
            <Button onClick={() => setAbierto(false)} disabled={fijar.isPending}>Cancelar</Button>
            <Button variant="primary" disabled={!motivo.trim()} loading={fijar.isPending}
              onClick={() => fijar.mutate({ motivo: motivo.trim(), actualizar_tareas: tareas }, { onSuccess: () => { toast.success('Línea base fijada'); setAbierto(false) } })}>Fijar</Button>
          </>}>
          <div className="space-y-4">
            <TextArea label="Motivo" required rows={2} data-autofocus value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="p. ej. Plan aprobado en comité del 27/10" />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5" checked={tareas} onChange={(e) => setTareas(e.target.checked)} />
              <span>Las fechas vigentes de las tareas abiertas pasan a ser su línea base<span className="block text-xs text-muted">El desfase de cada tarea se medirá desde aquí.</span></span>
            </label>
            <FormError error={fijar.error} />
          </div>
        </Modal>
      )}
    </Card>
  )
}
