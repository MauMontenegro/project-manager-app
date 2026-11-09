import { useMemo, useState, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Lock, Play } from 'lucide-react'
import { useHitos } from '@/api/hooks'
import { Button, IconButton } from '@/components/ui/Button'
import { Card } from '@/components/ui/Layout'
import { IconoHito } from '@/features/hitos/Hitos'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import { fechaFinProyecto, type Hito, type ProyectoDetalle, type Tarea } from '@/types/api'
import { aDia, diaSemana, fechaDe, hoyDia, mayuscula, puntoEstado, rangoTarea, resumenTarea, useDiaInhabil, vencida } from './fechas'

const MS_DIA = 86_400_000
const mesFmt = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const diaFmt = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const diaDeMes = (y: number, m: number, d = 1) => Date.UTC(y, m, d) / MS_DIA
/** Eventos visibles por día; el resto se ve en la agenda del día. */
const MAX_EVENTOS = 3

interface Rango { t: Tarea; a: number; b: number }
type Evento =
  | { tipo: 'vence'; t: Tarea }
  | { tipo: 'hito'; h: Hito }
  | { tipo: 'empieza'; t: Tarea }

/** Calendario de compromisos: en cada día, lo que vence, los hitos y lo que empieza. La duración de las tareas no se
 * dibuja (para eso está el cronograma): se resume en la franja de carga de cada día y en la agenda del día elegido. */
export function CalendarioTareas({ tareas, proyecto, onAbrir }: {
  tareas: Tarea[]
  /** Sin proyecto (p. ej. «Mis tareas»): sin hitos ni marcas de inicio y fin. */
  proyecto?: ProyectoDetalle
  onAbrir: (t: Tarea) => void
}) {
  const inhabil = useDiaInhabil()
  const hoy = hoyDia()
  const hitos = useHitos(proyecto?.id_proyecto ?? 0).data ?? []
  const conRango = useMemo<Rango[]>(
    () => tareas.flatMap((t) => { const r = rangoTarea(t); return r ? [{ t, a: r[0], b: r[1] }] : [] }),
    [tareas],
  )
  const sinFechas = tareas.length - conRango.length
  const pInicio = proyecto?.fecha_inicio ? aDia(proyecto.fecha_inicio) : null
  const pFinIso = proyecto ? fechaFinProyecto(proyecto) : null
  const pFin = pFinIso ? aDia(pFinIso) : null
  // En un conjunto la vista general trae las tareas de los subproyectos: los hitos también se filtran a las mismas partes.
  const idsProyecto = new Set(tareas.map((t) => t.id_proyecto))
  const hitosVisibles = proyecto ? hitos.filter((h) => h.fecha_comprometida && (h.id_proyecto === proyecto.id_proyecto || idsProyecto.has(h.id_proyecto))) : []

  // Mes inicial: el actual si hay tareas o el proyecto está en curso; si no, el de la primera tarea.
  const [mes, setMes] = useState(() => {
    const desde = Math.min(...conRango.map((x) => x.a), pInicio ?? Infinity)
    const hasta = Math.max(...conRango.map((x) => x.b), pFin ?? -Infinity)
    const ref = Number.isFinite(desde) && (hoy < desde || hoy > hasta) ? desde : hoy
    const f = fechaDe(ref)
    return { y: f.getUTCFullYear(), m: f.getUTCMonth() }
  })
  const primero = diaDeMes(mes.y, mes.m)
  const ultimo = diaDeMes(mes.y, mes.m + 1) - 1
  const [elegido, setElegido] = useState<number>(() => (hoy >= primero && hoy <= ultimo ? hoy : primero))
  const cambiarMes = (y: number, m: number, dia?: number) => {
    setMes({ y, m })
    setElegido(dia ?? diaDeMes(y, m))
  }
  const mover = (delta: number) => cambiarMes(mes.y + Math.floor((mes.m + delta) / 12), (((mes.m + delta) % 12) + 12) % 12)
  const irAHoy = () => { const f = fechaDe(hoy); cambiarMes(f.getUTCFullYear(), f.getUTCMonth(), hoy) }

  const desde = primero - ((diaSemana(primero) + 6) % 7)
  const hasta = ultimo + ((7 - diaSemana(ultimo)) % 7)
  const dias = Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i)

  // Índices por día: qué vence, qué empieza (solo las que duran más de un día), hitos y cuántas están programadas.
  const porDia = new Map<number, { vencen: Tarea[]; empiezan: Tarea[]; hitos: Hito[]; enCurso: Tarea[] }>()
  const de = (d: number) => {
    let x = porDia.get(d)
    if (!x) porDia.set(d, x = { vencen: [], empiezan: [], hitos: [], enCurso: [] })
    return x
  }
  for (const { t, a, b } of conRango) {
    de(b).vencen.push(t)
    if (a < b) de(a).empiezan.push(t)
    for (let d = Math.max(a, desde); d <= Math.min(b, hasta); d++) de(d).enCurso.push(t)
  }
  for (const h of hitosVisibles) de(aDia(h.fecha_comprometida!)).hitos.push(h)
  const maxCarga = Math.max(0, ...dias.map((d) => porDia.get(d)?.enCurso.length ?? 0))

  const eventosDe = (d: number): Evento[] => {
    const x = porDia.get(d)
    if (!x) return []
    // Vencidas y pendientes primero; lo terminado al final.
    const vencen = [...x.vencen].sort((p, q) => Number(p.estado === 'Finalizado') - Number(q.estado === 'Finalizado') || Number(vencida(q)) - Number(vencida(p)))
    return [
      ...vencen.map((t) => ({ tipo: 'vence' as const, t })),
      ...x.hitos.map((h) => ({ tipo: 'hito' as const, h })),
      ...x.empiezan.map((t) => ({ tipo: 'empieza' as const, t })),
    ]
  }
  const vencenMes = conRango.filter((x) => x.b >= primero && x.b <= ultimo && x.t.estado !== 'Finalizado').length
  const hitosMes = hitosVisibles.filter((h) => { const d = aDia(h.fecha_comprometida!); return d >= primero && d <= ultimo }).length

  const onKeyDia = (e: React.KeyboardEvent, d: number) => {
    const salto = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (salto === undefined) return
    e.preventDefault()
    const n = d + salto
    if (n < desde || n > hasta) return
    setElegido(n)
    document.getElementById(`dia-${n}`)?.focus()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center">
          <IconButton label="Mes anterior" onClick={() => mover(-1)}><ChevronLeft className="size-4" /></IconButton>
          <IconButton label="Mes siguiente" onClick={() => mover(1)}><ChevronRight className="size-4" /></IconButton>
        </div>
        <h3 className="min-w-40 text-lg font-semibold tracking-tight" aria-live="polite">{mayuscula(mesFmt.format(fechaDe(primero)))}</h3>
        <Button size="sm" onClick={irAHoy}>Hoy</Button>
        <p className="text-sm text-muted tabular-nums">
          {vencenMes === 0 && hitosMes === 0 ? 'Sin vencimientos este mes' : <>
            {vencenMes} {vencenMes === 1 ? 'tarea vence' : 'tareas vencen'}{hitosMes > 0 && <> y {hitosMes} {hitosMes === 1 ? 'hito' : 'hitos'}</>} este mes
          </>}
          {sinFechas > 0 && <span className="ml-2 text-xs">({sinFechas} sin fechas no aparecen)</span>}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-border text-xs font-medium text-muted" aria-hidden>
            {DIAS.map((d) => <div key={d} className="px-2 py-2">{d}</div>)}
          </div>
          <div role="group" aria-label="Días del mes" className="grid grid-cols-7">
            {dias.map((d) => {
              const fuera = d < primero || d > ultimo
              const eventos = eventosDe(d)
              const carga = porDia.get(d)?.enCurso.length ?? 0
              const sel = d === elegido
              const resumen = [
                eventos.filter((e) => e.tipo === 'vence').length && `${eventos.filter((e) => e.tipo === 'vence').length} vencen`,
                eventos.filter((e) => e.tipo === 'hito').length && `${eventos.filter((e) => e.tipo === 'hito').length} hitos`,
                carga && `${carga} programadas`,
              ].filter(Boolean).join(', ')
              return (
                <button key={d} id={`dia-${d}`} type="button" aria-pressed={sel} tabIndex={sel ? 0 : -1}
                  aria-label={`${diaFmt.format(fechaDe(d))}${resumen ? `: ${resumen}` : ''}`}
                  onClick={() => setElegido(d)} onKeyDown={(e) => onKeyDia(e, d)}
                  className={cn('relative flex min-h-24 flex-col border-r border-b border-border text-left outline-offset-[-2px] [&:nth-child(7n)]:border-r-0 sm:min-h-28',
                    inhabil(d) || fuera ? 'bg-surface-2/60' : 'hover:bg-surface-2/40',
                    sel && 'z-10 ring-2 ring-brand ring-inset')}>
                  <span className="flex items-center gap-1.5 px-1.5 pt-1">
                    <span className={cn('flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
                      d === hoy ? 'bg-brand font-semibold text-brand-fg' : fuera ? 'text-muted/60' : 'text-fg')}>
                      {fechaDe(d).getUTCDate()}
                    </span>
                    {d === pInicio && <span className="truncate text-[10px] font-medium text-ok">Inicio</span>}
                    {d === pFin && <span className="truncate text-[10px] font-medium text-warn">Fin comprometido</span>}
                  </span>
                  <span className="mt-0.5 flex min-w-0 flex-1 flex-col gap-0.5 px-1 pb-2.5">
                    {eventos.slice(0, MAX_EVENTOS).map((ev) => <EventoMini key={claveEvento(ev)} ev={ev} />)}
                    {eventos.length > MAX_EVENTOS && (
                      <span className="px-1 text-[11px] font-medium text-muted">+{eventos.length - MAX_EVENTOS} más</span>
                    )}
                  </span>
                  {/* Franja de carga: cuántas tareas están programadas ese día, frente al día más cargado del mes. */}
                  {carga > 0 && maxCarga > 0 && (
                    <span className="absolute inset-x-1.5 bottom-1 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                      <span className={cn('block h-full rounded-full', fuera ? 'bg-muted/30' : 'bg-brand/60')}
                        style={{ width: `${Math.max(8, (carga / maxCarga) * 100)}%` }} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </Card>

        <AgendaDia dia={elegido} datos={porDia.get(elegido)} onAbrir={onAbrir} hoy={hoy} />
      </div>

      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-label="Leyenda del calendario">
        <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-info" aria-hidden />Vence (color del estado)</li>
        <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-danger" aria-hidden />Vencida</li>
        <li className="flex items-center gap-1.5"><Check className="size-3 text-ok" aria-hidden />Finalizada</li>
        <li className="flex items-center gap-1.5"><IconoHito tipo="Hito" className="size-3" />Hito o entregable</li>
        <li className="flex items-center gap-1.5"><Play className="size-3" aria-hidden />Empieza</li>
        <li className="flex items-center gap-1.5"><span className="h-1 w-6 rounded-full bg-brand/60" aria-hidden />Carga del día</li>
      </ul>
    </div>
  )
}

const claveEvento = (ev: Evento) => ev.tipo === 'hito' ? `h-${ev.h.id_hito}` : `${ev.tipo}-${ev.t.id_tarea}`

/** Una línea por evento dentro del día: solo informa; el detalle se abre desde la agenda. */
function EventoMini({ ev }: { ev: Evento }) {
  if (ev.tipo === 'hito') {
    return (
      <span className={cn('flex min-w-0 items-center gap-1 rounded px-1 text-[11px] leading-4',
        ev.h.atrasado ? 'text-danger' : ev.h.estado_hito === 'Aprobado' ? 'text-muted' : 'text-fg')}>
        <IconoHito tipo={ev.h.tipo} className="size-3 shrink-0" />
        <span className="truncate font-medium">{ev.h.nombre_entregable}</span>
      </span>
    )
  }
  const t = ev.t
  if (ev.tipo === 'empieza') {
    return (
      <span className="flex min-w-0 items-center gap-1 px-1 text-[11px] leading-4 text-muted">
        <Play className="size-2.5 shrink-0" aria-hidden /><span className="truncate">{t.titulo}</span>
      </span>
    )
  }
  const hecha = t.estado === 'Finalizado'
  return (
    <span className={cn('flex min-w-0 items-center gap-1 rounded px-1 text-[11px] leading-4',
      vencida(t) ? 'bg-danger-soft font-medium text-danger' : hecha ? 'text-muted' : 'font-medium text-fg')}>
      {hecha ? <Check className="size-3 shrink-0 text-ok" aria-hidden />
        : <span className={cn('size-1.5 shrink-0 rounded-full', vencida(t) ? 'bg-danger' : puntoEstado[t.estado])} aria-hidden />}
      <span className="truncate">{t.titulo}</span>
    </span>
  )
}

/** El día elegido completo: lo que vence, los hitos, lo que empieza y todo lo que está en curso. */
function AgendaDia({ dia, datos, hoy, onAbrir }: {
  dia: number; hoy: number; onAbrir: (t: Tarea) => void
  datos?: { vencen: Tarea[]; empiezan: Tarea[]; hitos: Hito[]; enCurso: Tarea[] }
}) {
  const vencen = datos?.vencen ?? []
  const empiezan = datos?.empiezan ?? []
  const hitos = datos?.hitos ?? []
  // En curso: programadas ese día que no vencen ni empiezan en él (esas ya tienen su grupo).
  const enCurso = (datos?.enCurso ?? []).filter((t) => !vencen.includes(t) && !empiezan.includes(t))
  const vacio = !vencen.length && !empiezan.length && !hitos.length && !enCurso.length

  return (
    <Card className="self-start lg:sticky lg:top-4">
      <div className="border-b border-border px-4 py-3">
        <p className="text-sm font-semibold">{mayuscula(diaFmt.format(fechaDe(dia)))}</p>
        {dia === hoy && <p className="text-xs text-brand">Hoy</p>}
      </div>
      {vacio ? <p className="px-4 py-4 text-sm text-muted">Nada programado este día.</p> : (
        <div className="max-h-[32rem] divide-y divide-border overflow-y-auto">
          <Grupo titulo="Vencen" n={vencen.length}>
            {vencen.map((t) => <FilaTarea key={t.id_tarea} t={t} onAbrir={onAbrir} detalle={vencida(t) ? 'Vencida' : t.estado} />)}
          </Grupo>
          <Grupo titulo="Hitos y entregables" n={hitos.length}>
            {hitos.map((h) => (
              <li key={h.id_hito} className="flex items-start gap-2 px-4 py-1.5">
                <IconoHito tipo={h.tipo} className="mt-0.5 size-3.5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm" title={h.nombre_entregable}>{h.nombre_entregable}</span>
                  <span className={cn('block text-xs', h.atrasado ? 'text-danger' : 'text-muted')}>{h.atrasado ? 'Atrasado' : h.estado_hito}</span>
                </span>
              </li>
            ))}
          </Grupo>
          <Grupo titulo="Empiezan" n={empiezan.length}>
            {empiezan.map((t) => <FilaTarea key={t.id_tarea} t={t} onAbrir={onAbrir} detalle={`Vence el ${formatDate(t.fecha_fin)}`} />)}
          </Grupo>
          <Grupo titulo="En curso" n={enCurso.length}>
            {enCurso.map((t) => <FilaTarea key={t.id_tarea} t={t} onAbrir={onAbrir} detalle={`Vence el ${formatDate(t.fecha_fin)}`} />)}
          </Grupo>
        </div>
      )}
    </Card>
  )
}

function Grupo({ titulo, n, children }: { titulo: string; n: number; children: ReactNode }) {
  if (!n) return null
  return (
    <section className="py-2">
      <h4 className="flex items-baseline justify-between px-4 pb-1 text-xs font-medium text-muted">
        {titulo}<span className="tabular-nums">{n}</span>
      </h4>
      <ul>{children}</ul>
    </section>
  )
}

function FilaTarea({ t, detalle, onAbrir }: { t: Tarea; detalle: string; onAbrir: (t: Tarea) => void }) {
  const hecha = t.estado === 'Finalizado'
  return (
    <li>
      <button type="button" onClick={() => onAbrir(t)} title={resumenTarea(t)}
        className="flex w-full items-start gap-2 px-4 py-1.5 text-left hover:bg-surface-2">
        {hecha ? <Check className="mt-0.5 size-3.5 shrink-0 text-ok" aria-hidden />
          : <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', vencida(t) ? 'bg-danger' : puntoEstado[t.estado])} aria-hidden />}
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-sm', hecha && 'text-muted')}>{t.titulo}</span>
          <span className={cn('flex items-center gap-1 text-xs', vencida(t) ? 'text-danger' : 'text-muted')}>
            {t.bloqueada && <Lock className="size-3" aria-label="Espera dependencias" />}
            {t.nombre_usuario ?? 'Sin responsable'}, {detalle.charAt(0).toLowerCase() + detalle.slice(1)}
          </span>
        </span>
      </button>
    </li>
  )
}
