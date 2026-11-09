import { useMemo, useState } from 'react'
import { AvisoEquipoTrabajo, useEquipoTrabajoActivo } from '@/features/equipos-trabajo/EquipoTrabajoActivo'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, GanttChart, KanbanSquare, LifeBuoy, SlidersHorizontal, Table2, X } from 'lucide-react'
import { useProyectos, useTarea, useTareasPersona, useUsuarios } from '@/api/hooks'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { FilterSelect } from '@/components/ui/Field'
import { BuscarTexto, FiltroMenu } from '@/components/ui/Filtros'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Card, PageHeader } from '@/components/ui/Layout'
import { Tabs } from '@/components/ui/Tabs'
import { cn } from '@/lib/cn'
import { formatHours, num, todayISO } from '@/lib/format'
import { HorasSemana } from '@/features/horas/HorasSemana'
import { ResumenPeriodo } from '@/features/horas/ResumenPeriodo'
import { RecurrenteFormModal } from '@/features/operacion/RecurrenteFormModal'
import { RecurrentesTabla, useGestionaPersona } from '@/features/operacion/RecurrentesTabla'
import { SoporteFormModal } from '@/features/operacion/SoporteFormModal'
import { TareaOperacionModal } from '@/features/operacion/TareaOperacionModal'
import { COLORES_ETIQUETA, FiltroEtiquetas } from '@/features/proyectos/Etiquetas'
import { empresaSoporte, vencida } from '@/features/tareas/fechas'
import { CalendarioTareas } from '@/features/tareas/CalendarioTareas'
import { CronogramaTareas } from '@/features/tareas/CronogramaTareas'
import { KanbanBoard } from '@/features/tareas/KanbanBoard'
import { TablaTareas, type GrupoTabla } from '@/features/tareas/TablaTareas'
import { TareaDetalleModal } from '@/features/tareas/TareaDetalleModal'
import { aplanarProyectos, ESTADOS_FINALES, ESTADOS_TAREA, FRECUENCIAS, type Etiqueta, type Tarea } from '@/types/api'

type Vista = 'tablero' | 'horas' | 'recurrentes'

/** Periodos del tablero, por fechas de la tarea (inicio–fin). */
const PERIODOS = [
  { id: 'vencidas', label: 'Vencidas' },
  { id: 'hoy', label: 'Para hoy' },
  { id: 'semana', label: 'Esta semana' },
  { id: 'mes', label: 'Este mes' },
] as const

/** Mismas vistas que el portafolio de proyectos; el id viaja en `?modo=` (sin él, la tabla). */
const VISTAS = [
  { id: 'tabla', label: 'Tabla', icon: Table2 },
  { id: 'kanban', label: 'Kanban', icon: KanbanSquare },
  { id: 'cronograma', label: 'Cronograma', icon: GanttChart },
  { id: 'calendario', label: 'Calendario', icon: CalendarDays },
] as const
type Modo = (typeof VISTAS)[number]['id']

/** Qué tareas: como los espacios del portafolio. */
const TIPOS = [
  { id: '', label: 'Todas' },
  { id: 'proyecto', label: 'De proyectos' },
  { id: 'recurrente', label: 'Recurrentes' },
  { id: 'soporte', label: 'Soporte' },
] as const

const isoDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Grupos por vencimiento, como "Mi trabajo" de monday: cada tarea cae en uno solo según su fecha límite. */
function gruposPorFecha(): GrupoTabla[] {
  const hoy = todayISO()
  const d = new Date(`${hoy}T12:00:00`)
  const domingo = new Date(d); domingo.setDate(d.getDate() + ((7 - d.getDay()) % 7))
  const domingoSig = new Date(domingo); domingoSig.setDate(domingo.getDate() + 7)
  const finSemana = isoDe(domingo), finSiguiente = isoDe(domingoSig)
  const abierta = (t: Tarea) => t.estado !== 'Finalizado'
  return [
    // El color (acento de cada fila) y la urgencia siguen la misma escala: rojo, ámbar, azul y, lo lejano, sin acento.
    { clave: 'vencidas', titulo: 'Vencidas', color: 'var(--danger)', urgencia: 'alta', incluye: (t) => abierta(t) && t.fecha_fin < hoy },
    { clave: 'hoy', titulo: 'Vencen hoy', color: 'var(--warn)', urgencia: 'media', incluye: (t) => abierta(t) && t.fecha_fin === hoy },
    { clave: 'semana', titulo: 'Esta semana', color: 'var(--brand)', urgencia: 'normal', incluye: (t) => abierta(t) && t.fecha_fin > hoy && t.fecha_fin <= finSemana },
    { clave: 'siguiente', titulo: 'La próxima semana', color: 'transparent', urgencia: 'baja', incluye: (t) => abierta(t) && t.fecha_fin > finSemana && t.fecha_fin <= finSiguiente },
    { clave: 'despues', titulo: 'Más adelante', color: 'transparent', urgencia: 'baja', incluye: (t) => abierta(t) && t.fecha_fin > finSiguiente },
    { clave: 'finalizadas', titulo: 'Finalizadas', color: 'transparent', urgencia: 'baja', incluye: (t) => !abierta(t) },
  ]
}

/** Un grupo por proyecto (por nombre) y, al final, las recurrentes y los soportes. */
function gruposPorProyecto(tareas: Tarea[]): GrupoTabla[] {
  const proyectos = [...new Map(tareas.filter((t) => t.id_proyecto != null).map((t) => [t.id_proyecto!, t.nombre_proyecto!])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
  return [
    ...proyectos.map(([id, nombre], i) => ({
      clave: `p-${id}`, titulo: nombre, color: COLORES_ETIQUETA[i % COLORES_ETIQUETA.length], incluye: (t: Tarea) => t.id_proyecto === id,
    })),
    { clave: 'recurrentes', titulo: 'Tareas recurrentes', color: '#4b5563', incluye: (t: Tarea) => t.id_recurrente != null },
    { clave: 'soporte', titulo: 'Soporte', color: 'var(--warn)', incluye: (t: Tarea) => t.soporte },
  ]
}

function rangoPeriodo(periodo: string): [string, string] | null {
  const hoy = new Date(`${todayISO()}T12:00:00`)
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  if (periodo === 'hoy') return [iso(hoy), iso(hoy)]
  if (periodo === 'semana') {
    const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7))
    const domingo = new Date(lunes); domingo.setDate(lunes.getDate() + 6)
    return [iso(lunes), iso(domingo)]
  }
  if (periodo === 'mes') return [iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1, 12)), iso(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0, 12))]
  return null
}

/** Todas las tareas de una persona: de sus proyectos, de sus tareas recurrentes y sus soportes (operación del día a día).
 * Gerentes y el Administrador pueden ver las de otra persona. */
export default function MisTareas() {
  const { sesion } = useAuth()
  const permisos = usePermisos()
  const [params, setParams] = useSearchParams()
  const personas = useUsuarios({ activo: true })
  const [creando, setCreando] = useState(false)
  const [registrando, setRegistrando] = useState(false)

  const persona = params.get('persona') ?? ''
  const idUsuario = persona ? Number(persona) : undefined
  const propio = !idUsuario || idUsuario === sesion?.id_usuario
  const sinPersona = !idUsuario && sesion?.id_usuario == null
  // `vista=resumen` (enlaces anteriores) es ahora parte de Horas.
  const vistaParam = params.get('vista') === 'resumen' ? 'horas' : params.get('vista')
  const vista: Vista = (['horas', 'recurrentes'] as const).find((v) => v === vistaParam) ?? 'tablero'
  const modoHoras = params.get('horas') === 'registro' ? 'registro' : 'resumen'
  // Mismo criterio que el tablero: sin proyectos cerrados y, con un equipo de trabajo activo, solo los suyos.
  const equipo = useEquipoTrabajoActivo().id
  const abiertas = useTareasPersona(idUsuario).data?.filter((t) => t.estado !== 'Finalizado'
    && (!t.estado_proyecto || !ESTADOS_FINALES.includes(t.estado_proyecto))
    && (equipo == null || t.id_proyecto == null || t.id_equipo_trabajo === equipo)).length

  const set = (cambios: Record<string, string>) => setParams((p) => {
    const n = new URLSearchParams(p)
    for (const [k, v] of Object.entries(cambios)) { if (v) n.set(k, v); else n.delete(k) }
    return n
  }, { replace: true })

  return (
    <>
      <PageHeader title={propio ? 'Mis tareas' : 'Tareas'}
        description={propio ? 'Lo que tienes asignado en proyectos, tus tareas recurrentes y los soportes que atiendes.'
          : 'Lo asignado a esta persona en proyectos, sus tareas recurrentes y sus soportes.'}
        actions={<>
          {permisos.gestionaEquipo && (
            <FilterSelect label="Ver tareas de" value={persona} onChange={(v) => set({ persona: v })}>
              <option value="">{sesion?.id_usuario != null ? 'Mis tareas' : 'Elige una persona…'}</option>
              {personas.data?.filter((u) => u.tipo_recurso !== 'Activo' && u.id_usuario !== sesion?.id_usuario)
                .map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}</option>)}
            </FilterSelect>
          )}
          {/* Lo más frecuente del día a día: registrar lo que llegó sin planearse. */}
          <Button variant="primary" icon={<LifeBuoy className="size-4" />} disabled={sinPersona} onClick={() => setRegistrando(true)}>Registrar soporte</Button>
        </>} />

      <Tabs label="Vistas de tareas" value={vista} onChange={(v) => set({ vista: v === 'tablero' ? '' : v })}
        tabs={[
          { id: 'tablero', label: 'Tareas', count: abiertas },
          { id: 'horas', label: propio ? 'Mis horas' : 'Horas' },
          { id: 'recurrentes', label: 'Recurrentes' },
        ]} />

      <div role="tabpanel" id={`panel-${vista}`} aria-labelledby={`tab-${vista}`} className="pt-4">
        {sinPersona ? (
          <Card><EmptyState icon={<KanbanSquare className="size-6" />} title="Tu sesión no está ligada a una persona del Equipo"
            description="Elige a quién quieres ver en el selector de arriba." /></Card>
        ) : vista === 'tablero' ? (
          <Tablero idUsuario={idUsuario} propio={propio} onRegistrarSoporte={() => setRegistrando(true)} />
        ) : vista === 'horas' ? (
          <div className="space-y-4">
            {/* Revisar lo trabajado o capturarlo: la misma información, dos tareas distintas. */}
            <div role="group" aria-label="Horas" className="inline-flex rounded-lg bg-surface-2 p-1">
              {([['resumen', 'Resumen'], ['registro', 'Capturar horas']] as const).map(([v, label]) => (
                <button key={v} type="button" aria-pressed={modoHoras === v} onClick={() => set({ horas: v === 'resumen' ? '' : v })}
                  className={cn('rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                    modoHoras === v ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{label}</button>
              ))}
            </div>
            {modoHoras === 'resumen' ? <ResumenPeriodo idUsuario={idUsuario} propio={propio} /> : <HorasSemana idUsuario={idUsuario} />}
          </div>
        ) : (
          <RecurrentesTabla filtro={{ id_usuario: idUsuario ?? sesion?.id_usuario ?? undefined }} onCrear={() => setCreando(true)} />
        )}
      </div>

      {creando && <RecurrenteFormModal onClose={() => setCreando(false)} />}
      {registrando && <SoporteFormModal idUsuario={idUsuario} onClose={() => setRegistrando(false)} />}
    </>
  )
}

function Tablero({ idUsuario, propio, onRegistrarSoporte }: { idUsuario?: number; propio: boolean; onRegistrarSoporte: () => void }) {
  const [params, setParams] = useSearchParams()
  const q = useTareasPersona(idUsuario)
  const gestionaPersona = useGestionaPersona()
  const { gestionaEquipo, gestionaProyecto } = usePermisos()
  // Quién gestiona cada proyecto (para editar desde aquí título, fechas y horas de sus tareas).
  const portafolio = useProyectos({ limit: 200 })
  const proyectoDe = useMemo(() => new Map(aplanarProyectos(portafolio.data?.items ?? []).map((p) => [p.id_proyecto, p])), [portafolio.data])

  // Filtros en la URL: se conservan al recargar o compartir el enlace.
  const tipo = params.get('tipo') ?? ''            // '' | 'proyecto' | 'recurrente' | 'soporte'
  const proyecto = params.get('proyecto') ?? ''
  const frecuencia = params.get('frecuencia') ?? ''
  const estado = params.get('estado') ?? ''
  const periodo = params.get('periodo') ?? ''
  const etiquetas = (params.get('etiquetas') ?? '').split(',').filter(Boolean).map(Number)
  const buscar = params.get('q') ?? ''
  const modo: Modo = VISTAS.find((v) => v.id === params.get('modo'))?.id ?? 'tabla'
  const agrupar = params.get('agrupar') === 'proyecto' ? 'proyecto' : 'fecha'
  const set = (cambios: Record<string, string>) => setParams((p) => {
    const n = new URLSearchParams(p)
    for (const [k, v] of Object.entries(cambios)) { if (v) n.set(k, v); else n.delete(k) }
    return n
  }, { replace: true })
  const hayFiltros = !!(tipo || proyecto || frecuencia || estado || periodo || etiquetas.length || buscar.trim())
  const limpiar = () => set({ tipo: '', proyecto: '', frecuencia: '', estado: '', periodo: '', etiquetas: '', q: '' })
  // Cada tipo descarta los filtros que no le aplican (p. ej. el proyecto en las recurrentes).
  const elegirTipo = (id: string) => set({
    tipo: id, ...(id === 'proyecto' ? { frecuencia: '' } : id === 'recurrente' ? { proyecto: '' } : id === 'soporte' ? { proyecto: '', frecuencia: '' } : {}),
  })
  const secundariosActivos = !!(frecuencia || etiquetas.length)
  const [masFiltros, setMasFiltros] = useState(false)
  const verSecundarios = masFiltros || secundariosActivos

  // Las de proyectos cerrados ya no se pueden mover: se ocultan del tablero. Con un equipo de trabajo activo, solo
  // las de sus proyectos (las recurrentes son de la persona y se conservan).
  const equipo = useEquipoTrabajoActivo().id
  const todas = useMemo(
    () => q.data?.filter((t) => (!t.estado_proyecto || !ESTADOS_FINALES.includes(t.estado_proyecto))
      && (equipo == null || t.id_proyecto == null || t.id_equipo_trabajo === equipo)) ?? [],
    [q.data, equipo],
  )
  // Opciones de los filtros a partir de las propias tareas.
  const proyectos = useMemo(() => [...new Map(todas.filter((t) => t.id_proyecto != null)
    .map((t) => [t.id_proyecto!, t.nombre_proyecto!])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [todas])
  const opcionesEtiquetas = useMemo(() => [...new Map(todas.flatMap((t) => t.etiquetas).map((e) => [e.id_etiqueta, e])).values()]
    .sort((a: Etiqueta, b: Etiqueta) => a.departamento.localeCompare(b.departamento) || a.nombre.localeCompare(b.nombre)), [todas])

  const texto = buscar.trim().toLowerCase()
  // Todo menos el periodo: sobre esto se cuentan los atajos (vencidas, hoy, semana, mes).
  const sinPeriodo = todas.filter((t) =>
    (!texto || t.titulo.toLowerCase().includes(texto) || (t.nombre_proyecto ?? '').toLowerCase().includes(texto)
      || (empresaSoporte(t) ?? '').toLowerCase().includes(texto))
    && (tipo !== 'proyecto' || t.id_proyecto != null)
    && (tipo !== 'recurrente' || t.id_recurrente != null)
    && (tipo !== 'soporte' || t.soporte)
    && (!proyecto || String(t.id_proyecto) === proyecto)
    && (!frecuencia || t.frecuencia === frecuencia)
    && (!estado || t.estado === estado)
    && (!etiquetas.length || t.etiquetas.some((e) => etiquetas.includes(e.id_etiqueta))))
  const enPeriodo = (t: Tarea, p: string) => {
    if (p === 'vencidas') return vencida(t)
    const r = rangoPeriodo(p)
    return !r || (t.fecha_fin >= r[0] && t.fecha_inicio <= r[1])
  }
  const tareas = periodo ? sinPeriodo.filter((t) => enPeriodo(t, periodo)) : sinPeriodo
  const atajos = PERIODOS.map((p) => ({ ...p, n: sinPeriodo.filter((t) => t.estado !== 'Finalizado' && enPeriodo(t, p.id)).length }))

  // Detalle: de la lista o, si llegó por enlace y no está a la vista (filtros, otra persona), se consulta aparte.
  const tareaParam = Number(params.get('tarea')) || null
  const [idDetalle, setIdDetalle] = useState<number | null>(tareaParam)
  const [ultimoParam, setUltimoParam] = useState(tareaParam)
  if (tareaParam !== ultimoParam) { setUltimoParam(tareaParam); if (tareaParam) setIdDetalle(tareaParam) }
  const enLista = q.data?.find((t) => t.id_tarea === idDetalle)
  const consultada = useTarea(idDetalle != null && q.isSuccess && !enLista ? idDetalle : null)
  const detalle = enLista ?? consultada.data
  const cerrarDetalle = () => { setIdDetalle(null); set({ tarea: '' }) }
  const [editando, setEditando] = useState<Tarea | null>(null)

  // Mover: la persona o quien gestiona. Editar con el formulario: solo las de operación, recurrentes y soportes (las de
  // proyecto, en su proyecto).
  const puedeMover = (t: Tarea) => propio || gestionaEquipo || gestionaPersona(t.id_usuario)
  const editable = (t: Tarea) => t.id_proyecto == null && gestionaPersona(t.id_usuario)
  // En la tabla, título, fechas y horas: las recurrentes de quien las gestiona y las de proyectos que gestiona.
  const editaEnTabla = (t: Tarea) => {
    if (t.id_proyecto == null) return editable(t)
    const p = proyectoDe.get(t.id_proyecto)
    return !!p && gestionaProyecto(p)
  }
  const abiertas = tareas.filter((t) => t.estado !== 'Finalizado')

  return (
    <div className="space-y-4">
      <AvisoEquipoTrabajo que="las tareas de proyectos" />
      {/* Una sola barra: arriba qué buscar y cómo verlo; abajo, atajos por vencimiento con su cuenta. */}
      <Card>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <BuscarTexto value={buscar} onChange={(v) => set({ q: v })} label="Buscar tareas por título, proyecto o empresa"
            placeholder="Buscar tarea, proyecto o empresa…" className="w-full sm:w-64" />
          <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-1.5">
            <FiltroMenu etiqueta="Tipo" value={tipo} onChange={elegirTipo}
              opciones={TIPOS.filter((t) => t.id).map((t) => ({ valor: t.id, label: t.label }))} />
            {tipo !== 'recurrente' && tipo !== 'soporte' && proyectos.length > 0 && (
              <FiltroMenu etiqueta="Proyecto" value={proyecto} onChange={(v) => set({ proyecto: v })} buscar={proyectos.length > 8}
                opciones={proyectos.map(([id, nombre]) => ({ valor: String(id), label: nombre }))} />
            )}
            <FiltroMenu etiqueta="Estatus" value={estado} onChange={(v) => set({ estado: v })}
              opciones={ESTADOS_TAREA.map((e) => ({ valor: e, label: e }))} />
            {verSecundarios && <>
              {tipo !== 'proyecto' && tipo !== 'soporte' && (
                <FiltroMenu etiqueta="Frecuencia" value={frecuencia} onChange={(v) => set({ frecuencia: v })}
                  opciones={FRECUENCIAS.map((x) => ({ valor: x, label: x }))} />
              )}
              <FiltroEtiquetas pildora opciones={opcionesEtiquetas} value={etiquetas} onChange={(ids) => set({ etiquetas: ids.join(',') })}
                vacio="Ninguna de estas tareas tiene etiquetas." />
            </>}
            {/* Con alguno de estos filtros activo siempre se ven: ocultarlos escondería por qué cambió el resultado. */}
            {!secundariosActivos && (
              <button type="button" aria-expanded={masFiltros} onClick={() => setMasFiltros(!masFiltros)}
                className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-fg">
                <SlidersHorizontal className="size-3.5" aria-hidden />{masFiltros ? 'Menos filtros' : 'Más filtros'}
              </button>
            )}
            {hayFiltros && <Button size="sm" variant="ghost" icon={<X className="size-4" />} onClick={limpiar}>Limpiar</Button>}
          </div>
          <div role="group" aria-label="Vista de tareas" className="inline-flex rounded-lg border border-border bg-surface p-0.5 lg:ml-auto">
            {VISTAS.map(({ id: v, label, icon: Icon }) => (
              <button key={v} type="button" aria-pressed={modo === v} title={label} onClick={() => set({ modo: v === 'tabla' ? '' : v })}
                className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                  modo === v ? 'bg-brand-soft text-brand' : 'text-muted hover:text-fg')}>
                <Icon className="size-4" aria-hidden /><span className="sr-only xl:not-sr-only">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border px-4 py-2.5">
          <div role="group" aria-label="Vencimiento" className="flex flex-wrap items-center gap-1.5">
            {atajos.map((a) => {
              const activo = periodo === a.id
              const urgente = a.id === 'vencidas' && a.n > 0
              return (
                <button key={a.id} type="button" aria-pressed={activo} onClick={() => set({ periodo: activo ? '' : a.id })}
                  className={cn('inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[13px] font-medium transition-colors',
                    activo ? (urgente ? 'border-danger bg-danger-soft text-danger' : 'border-brand bg-brand-soft text-brand')
                      : urgente ? 'border-danger/40 text-danger hover:bg-danger-soft' : 'border-border text-muted hover:border-border-strong hover:text-fg')}>
                  {a.label}
                  <span className={cn('rounded-full px-1.5 text-xs tabular-nums',
                    urgente ? 'bg-danger text-surface' : activo ? 'bg-brand text-surface' : 'bg-surface-2')}>{a.n}</span>
                </button>
              )
            })}
          </div>
          {q.data && (
            <p className="text-sm text-muted sm:ml-auto" aria-live="polite">
              <span className="font-medium text-fg tabular-nums">{abiertas.length}</span> {abiertas.length === 1 ? 'abierta' : 'abiertas'}
              {abiertas.length !== tareas.length && <> de {tareas.length}</>}, <span className="tabular-nums">{formatHours(abiertas.reduce((s, t) => s + num(t.horas_asignadas), 0))}</span> por hacer
            </p>
          )}
          {modo === 'tabla' && (
            <div role="group" aria-label="Agrupar la tabla" className="inline-flex items-center gap-1.5 text-sm">
              <span className="text-muted">Agrupar por</span>
              <div className="inline-flex rounded-lg bg-surface-2 p-0.5">
                {([['fecha', 'Vencimiento'], ['proyecto', 'Origen']] as const).map(([v, label]) => (
                  <button key={v} type="button" aria-pressed={agrupar === v} onClick={() => set({ agrupar: v === 'fecha' ? '' : v })}
                    className={cn('rounded-md px-2.5 py-0.5 text-sm font-medium transition-colors',
                      agrupar === v ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{label}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>

      {q.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-48" />)}</div>
      ) : q.isError ? (
        <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
      ) : tareas.length === 0 && tipo === 'soporte' && !(proyecto || frecuencia || estado || periodo || etiquetas.length || buscar.trim()) ? (
        <Card><EmptyState icon={<LifeBuoy className="size-6" />} title="Sin soportes registrados"
          description="Registra aquí lo que llega sin planearse (un incidente, una solicitud al momento) con las horas que tomó: cuentan en tu registro de horas y en la carga de operación."
          action={<Button variant="primary" icon={<LifeBuoy className="size-4" />} onClick={onRegistrarSoporte}>Registrar soporte</Button>} /></Card>
      ) : tareas.length === 0 ? (
        <Card><EmptyState icon={<KanbanSquare className="size-6" />}
          title={hayFiltros ? 'Ninguna tarea coincide' : 'Sin tareas pendientes'}
          description={hayFiltros ? 'Prueba con otros filtros.'
            : propio ? 'Aquí aparecen las tareas que te asignen en proyectos y las de tus tareas recurrentes.' : 'Esta persona no tiene tareas abiertas.'}
          action={hayFiltros && <Button onClick={limpiar}>Limpiar filtros</Button>} /></Card>
      ) : modo === 'tabla' ? (
          <TablaTareas tareas={tareas} grupos={agrupar === 'fecha' ? gruposPorFecha() : gruposPorProyecto(tareas)} sinBuscador
            etiqueta={propio ? 'Mis tareas' : 'Tareas de la persona'} clave={`mis-tareas-${agrupar}${tipo === 'soporte' ? '-soporte' : ''}`}
            // Los soportes casi siempre se registran ya resueltos: en su vista, las finalizadas se ven de entrada.
            plegadosIniciales={tipo === 'soporte' ? [] : ['finalizadas']} editaTodo={editaEnTabla} mueve={puedeMover}
            onAbrir={(t) => setIdDetalle(t.id_tarea)} />
      ) : modo === 'kanban' ? (
        <KanbanBoard tareas={tareas} mostrarProyecto puedeMover={puedeMover}
          onEditar={setEditando} puedeEditar={editable} onAbrir={(t) => setIdDetalle(t.id_tarea)} />
      ) : modo === 'cronograma' ? (
        <CronogramaTareas tareas={tareas} agruparPor="proyecto" onAbrir={(t) => setIdDetalle(t.id_tarea)} />
      ) : (
        <CalendarioTareas tareas={tareas} onAbrir={(t) => setIdDetalle(t.id_tarea)} />
      )}

      {detalle && !editando && (
        <TareaDetalleModal tarea={detalle} onClose={cerrarDetalle}
          onEditar={editable(detalle) ? () => setEditando(detalle) : undefined} />
      )}
      {editando && <TareaOperacionModal tarea={editando} onClose={() => setEditando(null)} />}
    </div>
  )
}
