import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, CalendarDays, Check, Hourglass, Mail, Pencil, Phone, Plus, RotateCcw, Trash2, UserRound } from 'lucide-react'
import {
  useActualizarContrato, useContratosProyecto, useCrearContrato, useEliminarContrato, useHitos, usePagos, useProveedores, useUsuarios,
} from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { Card, ProgressBar, Table, Td, Th } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDate, formatMoney, num, todayISO } from '@/lib/format'
import { ESTADOS_FINALES, parteTarea, type ContratoProveedor, type PagoProveedor, type ProyectoDetalle } from '@/types/api'
import { EstadoPagoBadge } from './ProveedorChip'
import { ProveedorFormModal } from './ProveedorFormModal'

/** Proveedores del proyecto: su contrato, sus pagos y el avance de su trabajo. Viven en el proyecto de primer nivel;
 * desde un subproyecto se ven los del conjunto (solo lectura). Los gestiona quien gestiona el proyecto y ve costos. */
export function ProveedoresTab({ p }: { p: ProyectoDetalle }) {
  const { gestionaProyecto, veCostos } = usePermisos()
  const raiz = p.padre?.id_proyecto ?? p.id_proyecto
  const q = useContratosProyecto(p.id_proyecto)
  const gestiona = !p.padre && veCostos && gestionaProyecto(p) && !ESTADOS_FINALES.includes(p.estado_proyecto)
  const [form, setForm] = useState<{ contrato?: ContratoProveedor } | null>(null)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted">
          Empresas externas que trabajan en el proyecto con un contrato de monto fijo. Sus tareas se crean en cada parte del proyecto
          eligiendo «¿Quién la realiza?», con un supervisor interno que las actualiza. Cada pago se libera al aprobarse su entregable.
        </p>
        {gestiona && <Button variant="primary" size="sm" icon={<Plus className="size-4" />} onClick={() => setForm({})}>Agregar proveedor</Button>}
      </div>
      {p.padre && (
        <p className="rounded-lg border border-border bg-surface-2/50 px-4 py-2.5 text-sm text-muted">
          Los proveedores se registran en el proyecto conjunto{' '}
          <Link to={`/proyectos/${p.padre.id_proyecto}`} className="font-medium text-brand hover:underline">{p.padre.nombre_proyecto}</Link>;
          aquí se muestran para crear y seguir sus tareas.
        </p>
      )}

      {q.isPending ? <div className="space-y-4"><Skeleton className="h-48" /><Skeleton className="h-48" /></div>
        : q.isError ? <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
        : q.data.length === 0 ? (
          <Card>
            <EmptyState icon={<Building2 className="size-6" />} title="Sin proveedores"
              description="Si un proveedor externo también realiza actividades del proyecto, agrégalo con su contrato para asignarle tareas y controlar sus pagos."
              action={gestiona && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm({})}>Agregar proveedor</Button>} />
          </Card>
        ) : q.data.map((c) => (
          <ContratoCard key={c.id_contrato} contrato={c} idProyecto={raiz} gestiona={gestiona} onEditar={() => setForm({ contrato: c })} />
        ))}

      {form && <ContratoFormModal idProyecto={raiz} contrato={form.contrato} existentes={q.data ?? []} onClose={() => setForm(null)} />}
    </div>
  )
}

function ContratoCard({ contrato: c, idProyecto, gestiona, onEditar }: {
  contrato: ContratoProveedor; idProyecto: number; gestiona: boolean; onEditar: () => void
}) {
  const toast = useToast()
  const eliminar = useEliminarContrato(idProyecto)
  const [borrando, setBorrando] = useState(false)
  const [pago, setPago] = useState<{ pago?: PagoProveedor } | null>(null)
  const a = c.avance
  const veMontos = c.monto_total != null
  const pctPagado = veMontos && num(c.monto_total) > 0 ? (num(c.monto_pagado) / num(c.monto_total)) * 100 : 0

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
            <Building2 className="size-4 text-info" aria-hidden />{c.nombre_proveedor}
            {c.numero_contrato && <span className="text-sm font-normal text-muted">· Contrato {c.numero_contrato}</span>}
            {!c.proveedor_activo && <Badge>Inactivo</Badge>}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {(c.fecha_inicio || c.fecha_fin) && (
              <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" aria-hidden />{formatDate(c.fecha_inicio)} → {formatDate(c.fecha_fin)}</span>
            )}
            {c.nombre_responsable && <span className="inline-flex items-center gap-1"><UserRound className="size-3.5" aria-hidden />Administra: {c.nombre_responsable}</span>}
            {c.contacto_nombre && <span>Contacto: {c.contacto_nombre}</span>}
            {c.contacto_correo && <a href={`mailto:${c.contacto_correo}`} className="inline-flex items-center gap-1 hover:text-brand"><Mail className="size-3.5" aria-hidden />{c.contacto_correo}</a>}
            {c.contacto_telefono && <span className="inline-flex items-center gap-1"><Phone className="size-3.5" aria-hidden />{c.contacto_telefono}</span>}
          </p>
          {c.alcance && <p className="mt-2 max-w-3xl text-sm whitespace-pre-line text-muted">{c.alcance}</p>}
        </div>
        {gestiona && (
          <div className="flex gap-1">
            <IconButton label="Editar contrato" className="size-8" onClick={onEditar}><Pencil className="size-4" /></IconButton>
            <IconButton label="Quitar proveedor" className="size-8 hover:text-danger" onClick={() => setBorrando(true)}><Trash2 className="size-4" /></IconButton>
          </div>
        )}
      </div>

      <dl className={cn('grid grid-cols-2 gap-px border-b border-border bg-border', veMontos ? 'lg:grid-cols-6' : 'sm:grid-cols-3')}>
        <Kpi label="Avance de sus tareas" valor={a.tareas ? `${a.finalizadas}/${a.tareas}` : 'Sin tareas'} nota={a.tareas ? `${Math.round(num(a.porcentaje))} %` : undefined} />
        <Kpi label="Tareas vencidas" valor={String(a.vencidas)} tono={a.vencidas ? 'danger' : undefined} />
        <Kpi label="Entregables por aprobar" valor={String(a.entregables_pendientes)}
          nota={a.entregables_atrasados ? `${a.entregables_atrasados} atrasado(s)` : undefined} tono={a.entregables_atrasados ? 'danger' : undefined} />
        {veMontos && <>
          <Kpi label="Contrato" valor={formatMoney(c.monto_total)} destacado />
          <Kpi label="Pagado" valor={formatMoney(c.monto_pagado)} nota={`${Math.round(pctPagado)} %`} />
          <Kpi label="Liberado por pagar" valor={formatMoney(c.monto_liberado)} tono={num(c.monto_liberado) > 0 ? 'warn' : undefined} />
        </>}
      </dl>
      {veMontos && num(c.monto_total) > 0 && (
        <div className="border-b border-border px-5 py-3"><ProgressBar value={pctPagado} tone="ok" label={`Pagado ${Math.round(pctPagado)} % del contrato`} /></div>
      )}

      {a.esperando.length > 0 && (
        <div className="border-b border-border bg-warn-soft/50 px-5 py-3 text-sm">
          <p className="flex items-center gap-1.5 font-medium text-warn">
            <Hourglass className="size-4" aria-hidden />
            {a.esperando.length === 1 ? '1 tarea espera' : `${a.esperando.length} tareas esperan`} a que {c.nombre_proveedor} termine las suyas
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {a.esperando.map((t) => (
              <li key={t.id_tarea}>
                <Link to={`/proyectos/${t.id_proyecto}?tarea=${t.id_tarea}`} className="hover:text-brand hover:underline">{t.titulo}</Link>
                <span className="text-xs text-muted"> · {parteTarea(t)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="px-5 py-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-medium tracking-wide text-muted uppercase">Pagos</h3>
          {gestiona && (
            <Button size="sm" icon={<Plus className="size-3.5" />} disabled={num(c.monto_sin_programar) <= 0}
              title={num(c.monto_sin_programar) <= 0 ? 'Todo el contrato ya está dividido en pagos' : undefined}
              onClick={() => setPago({})}>Programar pago</Button>
          )}
        </div>
        {c.pagos.length === 0 ? (
          <p className="text-sm text-muted">
            Sin pagos programados. Divide el contrato en pagos por etapa de trabajo y liga cada uno al entregable que lo libera.
          </p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Concepto</Th><Th>Se libera con</Th><Th>Programado</Th>
                {veMontos && <Th className="text-right">Monto</Th>}
                <Th>Estado</Th>{gestiona && <Th><span className="sr-only">Acciones</span></Th>}
              </tr>
            </thead>
            <tbody>
              {c.pagos.map((x) => <FilaPago key={x.id_pago} pago={x} contrato={c} idProyecto={idProyecto} gestiona={gestiona} veMontos={veMontos}
                onEditar={() => setPago({ pago: x })} />)}
            </tbody>
          </Table>
        )}
        {veMontos && num(c.monto_sin_programar) > 0 && c.pagos.length > 0 && (
          <p className="mt-2 text-xs text-muted">Falta dividir en pagos: {formatMoney(c.monto_sin_programar)}.</p>
        )}
      </div>

      {pago && <PagoFormModal idProyecto={idProyecto} contrato={c} pago={pago.pago} onClose={() => setPago(null)} />}
      <ConfirmDialog open={borrando} danger title={`¿Quitar a ${c.nombre_proveedor} del proyecto?`} confirmLabel="Quitar"
        loading={eliminar.isPending} error={eliminar.error} onClose={() => { setBorrando(false); eliminar.reset() }}
        onConfirm={() => eliminar.mutate(c.id_contrato, { onSuccess: () => { toast.success('Proveedor quitado'); setBorrando(false) } })}>
        Se borran su contrato y sus pagos programados. No se puede si tiene tareas en el proyecto o pagos registrados.
      </ConfirmDialog>
    </Card>
  )
}

function FilaPago({ pago: x, contrato, idProyecto, gestiona, veMontos, onEditar }: {
  pago: PagoProveedor; contrato: ContratoProveedor; idProyecto: number; gestiona: boolean; veMontos: boolean; onEditar: () => void
}) {
  const toast = useToast()
  const { actualizar, eliminar } = usePagos(idProyecto, contrato.id_contrato)
  const [registrando, setRegistrando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  return (
    <tr>
      <Td><span className="font-medium">{x.concepto}</span></Td>
      <Td>
        {x.nombre_hito ? (
          <span className="text-sm">{x.nombre_hito} <span className="text-xs text-muted">· {x.estado_hito}</span></span>
        ) : <span className="text-xs text-muted">Sin entregable (liberado)</span>}
      </Td>
      <Td className="whitespace-nowrap text-muted tabular-nums">{formatDate(x.fecha_programada)}</Td>
      {veMontos && <Td className="text-right whitespace-nowrap tabular-nums">{formatMoney(x.monto)}</Td>}
      <Td>
        <EstadoPagoBadge estado={x.estado} />
        {x.fecha_pago && <span className="mt-0.5 block text-xs text-muted">{formatDate(x.fecha_pago)}{x.referencia ? ` · ${x.referencia}` : ''}</span>}
      </Td>
      {gestiona && (
        <Td>
          <div className="flex justify-end gap-1">
            {x.estado === 'Liberado' && <Button size="sm" icon={<Check className="size-3.5" />} onClick={() => setRegistrando(true)}>Registrar pago</Button>}
            {x.estado === 'Pagado' ? (
              <IconButton label="Deshacer el registro del pago" className="size-8" disabled={actualizar.isPending}
                onClick={() => actualizar.mutate({ id_pago: x.id_pago, fecha_pago: null }, {
                  onSuccess: () => toast.success('Registro deshecho'), onError: (e) => toast.error(e.message),
                })}>
                <RotateCcw className="size-3.5" />
              </IconButton>
            ) : <>
              <IconButton label="Editar pago" className="size-8" onClick={onEditar}><Pencil className="size-3.5" /></IconButton>
              <IconButton label="Eliminar pago" className="size-8 hover:text-danger" onClick={() => setBorrando(true)}><Trash2 className="size-3.5" /></IconButton>
            </>}
          </div>
          {registrando && <RegistrarPagoModal idProyecto={idProyecto} contrato={contrato} pago={x} onClose={() => setRegistrando(false)} />}
          <ConfirmDialog open={borrando} danger title={`¿Eliminar el pago «${x.concepto}»?`} confirmLabel="Eliminar"
            loading={eliminar.isPending} error={eliminar.error} onClose={() => { setBorrando(false); eliminar.reset() }}
            onConfirm={() => eliminar.mutate(x.id_pago, { onSuccess: () => { toast.success('Pago eliminado'); setBorrando(false) } })}>
            Su monto vuelve a quedar sin programar.
          </ConfirmDialog>
        </Td>
      )}
    </tr>
  )
}

function ContratoFormModal({ idProyecto, contrato, existentes, onClose }: {
  idProyecto: number; contrato?: ContratoProveedor; existentes: ContratoProveedor[]; onClose: () => void
}) {
  const formId = useId()
  const toast = useToast()
  const crear = useCrearContrato(idProyecto)
  const actualizar = useActualizarContrato(idProyecto)
  const mutation = contrato ? actualizar : crear
  const proveedores = useProveedores({ activo: true })
  const personas = useUsuarios({ activo: true, tipo_recurso: 'Interno', limit: 200 })
  const { gestionaEquipo } = usePermisos()
  const [nuevo, setNuevo] = useState(false)
  const [f, setF] = useState({
    id_proveedor: contrato ? String(contrato.id_proveedor) : '',
    numero_contrato: contrato?.numero_contrato ?? '',
    monto_total: contrato?.monto_total != null ? String(num(contrato.monto_total)) : '',
    fecha_inicio: contrato?.fecha_inicio ?? '',
    fecha_fin: contrato?.fecha_fin ?? '',
    id_responsable: contrato?.id_responsable != null ? String(contrato.id_responsable) : '',
    alcance: contrato?.alcance ?? '',
  })
  const [intentado, setIntentado] = useState(false)
  const campo = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) })
  const contratados = new Set(existentes.map((c) => c.id_proveedor))
  const disponibles = (proveedores.data ?? []).filter((p) => !contratados.has(p.id_proveedor))
  const programado = num(contrato?.monto_programado)
  const errores = {
    id_proveedor: !contrato && !f.id_proveedor ? 'Elige el proveedor' : undefined,
    monto_total: f.monto_total === '' ? 'Obligatorio' : Number(f.monto_total) < 0 ? 'No puede ser negativo'
      : contrato && Number(f.monto_total) < programado ? `No puede ser menor que sus pagos (${formatMoney(programado)})` : undefined,
    fecha_fin: f.fecha_inicio && f.fecha_fin && f.fecha_fin < f.fecha_inicio ? 'No puede ser anterior al inicio' : undefined,
  }

  const guardar = () => {
    setIntentado(true)
    if (Object.values(errores).some(Boolean)) return
    const body = {
      numero_contrato: f.numero_contrato.trim() || null,
      monto_total: f.monto_total,
      fecha_inicio: f.fecha_inicio || null,
      fecha_fin: f.fecha_fin || null,
      id_responsable: f.id_responsable ? Number(f.id_responsable) : null,
      alcance: f.alcance.trim() || null,
    }
    const listo = () => { toast.success(contrato ? 'Contrato actualizado' : 'Proveedor agregado al proyecto'); onClose() }
    if (contrato) actualizar.mutate({ id_contrato: contrato.id_contrato, ...body }, { onSuccess: listo })
    else crear.mutate({ id_proveedor: Number(f.id_proveedor), ...body }, { onSuccess: listo })
  }

  return (
    <>
      <Modal open={!nuevo} onClose={onClose} title={contrato ? `Contrato de ${contrato.nombre_proveedor}` : 'Agregar proveedor al proyecto'}
        description="El monto es fijo y se libera en pagos. Las tareas del proveedor no llevan horas: su costo es el contrato."
        footer={<>
          <Button onClick={onClose} disabled={mutation.isPending}>Cancelar</Button>
          <Button variant="primary" type="submit" form={formId} loading={mutation.isPending}>{contrato ? 'Guardar' : 'Agregar'}</Button>
        </>}>
        <form id={formId} noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); guardar() }}>
          {!contrato && (
            <div>
              <SelectField key={`p-${disponibles.length}`} label="Proveedor" required error={intentado ? errores.id_proveedor : undefined}
                hint={disponibles.length === 0 && !proveedores.isPending ? 'No hay proveedores disponibles en el catálogo.' : undefined}
                {...campo('id_proveedor')}>
                <option value="">Selecciona…</option>
                {disponibles.map((p) => <option key={p.id_proveedor} value={p.id_proveedor}>{p.nombre}</option>)}
              </SelectField>
              {gestionaEquipo && (
                <button type="button" onClick={() => setNuevo(true)} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                  <Plus className="size-3.5" aria-hidden />Registrar un proveedor nuevo
                </button>
              )}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Monto total (MXN)" type="number" min={0} step="0.01" required error={intentado ? errores.monto_total : undefined}
              {...campo('monto_total')} />
            <TextField label="Número de contrato" maxLength={50} {...campo('numero_contrato')} />
            <TextField label="Inicio" type="date" {...campo('fecha_inicio')} />
            <TextField label="Fin" type="date" min={f.fecha_inicio || undefined} error={intentado ? errores.fecha_fin : undefined} {...campo('fecha_fin')} />
          </div>
          <SelectField key={`r-${personas.data?.length}`} label="Administra el contrato" hint="Persona de la DTI que da seguimiento al proveedor."
            {...campo('id_responsable')}>
            <option value="">Sin definir</option>
            {personas.data?.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}</option>)}
          </SelectField>
          <TextArea label="Alcance" rows={3} maxLength={4000} placeholder="Qué entrega el proveedor según el contrato" {...campo('alcance')} />
          <FormError error={mutation.error} />
        </form>
      </Modal>
      {nuevo && (
        <ProveedorFormModal onClose={() => setNuevo(false)} onGuardado={(p) => setF((x) => ({ ...x, id_proveedor: String(p.id_proveedor) }))} />
      )}
    </>
  )
}

function PagoFormModal({ idProyecto, contrato, pago, onClose }: {
  idProyecto: number; contrato: ContratoProveedor; pago?: PagoProveedor; onClose: () => void
}) {
  const formId = useId()
  const toast = useToast()
  const { crear, actualizar } = usePagos(idProyecto, contrato.id_contrato)
  const mutation = pago ? actualizar : crear
  // Del conjunto: incluye los entregables de todos sus subproyectos.
  const hitos = useHitos(idProyecto)
  const [f, setF] = useState({
    concepto: pago?.concepto ?? '',
    monto: pago?.monto != null ? String(num(pago.monto)) : '',
    id_hito: pago?.id_hito != null ? String(pago.id_hito) : '',
    fecha_programada: pago?.fecha_programada ?? '',
  })
  const [intentado, setIntentado] = useState(false)
  const campo = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) })
  const disponible = num(contrato.monto_sin_programar) + num(pago?.monto)
  const errores = {
    concepto: !f.concepto.trim() ? 'Obligatorio' : undefined,
    monto: f.monto === '' ? 'Obligatorio' : !(Number(f.monto) > 0) ? 'Debe ser mayor que cero'
      : Number(f.monto) > disponible ? `Excede el contrato: quedan ${formatMoney(disponible)}` : undefined,
  }

  const guardar = () => {
    setIntentado(true)
    if (Object.values(errores).some(Boolean)) return
    const body = {
      concepto: f.concepto.trim(), monto: f.monto, id_hito: f.id_hito ? Number(f.id_hito) : null, fecha_programada: f.fecha_programada || null,
    }
    const listo = () => { toast.success(pago ? 'Pago actualizado' : 'Pago programado'); onClose() }
    if (pago) actualizar.mutate({ id_pago: pago.id_pago, ...body }, { onSuccess: listo })
    else crear.mutate(body, { onSuccess: listo })
  }

  return (
    <Modal open onClose={onClose} title={pago ? 'Editar pago' : `Programar pago a ${contrato.nombre_proveedor}`}
      description="Liga el pago al entregable de esa etapa de trabajo: se libera cuando se aprueba. Sin entregable (p. ej. un anticipo) queda liberado."
      footer={<>
        <Button onClick={onClose} disabled={mutation.isPending}>Cancelar</Button>
        <Button variant="primary" type="submit" form={formId} loading={mutation.isPending}>{pago ? 'Guardar' : 'Programar'}</Button>
      </>}>
      <form id={formId} noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); guardar() }}>
        <TextField label="Concepto" required maxLength={200} data-autofocus placeholder="p. ej. Etapa 2 · Migración de datos"
          error={intentado ? errores.concepto : undefined} {...campo('concepto')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Monto (MXN)" type="number" min={0} step="0.01" required hint={`Disponible: ${formatMoney(disponible)}`}
            error={intentado ? errores.monto : undefined} {...campo('monto')} />
          <TextField label="Fecha programada" type="date" {...campo('fecha_programada')} />
        </div>
        <SelectField key={`h-${hitos.data?.length}`} label="Se libera al aprobar"
          hint={hitos.data?.length === 0 ? 'El proyecto aún no tiene entregables: créalos en Hitos y entregables (o en la tarea del proveedor).' : undefined}
          {...campo('id_hito')}>
          <option value="">Sin entregable (liberado desde ahora)</option>
          {hitos.data?.map((h) => (
            <option key={h.id_hito} value={h.id_hito}>
              {h.nombre_entregable}{h.titulo_tarea ? ` · tarea «${h.titulo_tarea}»` : ''}{h.departamento ? ` · ${h.departamento}` : ''} · {h.estado_hito}
            </option>
          ))}
        </SelectField>
        <FormError error={mutation.error} />
      </form>
    </Modal>
  )
}

function RegistrarPagoModal({ idProyecto, contrato, pago, onClose }: {
  idProyecto: number; contrato: ContratoProveedor; pago: PagoProveedor; onClose: () => void
}) {
  const formId = useId()
  const toast = useToast()
  const { actualizar } = usePagos(idProyecto, contrato.id_contrato)
  const [fecha, setFecha] = useState(todayISO())
  const [referencia, setReferencia] = useState('')
  return (
    <Modal open onClose={onClose} size="sm" title="Registrar pago"
      description={`«${pago.concepto}» a ${contrato.nombre_proveedor}${pago.monto != null ? ` por ${formatMoney(pago.monto)}` : ''}.`}
      footer={<>
        <Button onClick={onClose} disabled={actualizar.isPending}>Cancelar</Button>
        <Button variant="primary" type="submit" form={formId} loading={actualizar.isPending}>Registrar</Button>
      </>}>
      <form id={formId} noValidate className="space-y-4" onSubmit={(e) => {
        e.preventDefault()
        actualizar.mutate({ id_pago: pago.id_pago, fecha_pago: fecha, referencia: referencia.trim() || null }, {
          onSuccess: () => { toast.success('Pago registrado'); onClose() },
        })
      }}>
        <TextField label="Fecha de pago" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
        <TextField label="Referencia" maxLength={100} placeholder="Factura, folio o transferencia" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
        <FormError error={actualizar.error} />
      </form>
    </Modal>
  )
}

function Kpi({ label, valor, nota, destacado, tono }: { label: string; valor: string; nota?: string; destacado?: boolean; tono?: 'danger' | 'warn' }) {
  return (
    <div className="bg-surface px-5 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cn('mt-0.5 text-lg font-semibold tabular-nums', destacado && 'text-brand', tono === 'danger' && 'text-danger', tono === 'warn' && 'text-warn')}>{valor}</dd>
      {nota && <dd className="text-xs text-muted">{nota}</dd>}
    </div>
  )
}
