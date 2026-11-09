import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarCheck, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useConfiguracion, useGuardarConfiguracion } from '@/api/hooks'
import { Button, IconButton } from '@/components/ui/Button'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { Card, CardHeader } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatNumber, num, todayISO } from '@/lib/format'

// ---------- Fechas (siempre en hora local, como `YYYY-MM-DD`) ----------
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const aFecha = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const deFecha = (f: Date) => iso(f.getFullYear(), f.getMonth(), f.getDate())
const sumarDias = (s: string, n: number) => { const f = aFecha(s); f.setDate(f.getDate() + n); return deFecha(f) }
/** 0 = lunes … 6 = domingo. */
const diaSemana = (s: string) => (aFecha(s).getDay() + 6) % 7
const esDomingo = (s: string) => diaSemana(s) === 6

const fmtMes = new Intl.DateTimeFormat('es-MX', { month: 'long' })
const fmtLargo = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
const MESES = Array.from({ length: 12 }, (_, m) => fmtMes.format(new Date(2026, m, 1)))
const INICIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

/** n-ésimo lunes del mes (los festivos «movibles» de la LFT caen en lunes). */
const lunes = (y: number, m: number, n: number) => {
  const primero = (new Date(y, m, 1).getDay() + 6) % 7
  return iso(y, m, 1 + ((7 - primero) % 7) + 7 * (n - 1))
}

/** Días de descanso obligatorio del art. 74 de la Ley Federal del Trabajo. */
function festivosOficiales(y: number): Map<string, string> {
  const f = new Map<string, string>([
    [iso(y, 0, 1), 'Año Nuevo'],
    [lunes(y, 1, 1), 'Día de la Constitución'],
    [lunes(y, 2, 3), 'Natalicio de Benito Juárez'],
    [iso(y, 4, 1), 'Día del Trabajo'],
    [iso(y, 8, 16), 'Día de la Independencia'],
    [lunes(y, 10, 3), 'Día de la Revolución'],
    [iso(y, 11, 25), 'Navidad'],
  ])
  if ((y - 2024) % 6 === 0) f.set(iso(y, 9, 1), 'Transmisión del Poder Ejecutivo')
  return f
}

/** Días y horas laborables de un año con unos valores dados; misma regla que el backend. */
function totalesAnio(y: number, entreSemana: number, sabado: number, inactivos: Set<string>) {
  let dias = 0, horas = 0
  for (let f = new Date(y, 0, 1); f.getFullYear() === y; f.setDate(f.getDate() + 1)) {
    const s = deFecha(f), d = diaSemana(s)
    const h = d === 6 || inactivos.has(s) ? 0 : d === 5 ? sabado : entreSemana
    if (h > 0) { dias += 1; horas += h }
  }
  return { dias, horas }
}

const errorHoras = (v: string) => v === '' ? 'Obligatorio' : Number(v) < 0 || Number(v) > 24 ? 'Entre 0 y 24' : undefined

/** Calendario laboral: horas por día de la semana y fechas desactivadas. Con estos valores el backend calcula las
 * horas presupuestadas de los proyectos en cálculo automático. Solo lo edita el Administrador. */
export function CalendarioLaboral() {
  const toast = useToast()
  const q = useConfiguracion()
  const guardar = useGuardarConfiguracion()
  const hoy = todayISO()
  const [entreSemana, setEntreSemana] = useState('')
  const [sabado, setSabado] = useState('')
  const [dias, setDias] = useState<string[]>([])
  const [anio, setAnio] = useState(() => Number(hoy.slice(0, 4)))

  const reiniciar = () => {
    if (!q.data) return
    setEntreSemana(String(num(q.data.horas_entre_semana)))
    setSabado(String(num(q.data.horas_sabado)))
    setDias(q.data.dias_inactivos)
  }
  useEffect(reiniciar, [q.data])

  const inactivos = useMemo(() => new Set(dias), [dias])
  const festivos = useMemo(() => festivosOficiales(anio), [anio])
  const valido = !errorHoras(entreSemana) && !errorHoras(sabado)
  const sucio = !!q.data && (
    Number(entreSemana) !== num(q.data.horas_entre_semana) || Number(sabado) !== num(q.data.horas_sabado)
    || JSON.stringify(dias) !== JSON.stringify(q.data.dias_inactivos)
  )

  if (q.isPending) return <Skeleton className="h-96" />
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>

  const guardado = totalesAnio(anio, num(q.data.horas_entre_semana), num(q.data.horas_sabado), new Set(q.data.dias_inactivos))
  const actual = valido ? totalesAnio(anio, Number(entreSemana), Number(sabado), inactivos) : guardado
  const delAnio = dias.filter((d) => d.startsWith(`${anio}-`))
  const festivosPendientes = [...festivos.keys()].filter((d) => d >= hoy && !esDomingo(d) && !inactivos.has(d))

  const poner = (nuevos: string[], activar: boolean) => setDias((l) => {
    const s = new Set(l)
    nuevos.forEach((d) => activar ? s.add(d) : s.delete(d))
    return [...s].sort()
  })

  const onGuardar = () =>
    guardar.mutate({ horas_entre_semana: entreSemana, horas_sabado: sabado, dias_inactivos: dias }, {
      onSuccess: (r) => {
        toast.success(r.proyectos_recalculados
          ? `Calendario guardado · ${r.proyectos_recalculados} proyecto(s) recalculado(s)`
          : 'Calendario guardado')
        if (r.proyectos_excedidos) toast.info(`${r.proyectos_excedidos} proyecto(s) quedaron con más horas en tareas que presupuesto.`)
      },
    })

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <SemanaLaboral entreSemana={entreSemana} sabado={sabado} onEntreSemana={setEntreSemana} onSabado={setSabado} />
        <ResumenAnio anio={anio} actual={actual} guardado={guardado} sucio={sucio} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-fg">Días desactivados</h2>
              <p className="mt-0.5 text-xs text-muted">Haz clic en un día para desactivarlo o reactivarlo. Mayús + clic desactiva todo el rango desde el último día marcado.</p>
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Año">
              <IconButton label="Año anterior" disabled={anio <= Number(hoy.slice(0, 4)) - 1} onClick={() => setAnio((a) => a - 1)}><ChevronLeft className="size-4" /></IconButton>
              <span className="w-14 text-center text-base font-semibold tabular-nums" aria-live="polite">{anio}</span>
              <IconButton label="Año siguiente" onClick={() => setAnio((a) => a + 1)}><ChevronRight className="size-4" /></IconButton>
            </div>
          </div>
          <CalendarioAnual anio={anio} onAnio={setAnio} hoy={hoy} inactivos={inactivos} festivos={festivos}
            sabadoCuenta={Number(sabado) > 0} onCambiar={poner} />
          <Leyenda />
        </Card>

        <ListaDesactivados anio={anio} dias={delAnio} hoy={hoy} festivos={festivos} pendientes={festivosPendientes}
          onQuitar={(d) => poner([d], false)} onAgregarFestivos={() => poner(festivosPendientes, true)} />
      </div>

      <FormError error={guardar.error} />

      {sucio && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface px-5 py-3 shadow-lg">
          <p className="text-sm">
            <span className="font-medium">Cambios sin guardar.</span>{' '}
            <span className="text-muted">Al guardar se recalculan las horas presupuestadas de los proyectos abiertos en cálculo automático.</span>
          </p>
          <div className="flex gap-2">
            <Button onClick={reiniciar} disabled={guardar.isPending}>Descartar</Button>
            <Button variant="primary" loading={guardar.isPending} disabled={!valido} onClick={onGuardar}>Guardar calendario</Button>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- Semana laboral ----------
/** Regla de lunes a domingo: una sola entrada abarca lunes–viernes, otra el sábado; el domingo nunca cuenta. */
function SemanaLaboral({ entreSemana, sabado, onEntreSemana, onSabado }: {
  entreSemana: string; sabado: string; onEntreSemana: (v: string) => void; onSabado: (v: string) => void
}) {
  const eL = errorHoras(entreSemana), eS = errorHoras(sabado)
  const semana = (eL ? 0 : Number(entreSemana) * 5) + (eS ? 0 : Number(sabado))
  return (
    <Card>
      <CardHeader title="Semana laboral" subtitle="Horas que cuenta cada día al calcular presupuestos y capacidad." />
      <div className="p-5">
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted">
          {DIAS_CORTOS.map((d) => <span key={d}>{d}</span>)}
          <CampoHoras className="col-span-5" id="horas-entre-semana" label="Horas de lunes a viernes" value={entreSemana} error={eL} onChange={onEntreSemana} />
          <CampoHoras id="horas-sabado" label="Horas del sábado" value={sabado} error={eS} onChange={onSabado} />
          <div className="flex h-14 items-center justify-center rounded-lg border border-dashed border-border bg-surface-2 text-xs text-muted">No cuenta</div>
        </div>
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span className="text-danger" role="alert">{eL ? `Lunes a viernes: ${eL}` : eS ? `Sábado: ${eS}` : ''}</span>
          <span className="text-muted">
            <strong className="text-base font-semibold text-fg tabular-nums">{formatNumber(semana, 1)} h</strong> por semana
            {!eS && Number(sabado) === 0 && <> · el sábado no cuenta</>}
          </span>
        </div>
      </div>
    </Card>
  )
}

function CampoHoras({ id, label, value, error, onChange, className }: {
  id: string; label: string; value: string; error?: string; onChange: (v: string) => void; className?: string
}) {
  return (
    <label htmlFor={id} className={cn(
      'flex h-14 cursor-text items-center justify-center gap-1 rounded-lg border bg-brand-soft transition-colors focus-within:ring-4 focus-within:ring-[var(--ring)]',
      error ? 'border-danger bg-danger-soft' : Number(value) === 0 ? 'border-border bg-surface' : 'border-brand/30', className,
    )}>
      <input id={id} type="number" inputMode="decimal" min={0} max={24} step="0.5" aria-label={label} aria-invalid={!!error}
        value={value} onChange={(e) => onChange(e.target.value)}
        className="w-12 [appearance:textfield] bg-transparent text-right text-xl font-semibold text-fg tabular-nums focus:outline-none [&::-webkit-inner-spin-button]:appearance-none" />
      <span className="text-sm text-muted">h</span>
    </label>
  )
}

// ---------- Resumen del año ----------
function ResumenAnio({ anio, actual, guardado, sucio }: {
  anio: number; actual: { dias: number; horas: number }; guardado: { dias: number; horas: number }; sucio: boolean
}) {
  const dDias = actual.dias - guardado.dias, dHoras = actual.horas - guardado.horas
  const signo = (n: number, d = 0) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${formatNumber(Math.abs(n), d)}`
  return (
    <Card className="flex flex-col justify-center gap-4 p-5">
      <p className="text-sm font-semibold">Laborable en {anio}</p>
      <dl className="grid grid-cols-2 gap-4">
        <div>
          <dt className="text-xs text-muted">Días</dt>
          <dd className="text-2xl font-semibold tabular-nums">{formatNumber(actual.dias)}</dd>
          {sucio && dDias !== 0 && <dd className="text-xs text-muted tabular-nums">{signo(dDias)} vs. guardado</dd>}
        </div>
        <div>
          <dt className="text-xs text-muted">Horas</dt>
          <dd className="text-2xl font-semibold tabular-nums">{formatNumber(actual.horas, 1)}</dd>
          {sucio && dHoras !== 0 && <dd className="text-xs text-muted tabular-nums">{signo(dHoras, 1)} vs. guardado</dd>}
        </div>
      </dl>
    </Card>
  )
}

// ---------- Calendario anual ----------
function CalendarioAnual({ anio, onAnio, hoy, inactivos, festivos, sabadoCuenta, onCambiar }: {
  anio: number; onAnio: (y: number) => void; hoy: string; inactivos: Set<string>; festivos: Map<string, string>
  sabadoCuenta: boolean; onCambiar: (dias: string[], activar: boolean) => void
}) {
  const [ancla, setAncla] = useState<string | null>(null)
  const [foco, setFoco] = useState(() => hoy.startsWith(`${anio}-`) ? hoy : iso(anio, 0, 1))
  const enfocar = useRef(false)
  // Un solo día recibe Tab (roving tabindex); las flechas mueven el foco por todo el año.
  const focoVisible = foco.startsWith(`${anio}-`) ? foco : iso(anio, 0, 1)

  useEffect(() => {
    if (!enfocar.current) return
    enfocar.current = false
    document.getElementById(`dia-${focoVisible}`)?.focus()
  }, [focoVisible])

  const editable = (d: string) => d >= hoy && !esDomingo(d)

  const activar = (d: string, rango: boolean) => {
    setFoco(d)
    if (!editable(d)) return
    if (rango && ancla && ancla !== d) {
      const [a, b] = ancla < d ? [ancla, d] : [d, ancla]
      const lista: string[] = []
      for (let x = a; x <= b; x = sumarDias(x, 1)) if (editable(x)) lista.push(x)
      onCambiar(lista, true)
    } else {
      onCambiar([d], !inactivos.has(d))
    }
    setAncla(d)
  }

  const onKey = (e: React.KeyboardEvent, d: string) => {
    const paso = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (paso === undefined) return
    e.preventDefault()
    const sig = sumarDias(d, paso)
    enfocar.current = true
    setFoco(sig)
    const y = Number(sig.slice(0, 4))
    if (y !== anio) onAnio(y)
  }

  return (
    <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {MESES.map((nombre, m) => {
        const desfase = (new Date(anio, m, 1).getDay() + 6) % 7
        const total = new Date(anio, m + 1, 0).getDate()
        const marcados = Array.from({ length: total }, (_, i) => iso(anio, m, i + 1)).filter((d) => inactivos.has(d)).length
        return (
          <section key={m} aria-label={`${nombre} ${anio}`}>
            <h3 className="mb-1.5 flex items-baseline justify-between text-sm font-medium capitalize">
              {nombre}
              {marcados > 0 && <span className="text-xs font-normal text-muted normal-case tabular-nums">{marcados} desactivado{marcados === 1 ? '' : 's'}</span>}
            </h3>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {INICIALES.map((l, i) => <span key={i} aria-hidden className="pb-1 text-[11px] text-muted">{l}</span>)}
              {Array.from({ length: desfase }, (_, i) => <span key={`v${i}`} />)}
              {Array.from({ length: total }, (_, i) => {
                const d = iso(anio, m, i + 1)
                const off = inactivos.has(d)
                const festivo = festivos.get(d)
                const ds = diaSemana(d)
                const puede = editable(d)
                const noCuenta = ds === 6 || (ds === 5 && !sabadoCuenta)
                const etiqueta = `${fmtLargo.format(aFecha(d))}${off ? ', desactivado' : noCuenta ? ', no laborable' : ''}${festivo ? ` · ${festivo}` : ''}`
                return (
                  <button key={d} id={`dia-${d}`} type="button" aria-label={etiqueta} title={festivo}
                    aria-pressed={off} aria-disabled={!puede} tabIndex={d === focoVisible ? 0 : -1}
                    onClick={(e) => activar(d, e.shiftKey)} onKeyDown={(e) => onKey(e, d)}
                    className={cn(
                      'relative flex aspect-square items-center justify-center rounded-md text-xs tabular-nums transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none',
                      off ? 'bg-brand font-semibold text-brand-fg'
                        : noCuenta ? 'text-muted/60'
                        : 'text-fg',
                      puede ? (off ? 'hover:bg-brand-hover' : 'hover:bg-surface-2') : 'cursor-default',
                      !puede && !noCuenta && 'text-muted',
                      !puede && off && 'opacity-50',
                      d === hoy && 'ring-1 ring-fg ring-inset',
                    )}>
                    {i + 1}
                    {festivo && !off && ds !== 6 && <span aria-hidden className="absolute bottom-0.5 size-1 rounded-full bg-warn" />}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function Leyenda() {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border px-5 py-3 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5"><span className="size-3.5 rounded bg-brand" />Desactivado</span>
      <span className="inline-flex items-center gap-1.5"><span className="relative flex size-3.5 items-end justify-center rounded border border-border"><span className="mb-px size-1 rounded-full bg-warn" /></span>Festivo oficial sin desactivar</span>
      <span className="inline-flex items-center gap-1.5"><span className="size-3.5 rounded ring-1 ring-fg ring-inset" />Hoy</span>
      <span>Los días pasados y los domingos no se pueden cambiar</span>
    </div>
  )
}

// ---------- Lista del año ----------
function ListaDesactivados({ anio, dias, hoy, festivos, pendientes, onQuitar, onAgregarFestivos }: {
  anio: number; dias: string[]; hoy: string; festivos: Map<string, string>; pendientes: string[]
  onQuitar: (d: string) => void; onAgregarFestivos: () => void
}) {
  const proximos = dias.filter((d) => d >= hoy).length
  return (
    <Card className="flex h-fit flex-col xl:sticky xl:top-4">
      <CardHeader title={`${dias.length} ${dias.length === 1 ? 'día desactivado' : 'días desactivados'} en ${anio}`}
        subtitle={dias.length ? `${proximos} por venir` : undefined} />
      {pendientes.length > 0 && (
        <div className="border-b border-border bg-warn-soft/50 px-5 py-3">
          <p className="text-sm">
            {pendientes.length === 1 ? 'Falta 1 festivo oficial' : `Faltan ${pendientes.length} festivos oficiales`} de {anio}:{' '}
            <span className="text-muted">{pendientes.map((d) => festivos.get(d)).join(', ')}.</span>
          </p>
          <Button size="sm" className="mt-2" icon={<CalendarCheck className="size-4" />} onClick={onAgregarFestivos}>
            Desactivar {pendientes.length === 1 ? 'festivo' : 'festivos'}
          </Button>
        </div>
      )}
      {dias.length === 0 ? (
        <EmptyState icon={<CalendarCheck className="size-6" />} title={`Todo ${anio} es laborable`}
          description="Marca en el calendario los festivos, puentes y periodos de descanso." />
      ) : (
        <div className="max-h-[28rem] overflow-y-auto">
          {MESES.map((nombre, m) => {
            const delMes = dias.filter((d) => Number(d.slice(5, 7)) === m + 1)
            if (!delMes.length) return null
            return (
              <section key={m} aria-label={`${nombre} ${anio}`}>
                <h3 className="sticky top-0 z-[1] flex items-baseline justify-between border-y border-border bg-surface-2 px-5 py-1.5 text-xs font-semibold capitalize">
                  {nombre}
                  <span className="font-normal text-muted tabular-nums">{delMes.length}</span>
                </h3>
                <ul className="divide-y divide-border">
                  {delMes.map((d) => (
                    <li key={d} className={cn('flex items-center gap-3 px-5 py-2', d < hoy && 'text-muted')}>
                      <span className="w-9 shrink-0 text-sm text-muted">{DIAS_CORTOS[diaSemana(d)]}</span>
                      <span className="w-6 shrink-0 text-right text-sm font-medium tabular-nums">{Number(d.slice(8))}</span>
                      <span className="min-w-0 flex-1 truncate text-xs text-muted">{festivos.get(d)}</span>
                      <IconButton label={`Reactivar ${fmtLargo.format(aFecha(d))}`} onClick={() => onQuitar(d)}><X className="size-4" /></IconButton>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
    </Card>
  )
}
