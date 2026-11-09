import { useConfiguracion } from '@/api/hooks'
import { formatDate, formatHours, todayISO } from '@/lib/format'
import type { EstadoTarea, Tarea, TareaPronostico } from '@/types/api'

/** Fechas como número de día (UTC) para hacer aritmética sin desfases de zona horaria. */
const MS_DIA = 86_400_000
export const aDia = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / MS_DIA
}
export const fechaDe = (dia: number) => new Date(dia * MS_DIA)
/** 0 = domingo … 6 = sábado. */
export const diaSemana = (dia: number) => fechaDe(dia).getUTCDay()
export const hoyDia = () => aDia(todayISO())

/** [inicio, fin] de la tarea en días. Con una sola fecha dura un día; sin fechas, `null`. */
export function rangoTarea(t: Pick<Tarea, 'fecha_inicio' | 'fecha_fin'>): [number, number] | null {
  const a = t.fecha_inicio ?? t.fecha_fin
  const b = t.fecha_fin ?? t.fecha_inicio
  return a && b ? [aDia(a), aDia(b)] : null
}

/** "octubre de 2026" → "Octubre de 2026". */
export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Periodo de una tarea recurrente: "21/10/2026", "Semana del 19/10/2026" u "Octubre de 2026". */
export function textoPeriodo(t: Pick<Tarea, 'frecuencia' | 'periodo' | 'fecha_inicio'>): string {
  if (!t.periodo) return ''
  if (t.frecuencia === 'Semanal') return `Semana del ${formatDate(t.periodo)}`
  if (t.frecuencia === 'Mensual') {
    return mayuscula(fechaDe(aDia(t.periodo)).toLocaleDateString('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }))
  }
  return formatDate(t.periodo)
}

/** A quién se atendió en un soporte: "Corporativo, Cobranza", solo la empresa o null. */
export const empresaSoporte = (t: Pick<Tarea, 'nombre_empresa' | 'nombre_area'>) =>
  [t.nombre_empresa, t.nombre_area].filter(Boolean).join(', ') || null

/** De dónde viene la tarea: "Proyecto · 2. Diseño" (un subproyecto ya lleva su departamento en el nombre),
 * "Proyecto · General" si es propia de un conjunto, "Semanal · Semana del 19/10/2026" o "Soporte · Corporativo, Cobranza". */
export const origenTarea = (t: Tarea) => t.id_proyecto != null
  ? `${t.nombre_proyecto} · ${t.orden_etapa != null ? `${t.orden_etapa}. ${t.nombre_etapa}` : 'General'}`
  : t.soporte ? `Soporte · ${empresaSoporte(t) ?? formatDate(t.fecha_inicio)}`
  : `${t.frecuencia} · ${textoPeriodo(t)}`

export const vencida = (t: Tarea) => t.estado !== 'Finalizado' && !!t.fecha_fin && t.fecha_fin < todayISO()

/** Pendiente cuyo inicio planeado ya pasó: debió haber arrancado. */
export const sinIniciarATiempo = (t: Pick<Tarea, 'estado' | 'fecha_inicio'>) =>
  t.estado === 'Pendiente' && !!t.fecha_inicio && t.fecha_inicio < todayISO()

/** Por qué el pronóstico la termina cuando la termina, en palabras (mismo texto en cronograma, tarjeta y detalle). */
export function motivoProyeccion(t: Tarea, pr: TareaPronostico): string {
  const fin = formatDate(pr.fin_proyectado)
  if (t.bloqueada && pr.inicio_proyectado > pr.inicio_plan) {
    return `Espera a sus dependencias: podría empezar el ${formatDate(pr.inicio_proyectado)} y terminar el ${fin}.`
  }
  if (sinIniciarATiempo(t)) return `No ha iniciado (debía iniciar el ${formatDate(t.fecha_inicio)}): si empieza hoy, termina el ${fin}.`
  if (t.estado !== 'Pendiente' && t.fecha_fin < todayISO()) return `Sigue abierta después de su fecha límite: lo más pronto que termina es el ${fin}.`
  if (pr.fin_proyectado > t.fecha_fin) return `Sus dependencias la empujan: terminaría el ${fin}.`
  return `Termina a tiempo, el ${fin}.`
}

/** Color sólido por estado, legible en tema claro y oscuro (mismo en kanban, cronograma y calendario). */
export const tonoBarra: Record<EstadoTarea, string> = {
  Pendiente: 'bg-neutral-soft text-fg',
  'En progreso': 'bg-info text-surface',
  'En revisión': 'bg-warn text-surface',
  Finalizado: 'bg-ok text-surface',
}
/** Punto de color del estado (columnas del kanban, filas del cronograma). */
export const puntoEstado: Record<EstadoTarea, string> = {
  Pendiente: 'bg-muted/50', 'En progreso': 'bg-info', 'En revisión': 'bg-warn', Finalizado: 'bg-ok',
}

export const resumenTarea = (t: Tarea) =>
  [t.titulo, t.nombre_usuario, formatHours(t.horas_asignadas),
    t.fecha_inicio || t.fecha_fin ? `${formatDate(t.fecha_inicio)} → ${formatDate(t.fecha_fin)}` : 'Sin fechas',
    t.estado + (vencida(t) ? ' · vencida' : '') + (t.bloqueada ? ' · espera dependencias' : '')].join(' · ')

/** Domingos y días desactivados en Configuración. */
export function useDiaInhabil() {
  const config = useConfiguracion()
  const inactivos = new Set(config.data?.dias_inactivos.map(aDia))
  return (dia: number) => diaSemana(dia) === 0 || inactivos.has(dia)
}

export function LeyendaEstados() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Leyenda de estados">
      {(Object.keys(tonoBarra) as EstadoTarea[]).map((e) => (
        <li key={e} className="flex items-center gap-1.5"><span className={`size-3 rounded-sm ${tonoBarra[e]}`} aria-hidden />{e}</li>
      ))}
      <li className="flex items-center gap-1.5"><span className="size-3 rounded-sm ring-2 ring-danger" aria-hidden />Vencida</li>
    </ul>
  )
}
