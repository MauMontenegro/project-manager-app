import { useState } from 'react'
import { CheckCircle2, Circle, Lightbulb, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  useAceptarCierre, useBeneficios, useBusinessCase, useCierre, useEliminarBeneficio, useEliminarLeccion, useGuardarBusinessCase,
  useLecciones, useRegistrarBeneficio, useRegistrarLeccion,
} from '@/api/control'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { Card, CardHeader, Table, Td, Th } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { emptyToNull, formatDate, formatMoney as dinero, formatNumber, num, todayISO } from '@/lib/format'
import {
  CATEGORIAS_RIESGO, TIPOS_LECCION, type BusinessCase, type CategoriaRiesgo, type ProyectoDetalle, type TipoLeccion,
} from '@/types/api'
import { etiquetaMes, Kpi } from './comun'

/** Valor y cierre: business case con su evaluación, beneficios realizados, lista de cierre y lecciones aprendidas. */
export function CierreTab({ p }: { p: ProyectoDetalle }) {
  const { veCostos } = usePermisos()
  return (
    <div className="space-y-6">
      {veCostos && <BusinessCaseCard p={p} />}
      {veCostos && <BeneficiosCard p={p} />}
      <ChecklistCard p={p} />
      <LeccionesCard p={p} />
    </div>
  )
}

function BusinessCaseCard({ p }: { p: ProyectoDetalle }) {
  const q = useBusinessCase(p.id_proyecto)
  const { gestionaProyecto } = usePermisos()
  const [editando, setEditando] = useState(false)
  if (q.isPending) return <Card className="p-5"><Skeleton className="h-32" /></Card>
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
  const bc = q.data
  const e = bc.evaluacion
  return (
    <Card>
      <CardHeader title="Business case" subtitle="Beneficio anual esperado contra la inversión: justifica el proyecto y es la meta para medir beneficios."
        action={gestionaProyecto(p) && <Button size="sm" icon={<Pencil className="size-4" />} onClick={() => setEditando(true)}>{bc.definido ? 'Editar' : 'Definir'}</Button>} />
      {!bc.definido || !e ? <p className="p-5 text-sm text-muted">Sin business case todavía.</p> : (
        <>
          <dl className="grid grid-cols-2 gap-px border-y border-border bg-border sm:grid-cols-5">
            <Kpi label="Inversión" valor={dinero(e.inversion)} nota={e.inversion_origen} />
            <Kpi label="Beneficio anual neto" valor={dinero(e.beneficio_anual_neto)} tono={num(e.beneficio_anual_neto) > 0 ? 'ok' : 'danger'} />
            <Kpi label={`ROI a ${bc.horizonte_meses} meses`} valor={e.roi !== null ? `${formatNumber(e.roi, 1)} %` : '—'} tono={e.roi !== null ? (num(e.roi) >= 0 ? 'ok' : 'danger') : undefined} />
            <Kpi label="Recuperación" valor={e.payback_meses !== null ? `${formatNumber(e.payback_meses, 1)} meses` : '—'} />
            <Kpi label="Beneficio / costo" valor={e.relacion_beneficio_costo !== null ? formatNumber(e.relacion_beneficio_costo, 2) : '—'} />
          </dl>
          <div className="grid gap-4 p-5 text-sm sm:grid-cols-2">
            <p><span className="text-muted">Ahorro </span>{dinero(bc.ahorro_anual)} · <span className="text-muted">costo evitado </span>{dinero(bc.costo_evitado_anual)} · <span className="text-muted">ingreso </span>{dinero(bc.ingreso_anual)} · <span className="text-muted">operación </span>−{dinero(bc.costo_operacion_anual)}</p>
            {num(bc.capacidad_liberada_horas) > 0 && <p><span className="text-muted">Capacidad liberada: </span>{formatNumber(bc.capacidad_liberada_horas)} h/año</p>}
            {bc.beneficios_cualitativos && <p className="sm:col-span-2"><span className="text-muted">Cualitativos: </span>{bc.beneficios_cualitativos}</p>}
            {bc.supuestos && <p className="sm:col-span-2"><span className="text-muted">Supuestos: </span>{bc.supuestos}</p>}
          </div>
        </>
      )}
      {editando && <BusinessCaseModal idProyecto={p.id_proyecto} bc={bc} onClose={() => setEditando(false)} />}
    </Card>
  )
}

function BusinessCaseModal({ idProyecto, bc, onClose }: { idProyecto: number; bc: BusinessCase; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarBusinessCase(idProyecto)
  const [v, setV] = useState({
    ahorro_anual: bc.definido ? bc.ahorro_anual : '', costo_evitado_anual: bc.definido ? bc.costo_evitado_anual : '',
    ingreso_anual: bc.definido ? bc.ingreso_anual : '', costo_operacion_anual: bc.definido ? bc.costo_operacion_anual : '',
    capacidad_liberada_horas: bc.definido ? bc.capacidad_liberada_horas : '', inversion: bc.inversion ?? '',
    horizonte_meses: String(bc.horizonte_meses ?? 36), beneficios_cualitativos: bc.beneficios_cualitativos ?? '', supuestos: bc.supuestos ?? '',
  })
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const n = (s: string) => Number(s) || 0
  return (
    <Modal open onClose={onClose} size="lg" title="Business case"
      footer={<>
        <Button onClick={onClose} disabled={guardar.isPending}>Cancelar</Button>
        <Button variant="primary" loading={guardar.isPending} onClick={() => guardar.mutate({
          ahorro_anual: n(v.ahorro_anual), costo_evitado_anual: n(v.costo_evitado_anual), ingreso_anual: n(v.ingreso_anual),
          costo_operacion_anual: n(v.costo_operacion_anual), capacidad_liberada_horas: n(v.capacidad_liberada_horas),
          inversion: v.inversion === '' ? null : n(v.inversion), horizonte_meses: Math.max(1, n(v.horizonte_meses)),
          beneficios_cualitativos: emptyToNull(v.beneficios_cualitativos.trim()), supuestos: emptyToNull(v.supuestos.trim()),
        }, { onSuccess: () => { toast.success('Business case guardado'); onClose() } })}>Guardar</Button>
      </>}>
      <div className="space-y-4">
        <p className="text-sm text-muted">Montos anuales, una vez en operación.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Ahorro anual" type="number" min={0} value={v.ahorro_anual} onChange={set('ahorro_anual')} />
          <TextField label="Costo evitado anual" type="number" min={0} value={v.costo_evitado_anual} onChange={set('costo_evitado_anual')} hint="Multas, soporte del sistema anterior…" />
          <TextField label="Ingreso anual adicional" type="number" min={0} value={v.ingreso_anual} onChange={set('ingreso_anual')} />
          <TextField label="Costo de operación anual" type="number" min={0} value={v.costo_operacion_anual} onChange={set('costo_operacion_anual')} hint="Licencias, soporte, hosting" />
          <TextField label="Inversión" type="number" min={0} value={v.inversion} onChange={set('inversion')} hint="Vacía: el presupuesto total o, si no hay, el costo planeado" />
          <TextField label="Horizonte (meses)" type="number" min={1} value={v.horizonte_meses} onChange={set('horizonte_meses')} />
          <TextField label="Capacidad liberada (h/año)" type="number" min={0} value={v.capacidad_liberada_horas} onChange={set('capacidad_liberada_horas')} />
        </div>
        <TextArea label="Beneficios cualitativos" rows={2} value={v.beneficios_cualitativos} onChange={set('beneficios_cualitativos')} />
        <TextArea label="Supuestos" rows={2} value={v.supuestos} onChange={set('supuestos')} />
        <FormError error={guardar.error} />
      </div>
    </Modal>
  )
}

function BeneficiosCard({ p }: { p: ProyectoDetalle }) {
  const q = useBeneficios(p.id_proyecto)
  const { gestionaProyecto } = usePermisos()
  const registrar = useRegistrarBeneficio(p.id_proyecto)
  const eliminar = useEliminarBeneficio(p.id_proyecto)
  const toast = useToast()
  const [abierto, setAbierto] = useState(false)
  const [v, setV] = useState({ periodo: todayISO().slice(0, 7), monto: '', descripcion: '' })
  if (q.isPending) return <Card className="p-5"><Skeleton className="h-24" /></Card>
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
  const b = q.data
  return (
    <Card>
      <CardHeader title="Beneficios realizados" subtitle="Lo que realmente se obtiene cada mes después de la puesta en marcha, contra lo estimado en el business case."
        action={gestionaProyecto(p) && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setAbierto(true)}>Registrar mes</Button>} />
      <dl className="grid grid-cols-3 gap-px border-y border-border bg-border">
        <Kpi label="Estimado mensual" valor={b.estimado_mensual !== null ? dinero(b.estimado_mensual) : '—'} />
        <Kpi label={`Realizado (${b.meses_medidos} meses)`} valor={dinero(b.realizado_total)} />
        <Kpi label="Cumplimiento" valor={b.cumplimiento !== null ? `${formatNumber(b.cumplimiento, 1)} %` : '—'}
          tono={b.cumplimiento !== null ? (num(b.cumplimiento) >= 90 ? 'ok' : num(b.cumplimiento) >= 70 ? 'warn' : 'danger') : undefined} />
      </dl>
      {b.registros.length > 0 && (
        <Table>
          <thead><tr><Th>Mes</Th><Th className="text-right">Monto</Th><Th>Detalle</Th><Th /></tr></thead>
          <tbody>
            {b.registros.map((r) => (
              <tr key={r.id_beneficio}>
                <Td>{etiquetaMes(r.periodo.slice(0, 7))}</Td>
                <Td className="text-right tabular-nums">{dinero(r.monto)}</Td>
                <Td className="text-muted">{r.descripcion}</Td>
                <Td className="text-right">{gestionaProyecto(p) && <IconButton label="Eliminar" onClick={() => eliminar.mutate(r.id_beneficio)}><Trash2 className="size-4" /></IconButton>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {abierto && (
        <Modal open onClose={() => setAbierto(false)} title="Registrar beneficio del mes"
          footer={<>
            <Button onClick={() => setAbierto(false)} disabled={registrar.isPending}>Cancelar</Button>
            <Button variant="primary" disabled={!v.monto} loading={registrar.isPending} onClick={() => registrar.mutate(
              { periodo: `${v.periodo}-01`, monto: Number(v.monto), descripcion: emptyToNull(v.descripcion.trim()) },
              { onSuccess: () => { toast.success('Beneficio registrado'); setAbierto(false) } },
            )}>Registrar</Button>
          </>}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Mes" type="month" value={v.periodo} onChange={(e) => setV({ ...v, periodo: e.target.value })} />
              <TextField label="Monto" type="number" step="0.01" value={v.monto} onChange={(e) => setV({ ...v, monto: e.target.value })} />
            </div>
            <TextField label="Cómo se midió" value={v.descripcion} onChange={(e) => setV({ ...v, descripcion: e.target.value })} />
            <FormError error={registrar.error} />
          </div>
        </Modal>
      )}
    </Card>
  )
}

function ChecklistCard({ p }: { p: ProyectoDetalle }) {
  const q = useCierre(p.id_proyecto)
  const { sesion } = useAuth()
  const { gestionaProyecto, alcanceTotal } = usePermisos()
  const aceptar = useAceptarCierre(p.id_proyecto)
  const toast = useToast()
  const [comentario, setComentario] = useState('')
  const [abierto, setAbierto] = useState(false)
  if (q.isPending) return <Card className="p-5"><Skeleton className="h-32" /></Card>
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
  const c = q.data
  const esPO = sesion?.id_usuario != null && p.product_owner_id === sesion.id_usuario
  const puede = esPO || alcanceTotal || (p.product_owner_id === null && gestionaProyecto(p))
  const cumplidos = c.puntos.filter((x) => x.cumplido).length
  return (
    <Card>
      <CardHeader title="Cierre formal" subtitle={`${cumplidos} de ${c.puntos.length} puntos cumplidos. Con todos, el Product Owner acepta el cierre.`}
        action={c.fecha_aceptacion ? <Badge tone="ok" dot>Aceptado</Badge>
          : puede && <Button size="sm" variant="primary" disabled={!c.listo} onClick={() => setAbierto(true)}>Aceptar cierre</Button>} />
      <ul className="divide-y divide-border">
        {c.puntos.map((x) => (
          <li key={x.clave} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
            <span className="flex items-center gap-2">
              {x.cumplido ? <CheckCircle2 className="size-4 text-ok" aria-label="Cumplido" /> : <Circle className="size-4 text-muted" aria-label="Pendiente" />}
              <span className={cn(!x.cumplido && 'text-muted')}>{x.etiqueta}</span>
            </span>
            <span className="text-xs text-muted tabular-nums">{x.detalle}</span>
          </li>
        ))}
      </ul>
      {c.fecha_aceptacion && (
        <p className="border-t border-border px-5 py-3 text-sm">
          Aceptado el {formatDate(c.fecha_aceptacion)} por {c.aceptado_por_nombre}{c.comentario && `: “${c.comentario}”`}
        </p>
      )}
      {abierto && (
        <Modal open onClose={() => setAbierto(false)} title="Aceptar el cierre del proyecto"
          description={p.product_owner_id === null && p.product_owner_nombre ? `Se registra en nombre de ${p.product_owner_nombre}.` : undefined}
          footer={<>
            <Button onClick={() => setAbierto(false)} disabled={aceptar.isPending}>Cancelar</Button>
            <Button variant="primary" loading={aceptar.isPending} onClick={() => aceptar.mutate({ comentario: emptyToNull(comentario.trim()) },
              { onSuccess: () => { toast.success('Cierre aceptado'); setAbierto(false) } })}>Aceptar</Button>
          </>}>
          <TextArea label="Comentario" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          <FormError error={aceptar.error} />
        </Modal>
      )}
    </Card>
  )
}

function LeccionesCard({ p }: { p: ProyectoDetalle }) {
  const q = useLecciones(p.id_proyecto)
  const { gestionaProyecto } = usePermisos()
  const registrar = useRegistrarLeccion(p.id_proyecto)
  const eliminar = useEliminarLeccion()
  const toast = useToast()
  const [abierto, setAbierto] = useState(false)
  const [v, setV] = useState({ tipo: 'Mejora' as TipoLeccion, categoria: 'Plazo' as CategoriaRiesgo, descripcion: '', recomendacion: '' })
  return (
    <Card>
      <CardHeader title="Lecciones aprendidas" subtitle="Qué funcionó y qué mejorar: cualquiera del proyecto puede aportar, en cualquier momento."
        action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setAbierto(true)}>Agregar lección</Button>} />
      {q.isPending ? <div className="p-5"><Skeleton className="h-16" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : q.data.length === 0 ? <EmptyState icon={<Lightbulb className="size-6" />} title="Sin lecciones todavía" /> : (
          <ul className="divide-y divide-border">
            {q.data.map((l) => (
              <li key={l.id_leccion} className="flex items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm"><Badge tone={l.tipo === 'Acierto' ? 'ok' : 'warn'}>{l.tipo}</Badge><Badge>{l.categoria}</Badge>{l.descripcion}</p>
                  {l.recomendacion && <p className="mt-1 text-sm text-muted">Recomendación: {l.recomendacion}</p>}
                  <p className="mt-0.5 text-xs text-muted">{l.autor_nombre} · {formatDate(l.fecha)}</p>
                </div>
                {gestionaProyecto(p) && <IconButton label="Eliminar lección" onClick={() => eliminar.mutate({ id_proyecto: l.id_proyecto, id_leccion: l.id_leccion })}><Trash2 className="size-4" /></IconButton>}
              </li>
            ))}
          </ul>
        )}
      {abierto && (
        <Modal open onClose={() => setAbierto(false)} title="Nueva lección aprendida"
          footer={<>
            <Button onClick={() => setAbierto(false)} disabled={registrar.isPending}>Cancelar</Button>
            <Button variant="primary" disabled={!v.descripcion.trim()} loading={registrar.isPending} onClick={() => registrar.mutate(
              { tipo: v.tipo, categoria: v.categoria, descripcion: v.descripcion.trim(), recomendacion: emptyToNull(v.recomendacion.trim()) },
              { onSuccess: () => { toast.success('Lección registrada'); setAbierto(false); setV({ ...v, descripcion: '', recomendacion: '' }) } },
            )}>Agregar</Button>
          </>}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Tipo" value={v.tipo} onChange={(e) => setV({ ...v, tipo: e.target.value as TipoLeccion })}>{TIPOS_LECCION.map((t) => <option key={t}>{t}</option>)}</SelectField>
              <SelectField label="Tema" value={v.categoria} onChange={(e) => setV({ ...v, categoria: e.target.value as CategoriaRiesgo })}>{CATEGORIAS_RIESGO.map((t) => <option key={t}>{t}</option>)}</SelectField>
            </div>
            <TextArea label="Qué pasó" required rows={3} data-autofocus value={v.descripcion} onChange={(e) => setV({ ...v, descripcion: e.target.value })} />
            <TextArea label="Recomendación" rows={2} value={v.recomendacion} onChange={(e) => setV({ ...v, recomendacion: e.target.value })} />
            <FormError error={registrar.error} />
          </div>
        </Modal>
      )}
    </Card>
  )
}
