import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertOctagon, CalendarClock, CalendarDays, CheckCircle2, ChevronRight, Clock, Lock, MessageSquare, MoreHorizontal, LifeBuoy, Repeat } from 'lucide-react'
import { usePronosticosTareas } from '@/api/control'
import { useUpdateTarea } from '@/api/hooks'
import { Avatar } from '@/components/ui/Layout'
import { MenuOpciones, type Opcion } from '@/components/ui/Popover'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDate, formatHours } from '@/lib/format'
import { ApiError } from '@/lib/http'
import { ESTADOS_TAREA, parteTarea, type EstadoTarea, type Tarea, type TareaPronostico, type TareaRelacionada } from '@/types/api'
import { EtiquetasList } from '@/features/proyectos/Etiquetas'
import { formatDesfase, formatDiasHabiles } from '@/features/bloqueos/tiempo'
import { ContadorHitos } from '@/features/hitos/Hitos'
import { ProveedorChip } from '@/features/proveedores/ProveedorChip'
import { aDia, fechaDe, hoyDia, motivoProyeccion, empresaSoporte, puntoEstado, textoPeriodo } from './fechas'

/** Dependencias sin terminar (la tarea no puede salir de Pendiente mientras haya alguna). */
export const dependenciasPendientes = (t: Tarea) => t.dependencias.filter((d) => d.estado !== 'Finalizado')

/** “Título”, con su departamento (o "General") si es de otra parte del proyecto conjunto. */
export const nombreRelacionada = (d: TareaRelacionada, t: Pick<Tarea, 'id_proyecto'>) =>
  d.id_proyecto !== t.id_proyecto ? `“${d.titulo}” (${parteTarea(d)})` : `“${d.titulo}”`


/** Kanban de tareas. Las tarjetas se arrastran entre columnas o se mueven con los botones (teclado).
 * `puedeMover`: la persona asignada o quien gestiona el proyecto. */
export function KanbanBoard({ tareas, puedeMover, onEditar, puedeEditar, onAbrir, mostrarProyecto, mostrarParte }: {
  tareas: Tarea[]
  puedeMover: (t: Tarea) => boolean
  onEditar?: (t: Tarea) => void
  /** Con `onEditar`: en qué tarjetas mostrar "Editar" (por defecto, en todas). */
  puedeEditar?: (t: Tarea) => boolean
  /** Abre el detalle (historial y comentarios). */
  onAbrir: (t: Tarea) => void
  /** En "Mis tareas": muestra proyecto y etapa en vez de la persona. */
  mostrarProyecto?: boolean
  /** En la vista general de un conjunto: muestra el departamento (o "General") y la etapa de cada tarea. */
  mostrarParte?: boolean
}) {
  const toast = useToast()
  const update = useUpdateTarea()
  // Movimiento optimista: la tarjeta cambia de columna antes de que responda la API.
  const [pendientes, setPendientes] = useState<Record<number, EstadoTarea>>({})
  const [arrastrando, setArrastrando] = useState<number | null>(null)
  const [sobre, setSobre] = useState<EstadoTarea | null>(null)

  const estadoDe = (t: Tarea) => pendientes[t.id_tarea] ?? t.estado
  // Fin proyectado por la ruta crítica de cada proyecto con tareas abiertas en el tablero.
  const proyectos = [...new Set(tareas.flatMap((t) => (t.id_proyecto != null && t.estado !== 'Finalizado' ? [t.id_proyecto] : [])))].sort((a, b) => a - b)
  const pronostico = usePronosticosTareas(proyectos)

  const mover = (t: Tarea, estado: EstadoTarea) => {
    if (estadoDe(t) === estado || !puedeMover(t)) return
    if (estado !== 'Pendiente' && t.bloqueada) {
      const lista = dependenciasPendientes(t).map((d) => nombreRelacionada(d, t)).join(', ')
      toast.error(`“${t.titulo}” depende de ${lista}: termínala(s) primero`)
      return
    }
    setPendientes((p) => ({ ...p, [t.id_tarea]: estado }))
    const limpiar = () => setPendientes(({ [t.id_tarea]: _, ...resto }) => resto)
    update.mutate({ id_tarea: t.id_tarea, estado }, {
      onSuccess: () => { if (estado === 'Finalizado') toast.success(`“${t.titulo}” finalizada. Abre la tarea para registrar sus horas reales.`) },
      onError: (e) => toast.error(e instanceof ApiError ? e.message : 'No se pudo mover la tarea'),
      onSettled: limpiar,
    })
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {ESTADOS_TAREA.map((col) => {
        const lista = tareas.filter((t) => estadoDe(t) === col)
        return (
          <section
            key={col} aria-label={`${col}: ${lista.length} tareas`}
            onDragOver={(e) => { if (arrastrando !== null) { e.preventDefault(); setSobre(col) } }}
            onDragLeave={() => setSobre((s) => (s === col ? null : s))}
            onDrop={(e) => {
              e.preventDefault(); setSobre(null)
              const t = tareas.find((x) => x.id_tarea === arrastrando)
              if (t) mover(t, col)
            }}
            className={cn('flex min-h-40 flex-col rounded-xl bg-surface-2/60 transition-colors',
              sobre === col && 'border-brand bg-brand-soft/40')}
          >
            <header className="flex items-center gap-2 px-3 py-2.5">
              <span className={cn('size-2 rounded-full', puntoEstado[col])} aria-hidden />
              <h3 className="text-sm font-medium">{col}</h3>
              <span className="ml-auto text-xs text-muted tabular-nums">{lista.length}</span>
            </header>
            <ol className="flex flex-1 flex-col gap-2 px-2 pb-2">
              {lista.map((t) => (
                <TareaCard
                  key={t.id_tarea} t={t} pr={pronostico.get(t.id_tarea)} estado={estadoDe(t)} movible={puedeMover(t)} mostrarProyecto={mostrarProyecto} mostrarParte={mostrarParte}
                  onMover={(e) => mover(t, e)} onEditar={onEditar && (!puedeEditar || puedeEditar(t)) ? () => onEditar(t) : undefined} onAbrir={() => onAbrir(t)}
                  onDragStart={() => setArrastrando(t.id_tarea)} onDragEnd={() => { setArrastrando(null); setSobre(null) }}
                />
              ))}
              {lista.length === 0 && <li className="px-2 py-6 text-center text-xs text-muted">Sin tareas</li>}
            </ol>
          </section>
        )
      })}
    </div>
  )
}

/** Siguiente paso natural de cada estado, nombrado como acción. */
const SIGUIENTE: Partial<Record<EstadoTarea, { a: EstadoTarea; texto: string }>> = {
  Pendiente: { a: 'En progreso', texto: 'Iniciar' },
  'En progreso': { a: 'En revisión', texto: 'Enviar a revisión' },
  'En revisión': { a: 'Finalizado', texto: 'Finalizar' },
}
const diaCorto = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const corta = (dia: number) => diaCorto.format(fechaDe(dia)).replace('.', '')

/** Cuándo vence, en palabras: lo urgente primero ("Venció hace 2 días", "Vence hoy", "Vence en 3 días"). */
function vencimiento(t: Tarea, finalizada: boolean): { texto: string; tono: string } | null {
  if (finalizada) {
    return { texto: t.fecha_finalizacion ? `Terminada el ${corta(aDia(t.fecha_finalizacion))}` : 'Terminada', tono: 'text-muted' }
  }
  if (!t.fecha_fin) return null
  const dias = aDia(t.fecha_fin) - hoyDia()
  if (dias < 0) return { texto: `Venció hace ${-dias} ${dias === -1 ? 'día' : 'días'}`, tono: 'font-medium text-danger' }
  if (dias === 0) return { texto: 'Vence hoy', tono: 'font-medium text-warn' }
  if (dias === 1) return { texto: 'Vence mañana', tono: 'font-medium text-warn' }
  if (dias <= 7) return { texto: `Vence en ${dias} días`, tono: 'text-fg' }
  return { texto: `Vence el ${corta(aDia(t.fecha_fin))}`, tono: 'text-muted' }
}

type AccionMenu = EstadoTarea | 'editar'

function TareaCard({ t, pr, estado, movible, mostrarProyecto, mostrarParte, onMover, onEditar, onAbrir, onDragStart, onDragEnd }: {
  t: Tarea; pr?: TareaPronostico; estado: EstadoTarea; movible: boolean; mostrarProyecto?: boolean; mostrarParte?: boolean
  onMover: (e: EstadoTarea) => void; onEditar?: () => void; onAbrir: () => void; onDragStart: () => void; onDragEnd: () => void
}) {
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const finalizada = estado === 'Finalizado'
  const espera = finalizada ? [] : dependenciasPendientes(t)
  // Con dependencias sin terminar solo puede quedarse en Pendiente.
  const bloqueada = t.bloqueada && estado === 'Pendiente'
  // Bloqueo reportado (las esperas por dependencias se avisan aparte).
  const reportado = t.bloqueo_abierto && !t.bloqueo_abierto.automatico ? t.bloqueo_abierto : null
  const esperaDias = t.bloqueo_abierto?.automatico ? t.bloqueo_abierto.dias : null
  const vence = vencimiento(t, finalizada)
  // Fin proyectado: cuándo terminaría según sus dependencias y su avance, frente a su fecha límite.
  const tarde = pr && !finalizada && t.fecha_fin ? aDia(pr.fin_proyectado) - aDia(t.fecha_fin) : null
  const siguiente = movible && !bloqueada ? SIGUIENTE[estado] : undefined
  const opciones: Opcion<AccionMenu>[] = [
    ...(movible ? ESTADOS_TAREA.filter((e) => e !== estado).map((e) => ({
      valor: e as AccionMenu, label: `Mover a ${e}`,
      deshabilitada: e !== 'Pendiente' && t.bloqueada, ayuda: e !== 'Pendiente' && t.bloqueada ? 'Espera a sus dependencias' : undefined,
    })) : []),
    ...(onEditar ? [{ valor: 'editar' as const, label: 'Editar tarea' }] : []),
  ]

  // Contexto arriba del título: de dónde es la tarea (solo cuando no es obvio en la vista).
  const contexto = mostrarProyecto && t.id_proyecto != null ? (
    <Link to={`/proyectos/${t.id_proyecto}`} className="relative z-10 truncate hover:text-brand hover:underline">
      {t.nombre_proyecto}, {t.orden_etapa != null ? `${t.orden_etapa}. ${t.nombre_etapa}` : 'General'}
    </Link>
  ) : t.id_recurrente != null ? (
    <span className="inline-flex items-center gap-1 truncate"><Repeat className="size-3 shrink-0 text-info" aria-hidden />{t.frecuencia}, {textoPeriodo(t)}</span>
  ) : t.soporte ? (
    <span className="inline-flex min-w-0 items-center gap-1"><LifeBuoy className="size-3 shrink-0 text-warn" aria-hidden />
      <span className="truncate">Soporte{empresaSoporte(t) ? `, ${empresaSoporte(t)}` : ''}</span></span>
  ) : mostrarParte ? (
    <span className="truncate">
      <span className={cn('font-medium', t.departamento ? 'text-fg' : 'text-brand')}>{parteTarea(t)}</span>
      {t.orden_etapa != null && `, ${t.orden_etapa}. ${t.nombre_etapa}`}
    </span>
  ) : null

  return (
    <li
      draggable={movible}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart() }}
      onDragEnd={onDragEnd}
      className={cn('group relative rounded-lg border bg-surface p-3 shadow-sm transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-md',
        reportado ? 'border-danger/40' : 'border-border', movible && 'cursor-grab active:cursor-grabbing', estado !== t.estado && 'opacity-60')}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {contexto && <p className="mb-1 flex min-w-0 text-xs text-muted">{contexto}</p>}
          {/* Toda la tarjeta abre el detalle; los controles internos quedan por encima. */}
          <button type="button" onClick={onAbrir}
            className={cn('line-clamp-2 text-left text-sm leading-snug font-medium after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-brand',
              finalizada ? 'text-muted' : 'text-fg')}>
            {t.titulo}
          </button>
        </div>
        {opciones.length > 0 && (
          <button type="button" aria-label={`Más acciones para “${t.titulo}”`} aria-haspopup="listbox"
            onClick={(e) => setMenu(e.currentTarget)}
            className="relative z-10 -mt-1 -mr-1.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
            <MoreHorizontal className="size-4" />
          </button>
        )}
      </div>

      {t.id_recurrente != null && t.etiquetas.length > 0 && <EtiquetasList etiquetas={t.etiquetas} className="mt-1.5" />}

      {reportado ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-md bg-danger-soft px-2 py-1.5 text-xs text-danger" title={reportado.descripcion ?? undefined}>
          <AlertOctagon className="mt-px size-3.5 shrink-0" aria-hidden />
          <span><span className="font-semibold">En pausa {formatDiasHabiles(reportado.dias)}</span>: {reportado.causa_raiz}</span>
        </p>
      ) : espera.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 rounded-md bg-warn-soft px-2 py-1.5 text-xs text-warn">
          <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            Espera a {espera.map((d) => nombreRelacionada(d, t)).join(', ')}
            {esperaDias != null && Number(esperaDias) > 0 && <span className="font-semibold"> ({formatDiasHabiles(esperaDias)})</span>}
          </span>
        </p>
      )}

      {/* Quién y cuándo */}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
        {t.nombre_proveedor ? (
          <span className="flex min-w-0 items-center gap-1.5 text-muted">
            <ProveedorChip nombre={t.nombre_proveedor} />
            <span className="truncate" title="Supervisor interno">supervisa {t.nombre_usuario.split(' ')[0]}</span>
          </span>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5 text-muted">
            <Avatar name={t.nombre_usuario} className="size-5 text-[9px]" /><span className="truncate">{t.nombre_usuario}</span>
          </span>
        )}
        <span className="flex shrink-0 flex-col items-end gap-0.5">
        {vence && (
          <span className={cn('inline-flex shrink-0 items-center gap-1 tabular-nums', vence.tono)}
            title={[t.fecha_inicio && `Del ${formatDate(t.fecha_inicio)} al ${formatDate(t.fecha_fin)}`,
              (t.desfase_dias ?? 0) > 0 && `${formatDesfase(t.desfase_dias)} hábiles contra la fecha original (${formatDate(t.fecha_fin_base)})`]
              .filter(Boolean).join('. ') || undefined}>
            {finalizada ? <CheckCircle2 className="size-3.5 text-ok" aria-hidden /> : <CalendarDays className="size-3.5" aria-hidden />}
            {vence.texto}
            {!finalizada && (t.desfase_dias ?? 0) > 0 && <span className="rounded bg-danger-soft px-1 text-[10px] font-semibold text-danger">{formatDesfase(t.desfase_dias)}</span>}
          </span>
        )}
        {pr && tarde !== null && (
          <span className={cn('inline-flex items-center gap-1 tabular-nums', tarde > 0 ? (pr.critica ? 'font-medium text-danger' : 'font-medium text-warn') : 'text-muted')}
            title={`${motivoProyeccion(t, pr)} ${pr.critica
              ? 'Está en la ruta crítica: si se retrasa, mueve el fin del proyecto.'
              : `Holgura: ${pr.holgura} ${pr.holgura === 1 ? 'día hábil' : 'días hábiles'} antes de mover el fin del proyecto.`}`}>
            <CalendarClock className="size-3.5" aria-hidden />
            {tarde > 0 ? `Proyectada ${corta(aDia(pr.fin_proyectado))}, ${tarde} ${tarde === 1 ? 'día' : 'días'} tarde` : 'Proyección a tiempo'}
          </span>
        )}
        </span>
      </div>

      {/* Datos secundarios y el siguiente paso */}
      <div className="mt-2 flex min-h-7 items-center gap-3 text-xs text-muted tabular-nums">
        {t.id_proveedor == null && <span className="inline-flex items-center gap-1" title="Horas asignadas"><Clock className="size-3.5" aria-hidden />{formatHours(t.horas_asignadas)}</span>}
        {t.num_comentarios > 0 && (
          <span className="inline-flex items-center gap-1" title={`${t.num_comentarios} ${t.num_comentarios === 1 ? 'comentario' : 'comentarios'}`}>
            <MessageSquare className="size-3.5" aria-hidden />{t.num_comentarios}
          </span>
        )}
        <ContadorHitos total={t.num_hitos} aprobados={t.hitos_aprobados} className="shrink-0" />
        {siguiente && (
          <button type="button" onClick={() => onMover(siguiente.a)}
            className={cn('relative z-10 ml-auto inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors',
              siguiente.a === 'Finalizado' ? 'border-ok/40 text-ok hover:bg-ok-soft' : 'border-border text-fg hover:border-brand hover:text-brand')}>
            {siguiente.a === 'Finalizado' ? <CheckCircle2 className="size-3.5" aria-hidden /> : <ChevronRight className="size-3.5" aria-hidden />}
            {siguiente.texto}
          </button>
        )}
      </div>

      {menu && (
        <MenuOpciones<AccionMenu> anchor={menu} opciones={opciones} label={`Acciones de “${t.titulo}”`} width={220}
          onClose={() => setMenu(null)} onElegir={(v) => (v === 'editar' ? onEditar?.() : onMover(v))} />
      )}
    </li>
  )
}
