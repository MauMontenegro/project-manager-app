import { useMemo } from 'react'
import { CheckCircle2, Clock } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useResumenHoras } from '@/api/control'
import { Badge } from '@/components/ui/Badge'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Card, CardHeader } from '@/components/ui/Layout'
import { cn } from '@/lib/cn'
import { formatDate, formatHours, num, todayISO } from '@/lib/format'
import { etiquetaDia, lunesDe, sumarDias } from '@/features/control/comun'
import { tonoEstadoTarea } from '@/features/tareas/TareaDetalleModal'
import { enlaceTarea, type ResumenHoras } from '@/types/api'

type Preset = 'semana' | 'semana-pasada' | 'mes' | 'mes-pasado' | 'personalizado'

const PRESETS: Array<{ id: Preset; label: string }> = [
  { id: 'semana', label: 'Esta semana' },
  { id: 'semana-pasada', label: 'Semana pasada' },
  { id: 'mes', label: 'Este mes' },
  { id: 'mes-pasado', label: 'Mes pasado' },
  { id: 'personalizado', label: 'Personalizado' },
]

/** La semana laboral va de lunes a sábado. */
function rangoDe(preset: Exclude<Preset, 'personalizado'>, hoy: string): [string, string] {
  const lunes = lunesDe(hoy)
  if (preset === 'semana') return [lunes, sumarDias(lunes, 5)]
  if (preset === 'semana-pasada') return [sumarDias(lunes, -7), sumarDias(lunes, -2)]
  const [a, m] = hoy.split('-').map(Number)
  const iso = (y: number, mes: number, d: number) => { const f = new Date(y, mes - 1, d); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}` }
  return preset === 'mes' ? [iso(a, m, 1), iso(a, m + 1, 0)] : [iso(a, m - 1, 1), iso(a, m, 0)]
}

/** Tipos de trabajo con el mismo color que sus marcas en el tablero (soporte ámbar, recurrente azul claro). */
const TIPOS = [
  { id: 'Proyecto', label: 'Proyectos', barra: 'bg-brand', punto: 'bg-brand' },
  { id: 'Recurrente', label: 'Recurrentes', barra: 'bg-info', punto: 'bg-info' },
  { id: 'Soporte', label: 'Soporte', barra: 'bg-warn', punto: 'bg-warn' },
] as const

/** Lo trabajado en un periodo: horas registradas contra lo esperado, en qué se fue el tiempo y qué se terminó. Por
 * omisión, lo que va de la semana (lunes a sábado). El periodo viaja en la URL (`?rango=`, y `?desde=&hasta=` si es
 * personalizado). */
export function ResumenPeriodo({ idUsuario, propio }: { idUsuario?: number; propio: boolean }) {
  const [params, setParams] = useSearchParams()
  const hoy = todayISO()
  const desdeParam = params.get('desde'), hastaParam = params.get('hasta')
  const preset: Preset = PRESETS.find((p) => p.id === params.get('rango'))?.id ?? 'semana'
  const [desde, hasta] = preset === 'personalizado' && desdeParam && hastaParam && desdeParam <= hastaParam
    ? [desdeParam, hastaParam] : rangoDe(preset === 'personalizado' ? 'semana' : preset, hoy)
  const q = useResumenHoras(desde, hasta, idUsuario)

  const set = (cambios: Record<string, string>) => setParams((p) => {
    const n = new URLSearchParams(p)
    for (const [k, v] of Object.entries(cambios)) { if (v) n.set(k, v); else n.delete(k) }
    return n
  }, { replace: true })
  const elegir = (p: Preset) => p === 'personalizado'
    ? set({ rango: p, desde, hasta })
    : set({ rango: p === 'semana' ? '' : p, desde: '', hasta: '' })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Periodo" className="flex max-w-full overflow-x-auto rounded-lg bg-surface-2 p-1">
          {PRESETS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={preset === id} onClick={() => elegir(id)}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                preset === id ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{label}</button>
          ))}
        </div>
        {preset === 'personalizado' ? (
          <div className="flex items-center gap-2 text-sm">
            <label className="sr-only" htmlFor="resumen-desde">Desde</label>
            <input id="resumen-desde" type="date" value={desde} max={hasta} onChange={(e) => e.target.value && set({ desde: e.target.value })}
              className="h-9 rounded-lg border border-border bg-surface px-2.5 text-sm tabular-nums" />
            <span className="text-muted">a</span>
            <label className="sr-only" htmlFor="resumen-hasta">Hasta</label>
            <input id="resumen-hasta" type="date" value={hasta} min={desde} onChange={(e) => e.target.value && set({ hasta: e.target.value })}
              className="h-9 rounded-lg border border-border bg-surface px-2.5 text-sm tabular-nums" />
          </div>
        ) : (
          <p className="text-sm font-medium tabular-nums">{etiquetaDia(desde)} – {etiquetaDia(hasta)}</p>
        )}
      </div>

      {q.isPending ? <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-56" /></div>
        : q.isError ? <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
        : <Contenido r={q.data} hoy={hoy} propio={propio} />}
    </div>
  )
}

function Contenido({ r, hoy, propio }: { r: ResumenHoras; hoy: string; propio: boolean }) {
  const total = num(r.total)
  const esperado = num(r.capacidad_a_hoy)
  const pct = esperado > 0 ? Math.round((total / esperado) * 100) : null
  const terminadas = r.tareas.filter((t) => t.finalizada_en_periodo)
  const soportes = r.tareas.filter((t) => t.tipo === 'Soporte' && num(t.horas) > 0)
  const porTipo = TIPOS.map((t) => ({ ...t, horas: r.tareas.filter((x) => x.tipo === t.id).reduce((s, x) => s + num(x.horas), 0) }))
  // Lo que no se ve en el detalle (tareas de proyectos que quien consulta no ve) solo cuenta en el total.
  const sinDetalle = total - porTipo.reduce((s, t) => s + t.horas, 0)

  if (total === 0 && r.tareas.length === 0) {
    return (
      <Card><EmptyState icon={<Clock className="size-6" />} title="Sin horas ni tareas terminadas en este periodo"
        description={propio ? 'Registra lo que trabajas cada día en «Mis horas» o con «Registrar soporte».' : 'Esta persona no registró horas en el periodo.'} /></Card>
    )
  }

  return (
    <>
      <Card className="overflow-hidden">
        <dl className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
          <div className="bg-surface px-5 py-4">
            <dt className="text-xs text-muted">Horas registradas</dt>
            <dd className="mt-0.5 text-2xl font-semibold tabular-nums">{formatHours(total)}</dd>
            <dd className="text-xs text-muted">
              {esperado > 0 ? <>de {formatHours(esperado)} esperadas a la fecha{pct != null && <>, <span className={cn('font-medium', pct >= 90 ? 'text-ok' : pct >= 60 ? 'text-warn' : 'text-danger')}>{pct} %</span></>}</>
                : 'El periodo aún no empieza'}
            </dd>
            {esperado > 0 && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                <div className={cn('h-full rounded-full', (pct ?? 0) >= 90 ? 'bg-ok' : (pct ?? 0) >= 60 ? 'bg-warn' : 'bg-danger')}
                  style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
              </div>
            )}
          </div>
          <Dato label="Tareas terminadas" valor={terminadas.length}
            nota={terminadas.length ? `${formatHours(terminadas.reduce((s, t) => s + num(t.horas), 0))} en el periodo` : 'Ninguna en el periodo'} />
          <Dato label="Soportes atendidos" valor={soportes.length}
            nota={soportes.length ? `${formatHours(soportes.reduce((s, t) => s + num(t.horas), 0))} dedicadas` : 'Sin soportes'} />
          <Dato label="Tareas trabajadas" valor={r.tareas.filter((t) => num(t.horas) > 0).length}
            nota={`Capacidad del periodo: ${formatHours(num(r.capacidad))}`} />
        </dl>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Horas por día" subtitle="Lo registrado contra la jornada del calendario laboral." />
          <BarrasDias r={r} hoy={hoy} />
        </Card>
        <Card>
          <CardHeader title="En qué se fue el tiempo" />
          <div className="space-y-4 p-5">
            {total > 0 && (
              <div className="flex h-3 overflow-hidden rounded-full bg-surface-2" role="img"
                aria-label={porTipo.map((t) => `${t.label}: ${formatHours(t.horas)}`).join(', ')}>
                {porTipo.map((t) => t.horas > 0 && <div key={t.id} className={t.barra} style={{ width: `${(t.horas / total) * 100}%` }} />)}
              </div>
            )}
            <ul className="space-y-2.5 text-sm">
              {porTipo.map((t) => (
                <li key={t.id} className="flex items-center gap-2">
                  <span className={cn('size-2.5 rounded-sm', t.punto)} aria-hidden />
                  <span className="flex-1">{t.label}</span>
                  <span className="font-medium tabular-nums">{formatHours(t.horas)}</span>
                  <span className="w-10 text-right text-xs text-muted tabular-nums">{total > 0 ? `${Math.round((t.horas / total) * 100)} %` : '–'}</span>
                </li>
              ))}
              {sinDetalle > 0.01 && (
                <li className="flex items-center gap-2 text-muted">
                  <span className="size-2.5 rounded-sm bg-border-strong" aria-hidden />
                  <span className="flex-1">Proyectos que no ves</span>
                  <span className="tabular-nums">{formatHours(sinDetalle)}</span>
                  <span className="w-10" />
                </li>
              )}
            </ul>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Tareas del periodo" subtitle="Las que tienen horas registradas en el periodo o se terminaron en él." />
        <ul className="divide-y divide-border">
          {r.tareas.map((t) => (
            <li key={t.id_tarea} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
              <div className="min-w-0 flex-1">
                <Link to={enlaceTarea(t)} className="block truncate text-sm font-medium hover:text-brand hover:underline">{t.titulo}</Link>
                <p className="flex items-center gap-1.5 truncate text-xs text-muted">
                  <span className={cn('size-1.5 shrink-0 rounded-full', TIPOS.find((x) => x.id === t.tipo)?.punto)} aria-hidden />
                  {t.tipo === 'Proyecto' ? t.nombre_proyecto : t.tipo === 'Soporte' ? `Soporte${t.nombre_empresa ? `, ${t.nombre_empresa}` : ''}` : 'Tarea recurrente'}
                </p>
              </div>
              {t.finalizada_en_periodo && t.fecha_finalizacion ? (
                <span className="inline-flex items-center gap-1 text-xs text-ok"><CheckCircle2 className="size-3.5" aria-hidden />Terminada el {formatDate(t.fecha_finalizacion.slice(0, 10))}</span>
              ) : <Badge tone={tonoEstadoTarea[t.estado]} dot>{t.estado}</Badge>}
              <span className="w-16 text-right text-sm font-medium tabular-nums">{num(t.horas) > 0 ? formatHours(num(t.horas)) : <span className="text-muted">–</span>}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}

function Dato({ label, valor, nota }: { label: string; valor: number; nota: string }) {
  return (
    <div className="bg-surface px-5 py-4">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-2xl font-semibold tabular-nums">{valor}</dd>
      <dd className="text-xs text-muted">{nota}</dd>
    </div>
  )
}

/** Una barra por día (o por semana en periodos de más de 31 días). El contorno punteado es la jornada esperada. */
function BarrasDias({ r, hoy }: { r: ResumenHoras; hoy: string }) {
  const columnas = useMemo(() => {
    if (r.dias.length <= 31) {
      return r.dias.map((d) => {
        const [a, m, dia] = d.fecha.split('-').map(Number)
        return {
          clave: d.fecha, horas: num(d.horas), jornada: num(d.jornada), futuro: d.fecha > hoy, hoy: d.fecha === hoy,
          arriba: new Date(a, m - 1, dia).toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', ''), abajo: String(dia),
          titulo: formatDate(d.fecha),
        }
      })
    }
    const semanas = new Map<string, { horas: number; jornada: number; fin: string }>()
    for (const d of r.dias) {
      const l = lunesDe(d.fecha)
      const s = semanas.get(l) ?? { horas: 0, jornada: 0, fin: d.fecha }
      semanas.set(l, { horas: s.horas + num(d.horas), jornada: s.jornada + num(d.jornada), fin: d.fecha })
    }
    return [...semanas].map(([l, s]) => ({
      clave: l, horas: s.horas, jornada: s.jornada, futuro: l > hoy, hoy: l <= hoy && hoy <= s.fin,
      arriba: 'Sem.', abajo: etiquetaDia(l), titulo: `Semana del ${formatDate(l)}`,
    }))
  }, [r.dias, hoy])
  const tope = Math.max(1, ...columnas.map((c) => Math.max(c.horas, c.jornada)))

  return (
    <div className="overflow-x-auto px-5 pt-4 pb-5">
      <div className="flex min-w-fit items-end gap-1.5" style={{ height: 180 }}>
        {columnas.map((c) => (
          <div key={c.clave} className="flex h-full min-w-7 flex-1 flex-col items-center justify-end gap-1"
            title={`${c.titulo}: ${formatHours(c.horas)} de ${formatHours(c.jornada)} de jornada`}>
            <span className={cn('text-[11px] tabular-nums', c.horas > 0 ? 'text-fg' : 'text-transparent')}>{formatHours(c.horas)}</span>
            <div className="relative w-full max-w-10 flex-1">
              {c.jornada > 0 && (
                <div className="absolute inset-x-0 bottom-0 rounded-t border border-dashed border-border-strong"
                  style={{ height: `${(c.jornada / tope) * 100}%` }} aria-hidden />
              )}
              <div className={cn('absolute inset-x-0 bottom-0 rounded-t', c.horas >= c.jornada && c.jornada > 0 ? 'bg-ok' : 'bg-brand')}
                style={{ height: `${(c.horas / tope) * 100}%` }} aria-hidden />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex min-w-fit gap-1.5">
        {columnas.map((c) => (
          <div key={c.clave} className={cn('min-w-7 flex-1 text-center text-[11px] leading-tight', c.futuro ? 'text-muted/60' : 'text-muted', c.hoy && 'font-semibold text-brand')}>
            <span className="block">{c.arriba}</span>{c.abajo}
          </div>
        ))}
      </div>
    </div>
  )
}
