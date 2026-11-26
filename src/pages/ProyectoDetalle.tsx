import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AlertOctagon, ArrowLeft, CalendarClock, CalendarDays, ChevronLeft, ChevronRight, GanttChart, KanbanSquare, Layers, Pencil, Play, Plus, RefreshCw, Table2, Trash2, Users, X } from 'lucide-react'
import {
  useAgregarSubproyecto, useAreas, useAsignaciones, useBloqueos, useCambiarEstado, useContratosProyecto, useDeleteProyecto, useEtapas, useHitos, useIniciarProyecto, useProyecto,
  useEquiposTrabajo, usePlantillasProyecto, useQuitarSubproyecto, useTareasProyecto, useUsuarios,
} from '@/api/hooks'
import { useEstatus } from '@/api/control'
import { useNotas } from '@/api/historial'
import { usePermisos } from '@/auth/AuthProvider'
import { RecursoAvatar } from '@/features/equipo/RecursoAvatar'
import { useEmpresaMap, useUsuarioMap } from '@/api/lookups'
import { EstadoBadge, EtapaBadge, ImpactoBadge, SemaforoBadge } from '@/components/ui/Badge'
import { FilterSelect, SelectField } from '@/components/ui/Field'
import { FormError } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { COLORES_ETIQUETA, ConjuntoBadge, DepartamentoBadge, EtiquetasList } from '@/features/proyectos/Etiquetas'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useToast } from '@/components/ui/Toast'
import { ApiError } from '@/lib/http'
import { EmptyState, ErrorState, Skeleton, Spinner } from '@/components/ui/Feedback'
import { Avatar, Card, CardHeader, ProgressBar, Table, Td, Th } from '@/components/ui/Layout'
import { Tabs } from '@/components/ui/Tabs'
import { AsignacionFormModal } from '@/features/asignaciones/AsignacionFormModal'
import { BloqueoFormModal } from '@/features/bloqueos/BloqueoFormModal'
import { BloqueosTable } from '@/features/bloqueos/BloqueosTable'
import { PanelBloqueos } from '@/features/bloqueos/PanelBloqueos'
import { CambiarEstadoModal } from '@/features/proyectos/CambiarEstadoModal'
import { FlujoFases } from '@/features/proyectos/FlujoFases'
import { ProyectoFormModal } from '@/features/proyectos/ProyectoFormModal'
import { EtapaFormModal } from '@/features/etapas/EtapaFormModal'
import { BitacoraTab, NotasTab } from '@/features/historial/HistorialProyecto'
import { Documentos } from '@/features/documentos/Documentos'
import { useDocumentosConfig } from '@/api/documentos'
import { HitosResumenCard, HitosTab } from '@/features/hitos/Hitos'
import { CierreTab } from '@/features/control/CierreTab'
import { ControlTab } from '@/features/control/ControlTab'
import { EstatusCard } from '@/features/control/EstatusCard'
import { FinanzasTab } from '@/features/control/FinanzasTab'
import { RiesgosTab } from '@/features/control/RiesgosTab'
import { ProveedoresTab } from '@/features/proveedores/ProveedoresProyecto'
import { CalendarioTareas } from '@/features/tareas/CalendarioTareas'
import { CronogramaTareas } from '@/features/tareas/CronogramaTareas'
import { KanbanBoard } from '@/features/tareas/KanbanBoard'
import { TablaTareas, type GrupoTabla } from '@/features/tareas/TablaTareas'
import { TareaDetalleModal } from '@/features/tareas/TareaDetalleModal'
import { TareaFormModal } from '@/features/tareas/TareaFormModal'
import { cn } from '@/lib/cn'
import { formatDate, formatHours, num } from '@/lib/format'
import {
  DEPARTAMENTOS_PROYECTO, ESTADOS_FINALES, parteTarea, type DepartamentoProyecto, type Etapa, type EstadoProyecto,
  type ProyectoDetalle as Detalle, type Semaforo, type Tarea,
} from '@/types/api'

type TabId = 'resumen' | 'tareas' | 'hitos' | 'proveedores' | 'etapas' | 'asignaciones' | 'documentos' | 'pausas' | 'finanzas' | 'control' | 'riesgos' | 'cierre' | 'notas' | 'bitacora'
type GrupoId = 'resumen' | 'trabajo' | 'entregables' | 'control' | 'cierre' | 'historial'

/** Las secciones se agrupan por intención: el día a día (trabajo, entregables) y el control PMO. `?tab=` sigue
 * nombrando la sección, no el grupo, para que los enlaces existentes (calendario, bloqueos, proveedores) funcionen. */
const GRUPOS: Array<{ id: GrupoId; label: string; secciones: Array<{ id: TabId; label: string }> }> = [
  { id: 'resumen', label: 'Resumen', secciones: [{ id: 'resumen', label: 'Resumen' }] },
  { id: 'trabajo', label: 'Trabajo', secciones: [{ id: 'tareas', label: 'Tareas' }, { id: 'etapas', label: 'Etapas' }, { id: 'asignaciones', label: 'Asignaciones' }] },
  { id: 'entregables', label: 'Entregables', secciones: [{ id: 'hitos', label: 'Hitos y entregables' }, { id: 'documentos', label: 'Documentos' }, { id: 'proveedores', label: 'Proveedores' }] },
  {
    id: 'control', label: 'Control', secciones: [
      { id: 'pausas', label: 'Pausas y desfases' }, { id: 'riesgos', label: 'Riesgos' }, { id: 'finanzas', label: 'Finanzas' },
      { id: 'control', label: 'Plan y cambios' },
    ],
  },
  { id: 'cierre', label: 'Valor y cierre', secciones: [{ id: 'cierre', label: 'Valor y cierre' }] },
  { id: 'historial', label: 'Notas y bitácora', secciones: [{ id: 'notas', label: 'Notas' }, { id: 'bitacora', label: 'Bitácora' }] },
]
// Un conjunto no tiene asignaciones (se trabaja en sus subproyectos) y su etapa vive en la banda de salud.
const SOLO_PROYECTO: TabId[] = ['etapas', 'asignaciones']

const VISTAS = [
  { id: 'tabla', label: 'Tabla', icon: Table2 },
  { id: 'kanban', label: 'Kanban', icon: KanbanSquare },
  { id: 'cronograma', label: 'Cronograma', icon: GanttChart },
  { id: 'calendario', label: 'Calendario', icon: CalendarDays },
] as const
type Vista = (typeof VISTAS)[number]['id']

export default function ProyectoDetalle() {
  const id = Number(useParams().id)
  const proyecto = useProyecto(id)
  const etapas = useEtapas(id)
  const asignaciones = useAsignaciones(id)
  const bloqueos = useBloqueos({ id_proyecto: id, limit: 200 })
  const tareas = useTareasProyecto(id)
  const hitos = useHitos(id)
  const contratos = useContratosProyecto(id)
  const notas = useNotas(id)
  const documentosConfig = useDocumentosConfig()
  const { editaProyecto, gestionaProyecto } = usePermisos()

  // ?tab= abre una sección (p. ej. desde el panel de bloqueos del portafolio); ?tarea=ID (desde una notificación de
  // mención), la de tareas con ese detalle. La sección vive en la URL: se conserva al recargar o compartir el enlace.
  const [params, setParams] = useSearchParams()
  const tareaParam = Number(params.get('tarea')) || null
  const irA = (t: TabId) => setParams((prev) => {
    const n = new URLSearchParams(prev)
    n.delete('tarea')
    if (t === 'resumen') n.delete('tab')
    else n.set('tab', t)
    return n
  }, { replace: true })

  if (!Number.isInteger(id)) return <ErrorState error={new Error('Identificador de proyecto no válido.')} />
  if (proyecto.isPending) return <Spinner label="Cargando proyecto…" />
  if (proyecto.isError) {
    return (
      <>
        <BackLink />
        <Card><ErrorState error={proyecto.error} onRetry={() => proyecto.refetch()} /></Card>
      </>
    )
  }

  const p = proyecto.data
  // Documentos solo si el ambiente tiene bucket configurado.
  const oculta = (s: TabId) => (p.es_conjunto && SOLO_PROYECTO.includes(s)) || (s === 'documentos' && !documentosConfig.data?.habilitado)
  const grupos = GRUPOS.map((g) => ({ ...g, secciones: g.secciones.filter((s) => !oculta(s.id)) }))
  // `?tab=bloqueos` es el nombre anterior de la sección de pausas (enlaces y avisos ya guardados).
  const pedida = (params.get('tab') === 'bloqueos' ? 'pausas' : params.get('tab')) as TabId | null
  const tab: TabId = pedida && grupos.some((g) => g.secciones.some((s) => s.id === pedida)) ? pedida : tareaParam ? 'tareas' : 'resumen'
  const grupo = grupos.find((g) => g.secciones.some((s) => s.id === tab))!

  const abiertos = bloqueos.data?.filter((b) => !b.fecha_fin_bloqueo).length ?? 0
  const hitosAbiertos = hitos.data?.filter((h) => h.estado_hito !== 'Aprobado').length
  const conteo: Partial<Record<TabId, { n?: number; alerta?: boolean }>> = {
    tareas: { n: tareas.data?.length }, etapas: { n: etapas.data?.length }, asignaciones: { n: asignaciones.data?.length },
    hitos: { n: hitosAbiertos || undefined }, proveedores: { n: contratos.data?.length || undefined },
    pausas: { n: abiertos || undefined, alerta: true }, notas: { n: notas.data?.length || undefined },
  }

  return (
    <>
      <Header p={p} />
      <BandaSalud p={p} />
      <Tabs
        label="Secciones del proyecto" value={grupo.id}
        onChange={(g) => irA(grupos.find((x) => x.id === g)!.secciones[0].id)}
        tabs={grupos.map((g) => ({
          id: g.id, label: g.label,
          // El grupo solo avisa lo que pide atención; los totales van en cada sección.
          ...(g.id === 'control' && abiertos > 0 ? { count: abiertos, tone: 'warn' as const } : {}),
        }))}
      />
      {grupo.secciones.length > 1 && (
        <div role="group" aria-label={`Secciones de ${grupo.label}`} className="mt-4 flex flex-wrap gap-1">
          {grupo.secciones.map((s) => {
            const c = conteo[s.id]
            return (
              <button key={s.id} type="button" aria-pressed={tab === s.id} onClick={() => irA(s.id)}
                className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                  tab === s.id ? 'bg-surface text-fg shadow-sm ring-1 ring-border' : 'text-muted hover:bg-surface-2 hover:text-fg')}>
                {s.label}
                {c?.n !== undefined && (
                  <span className={cn('text-xs tabular-nums', c.alerta ? 'font-semibold text-warn' : 'text-muted')}>{c.n}</span>
                )}
              </button>
            )
          })}
        </div>
      )}
      <div role="tabpanel" id={`panel-${grupo.id}`} aria-labelledby={`tab-${grupo.id}`} className={grupo.secciones.length > 1 ? 'pt-4' : 'pt-6'}>
        {tab === 'resumen' && <Resumen p={p} irA={irA} />}
        {tab === 'tareas' && <TareasTab p={p} idTareaInicial={tareaParam} />}
        {tab === 'hitos' && <HitosTab p={p} etapas={etapas.data ?? []} tareas={tareas.data ?? []} />}
        {tab === 'documentos' && <Documentos idProyecto={id} puedeSubir={gestionaProyecto(p)} cerrado={isFinal(p.estado_proyecto)} />}
        {tab === 'proveedores' && <ProveedoresTab p={p} />}
        {tab === 'etapas' && <EtapasTab idProyecto={id} cerrado={isFinal(p.estado_proyecto) || !editaProyecto(p)} />}
        {tab === 'asignaciones' && <AsignacionesTab p={p} />}
        {tab === 'pausas' && <BloqueosTab p={p} />}
        {tab === 'finanzas' && <FinanzasTab p={p} />}
        {tab === 'control' && <ControlTab p={p} />}
        {tab === 'riesgos' && <RiesgosTab p={p} />}
        {tab === 'cierre' && <CierreTab p={p} />}
        {tab === 'notas' && <NotasTab p={p} />}
        {tab === 'bitacora' && (
          <BitacoraTab p={p} abrirTarea={(t) => setParams((prev) => {
            const n = new URLSearchParams(prev)
            n.set('tab', 'tareas')
            n.set('tarea', String(t))
            return n
          })} />
        )}
      </div>
    </>
  )
}

const isFinal = (e: EstadoProyecto) => ESTADOS_FINALES.includes(e)

function BackLink({ padre }: { padre?: Detalle['padre'] }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-muted">
      <Link to="/proyectos" className="inline-flex items-center gap-1.5 hover:text-fg">
        <ArrowLeft className="size-4" /> Proyectos
      </Link>
      {padre && <>
        <span aria-hidden>/</span>
        <Link to={`/proyectos/${padre.id_proyecto}`} className="hover:text-fg hover:underline">{padre.nombre_proyecto}</Link>
      </>}
    </div>
  )
}

const avanceTone: Partial<Record<EstadoProyecto, 'ok' | 'warn' | 'danger'>> = {
  Completado: 'ok', Pausado: 'warn', Cancelado: 'danger',
}

/** Identidad del proyecto: nombre y estado, una sola línea de contexto (quién lo lleva, dónde vive) y sus acciones. */
function Header({ p }: { p: Detalle }) {
  const [editing, setEditing] = useState(false)
  const [ciclo, setCiclo] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const { alcanceTotal, editaProyecto } = usePermisos()
  const gestiona = editaProyecto(p)
  const { map: usuarios } = useUsuarioMap()
  const lider = usuarios.get(p.lider_id)
  const equipoTrabajo = useEquiposTrabajo().data?.find((e) => e.id_equipo_trabajo === p.id_equipo_trabajo)
  const toast = useToast()
  const iniciar = useIniciarProyecto(p.id_proyecto)
  // Solo en el proyecto general (o uno suelto): sus subproyectos inician con él.
  const porIniciar = gestiona && p.estado_proyecto === 'Sin Iniciar' && p.id_proyecto_padre == null

  return (
    <header className="mb-5">
      <BackLink padre={p.padre} />
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-fg">{p.nombre_proyecto}</h1>
            <EstadoBadge value={p.estado_proyecto} />
            {porIniciar && (
              <Button variant="success" size="sm" icon={<Play className="size-4" />} loading={iniciar.isPending}
                onClick={() => iniciar.mutate(undefined, {
                  onSuccess: () => toast.success('Proyecto iniciado'),
                  onError: (e) => toast.error(e instanceof ApiError ? e.message : 'No se pudo iniciar el proyecto'),
                })}>Iniciar proyecto</Button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {p.es_conjunto ? <ConjuntoBadge /> : <DepartamentoBadge value={p.departamento} />}
            <span className="inline-flex items-center gap-1.5" title="Líder del proyecto">
              <Avatar name={lider?.nombre ?? '?'} className="size-6 text-[10px]" />
              <span className="sr-only">Líder:</span>{lider?.nombre ?? `Usuario #${p.lider_id}`}
            </span>
            {equipoTrabajo && (
              <Link to={`/equipos-trabajo/${equipoTrabajo.id_equipo_trabajo}`} title="Equipo de trabajo"
                className="inline-flex items-center gap-1.5 text-muted hover:text-brand">
                <span className="size-2 rounded-full" style={{ background: equipoTrabajo.color }} aria-hidden />{equipoTrabajo.nombre}
              </Link>
            )}
            <EtiquetasList etiquetas={p.etiquetas} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {gestiona && !p.es_conjunto && !isFinal(p.estado_proyecto) && (
            <Button variant={porIniciar ? undefined : 'primary'} icon={<RefreshCw className="size-4" />} onClick={() => setCiclo(true)}>Cambiar estatus</Button>
          )}
          {gestiona && <Button icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>Editar</Button>}
          {alcanceTotal && (
            <Button variant="ghost" className="text-muted hover:text-danger" icon={<Trash2 className="size-4" />}
              aria-label="Eliminar proyecto" title="Eliminar proyecto" onClick={() => setEliminando(true)} />
          )}
        </div>
      </div>
      {editing && <ProyectoFormModal proyecto={p} onClose={() => setEditing(false)} />}
      {ciclo && <CambiarEstadoModal proyecto={p} onClose={() => setCiclo(false)} />}
      {eliminando && <EliminarProyectoDialog p={p} onClose={() => setEliminando(false)} />}
    </header>
  )
}

const semaforoTexto: Record<Semaforo, string> = { Verde: 'text-ok', Amarillo: 'text-warn', Rojo: 'text-danger' }
const semaforoPunto: Record<Semaforo, string> = { Verde: 'bg-ok', Amarillo: 'bg-warn', Rojo: 'bg-danger' }

/** Días naturales de `desde` a `hasta` (fechas ISO). */
const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000)

/** La lectura que todos buscan al abrir el proyecto, visible en cada sección: cuánto lleva y en qué etapa, cómo va
 * de plazo y de costo, y cuándo termina frente a lo comprometido. */
function BandaSalud({ p }: { p: Detalle }) {
  const tareas = useTareasProyecto(p.id_proyecto)
  const etapas = useEtapas(p.id_proyecto)
  const hitos = useHitos(p.id_proyecto)
  const lista = etapas.data ?? []
  const avance = num(p.porcentaje_avance)
  const actual = lista.find((e) => e.nombre_etapa === p.etapa_actual)?.orden_secuencia ?? 1
  const completado = p.estado_proyecto === 'Completado'
  // Mismos pesos que el backend: por horas estimadas si todas las tienen; si no, iguales. Un conjunto no pondera
  // sus etapas (las mueve su líder): todas valen lo mismo en el riel.
  const porHoras = !p.es_conjunto && lista.length > 0 && lista.every((e) => num(e.horas_estimadas) > 0)
  const totalHoras = lista.reduce((a, e) => a + num(e.horas_estimadas), 0)
  const pesos = lista.map((e) => (porHoras ? (num(e.horas_estimadas) / totalHoras) * 100 : 100 / lista.length))
  const pisos = pesos.map((_, i) => pesos.slice(0, i).reduce((a, w) => a + w, 0))
  // En un conjunto, las listas traen también las de sus subproyectos: solo cuentan las propias.
  const conteo = (orden: number) => {
    const deEtapa = tareas.data?.filter((t) => t.id_proyecto === p.id_proyecto && t.orden_etapa === orden) ?? []
    const suyos = hitos.data?.filter((h) => h.id_proyecto === p.id_proyecto && h.orden_etapa === orden) ?? []
    return {
      total: deEtapa.length, hechas: deEtapa.filter((t) => t.estado === 'Finalizado').length,
      hitos: suyos.length, aprobados: suyos.filter((h) => h.estado_hito === 'Aprobado').length,
    }
  }
  const resumenEtapa = (orden: number) => {
    const c = conteo(orden)
    return [
      c.total > 0 && `${c.hechas} de ${c.total} ${p.es_conjunto ? 'tareas generales' : 'tareas'}`,
      c.hitos > 0 && `${c.aprobados} de ${c.hitos} hitos aprobados`,
    ].filter(Boolean).join(', ')
  }
  const relleno = (i: number) => {
    if (completado || i + 1 < actual) return 100
    if (p.es_conjunto) return 0
    return Math.max(0, Math.min(100, ((avance - pisos[i]) / pesos[i]) * 100))
  }
  const tono = { ok: 'bg-ok', warn: 'bg-warn', danger: 'bg-danger', info: 'bg-info' }[avanceTone[p.estado_proyecto] ?? 'info']
  const comoSeMide = p.es_conjunto
    ? 'Promedio de los subproyectos ponderado por sus horas presupuestadas, más las tareas generales por sus horas. La etapa del conjunto la avanza su líder.'
    : `${porHoras ? 'Cada etapa pesa según sus horas' : `Cada etapa vale lo mismo`}; las tareas, por sus horas (iniciada 50 %, finalizada 100 %).`

  const atraso = p.fecha_proyectada && p.fecha_comprometida ? diasEntre(p.fecha_comprometida, p.fecha_proyectada) : null
  const etapaActual = lista.find((e) => e.orden_secuencia === actual)
  const detalleActual = etapaActual ? resumenEtapa(actual) : ''

  // La etapa se mueve aquí, una a la vez: a la siguiente o de regreso a la anterior. Al cambiar de etapa el
  // proyecto queda Activo (el backend lo decide); un conjunto solo mueve su etapa.
  const { editaProyecto } = usePermisos()
  const toast = useToast()
  const mover = useCambiarEstado(p.id_proyecto)
  const puedeMover = editaProyecto(p) && !isFinal(p.estado_proyecto) && lista.length > 1
  const sinIniciar = p.estado_proyecto === 'Sin Iniciar'
  const iA = lista.findIndex((e) => e.orden_secuencia === actual)
  const anterior = lista[iA - 1]
  const siguiente = lista[iA + 1]
  const moverA = (destino: Etapa) => mover.mutate({ etapa_actual: destino.nombre_etapa }, {
    onSuccess: () => toast.success(`Proyecto en “${destino.nombre_etapa}”`),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'No se pudo cambiar la etapa'),
  })
  const flecha = (destino: Etapa | undefined, sentido: 'anterior' | 'siguiente') => (
    <IconButton className="size-7" disabled={!destino || sinIniciar || mover.isPending}
      label={sinIniciar ? 'Inicia el proyecto para mover su etapa'
        : destino ? `${sentido === 'anterior' ? 'Regresar' : 'Avanzar'} a ${destino.orden_secuencia}. ${destino.nombre_etapa}`
        : sentido === 'anterior' ? 'Ya está en la primera etapa' : 'Ya está en la última etapa'}
      onClick={() => destino && moverA(destino)}>
      {sentido === 'anterior' ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}
    </IconButton>
  )

  return (
    <Card className="mb-6 overflow-hidden">
      <div className="grid gap-px bg-border sm:grid-cols-3 lg:grid-cols-[minmax(0,1.8fr)_repeat(3,minmax(0,1fr))]">
        <div className="bg-surface p-5 sm:col-span-3 lg:col-span-1">
          <p className="flex items-baseline gap-2" title={comoSeMide}>
            <span className="text-3xl font-semibold tracking-tight tabular-nums">{Math.round(avance)}<span className="text-xl text-muted"> %</span></span>
            <span className="text-sm text-muted">{p.es_conjunto ? 'de avance consolidado' : 'de avance'}</span>
          </p>
          {lista.length > 0 && <>
            <ol aria-label="Etapas del proyecto" className="mt-3 flex gap-1">
              {lista.map((e, i) => {
                const esActual = e.orden_secuencia === actual && !completado
                const detalle = resumenEtapa(e.orden_secuencia)
                return (
                  <li key={e.id_etapa} aria-current={esActual ? 'step' : undefined} style={{ flexGrow: pesos[i] }}
                    className="min-w-0 basis-0" title={`${i + 1}. ${e.nombre_etapa}${detalle ? `: ${detalle}` : ''}`}>
                    <div className={cn('h-2.5 overflow-hidden rounded-sm bg-surface-2',
                      esActual && 'ring-2 ring-brand/50 ring-offset-1 ring-offset-surface')}>
                      <div className={cn('h-full transition-[width] duration-700', tono)} style={{ width: `${relleno(i)}%` }} />
                    </div>
                    <span className="sr-only">
                      Etapa {i + 1}, {e.nombre_etapa}: {relleno(i) >= 100 ? 'completada' : esActual ? 'en curso' : 'pendiente'}.{detalle && ` ${detalle}.`}
                    </span>
                  </li>
                )
              })}
            </ol>
            <div className="mt-2 flex items-center gap-2">
              <p className="min-w-0 flex-1 text-sm text-muted">
                {completado ? `Las ${lista.length} etapas completadas` : <>
                  Etapa {actual} de {lista.length}: <span className="font-medium text-fg">{p.etapa_actual}</span>
                  {detalleActual && <span className="tabular-nums">. {detalleActual[0].toUpperCase() + detalleActual.slice(1)}</span>}
                </>}
              </p>
              {puedeMover && (
                <div className="-my-1 flex shrink-0 items-center" role="group" aria-label="Cambiar etapa">
                  {flecha(anterior, 'anterior')}
                  {flecha(siguiente, 'siguiente')}
                </div>
              )}
            </div>
          </>}
        </div>

        <Indicador titulo="Plazo" detalle={p.semaforo_motivo}>
          <LecturaSemaforo value={p.semaforo} />
        </Indicador>
        <Indicador titulo="Costo" detalle={p.semaforo_costo ? p.semaforo_costo_motivo : 'Se mide cuando hay horas reales registradas.'}>
          {p.semaforo_costo ? <LecturaSemaforo value={p.semaforo_costo} /> : <span className="text-lg font-semibold text-muted">Sin medir</span>}
        </Indicador>
        {p.fecha_real_cierre ? (
          <Indicador titulo="Cierre real" detalle={p.fecha_comprometida && `Comprometida para el ${formatDate(p.fecha_comprometida)}`}>
            <span className="text-lg font-semibold tabular-nums">{formatDate(p.fecha_real_cierre)}</span>
          </Indicador>
        ) : (
          <Indicador titulo="Fin proyectado"
            detalle={!p.fecha_proyectada ? 'Se calcula por la ruta crítica cuando hay tareas con fechas.'
              : atraso === null ? 'Sin fecha comprometida.'
              : atraso > 0 ? <span className="text-danger">{atraso} {atraso === 1 ? 'día' : 'días'} después de lo comprometido ({formatDate(p.fecha_comprometida)})</span>
              : `Dentro de lo comprometido (${formatDate(p.fecha_comprometida)})`}>
            <span className={cn('inline-flex items-center gap-2 text-lg font-semibold tabular-nums', atraso !== null && atraso > 0 && 'text-danger')}>
              <CalendarClock className="size-4.5 shrink-0" aria-hidden />
              {p.fecha_proyectada ? formatDate(p.fecha_proyectada) : <span className="text-muted">Sin calcular</span>}
            </span>
          </Indicador>
        )}
      </div>
    </Card>
  )
}

function Indicador({ titulo, detalle, children }: { titulo: string; detalle?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-surface p-5">
      <p className="text-sm text-muted">{titulo}</p>
      <div className="mt-1.5">{children}</div>
      {detalle && <p className="mt-1.5 line-clamp-2 text-xs text-muted" title={typeof detalle === 'string' ? detalle : undefined}>{detalle}</p>}
    </div>
  )
}

/** El color va siempre con su nombre (accesibilidad para daltonismo). */
function LecturaSemaforo({ value }: { value: Semaforo }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-lg font-semibold', semaforoTexto[value])}>
      <span className={cn('size-2.5 rounded-full', semaforoPunto[value])} aria-hidden />{value}
    </span>
  )
}

/** Panel del conjunto: un renglón por departamento participante (el avance consolidado está en la banda de salud). */
function Subproyectos({ p }: { p: Detalle }) {
  const { gestionaProyecto, gestionaDepartamentoProyecto } = usePermisos()
  const { map: usuarios } = useUsuarioMap()
  const toast = useToast()
  const quitar = useQuitarSubproyecto(p.id_proyecto)
  const [agregando, setAgregando] = useState(false)
  const [quitando, setQuitando] = useState<Detalle['subproyectos'][number] | null>(null)
  const faltan = DEPARTAMENTOS_PROYECTO.filter((d) => !p.subproyectos.some((s) => s.departamento === d))
  // Suma departamentos el líder del conjunto, el Administrador o el Gerente del departamento que se suma.
  const puedeAgregar = !isFinal(p.estado_proyecto) && faltan.some((d) => gestionaProyecto(p) || gestionaDepartamentoProyecto(d))
  const puedeQuitar = gestionaProyecto(p) && p.subproyectos.length > 1

  return (
    <Card>
      <CardHeader title="Departamentos"
        subtitle="Cada uno avanza en su subproyecto; el semáforo del conjunto es el peor de ellos."
        action={puedeAgregar && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setAgregando(true)}>Agregar departamento</Button>} />
      <ul className="divide-y divide-border/60 border-t border-border/60">
        {p.subproyectos.map((s) => (
          <li key={s.id_proyecto}
            className="group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 px-5 py-3.5 transition-colors hover:bg-surface-2/50 sm:grid-cols-[minmax(0,1fr)_9rem_6.5rem_4.5rem_1.75rem]">
            <div className="min-w-0">
              <Link to={`/proyectos/${s.id_proyecto}`} className="text-sm font-medium after:absolute after:inset-0 hover:text-brand hover:underline">
                {s.departamento}
              </Link>
              <p className="mt-0.5 truncate font-mono text-xs text-muted">{usuarios.get(s.lider_id)?.nombre ?? '—'} · {s.etapa_actual}</p>
              <EtiquetasList etiquetas={s.etiquetas} className="mt-1.5" />
            </div>
            <div className="col-span-2 flex items-center gap-2.5 sm:col-span-1">
              <div className="w-full min-w-16"><ProgressBar label={`Avance de ${s.departamento}`} value={num(s.porcentaje_avance)} /></div>
              <span className="w-9 shrink-0 text-right font-mono text-xs text-muted tabular-nums">{Math.round(num(s.porcentaje_avance))}%</span>
            </div>
            <EstadoBadge value={s.estado_proyecto} />
            <span title={s.semaforo_motivo ?? undefined}><SemaforoBadge value={s.semaforo} /></span>
            <span className="col-start-2 row-start-1 self-start justify-self-end sm:col-start-auto sm:row-start-auto sm:self-center">
              {puedeQuitar && (
                <button type="button" aria-label={`Quitar ${s.departamento} del proyecto`} title="Quitar del proyecto" onClick={() => setQuitando(s)}
                  className="relative z-10 rounded p-1 text-muted transition-opacity hover:bg-surface hover:text-danger focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                  <X className="size-4" />
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {agregando && (
        <AgregarDepartamentoModal p={p} opciones={faltan.filter((d) => gestionaProyecto(p) || gestionaDepartamentoProyecto(d))}
          onClose={() => setAgregando(false)} />
      )}
      {quitando && (
        <ConfirmDialog open title={`Quitar ${quitando.departamento}`} confirmLabel="Quitar departamento" danger
          loading={quitar.isPending} error={quitar.error} onClose={() => { quitar.reset(); setQuitando(null) }}
          onConfirm={() => quitar.mutate(quitando.id_proyecto, {
            onSuccess: () => { toast.success(`${quitando.departamento} ya no participa en el proyecto`); setQuitando(null) },
          })}>
          <p>Se eliminará su subproyecto. Solo es posible si aún no tiene tareas.</p>
        </ConfirmDialog>
      )}
    </Card>
  )
}

function AgregarDepartamentoModal({ p, opciones, onClose }: {
  p: Detalle; opciones: DepartamentoProyecto[]; onClose: () => void
}) {
  const toast = useToast()
  const agregar = useAgregarSubproyecto(p.id_proyecto)
  const personas = useUsuarios({ activo: true })
  const [departamento, setDepartamento] = useState<DepartamentoProyecto | ''>(opciones[0] ?? '')
  const [lider, setLider] = useState('')
  const plantillas = usePlantillasProyecto(departamento || null)
  const [plantilla, setPlantilla] = useState('')
  const elegida = plantillas.data?.find((x) => String(x.id_plantilla_proyecto) === plantilla) ?? plantillas.data?.find((x) => x.es_base)
  const lideres = (personas.data ?? []).filter((u) => u.tipo_recurso !== 'Activo')
    .sort((a, b) => Number(b.departamento === departamento) - Number(a.departamento === departamento))

  return (
    <Modal open onClose={onClose} title="Agregar departamento"
      description="Su subproyecto toma la descripción y las fechas del conjunto, y las fases de la plantilla que elijas."
      footer={<>
        <Button onClick={onClose} disabled={agregar.isPending}>Cancelar</Button>
        <Button variant="primary" loading={agregar.isPending} disabled={!departamento || !lider}
          onClick={() => departamento && agregar.mutate({ departamento, lider_id: Number(lider), id_plantilla: elegida?.id_plantilla_proyecto ?? null }, {
            onSuccess: () => { toast.success(`${departamento} se sumó al proyecto`); onClose() },
          })}>Agregar</Button>
      </>}>
      <div className="space-y-4">
        <SelectField label="Departamento" required value={departamento} onChange={(e) => { setDepartamento(e.target.value as DepartamentoProyecto); setPlantilla('') }}>
          {opciones.map((d) => <option key={d}>{d}</option>)}
        </SelectField>
        <div className="space-y-2">
          <SelectField label="Flujo del Proyecto" value={String(elegida?.id_plantilla_proyecto ?? '')} onChange={(e) => setPlantilla(e.target.value)}
            disabled={!plantillas.data}>
            {plantillas.data?.map((x) => <option key={x.id_plantilla_proyecto} value={x.id_plantilla_proyecto}>{x.nombre}{x.es_base ? ' (base)' : ''}</option>)}
          </SelectField>
          {elegida && <FlujoFases etapas={elegida.etapas} />}
        </div>
        <SelectField label="Líder del subproyecto" required value={lider} onChange={(e) => setLider(e.target.value)}>
          <option value="">Selecciona…</option>
          {lideres.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}{u.departamento ? ` · ${u.departamento}` : ''}</option>)}
        </SelectField>
        <FormError error={agregar.error} />
      </div>
    </Modal>
  )
}

/** Tablero de tareas. En un conjunto es la vista general: las tareas de todos sus subproyectos (solo lectura:
 * se editan en su subproyecto) más las propias del conjunto (generales), filtrables por parte. */
function TareasTab({ p, idTareaInicial }: { p: Detalle; idTareaInicial: number | null }) {
  const q = useTareasProyecto(p.id_proyecto)
  const etapas = useEtapas(p.id_proyecto)
  const permisos = usePermisos()
  const gestiona = permisos.gestionaProyecto(p)
  const cerrado = isFinal(p.estado_proyecto)
  const esConjunto = p.es_conjunto
  const propia = (t: Tarea) => t.id_proyecto === p.id_proyecto
  const listaEtapas = etapas.data ?? []
  const actual = { orden: listaEtapas.find((e) => e.nombre_etapa === p.etapa_actual)?.orden_secuencia ?? 1 }
  // La tabla (vista por defecto) agrupa por etapa: arranca con todas; las demás vistas, con la etapa actual.
  const [orden, setOrden] = useState<number | 'todas'>(() =>
    esConjunto || !new URLSearchParams(window.location.search).get('vista') ? 'todas' : actual.orden)
  const [parte, setParte] = useState<string>('todas')
  // Quién la realiza: todas, la DTI o un proveedor (id). Solo se ofrece si hay tareas de algún proveedor.
  const [realiza, setRealiza] = useState('')
  const proveedores = [...new Map((q.data ?? []).flatMap((t) => t.id_proveedor != null ? [[t.id_proveedor, t.nombre_proveedor ?? '']] as const : [])).entries()]
  const realizaOk = (t: Tarea) => !realiza || (realiza === 'dti' ? t.id_proveedor == null : t.id_proveedor === Number(realiza))
  const partes = ['todas', 'General', ...p.subproyectos.flatMap((s) => s.departamento ? [s.departamento] : [])]
  const subproyectoDe = new Map(p.subproyectos.map((s) => [s.id_proyecto, s]))
  const [creando, setCreando] = useState(false)
  const [editando, setEditando] = useState<Tarea | null>(null)
  const [params, setParams] = useSearchParams()
  // ?vista= conserva la vista al recargar o compartir el enlace.
  const vista: Vista = VISTAS.find((v) => v.id === params.get('vista'))?.id ?? 'tabla'
  const cambiarVista = (v: Vista) => setParams((prev) => {
    const n = new URLSearchParams(prev)
    if (v === 'tabla') n.delete('vista')
    else n.set('vista', v)
    return n
  }, { replace: true })
  const [idDetalle, setIdDetalle] = useState<number | null>(idTareaInicial)
  const [ultimoInicial, setUltimoInicial] = useState(idTareaInicial)
  if (idTareaInicial !== ultimoInicial) { setUltimoInicial(idTareaInicial); if (idTareaInicial) setIdDetalle(idTareaInicial) }
  const detalle = q.data?.find((t) => t.id_tarea === idDetalle) ?? null
  const cerrarDetalle = () => {
    setIdDetalle(null)
    // Sin ?tarea= la sección sale de ?tab=: se fija para seguir en Tareas (p. ej. al llegar desde una notificación).
    setParams((prev) => { const n = new URLSearchParams(prev); n.delete('tarea'); n.set('tab', 'tareas'); return n }, { replace: true })
  }

  const lista = q.data?.filter((t) => realizaOk(t)
    && (esConjunto ? parte === 'todas' || parteTarea(t) === parte : orden === 'todas' || t.orden_etapa === orden)) ?? []
  // Estimado vs. real de las tareas finalizadas que ya tienen horas reales.
  const conReales = lista.filter((t) => t.estado === 'Finalizado' && t.horas_reales != null)
  const finalizadas = lista.filter((t) => t.estado === 'Finalizado').length
  const estimadas = conReales.reduce((s, t) => s + num(t.horas_asignadas), 0)
  const reales = conReales.reduce((s, t) => s + num(t.horas_reales), 0)
  const idEtapa = etapas.data?.find((e) => e.orden_secuencia === (orden === 'todas' ? actual.orden : orden))?.id_etapa
  // Grupos de la tabla: las etapas (las filtradas) o, en un conjunto, las generales y cada departamento.
  const grupos: GrupoTabla[] = esConjunto
    ? [
        { clave: 'general', titulo: 'Generales del proyecto', color: 'var(--brand)', idEtapa: null, agregar: true, incluye: propia },
        ...p.subproyectos.map((s, i) => ({
          clave: `s-${s.id_proyecto}`, titulo: s.departamento ?? s.nombre_proyecto, color: COLORES_ETIQUETA[(i + 1) % COLORES_ETIQUETA.length],
          idEtapa: null, agregar: false, incluye: (t: Tarea) => t.id_proyecto === s.id_proyecto,
        })),
      ].filter((g) => parte === 'todas' || g.titulo === parte || (parte === 'General' && g.clave === 'general'))
    : listaEtapas
        .filter((e) => orden === 'todas' || e.orden_secuencia === orden)
        .map((e) => ({
          clave: `e-${e.id_etapa}`, titulo: `${e.orden_secuencia}. ${e.nombre_etapa}`,
          color: COLORES_ETIQUETA[(e.orden_secuencia - 1) % COLORES_ETIQUETA.length],
          idEtapa: e.id_etapa, agregar: true, incluye: (t: Tarea) => t.id_etapa === e.id_etapa,
        }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Vista de tareas" className="inline-flex rounded-lg border border-border bg-surface p-0.5">
          {VISTAS.map(({ id: v, label, icon: Icon }) => (
            <button key={v} type="button" aria-pressed={vista === v} onClick={() => cambiarVista(v)}
              className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                vista === v ? 'bg-brand-soft text-brand' : 'text-muted hover:text-fg')}>
              <Icon className="size-3.5" aria-hidden />{label}
            </button>
          ))}
        </div>
        {esConjunto ? (
          <div role="group" aria-label="Filtrar por departamento" className="flex flex-wrap gap-1">
            {partes.map((o) => {
              const n = o === 'todas' ? q.data?.length : q.data?.filter((t) => parteTarea(t) === o).length
              return (
                <button key={o} type="button" aria-pressed={parte === o} onClick={() => setParte(o)}
                  title={o === 'General' ? 'Tareas del conjunto que tocan a todos los departamentos (p. ej. coordinación). Cuentan en el avance por sus horas.'
                    : o === 'todas' ? undefined : `Se crean y editan en el subproyecto de ${o}`}
                  className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    parte === o ? 'border-brand bg-brand-soft text-brand' : 'border-border text-muted hover:text-fg')}>
                  {o === 'todas' ? 'Todas' : o}{n ? ` · ${n}` : ''}
                </button>
              )
            })}
          </div>
        ) : (
          <div role="group" aria-label="Filtrar por etapa" className="flex flex-wrap gap-1">
            {(['todas', ...listaEtapas.map((e) => e.orden_secuencia)] as const).map((o, i) => {
              const n = o === 'todas' ? q.data?.length : q.data?.filter((t) => t.orden_etapa === o).length
              const nombre = o === 'todas' ? undefined : listaEtapas.find((e) => e.orden_secuencia === o)?.nombre_etapa
              return (
                <button key={o} type="button" aria-pressed={orden === o} onClick={() => setOrden(o)}
                  title={nombre}
                  className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    orden === o ? 'border-brand bg-brand-soft text-brand' : 'border-border text-muted hover:text-fg')}>
                  {o === 'todas' ? 'Todas' : `${i}. ${nombre?.split(' ')[0] ?? ''}`}{n ? ` · ${n}` : ''}
                </button>
              )
            })}
          </div>
        )}
        {proveedores.length > 0 && (
          <FilterSelect label="Quién la realiza" value={realiza} onChange={setRealiza}>
            <option value="">Todos realizan</option>
            <option value="dti">Equipo de la DTI</option>
            {proveedores.map(([id, nombre]) => <option key={id} value={id}>Proveedor: {nombre}</option>)}
          </FilterSelect>
        )}
        {gestiona && !cerrado && (
          <Button variant="primary" size="sm" className="ml-auto" icon={<Plus className="size-4" />} onClick={() => setCreando(true)}>
            {esConjunto ? 'Nueva tarea general' : 'Nueva tarea'}
          </Button>
        )}
      </div>
      {cerrado && <p className="text-sm text-muted">El proyecto está “{p.estado_proyecto}”: sus tareas ya no admiten cambios.</p>}
      {finalizadas > 0 && (
        <p className="text-sm text-muted">
          {conReales.length === 0 ? `${finalizadas} tarea(s) finalizada(s) sin horas reales registradas.` : <>
            Estimado vs. real ({conReales.length} de {finalizadas} finalizadas con registro):{' '}
            <span className="tabular-nums text-fg">{formatHours(estimadas)} → {formatHours(reales)}</span>
            {estimadas > 0 && <span className={cn('tabular-nums', reales > estimadas ? 'text-danger' : 'text-ok')}> ({reales >= estimadas ? '+' : ''}{Math.round((reales / estimadas - 1) * 100)} %)</span>}
          </>}
        </p>
      )}

      {q.isPending ? <div className="grid gap-4 md:grid-cols-4"><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
        : q.isError ? <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
        : vista === 'tabla' ? (
          <TablaTareas proyecto={{ p, gestiona, cerrado }} tareas={lista} grupos={grupos} etiqueta={`Tareas de ${p.nombre_proyecto}`}
            clave={`proyecto-${p.id_proyecto}`} editaTodo={(t) => gestiona && !cerrado && propia(t)}
            mueve={(t) => !cerrado && propia(t) && (gestiona || permisos.esYo(t.id_usuario))}
            onAbrir={(t) => setIdDetalle(t.id_tarea)} />
        ) : q.data.length === 0 ? (
          <Card>
            <EmptyState icon={<KanbanSquare className="size-6" />} title="Sin tareas"
              description={esConjunto
                ? 'Aquí aparecen las tareas de todos los subproyectos y las generales del conjunto.'
                : 'Las tareas finalizadas de cada etapa definen el avance del proyecto. Al terminar todas las de la etapa actual, el proyecto pasa a la siguiente.'}
              action={gestiona && !cerrado && (
                <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreando(true)}>{esConjunto ? 'Nueva tarea general' : 'Nueva tarea'}</Button>
              )} />
          </Card>
        ) : vista === 'cronograma' ? (
          <CronogramaTareas tareas={lista} etapas={etapas.data ?? []} proyecto={p} onAbrir={(t) => setIdDetalle(t.id_tarea)}
            agruparPor={esConjunto ? 'parte' : 'etapa'} />
        ) : vista === 'calendario' ? (
          <CalendarioTareas tareas={lista} proyecto={p} onAbrir={(t) => setIdDetalle(t.id_tarea)} />
        ) : (
          <KanbanBoard tareas={lista} mostrarParte={esConjunto}
            puedeMover={(t) => !cerrado && propia(t) && (gestiona || permisos.esYo(t.id_usuario))}
            onEditar={gestiona && !cerrado ? setEditando : undefined} puedeEditar={propia} onAbrir={(t) => setIdDetalle(t.id_tarea)} />
        )}

      {creando && <TareaFormModal proyecto={p} idEtapaInicial={idEtapa} onClose={() => setCreando(false)} />}
      {editando && <TareaFormModal proyecto={p} tarea={editando} onClose={() => setEditando(null)} />}
      {detalle && !editando && (
        <TareaDetalleModal tarea={detalle} onClose={cerrarDetalle}
          onEditar={gestiona && !cerrado && propia(detalle) ? () => setEditando(detalle) : undefined}
          irA={propia(detalle) ? undefined : {
            to: `/proyectos/${detalle.id_proyecto}?tarea=${detalle.id_tarea}`,
            label: `Abrir en ${subproyectoDe.get(detalle.id_proyecto!)?.departamento ?? 'su subproyecto'}`,
          }} />
      )}
    </div>
  )
}

function EliminarProyectoDialog({ p, onClose }: { p: Detalle; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const del = useDeleteProyecto()
  return (
    <ConfirmDialog
      open title="Eliminar proyecto" confirmLabel="Eliminar proyecto" danger loading={del.isPending} error={del.error}
      onClose={onClose}
      onConfirm={() => del.mutate(p.id_proyecto, {
        onSuccess: () => { toast.success(`Proyecto “${p.nombre_proyecto}” eliminado`); navigate('/proyectos', { replace: true }) },
      })}
    >
      <p>Se eliminará de forma permanente <strong className="text-fg">“{p.nombre_proyecto}”</strong> junto con sus etapas, asignaciones, pausas y demás registros. Esta acción no se puede deshacer.</p>
      <p>Si solo quieres detenerlo, usa <em>Cambiar estatus</em> y márcalo como “Cancelado”: así conservas su historial.</p>
    </ConfirmDialog>
  )
}

/** Resumen: a la izquierda lo que se lee y se decide (pendientes, partes, estatus, descripción); a la derecha, la
 * ficha de consulta en una sola hoja (personas, fechas, esfuerzo, empresas) y los entregables. */
function Resumen({ p, irA }: { p: Detalle; irA: (t: TabId) => void }) {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0 space-y-6">
        <Atencion p={p} irA={irA} />
        {p.es_conjunto && <Subproyectos p={p} />}
        <EstatusCard p={p} />
        <Descripcion p={p} />
      </div>
      <aside className="space-y-6" aria-label="Ficha del proyecto">
        <Ficha p={p} />
        <HitosResumenCard p={p} onVerTodos={() => irA('hitos')} />
      </aside>
    </div>
  )
}

/** Texto del caso de negocio en una columna de lectura; lo que falta se lista en una sola línea. */
function Descripcion({ p }: { p: Detalle }) {
  const campos = [
    ['Problema u oportunidad', p.problema_oportunidad],
    ['Objetivo', p.objetivo],
    ['Alcance', p.alcance],
    ['Fuera de alcance', p.fuera_de_alcance],
  ] as const
  const definidos = campos.filter(([, t]) => t)
  const faltan = campos.filter(([, t]) => !t).map(([l]) => l)
  return (
    <Card>
      <CardHeader title="Descripción" />
      <div className="max-w-[68ch] space-y-5 px-5 pb-5">
        {definidos.map(([label, text]) => (
          <div key={label}>
            <h3 className="text-sm font-medium text-fg">{label}</h3>
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-muted">{text}</p>
          </div>
        ))}
        {faltan.length > 0 && (
          <p className="font-mono text-xs text-muted">Sin definir: {faltan.join(', ').toLowerCase()}</p>
        )}
      </div>
    </Card>
  )
}

/** Bloque de la ficha: título corto y su contenido; los bloques se separan por una línea fina, no por tarjetas. */
function Bloque({ titulo, nota, children }: { titulo: string; nota?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="px-5 py-4">
      <h3 className="mb-3 flex items-baseline justify-between gap-3 text-sm font-semibold tracking-tight text-fg">
        {titulo}{nota && <span className="font-mono text-xs font-normal text-muted">{nota}</span>}
      </h3>
      {children}
    </div>
  )
}

/** Renglón etiqueta / valor: la etiqueta en mono pequeña a la izquierda, el dato alineado a la derecha. */
function Dato({ label, children, tono }: { label: string; children: React.ReactNode; tono?: 'danger' }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 font-mono text-xs text-muted">{label}</dt>
      <dd className={cn('min-w-0 text-right text-sm tabular-nums', tono === 'danger' ? 'text-danger' : 'text-fg')}>{children}</dd>
    </div>
  )
}

function Ficha({ p }: { p: Detalle }) {
  const { map: usuarios } = useUsuarioMap()
  const { map: empresas } = useEmpresaMap()
  const areas = new Map(useAreas().data?.map((a) => [a.id_area, a]))
  const plantillaUsada = usePlantillasProyecto(p.id_plantilla_proyecto ? p.departamento ?? 'General' : null).data
    ?.find((x) => x.id_plantilla_proyecto === p.id_plantilla_proyecto)
  const lider = usuarios.get(p.lider_id)
  const po = p.product_owner_id != null ? usuarios.get(p.product_owner_id) : undefined
  const areaPO = p.product_owner_id_area != null ? areas.get(p.product_owner_id_area) : undefined
  const nombrePO = po?.nombre ?? p.product_owner_nombre ?? (p.product_owner_id != null ? `Usuario #${p.product_owner_id}` : null)
  const correoPO = po?.correo ?? p.product_owner_correo
  // Una empresa puede venir con varias áreas: se muestran agrupadas.
  const impactoPorEmpresa = new Map<number, Detalle['empresas_impactadas']>()
  for (const e of p.empresas_impactadas) impactoPorEmpresa.set(e.id_empresa, [...impactoPorEmpresa.get(e.id_empresa) ?? [], e])
  const tarde = !p.fecha_real_cierre && p.fecha_proyectada && p.fecha_comprometida && p.fecha_proyectada > p.fecha_comprometida
  const presupuesto = p.horas_presupuestadas == null ? null : num(p.horas_presupuestadas)

  return (
    <Card className="divide-y divide-border/60">
      <Bloque titulo="Personas">
        <ul className="space-y-3">
          <li className="flex items-center gap-3">
            <Avatar name={lider?.nombre ?? '?'} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{lider?.nombre ?? `Usuario #${p.lider_id}`}</p>
              <p className="truncate font-mono text-xs text-muted" title={lider?.correo ?? undefined}>Líder{lider?.correo && ` · ${lider.correo}`}</p>
            </div>
          </li>
          <li className="flex items-center gap-3">
            {nombrePO == null ? <>
              <Avatar name="?" className="text-muted" />
              <p className="text-sm text-muted">Sin Product Owner: define quién valida los resultados.</p>
            </> : <>
              <Avatar name={nombrePO} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {nombrePO}{p.product_owner_id == null && <span className="ml-1.5 font-mono text-xs font-normal text-muted">externo</span>}
                </p>
                <p className="truncate font-mono text-xs text-muted" title={correoPO ?? undefined}>
                  Product Owner{areaPO && ` · ${empresas.get(areaPO.id_empresa)?.nombre_empresa ?? ''} ${areaPO.nombre_area}`}
                </p>
                {correoPO && <p className="truncate font-mono text-xs text-muted">{correoPO}</p>}
              </div>
            </>}
          </li>
        </ul>
      </Bloque>

      <Bloque titulo="Fechas">
        <dl className="space-y-2">
          <Dato label="Registro">{formatDate(p.fecha_registro)}</Dato>
          <Dato label="Inicio">{p.fecha_inicio ? formatDate(p.fecha_inicio) : <span className="text-muted">Sin iniciar</span>}</Dato>
          <Dato label="Tentativa">{formatDate(p.fecha_tentativa)}</Dato>
          <Dato label="Comprometida">{formatDate(p.fecha_comprometida)}</Dato>
          {p.fecha_real_cierre
            ? <Dato label="Cierre real">{formatDate(p.fecha_real_cierre)}</Dato>
            : p.fecha_proyectada && <Dato label="Proyectada" tono={tarde ? 'danger' : undefined}>{formatDate(p.fecha_proyectada)}</Dato>}
        </dl>
      </Bloque>

      <Bloque titulo="Esfuerzo"
        nota={presupuesto == null ? 'sin presupuesto' : p.es_conjunto ? 'suma de subproyectos' : p.horas_presupuestadas_manual ? 'ajustado a mano' : 'calculado'}>
        <dl className="space-y-2">
          {!p.es_conjunto && <Dato label="En tareas">{formatHours(p.horas_en_tareas)}</Dato>}
          <Dato label="Presupuesto">{presupuesto == null ? <span className="text-muted">—</span> : formatHours(p.horas_presupuestadas)}</Dato>
          {plantillaUsada && <Dato label="Plantilla">{plantillaUsada.nombre}</Dato>}
        </dl>
        {!p.es_conjunto && presupuesto != null && presupuesto > 0 && (
          <div className="mt-3">
            <ProgressBar label="Horas en tareas frente al presupuesto" value={(num(p.horas_en_tareas) / presupuesto) * 100}
              tone={num(p.horas_en_tareas) > presupuesto ? 'danger' : 'info'} />
          </div>
        )}
      </Bloque>

      <Bloque titulo="Empresas impactadas"
        nota={p.empresas_impactadas.length > 0 && `${impactoPorEmpresa.size} · ${p.empresas_impactadas.length} ${p.empresas_impactadas.length === 1 ? 'área' : 'áreas'}`}>
        {p.empresas_impactadas.length === 0 ? <p className="text-sm text-muted">No se registraron empresas impactadas.</p> : (
          <ul className="space-y-3">
            {[...impactoPorEmpresa].map(([idEmpresa, filas]) => (
              <li key={idEmpresa}>
                <p className="text-sm font-medium">{empresas.get(idEmpresa)?.nombre_empresa ?? `Empresa #${idEmpresa}`}</p>
                <ul className="mt-1 space-y-1.5">
                  {filas.map((e) => (
                    <li key={e.id_area ?? 'sin-area'} className="flex items-start justify-between gap-3 pl-3">
                      <div className="min-w-0">
                        <p className="text-sm">{e.id_area !== null ? areas.get(e.id_area)?.nombre_area ?? `Área #${e.id_area}` : <span className="text-muted">Sin área</span>}</p>
                        {e.notas_impacto && <p className="mt-0.5 text-xs text-muted">{e.notas_impacto}</p>}
                      </div>
                      <ImpactoBadge value={e.nivel_impacto} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Bloque>
    </Card>
  )
}

/** Lo que pide acción de alguien, reunido en un solo lugar: decisiones que pide el líder, bloqueos abiertos,
 * entregables por validar o atrasados y desfase del fin proyectado. */
function Atencion({ p, irA }: { p: Detalle; irA: (t: TabId) => void }) {
  const bloqueos = useBloqueos({ id_proyecto: p.id_proyecto, limit: 200 })
  const hitos = useHitos(p.id_proyecto)
  const estatus = useEstatus(p.id_proyecto)
  if (!bloqueos.data || !hitos.data || !estatus.data) return null

  const ultimo = estatus.data[0]
  const abiertos = bloqueos.data.filter((b) => !b.fecha_fin_bloqueo).length
  const porValidar = hitos.data.filter((h) => h.estado_hito === 'Entregado').length
  const atrasados = hitos.data.filter((h) => h.atrasado).length
  const rechazados = hitos.data.filter((h) => h.estado_hito === 'Rechazado').length
  const atraso = p.fecha_proyectada && p.fecha_comprometida ? diasEntre(p.fecha_comprometida, p.fecha_proyectada) : 0
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  const items: Array<{ clave: string; tono: 'danger' | 'warn' | 'info'; texto: React.ReactNode; accion: string; ir: TabId }> = []
  // Las decisiones del último reporte siguen abiertas hasta que el líder escriba el siguiente.
  if (ultimo?.decisiones_requeridas && !isFinal(p.estado_proyecto)) {
    items.push({
      clave: 'decisiones', tono: 'warn', ir: 'resumen', accion: '',
      texto: <>El líder pide una decisión <span className="text-muted">(semana del {formatDate(ultimo.semana)})</span>: <span className="text-fg">{ultimo.decisiones_requeridas}</span></>,
    })
  }
  if (abiertos > 0) items.push({ clave: 'bloqueos', tono: 'danger', ir: 'pausas', accion: 'Ver pausas', texto: `${plural(abiertos, 'pausa abierta', 'pausas abiertas')} detiene${abiertos === 1 ? '' : 'n'} tareas del proyecto.` })
  if (atraso > 0) items.push({ clave: 'atraso', tono: 'danger', ir: 'control', accion: 'Ver plan', texto: `El fin proyectado va ${plural(atraso, 'día', 'días')} después de la fecha comprometida.` })
  if (rechazados > 0) items.push({ clave: 'rechazados', tono: 'danger', ir: 'hitos', accion: 'Ver entregables', texto: `${plural(rechazados, 'entregable rechazado', 'entregables rechazados')} por el Product Owner.` })
  if (atrasados > 0) items.push({ clave: 'atrasados', tono: 'warn', ir: 'hitos', accion: 'Ver entregables', texto: `${plural(atrasados, 'hito pasó', 'hitos pasaron')} su fecha comprometida.` })
  if (porValidar > 0) items.push({ clave: 'validar', tono: 'info', ir: 'hitos', accion: 'Ver entregables', texto: `${plural(porValidar, 'entregable espera', 'entregables esperan')} la validación del Product Owner.` })

  if (items.length === 0) {
    return (
      <p className="flex items-center gap-2.5 rounded-xl bg-surface px-5 py-3.5 text-sm text-muted">
        <span className="size-1.5 shrink-0 rounded-full bg-ok" aria-hidden />
        Nada pendiente: sin pausas abiertas, entregables por validar ni decisiones solicitadas.
      </p>
    )
  }
  // Mismas marcas que las insignias de estatus: cuadro (crítico), rombo (aviso), aro (informativo).
  const marca = { danger: 'size-1.5 bg-danger', warn: 'size-[5px] rotate-45 bg-warn', info: 'size-1.5 rounded-full border border-info' }
  return (
    <Card>
      <CardHeader title="Requiere atención"
        action={<span className="font-mono text-xs text-muted tabular-nums">{items.length} {items.length === 1 ? 'pendiente' : 'pendientes'}</span>} />
      <ul className="divide-y divide-border/60 border-t border-border/60">
        {items.map((it) => (
          <li key={it.clave} className="flex items-baseline gap-3 px-5 py-3">
            <span className={cn('shrink-0 -translate-y-0.5', marca[it.tono])} aria-hidden />
            <p className="min-w-0 flex-1 text-sm whitespace-pre-line">{it.texto}</p>
            {it.accion && (
              <button type="button" onClick={() => irA(it.ir)} className="shrink-0 text-sm font-medium text-brand hover:underline">{it.accion}</button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}

function EtapasTab({ idProyecto, cerrado }: { idProyecto: number; cerrado: boolean }) {
  const q = useEtapas(idProyecto)
  const [editando, setEditando] = useState<Etapa | null>(null)

  return (
    <Card>
      <CardHeader title="Etapas del proyecto" subtitle="Horas efectivas frente a las estimadas. El estatus sigue al ciclo del proyecto." />
      {q.isPending ? <div className="space-y-3 p-5"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
        : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : q.data.length === 0 ? (
          <EmptyState icon={<Layers className="size-6" />} title="Sin etapas" description="Las etapas se crean junto con el proyecto, según su departamento." />
        ) : (
          <ol className="divide-y divide-border">
            {q.data.map((e) => {
              const est = num(e.horas_estimadas)
              const real = num(e.horas_efectivas_reales)
              const pct = est > 0 ? (real / est) * 100 : 0
              return (
                <li key={e.id_etapa} className="grid gap-3 px-5 py-4 sm:grid-cols-[2.5rem_1fr_16rem_2.25rem] sm:items-center">
                  <span className="flex size-8 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold text-muted" aria-label={`Etapa ${e.orden_secuencia}`}>{e.orden_secuencia}</span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-medium">{e.nombre_etapa}</h3><EtapaBadge value={e.estado_etapa} /></div>
                    <p className="mt-0.5 text-xs text-muted">{formatDate(e.fecha_inicio_est)} → {formatDate(e.fecha_fin_est)}</p>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted tabular-nums">
                      <span>{formatHours(real)} / {formatHours(est)}</span><span>{est > 0 ? `${Math.round(pct)}%` : '—'}</span>
                    </div>
                    <ProgressBar label={`Avance de ${e.nombre_etapa}`} value={pct} tone={pct > 100 ? 'danger' : e.estado_etapa === 'Completado' ? 'ok' : 'info'} />
                  </div>
                  {!cerrado && (
                    <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} aria-label={`Planificar ${e.nombre_etapa}`}
                      onClick={() => setEditando(e)} />
                  )}
                </li>
              )
            })}
          </ol>
        )}
      {editando && <EtapaFormModal etapa={editando} onClose={() => setEditando(null)} />}
    </Card>
  )
}

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })

function AsignacionesTab({ p }: { p: Detalle }) {
  const q = useAsignaciones(p.id_proyecto)
  const { map: usuarios } = useUsuarioMap()
  const [adding, setAdding] = useState(false)
  const cerrado = isFinal(p.estado_proyecto)
  const permisos = usePermisos()
  const puedeAsignar = permisos.editaProyecto(p)
  const totalHoras = q.data?.reduce((s, a) => s + num(a.horas_en_tareas), 0) ?? 0
  const costo = (horas: string, idUsuario: number) => {
    const tarifa = usuarios.get(idUsuario)?.costo_hora
    return tarifa ? num(horas) * num(tarifa) : null
  }
  const totalCosto = q.data?.reduce((s, a) => s + (costo(a.horas_en_tareas, a.id_usuario) ?? 0), 0) ?? 0

  return (
    <Card>
      <CardHeader title="Recursos asignados" subtitle={q.data?.length
          ? `${formatHours(totalHoras)} en tareas${permisos.veCostos && totalCosto > 0 ? ` · costo estimado ${moneda.format(totalCosto)}` : ''}`
          : undefined}
        action={puedeAsignar && <Button variant="primary" size="sm" icon={<Plus className="size-4" />} disabled={cerrado} onClick={() => setAdding(true)}>Asignar recurso</Button>} />
      {cerrado && (
        <p className="border-b border-border bg-surface-2/50 px-5 py-2.5 text-sm text-muted">
          No se pueden asignar recursos a un proyecto “{p.estado_proyecto}”.
        </p>
      )}
      {q.isPending ? <div className="space-y-3 p-5"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
        : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : q.data.length === 0 ? <EmptyState icon={<Users className="size-6" />} title="Sin asignaciones" description="Aún no hay personas asignadas a este proyecto." />
        : (
          <Table>
            <thead><tr><Th>Recurso</Th><Th>Rol</Th><Th className="text-right">Horas en tareas</Th>{permisos.veCostos && <Th className="text-right">Costo</Th>}</tr></thead>
            <tbody>
              {q.data.map((a) => {
                const u = usuarios.get(a.id_usuario)
                return (
                  <tr key={a.id_asignacion}>
                    <Td><div className="flex items-center gap-3">{u ? <RecursoAvatar usuario={u} /> : <Avatar name="?" />}<Link to={`/equipo/${a.id_usuario}`} className="font-medium whitespace-nowrap hover:text-brand hover:underline">{u?.nombre ?? `Usuario #${a.id_usuario}`}</Link></div></Td>
                    <Td className="text-muted">{a.perfil_requerido}</Td>
                    <Td className="text-right whitespace-nowrap tabular-nums">{formatHours(a.horas_en_tareas)}</Td>
                    {permisos.veCostos && <Td className="text-right whitespace-nowrap tabular-nums">{(() => { const c = costo(a.horas_en_tareas, a.id_usuario); return c === null ? <span className="text-muted">—</span> : moneda.format(c) })()}</Td>}
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      {adding && <AsignacionFormModal proyecto={p} onClose={() => setAdding(false)} />}
    </Card>
  )
}

/** Seguimiento del proyecto (un conjunto incluye sus subproyectos): indicadores, causas, desfases y el registro. */
function BloqueosTab({ p }: { p: Detalle }) {
  const q = useBloqueos({ id_proyecto: p.id_proyecto, limit: 200 })
  const [adding, setAdding] = useState(false)
  const cerrado = isFinal(p.estado_proyecto)

  return (
    <div className="space-y-6">
      <PanelBloqueos idProyecto={p.id_proyecto} porProyecto={p.es_conjunto} />
      <Card>
        <CardHeader title="Registro de pausas"
          subtitle={p.es_conjunto ? 'De todos los subproyectos y de las tareas generales. Abiertas primero.' : 'Abiertas primero; su tiempo sigue contando hasta cerrarlas.'}
          action={!cerrado && <Button variant="primary" size="sm" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Reportar pausa</Button>} />
        {q.isPending ? <div className="space-y-3 p-5"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
          : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
          : q.data.length === 0 ? <EmptyState icon={<AlertOctagon className="size-6" />} title="Sin pausas" description="Ninguna tarea de este proyecto se ha pausado." />
          : <BloqueosTable bloqueos={q.data} mostrarProyecto={p.es_conjunto} />}
      </Card>
      {adding && <BloqueoFormModal idProyecto={p.es_conjunto ? undefined : p.id_proyecto} onClose={() => setAdding(false)} />}
    </div>
  )
}
