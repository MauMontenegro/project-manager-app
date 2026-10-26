import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, Flag, Package, Pencil, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react'
import { useActualizarHito, useCrearHito, useEliminarHito, useEstadoHito, useHitos, useProyecto } from '@/api/hooks'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { Card, CardHeader, ProgressBar } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { emptyToNull, formatDate, formatDateTime, todayISO } from '@/lib/format'
import {
  ESTADOS_FINALES, TIPOS_HITO, type EstadoHito, type Etapa, type Hito, type ProyectoDetalle, type Tarea, type TipoHito,
} from '@/types/api'

const tonoEstado = { Pendiente: 'neutral', Entregado: 'info', Aprobado: 'ok', Rechazado: 'danger' } as const
/** Un hito (punto de control) se "cumple"; un entregable se "entrega". */
const etiquetaEstado = (h: Pick<Hito, 'tipo' | 'estado_hito'>) =>
  h.estado_hito === 'Entregado' ? (h.tipo === 'Hito' ? 'Cumplido · por validar' : 'Entregado · por validar') : h.estado_hito

export function HitoEstadoBadge({ hito }: { hito: Pick<Hito, 'tipo' | 'estado_hito' | 'atrasado'> }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={tonoEstado[hito.estado_hito]} dot>{etiquetaEstado(hito)}</Badge>
      {hito.atrasado && <Badge tone="danger">Atrasado</Badge>}
    </span>
  )
}

export const IconoHito = ({ tipo, className }: { tipo: TipoHito; className?: string }) =>
  tipo === 'Hito'
    ? <Flag className={cn('size-4 text-warn', className)} aria-label="Hito" />
    : <Package className={cn('size-4 text-info', className)} aria-label="Entregable" />

/** Contador compacto para tareas y etapas: "◆ aprobados/total". */
export function ContadorHitos({ total, aprobados, className }: { total: number; aprobados: number; className?: string }) {
  if (!total) return null
  return (
    <span title={`${aprobados} de ${total} hitos/entregables aprobados`}
      className={cn('inline-flex items-center gap-0.5 text-xs tabular-nums', aprobados === total ? 'text-ok' : 'text-muted', className)}>
      <Package className="size-3.5" aria-hidden />{aprobados}/{total}
    </span>
  )
}

interface Permisos {
  /** Quien gestiona el proyecto del hito: crea, edita, borra, entrega, revisa (en nombre del PO) y reabre. */
  gestiona: boolean
  /** El Product Owner del proyecto (persona del sistema): aprueba o rechaza. */
  esPO: boolean
  /** El proyecto ya está cerrado: solo lectura. */
  cerrado: boolean
}

function usePermisosHitos(p: Pick<ProyectoDetalle, 'lider_id' | 'es_conjunto' | 'departamento' | 'product_owner_id' | 'estado_proyecto'>): Permisos {
  const { gestionaProyecto } = usePermisos()
  const { sesion } = useAuth()
  return {
    gestiona: gestionaProyecto(p),
    esPO: p.product_owner_id != null && sesion?.id_usuario === p.product_owner_id,
    cerrado: ESTADOS_FINALES.includes(p.estado_proyecto),
  }
}

type Accion = { tipo: 'entregar' | 'aprobar' | 'rechazar'; hito: Hito }

/** Lista de hitos con sus acciones según el estado y quién mira. `soloLectura`: los de otra parte de un conjunto. */
export function ListaHitos({ hitos, permisos, idProyecto, mostrarAmbito = true, soloLectura, onEditar }: {
  hitos: Hito[]
  permisos: Permisos
  idProyecto: number
  mostrarAmbito?: boolean
  soloLectura?: (h: Hito) => boolean
  onEditar?: (h: Hito) => void
}) {
  const { esYo } = usePermisos()
  const toast = useToast()
  const estado = useEstadoHito(idProyecto)
  const eliminar = useEliminarHito(idProyecto)
  const [accion, setAccion] = useState<Accion | null>(null)
  const [borrando, setBorrando] = useState<Hito | null>(null)
  const { gestiona, esPO, cerrado } = permisos

  return (
    <>
      <ul className="divide-y divide-border">
        {hitos.map((h) => {
          const lectura = cerrado || !!soloLectura?.(h)
          const entrega = !lectura && (gestiona || (h.id_responsable != null && esYo(h.id_responsable)))
            && (h.estado_hito === 'Pendiente' || h.estado_hito === 'Rechazado')
          const revisa = !lectura && (esPO || gestiona) && h.estado_hito === 'Entregado'
          const enNombre = revisa && !esPO ? ' (en nombre del Product Owner)' : ''
          return (
            <li key={h.id_hito} className="flex flex-wrap items-start gap-x-3 gap-y-2 px-5 py-3">
              <IconoHito tipo={h.tipo} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1 basis-56">
                <p className="text-sm font-medium">{h.nombre_entregable}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  <span className={cn('tabular-nums', h.atrasado && 'font-medium text-danger')}>
                    {h.fecha_comprometida ? `Para el ${formatDate(h.fecha_comprometida)}` : 'Sin fecha'}
                  </span>
                  {mostrarAmbito && h.titulo_tarea && <span>· Tarea: {h.titulo_tarea}</span>}
                  {h.fecha_entrega_real && <span>· {h.tipo === 'Hito' ? 'Cumplido' : 'Entregado'} el {formatDate(h.fecha_entrega_real)}</span>}
                  {h.url_evidencia && (
                    <a href={h.url_evidencia} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-brand hover:underline">
                      · Evidencia <ExternalLink className="size-3" aria-hidden />
                    </a>
                  )}
                </p>
                {h.descripcion && <p className="mt-1 text-sm whitespace-pre-line text-muted">{h.descripcion}</p>}
                {h.comentario_revision && (
                  <p className={cn('mt-1.5 rounded-md px-2 py-1 text-xs', h.estado_hito === 'Rechazado' ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-muted')}>
                    <span className="font-medium">{h.revisado_por_nombre}</span> · {formatDateTime(h.fecha_revision)}: {h.comentario_revision}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <HitoEstadoBadge hito={h} />
                {entrega && (
                  <Button size="sm" icon={<Send className="size-3.5" />} onClick={() => setAccion({ tipo: 'entregar', hito: h })}>
                    {h.tipo === 'Hito' ? 'Marcar cumplido' : h.estado_hito === 'Rechazado' ? 'Volver a entregar' : 'Entregar'}
                  </Button>
                )}
                {revisa && <>
                  <Button size="sm" variant="primary" icon={<Check className="size-3.5" />} title={`Aprobar${enNombre}`}
                    onClick={() => setAccion({ tipo: 'aprobar', hito: h })}>Aprobar</Button>
                  <Button size="sm" icon={<X className="size-3.5" />} title={`Rechazar${enNombre}`}
                    onClick={() => setAccion({ tipo: 'rechazar', hito: h })}>Rechazar</Button>
                </>}
                {!lectura && gestiona && <>
                  {h.estado_hito !== 'Pendiente' && (
                    <IconButton label="Reabrir (vuelve a Pendiente)" className="size-8" disabled={estado.isPending}
                      onClick={() => estado.mutate({ id_hito: h.id_hito, estado: 'Pendiente' }, { onSuccess: () => toast.success('Reabierto') })}>
                      <RotateCcw className="size-3.5" />
                    </IconButton>
                  )}
                  {onEditar && <IconButton label="Editar" className="size-8" onClick={() => onEditar(h)}><Pencil className="size-3.5" /></IconButton>}
                  <IconButton label="Eliminar" className="size-8 hover:text-danger" onClick={() => setBorrando(h)}><Trash2 className="size-3.5" /></IconButton>
                </>}
              </div>
            </li>
          )
        })}
      </ul>
      {accion && <AccionHitoModal accion={accion} idProyecto={idProyecto} enNombre={!esPO} onClose={() => setAccion(null)} />}
      {borrando && (
        <ConfirmDialog open title="Eliminar" confirmLabel="Eliminar" danger loading={eliminar.isPending} error={eliminar.error}
          onClose={() => { eliminar.reset(); setBorrando(null) }}
          onConfirm={() => eliminar.mutate(borrando.id_hito, { onSuccess: () => { toast.success('Eliminado'); setBorrando(null) } })}>
          <p>Se eliminará <strong className="text-fg">“{borrando.nombre_entregable}”</strong> con su historial de revisión.</p>
        </ConfirmDialog>
      )}
    </>
  )
}

/** Entregar (con evidencia y fecha) o revisar (aprobar con comentario opcional; rechazar exige comentario). */
function AccionHitoModal({ accion, idProyecto, enNombre, onClose }: {
  accion: Accion; idProyecto: number; enNombre: boolean; onClose: () => void
}) {
  const toast = useToast()
  const estado = useEstadoHito(idProyecto)
  const { tipo, hito } = accion
  const [url, setUrl] = useState(hito.url_evidencia ?? '')
  const [fecha, setFecha] = useState(todayISO())
  const [comentario, setComentario] = useState('')
  const faltaComentario = tipo === 'rechazar' && !comentario.trim()
  const titulo = tipo === 'entregar' ? (hito.tipo === 'Hito' ? 'Marcar hito como cumplido' : 'Entregar') : tipo === 'aprobar' ? 'Aprobar' : 'Rechazar'

  const enviar = () => {
    if (faltaComentario) return
    const nuevo: EstadoHito = tipo === 'entregar' ? 'Entregado' : tipo === 'aprobar' ? 'Aprobado' : 'Rechazado'
    estado.mutate({
      id_hito: hito.id_hito, estado: nuevo,
      ...(tipo === 'entregar' ? { url_evidencia: url.trim(), fecha_entrega_real: fecha || null } : { comentario: emptyToNull(comentario.trim()) }),
    }, {
      onSuccess: () => {
        toast.success(tipo === 'entregar' ? 'Listo: queda por validar del Product Owner' : tipo === 'aprobar' ? 'Aprobado' : 'Rechazado')
        onClose()
      },
    })
  }

  return (
    <Modal open onClose={onClose} size="sm" title={titulo} description={hito.nombre_entregable}
      footer={<>
        <Button onClick={onClose} disabled={estado.isPending}>Cancelar</Button>
        <Button variant={tipo === 'rechazar' ? 'danger' : 'primary'} loading={estado.isPending} disabled={faltaComentario} onClick={enviar}>{titulo}</Button>
      </>}>
      <div className="space-y-4">
        {tipo === 'entregar' ? <>
          <TextField type="url" label="Enlace a la evidencia" placeholder="https://… (documento, carpeta, demo)" maxLength={500}
            value={url} onChange={(e) => setUrl(e.target.value)} hint="Opcional, pero ayuda al Product Owner a validarlo." />
          <TextField type="date" label="Fecha de entrega" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </> : (
          <TextArea label={tipo === 'rechazar' ? 'Motivo del rechazo' : 'Comentario'} required={tipo === 'rechazar'} rows={3}
            placeholder={tipo === 'rechazar' ? 'Qué falta o qué hay que corregir' : 'Opcional'}
            value={comentario} onChange={(e) => setComentario(e.target.value)} />
        )}
        {tipo !== 'entregar' && enNombre && (
          <p className="text-xs text-muted">Lo registras en nombre del Product Owner; quedará tu nombre como revisor.</p>
        )}
        {hito.url_evidencia && tipo !== 'entregar' && (
          <a href={hito.url_evidencia} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-brand hover:underline">
            Ver evidencia <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
        <FormError error={estado.error} />
      </div>
    </Modal>
  )
}

/** Alta o edición. El ámbito (proyecto, etapa o tarea) se elige al crear y ya no cambia. */
export function HitoFormModal({ idProyecto, etapas, tareas, hito, inicial, onClose }: {
  idProyecto: number
  etapas: Etapa[]
  tareas: Tarea[]
  hito?: Hito
  /** Ámbito preseleccionado: `e:ID` (etapa) o `t:ID` (tarea); vacío = del proyecto. */
  inicial?: string
  onClose: () => void
}) {
  const toast = useToast()
  const crear = useCrearHito(idProyecto)
  const actualizar = useActualizarHito(idProyecto)
  const mutation = hito ? actualizar : crear
  const [tipo, setTipo] = useState<TipoHito>(hito?.tipo ?? 'Entregable')
  const [nombre, setNombre] = useState(hito?.nombre_entregable ?? '')
  const [descripcion, setDescripcion] = useState(hito?.descripcion ?? '')
  const [ambito, setAmbito] = useState(hito ? (hito.id_tarea ? `t:${hito.id_tarea}` : hito.id_etapa ? `e:${hito.id_etapa}` : '') : inicial ?? '')
  const [fecha, setFecha] = useState(hito?.fecha_comprometida ?? '')
  const [intentado, setIntentado] = useState(false)
  const [clase, id] = ambito.split(':')
  const tarea = clase === 't' ? tareas.find((t) => t.id_tarea === Number(id)) : undefined
  const etapa = clase === 'e' ? etapas.find((e) => e.id_etapa === Number(id)) : undefined
  // Sin fecha propia toma la de su tarea o etapa: un hito sin ninguna no se puede guardar.
  const fechaHeredada = tarea?.fecha_fin ?? etapa?.fecha_fin_est ?? null
  const faltaFecha = tipo === 'Hito' && !fecha && !fechaHeredada

  const guardar = () => {
    setIntentado(true)
    if (!nombre.trim() || faltaFecha) return
    const comun = { tipo, nombre_entregable: nombre.trim(), descripcion: emptyToNull(descripcion.trim()), fecha_comprometida: fecha || null }
    const done = () => { toast.success(hito ? 'Cambios guardados' : `${tipo} agregado`); onClose() }
    if (hito) return actualizar.mutate({ id_hito: hito.id_hito, ...comun }, { onSuccess: done })
    crear.mutate({ ...comun, id_etapa: etapa?.id_etapa ?? null, id_tarea: tarea?.id_tarea ?? null }, { onSuccess: done })
  }

  return (
    <Modal open onClose={onClose} title={hito ? `Editar ${hito.tipo.toLowerCase()}` : 'Nuevo hito o entregable'}
      footer={<>
        <Button onClick={onClose} disabled={mutation.isPending}>Cancelar</Button>
        <Button variant="primary" loading={mutation.isPending} onClick={guardar}>{hito ? 'Guardar' : 'Agregar'}</Button>
      </>}>
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-2 gap-2">
          {TIPOS_HITO.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
              className={cn('flex items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors',
                tipo === t ? 'border-brand bg-brand-soft' : 'border-border hover:border-border-strong')}>
              <IconoHito tipo={t} className="mt-0.5 shrink-0" />
              <span>
                <span className={cn('block text-sm font-medium', tipo === t && 'text-brand')}>{t}</span>
                <span className="block text-xs text-muted">
                  {t === 'Hito' ? 'Punto de control con fecha (p. ej. “Arranque en producción”).' : 'Producto concreto que valida el Product Owner (documento, módulo, reporte).'}
                </span>
              </span>
            </button>
          ))}
        </div>
        <TextField label="Nombre" required maxLength={200} data-autofocus value={nombre} onChange={(e) => setNombre(e.target.value)}
          placeholder={tipo === 'Hito' ? 'p. ej. Arranque en producción' : 'p. ej. Documento de requerimientos firmado'}
          error={intentado && !nombre.trim() ? 'Este campo es obligatorio' : undefined} />
        <SelectField label="Pertenece a" value={ambito} disabled={!!hito} onChange={(e) => setAmbito(e.target.value)}
          hint={hito ? 'No se puede cambiar; si hace falta, elimínalo y créalo de nuevo.' : 'Del proyecto en general, de una etapa o de una tarea concreta.'}>
          <option value="">Todo el proyecto</option>
          {etapas.length > 0 && (
            <optgroup label="Etapa">
              {etapas.map((e) => <option key={e.id_etapa} value={`e:${e.id_etapa}`}>{e.orden_secuencia}. {e.nombre_etapa}</option>)}
            </optgroup>
          )}
          {etapas.map((e) => {
            const deEtapa = tareas.filter((t) => t.id_etapa === e.id_etapa)
            return deEtapa.length > 0 && (
              <optgroup key={e.id_etapa} label={`Tareas · ${e.nombre_etapa}`}>
                {deEtapa.map((t) => <option key={t.id_tarea} value={`t:${t.id_tarea}`}>{t.titulo}</option>)}
              </optgroup>
            )
          })}
          {tareas.some((t) => t.id_etapa == null) && (
            <optgroup label="Tareas generales">
              {tareas.filter((t) => t.id_etapa == null).map((t) => <option key={t.id_tarea} value={`t:${t.id_tarea}`}>{t.titulo}</option>)}
            </optgroup>
          )}
        </SelectField>
        <TextField type="date" label="Fecha comprometida" required={tipo === 'Hito'} value={fecha} onChange={(e) => setFecha(e.target.value)}
          error={intentado && faltaFecha ? 'Un hito necesita fecha' : undefined}
          hint={!fecha && fechaHeredada ? `Vacía: toma la de su ${tarea ? 'tarea' : 'etapa'} (${formatDate(fechaHeredada)}).` : undefined} />
        <TextArea label="Descripción o criterios de aceptación" rows={3} value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
          placeholder="Qué debe cumplir para darse por bueno" />
        <FormError error={mutation.error} />
      </div>
    </Modal>
  )
}

const resumir = (hitos: Hito[]) => ({
  total: hitos.length,
  aprobados: hitos.filter((h) => h.estado_hito === 'Aprobado').length,
  porValidar: hitos.filter((h) => h.estado_hito === 'Entregado').length,
  atrasados: hitos.filter((h) => h.atrasado).length,
  rechazados: hitos.filter((h) => h.estado_hito === 'Rechazado').length,
})

/** Pestaña del proyecto: avance de aprobación, aviso al Product Owner y la lista agrupada por etapa (o, en un
 * conjunto, por departamento). */
export function HitosTab({ p, etapas, tareas }: { p: ProyectoDetalle; etapas: Etapa[]; tareas: Tarea[] }) {
  const q = useHitos(p.id_proyecto)
  const permisos = usePermisosHitos(p)
  const [creando, setCreando] = useState<string | null>(null)
  const [editando, setEditando] = useState<Hito | null>(null)
  const [filtro, setFiltro] = useState<'todos' | 'abiertos' | 'por-validar' | 'atrasados'>('todos')
  const propias = tareas.filter((t) => t.id_proyecto === p.id_proyecto)
  const puedeCrear = permisos.gestiona && !permisos.cerrado

  if (q.isPending) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>

  const r = resumir(q.data)
  const lista = q.data.filter((h) =>
    filtro === 'abiertos' ? h.estado_hito !== 'Aprobado'
      : filtro === 'por-validar' ? h.estado_hito === 'Entregado'
      : filtro === 'atrasados' ? h.atrasado : true)
  const grupos: Array<{ clave: string; titulo: string; nuevo?: string; hitos: Hito[] }> = p.es_conjunto
    ? [
        { clave: 'g', titulo: 'Generales del proyecto', nuevo: '', hitos: lista.filter((h) => h.id_proyecto === p.id_proyecto) },
        ...p.subproyectos.map((s) => ({ clave: `s-${s.id_proyecto}`, titulo: s.departamento ?? s.nombre_proyecto, hitos: lista.filter((h) => h.id_proyecto === s.id_proyecto) })),
      ]
    : [
        { clave: 'p', titulo: 'Del proyecto', nuevo: '', hitos: lista.filter((h) => h.id_etapa == null) },
        ...etapas.map((e) => ({
          clave: `e-${e.id_etapa}`, titulo: `${e.orden_secuencia}. ${e.nombre_etapa}`, nuevo: `e:${e.id_etapa}`,
          hitos: lista.filter((h) => h.id_etapa === e.id_etapa),
        })),
      ]

  return (
    <div className="space-y-4">
      {permisos.esPO && r.porValidar > 0 && (
        <button type="button" onClick={() => setFiltro('por-validar')}
          className="flex w-full items-center gap-2 rounded-lg border border-info/30 bg-info-soft px-4 py-2.5 text-left text-sm text-info">
          <Package className="size-4 shrink-0" aria-hidden />
          Eres el Product Owner: tienes {r.porValidar} {r.porValidar === 1 ? 'entrega por validar' : 'entregas por validar'}. <span className="font-medium underline">Revisar</span>
        </button>
      )}

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-48 flex-1">
            <div className="mb-1.5 flex items-baseline justify-between text-sm">
              <span className="font-medium">Aprobados por el Product Owner</span>
              <span className="tabular-nums text-muted">{r.aprobados} de {r.total}</span>
            </div>
            <ProgressBar label="Hitos y entregables aprobados" value={r.total ? (r.aprobados / r.total) * 100 : 0} tone={r.atrasados ? 'warn' : 'ok'} />
          </div>
          <div role="group" aria-label="Filtrar" className="flex flex-wrap gap-1">
            {([
              ['todos', 'Todos', r.total], ['abiertos', 'Sin aprobar', r.total - r.aprobados],
              ['por-validar', 'Por validar', r.porValidar], ['atrasados', 'Atrasados', r.atrasados],
            ] as const).map(([id, label, n]) => (
              <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}
                className={cn('rounded-full border px-3 py-1 text-xs font-medium tabular-nums transition-colors',
                  filtro === id ? 'border-brand bg-brand-soft text-brand' : 'border-border text-muted hover:text-fg',
                  id === 'atrasados' && n > 0 && filtro !== id && 'text-danger')}>
                {label} · {n}
              </button>
            ))}
          </div>
          {puedeCrear && <Button variant="primary" size="sm" icon={<Plus className="size-4" />} onClick={() => setCreando('')}>Nuevo</Button>}
        </div>
        {p.product_owner_id == null && !p.product_owner_nombre && (
          <p className="mt-3 text-xs text-warn">El proyecto aún no tiene Product Owner: defínelo en “Editar” para saber quién valida las entregas.</p>
        )}
      </Card>

      {q.data.length === 0 ? (
        <Card>
          <EmptyState icon={<Package className="size-6" />} title="Sin hitos ni entregables"
            description="Define los puntos de control y los productos que el Product Owner debe validar, del proyecto, de cada etapa o de tareas concretas."
            action={puedeCrear && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreando('')}>Agregar el primero</Button>} />
        </Card>
      ) : grupos.filter((g) => g.hitos.length > 0 || (filtro === 'todos' && puedeCrear && g.nuevo !== undefined)).map((g) => (
        <Card key={g.clave}>
          <CardHeader title={g.titulo}
            subtitle={g.hitos.length ? `${resumir(g.hitos).aprobados} de ${g.hitos.length} aprobados` : undefined}
            action={puedeCrear && g.nuevo !== undefined && (
              <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setCreando(g.nuevo!)}>Agregar</Button>
            )} />
          {g.hitos.length === 0 ? <p className="px-5 py-3 text-sm text-muted">Sin hitos ni entregables.</p> : (
            <ListaHitos hitos={g.hitos} permisos={permisos} idProyecto={p.id_proyecto} onEditar={setEditando}
              soloLectura={(h) => h.id_proyecto !== p.id_proyecto} />
          )}
          {p.es_conjunto && g.clave.startsWith('s-') && (
            <p className="border-t border-border px-5 py-2 text-xs text-muted">
              Se gestionan en <Link to={`/proyectos/${g.clave.slice(2)}?tab=hitos`} className="text-brand hover:underline">su subproyecto</Link>.
            </p>
          )}
        </Card>
      ))}

      {creando !== null && <HitoFormModal idProyecto={p.id_proyecto} etapas={etapas} tareas={propias} inicial={creando} onClose={() => setCreando(null)} />}
      {editando && <HitoFormModal idProyecto={p.id_proyecto} etapas={etapas} tareas={propias} hito={editando} onClose={() => setEditando(null)} />}
    </div>
  )
}

/** Sección del detalle de una tarea de proyecto: sus entregables, con entrega para la persona asignada. */
export function HitosDeTarea({ tarea }: { tarea: Tarea & { id_proyecto: number } }) {
  const proyecto = useProyecto(tarea.id_proyecto)
  return proyecto.data ? <HitosDeTareaEn tarea={tarea} proyecto={proyecto.data} /> : null
}

function HitosDeTareaEn({ tarea, proyecto }: { tarea: Tarea; proyecto: ProyectoDetalle }) {
  const q = useHitos(proyecto.id_proyecto)
  const permisos = usePermisosHitos(proyecto)
  const [creando, setCreando] = useState(false)
  const hitos = q.data?.filter((h) => h.id_tarea === tarea.id_tarea) ?? []
  const puedeCrear = permisos.gestiona && !permisos.cerrado
  if (!hitos.length && !puedeCrear) return null

  return (
    <Seccion titulo="Entregables" accion={puedeCrear && (
      <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setCreando(true)}>Agregar</Button>
    )}>
      {hitos.length === 0 ? <p className="text-sm text-muted">Sin entregables. Agrega lo que esta tarea debe producir para que el Product Owner lo valide.</p> : (
        <div className="rounded-lg border border-border [&_li]:px-3">
          <ListaHitos hitos={hitos} permisos={permisos} idProyecto={proyecto.id_proyecto} mostrarAmbito={false} />
        </div>
      )}
      {creando && <HitoFormModal idProyecto={proyecto.id_proyecto} etapas={[]} tareas={[tarea]} inicial={`t:${tarea.id_tarea}`} onClose={() => setCreando(false)} />}
    </Seccion>
  )
}

function Seccion({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{titulo}</h3>
        {accion}
      </div>
      {children}
    </section>
  )
}

/** Tarjeta del resumen: avance de aprobación y lo próximo por vencer. */
export function HitosResumenCard({ p, onVerTodos }: { p: ProyectoDetalle; onVerTodos: () => void }) {
  const q = useHitos(p.id_proyecto)
  if (!q.data) return null
  const r = resumir(q.data)
  const proximos = q.data.filter((h) => h.estado_hito !== 'Aprobado').slice(0, 4)

  return (
    <Card>
      <CardHeader title="Hitos y entregables" subtitle={r.total ? `${r.aprobados} de ${r.total} aprobados` : undefined}
        action={<Button size="sm" variant="ghost" onClick={onVerTodos}>{r.total ? 'Ver todos' : 'Agregar'}</Button>} />
      {r.total === 0 ? <p className="p-5 text-sm text-muted">Aún no se definen hitos ni entregables.</p> : (
        <div className="space-y-3 p-5">
          <ProgressBar label="Aprobados" value={(r.aprobados / r.total) * 100} tone={r.atrasados ? 'warn' : 'ok'} />
          <div className="flex flex-wrap gap-1.5">
            {r.porValidar > 0 && <Badge tone="info">{r.porValidar} por validar</Badge>}
            {r.rechazados > 0 && <Badge tone="danger">{r.rechazados} rechazados</Badge>}
            {r.atrasados > 0 && <Badge tone="danger">{r.atrasados} atrasados</Badge>}
          </div>
          {proximos.length > 0 && (
            <ul className="space-y-2">
              {proximos.map((h) => (
                <li key={h.id_hito} className="flex items-center gap-2 text-sm">
                  <IconoHito tipo={h.tipo} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate" title={h.nombre_entregable}>{h.nombre_entregable}</span>
                  <span className={cn('shrink-0 text-xs tabular-nums', h.atrasado ? 'text-danger' : 'text-muted')}>{formatDate(h.fecha_comprometida)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}
