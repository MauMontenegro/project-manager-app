import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, Banknote, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, ChevronsRight, Flag, FolderKanban, ListChecks, Milestone,
  OctagonAlert, Play, ShieldAlert, SlidersHorizontal, UserX, X, type LucideIcon,
} from 'lucide-react'
import { useCalendarioProyectos } from '@/api/hooks'
import { Button, IconButton } from '@/components/ui/Button'
import { Popover } from '@/components/ui/Popover'
import { cn } from '@/lib/cn'
import {
  aplanarProyectos, fechaFinProyecto, type CapaCalendario, type DepartamentoProyecto, type EventoCalendario, type Proyecto,
  type ProyectoBase,
} from '@/types/api'
import { aDia, diaSemana, fechaDe, hoyDia, mayuscula, useDiaInhabil } from '@/features/tareas/fechas'
import { cerrado, entregaEnRiesgo, resumenProyecto, tonoProyecto } from './fechasProyecto'

const MS_DIA = 86_400_000
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-MX', { ...o, timeZone: 'UTC' })
const mesFmt = fmt({ month: 'long', year: 'numeric' })
const diaLargo = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const diaCortoFmt = fmt({ day: 'numeric', month: 'short' })
const diaCorto = (dia: number) => diaCortoFmt.format(fechaDe(dia)).replace('.', '')
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const diaDeMes = (y: number, m: number, d = 1) => Date.UTC(y, m, d) / MS_DIA
const iso = (dia: number) => fechaDe(dia).toISOString().slice(0, 10)
const lunesDe = (dia: number) => dia - ((diaSemana(dia) + 6) % 7)
/** Renglones de eventos por día en el mes antes de «+N más» (las tareas y ausencias van aparte, en un renglón cada una). */
const LIMITE_MES = 3

/** Fechas de los propios proyectos (las arma la app con el portafolio que ya tiene). */
type TipoProyecto = 'inicio' | 'entrega' | 'proyectado' | 'cierre'
type EventoProyecto = { p: ProyectoBase; tipo: TipoProyecto; dia: number; texto: string }
const ICONO_PROYECTO = { inicio: Play, entrega: Flag, proyectado: CalendarClock, cierre: CheckCircle2 } as const
const NOMBRE_PROYECTO: Record<TipoProyecto, string> = { inicio: 'Inicio', entrega: 'Entrega', proyectado: 'Fin estimado', cierre: 'Cierre' }

type CapaId = 'proyecto' | CapaCalendario
const CAPAS: { id: CapaId; label: string; ayuda: string; icono: LucideIcon; porDefecto: boolean }[] = [
  { id: 'proyecto', label: 'Proyectos', ayuda: 'Inicio, entrega, fin estimado y cierre', icono: FolderKanban, porDefecto: true },
  { id: 'hito', label: 'Hitos', ayuda: 'Entregables comprometidos con el Product Owner', icono: Milestone, porDefecto: true },
  { id: 'etapa', label: 'Cambios de etapa', ayuda: 'Cuándo termina cada etapa', icono: ChevronsRight, porDefecto: true },
  { id: 'tarea', label: 'Tareas', ayuda: 'Cuántas vencen cada día', icono: ListChecks, porDefecto: true },
  { id: 'bloqueo', label: 'Pausas', ayuda: 'Fecha comprometida para reanudar', icono: OctagonAlert, porDefecto: true },
  { id: 'pago', label: 'Pagos a proveedores', ayuda: 'Programados y realizados', icono: Banknote, porDefecto: false },
  { id: 'ausencia', label: 'Ausencias', ayuda: 'Vacaciones, permisos e incapacidades del equipo', icono: UserX, porDefecto: false },
  { id: 'riesgo', label: 'Revisiones de riesgo', ayuda: 'Próxima revisión de los riesgos abiertos', icono: ShieldAlert, porDefecto: false },
]
const ICONO_CAPA = Object.fromEntries(CAPAS.map((c) => [c.id, c.icono])) as Record<CapaId, LucideIcon>
const NOMBRE_CAPA: Record<CapaCalendario, string> = {
  hito: 'Hito', etapa: 'Fin de etapa', tarea: 'Tarea', bloqueo: 'Compromiso de reanudación', pago: 'Pago a proveedor',
  ausencia: 'Ausencia', riesgo: 'Revisión de riesgo',
}

/** Capas y vista elegidas: preferencia de este navegador (si no hay almacenamiento, las de siempre). */
const PREF = 'proyectos:calendario'
type Vista = 'mes' | 'semana'
type Pref = { capas?: CapaId[]; vista?: Vista }
const leerPref = (): Pref => { try { return JSON.parse(localStorage.getItem(PREF) ?? '{}') ?? {} } catch { return {} } }

/** Un renglón del calendario: una fecha de proyecto o un evento del API. */
type Item = { clave: string; orden: number; vencido: boolean; idProyecto: number | null } & (
  { tipo: 'proyecto'; ev: EventoProyecto } | { tipo: 'api'; ev: EventoCalendario }
)
/** Lo urgente arriba; después, por tipo. */
const ORDEN: Record<TipoProyecto | CapaCalendario, number> = {
  entrega: 0, hito: 1, bloqueo: 2, etapa: 3, pago: 4, riesgo: 5, proyectado: 6, cierre: 7, inicio: 8, tarea: 9, ausencia: 10,
}
const porUrgencia = (a: Item, b: Item) => Number(b.vencido) - Number(a.vencido) || a.orden - b.orden
const esCapa = (it: Item, capa: CapaCalendario) => it.tipo === 'api' && it.ev.capa === capa
const diaDe = (it: Item) => it.tipo === 'proyecto' ? it.ev.dia : aDia(it.ev.desde)

/** Fin estimado de un proyecto abierto, cuando no coincide con su entrega (si coincide, basta la entrega). */
function finEstimado(p: ProyectoBase): string | null {
  return !cerrado(p) && p.fecha_fin_esperada && p.fecha_fin_esperada !== fechaFinProyecto(p) ? p.fecha_fin_esperada : null
}

/** Enlace al lugar del proyecto donde vive el evento (su pestaña o la tarea). Las ausencias no llevan. */
function enlace(e: EventoCalendario, p?: ProyectoBase): string | null {
  if (e.id_proyecto == null) return null
  const base = `/proyectos/${e.id_proyecto}`
  switch (e.capa) {
    case 'tarea': return `${base}?tarea=${e.id}`
    case 'hito': return `${base}?tab=hitos`
    case 'bloqueo': return `${base}?tab=pausas`
    case 'riesgo': return `${base}?tab=riesgos`
    case 'pago': return `${base}?tab=proveedores`
    case 'etapa': return p?.es_conjunto ? base : `${base}?tab=etapas` // un conjunto no tiene pestaña de etapas
    default: return base
  }
}
const textoEvento = (e: EventoCalendario) => e.capa === 'etapa' ? `Fin de ${e.titulo}` : e.titulo

/** Calendario del portafolio por capas: las fechas de los proyectos (inicio, entrega, fin estimado, cierre) y, del API,
 * hitos, cambios de etapa, vencimientos de tareas, bloqueos, pagos, ausencias y revisiones de riesgo. Cada capa se
 * prende o apaga con su casilla. En el mes, las tareas y ausencias de cada día van en un solo renglón; la semana las
 * muestra una por una, y el panel de un día lo trae todo agrupado por proyecto. Los conjuntos se muestran por sus
 * subproyectos (en el espacio de un departamento, solo el suyo). */
export function CalendarioProyectos({ proyectos, departamento }: { proyectos: Proyecto[]; departamento?: DepartamentoProyecto }) {
  const inhabil = useDiaInhabil()
  const hoy = hoyDia()
  const [vista, setVista] = useState<Vista>(() => leerPref().vista ?? 'mes')
  const [capas, setCapas] = useState<Set<CapaId>>(() => new Set(leerPref().capas ?? CAPAS.filter((c) => c.porDefecto).map((c) => c.id)))
  useEffect(() => {
    try { localStorage.setItem(PREF, JSON.stringify({ vista, capas: [...capas] })) } catch { /* solo preferencia */ }
  }, [vista, capas])
  const alternarCapa = (id: CapaId) => setCapas((s) => {
    const n = new Set(s)
    if (!n.delete(id)) n.add(id)
    return n
  })
  const [ancla, setAncla] = useState(hoy)
  const [abierto, setAbierto] = useState<number | null>(null)
  const [verVencidos, setVerVencidos] = useState(false)

  // Rango visible: las semanas completas del mes, o la semana del ancla.
  const f = fechaDe(ancla)
  const primero = diaDeMes(f.getUTCFullYear(), f.getUTCMonth())
  const ultimo = diaDeMes(f.getUTCFullYear(), f.getUTCMonth() + 1) - 1
  const desde = vista === 'mes' ? lunesDe(primero) : lunesDe(ancla)
  const hasta = vista === 'mes' ? ultimo + ((7 - diaSemana(ultimo)) % 7) : lunesDe(ancla) + 6
  const dias = Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i)
  const mover = (delta: number) => setAncla((a) => {
    if (vista === 'semana') return a + delta * 7
    const g = fechaDe(a)
    return diaDeMes(g.getUTCFullYear(), g.getUTCMonth() + delta)
  })

  // En el espacio de un departamento, los conjuntos se quedan (sus pagos e hitos son del conjunto) pero solo con su
  // subproyecto.
  const todos = useMemo(() => aplanarProyectos(proyectos), [proyectos])
  const porId = useMemo(() => new Map(todos.map((p) => [p.id_proyecto, p])), [todos])
  const ids = useMemo(
    () => todos.filter((p) => !departamento || p.es_conjunto || p.departamento === departamento).map((p) => p.id_proyecto),
    [todos, departamento],
  )
  const capasApi = CAPAS.map((c) => c.id).filter((c): c is CapaCalendario => c !== 'proyecto' && capas.has(c))
  const q = useCalendarioProyectos(ids, iso(desde), iso(hasta), capasApi)

  const eventosProyecto = useMemo(() => aplanarProyectos(proyectos, true)
    .filter((p) => !departamento || p.departamento === departamento)
    .flatMap((p): EventoProyecto[] => [
      ...(p.fecha_inicio ? [{ p, tipo: 'inicio' as const, dia: aDia(p.fecha_inicio), texto: 'Inicio' }] : []),
      ...(p.fecha_comprometida ? [{ p, tipo: 'entrega' as const, dia: aDia(p.fecha_comprometida), texto: 'Entrega' }]
        : p.fecha_tentativa ? [{ p, tipo: 'entrega' as const, dia: aDia(p.fecha_tentativa), texto: 'Entrega tentativa' }] : []),
      ...(finEstimado(p) ? [{ p, tipo: 'proyectado' as const, dia: aDia(finEstimado(p)!), texto: 'Fin estimado' }] : []),
      ...(p.fecha_real_cierre ? [{ p, tipo: 'cierre' as const, dia: aDia(p.fecha_real_cierre), texto: p.estado_proyecto === 'Cancelado' ? 'Cancelado' : 'Cierre' }] : []),
    ]), [proyectos, departamento])

  // Todo lo del rango, por día. Las ausencias se reparten en sus días hábiles.
  const porDia = useMemo(() => {
    const m = new Map<number, Item[]>()
    const poner = (dia: number, it: Item) => { if (dia >= desde && dia <= hasta) m.set(dia, [...(m.get(dia) ?? []), it]) }
    if (capas.has('proyecto')) {
      for (const ev of eventosProyecto) {
        poner(ev.dia, {
          tipo: 'proyecto', ev, clave: `p${ev.p.id_proyecto}-${ev.tipo}`, orden: ORDEN[ev.tipo], idProyecto: ev.p.id_proyecto,
          vencido: ev.tipo === 'entrega' && entregaEnRiesgo(ev.p),
        })
      }
    }
    for (const ev of q.data ?? []) {
      if (!capas.has(ev.capa)) continue // datos anteriores mientras llega la consulta nueva
      const it: Item = { tipo: 'api', ev, clave: `${ev.capa}${ev.id}`, orden: ORDEN[ev.capa], idProyecto: ev.id_proyecto, vencido: ev.vencido }
      if (ev.capa === 'ausencia') {
        for (let d = Math.max(aDia(ev.desde), desde); d <= Math.min(aDia(ev.hasta), hasta); d++) if (!inhabil(d)) poner(d, it)
      } else poner(aDia(ev.desde), it)
    }
    for (const lista of m.values()) lista.sort(porUrgencia)
    return m
  }, [eventosProyecto, q.data, capas, desde, hasta, inhabil])

  // Cuántos hay de cada capa en el rango (las ausencias, por persona).
  const conteo = useMemo(() => {
    const c = new Map<CapaId, number>()
    for (const ev of eventosProyecto) if (ev.dia >= desde && ev.dia <= hasta) c.set('proyecto', (c.get('proyecto') ?? 0) + 1)
    for (const ev of q.data ?? []) c.set(ev.capa, (c.get(ev.capa) ?? 0) + 1)
    return c
  }, [eventosProyecto, q.data, desde, hasta])

  const titulo = vista === 'mes' ? mayuscula(mesFmt.format(fechaDe(primero)))
    : `${diaCorto(desde)} – ${diaCorto(hasta)} ${fechaDe(hasta).getUTCFullYear()}`
  // Lo atrasado: abierto y con la fecha ya pasada, de cualquier mes (el API lo manda aunque quede fuera del rango). Se
  // junta en «hoy»; en su fecha original se sigue viendo en rojo.
  const atrasados = useMemo(() => {
    const lista: Item[] = []
    if (capas.has('proyecto')) {
      for (const ev of eventosProyecto) {
        if (ev.tipo === 'entrega' && ev.dia < hoy && entregaEnRiesgo(ev.p)) {
          lista.push({ tipo: 'proyecto', ev, clave: `p${ev.p.id_proyecto}-${ev.tipo}`, orden: ORDEN.entrega, idProyecto: ev.p.id_proyecto, vencido: true })
        }
      }
    }
    for (const ev of q.data ?? []) {
      if (ev.vencido && capas.has(ev.capa) && aDia(ev.desde) < hoy) {
        lista.push({ tipo: 'api', ev, clave: `${ev.capa}${ev.id}`, orden: ORDEN[ev.capa], idProyecto: ev.id_proyecto, vencido: true })
      }
    }
    return lista.sort((a, b) => diaDe(a) - diaDe(b) || a.orden - b.orden)
  }, [eventosProyecto, q.data, capas, hoy])
  /** Días hábiles desde la fecha hasta hoy. */
  const habilesAtraso = (dia: number) => { let n = 0; for (let d = dia + 1; d <= hoy; d++) if (!inhabil(d)) n++; return n }

  // Lo vencido: todo lo atrasado más lo marcado en rojo del periodo (p. ej. una entrega que el fin estimado ya rebasa).
  const enPeriodo = (d: number) => vista === 'semana' || (d >= primero && d <= ultimo)
  const vencidos = new Set([
    ...atrasados.map((i) => i.clave),
    ...[...porDia.entries()].filter(([d]) => enPeriodo(d)).flatMap(([, l]) => l.filter((i) => i.vencido).map((i) => i.clave)),
  ]).size
  const soloVencidos = verVencidos && vencidos > 0
  const delDia = (d: number) => (porDia.get(d) ?? []).filter((i) => !soloVencidos || i.vencido)
  const diasConItems = dias.filter((d) => enPeriodo(d) && (delDia(d).length > 0 || (d === hoy && atrasados.length > 0)))

  return (
    <div>
      {/* Una sola barra: el periodo a la izquierda (lo primero que se lee); qué se ve y cómo, a la derecha. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-1">
          <IconButton label={vista === 'mes' ? 'Mes anterior' : 'Semana anterior'} className="size-8" onClick={() => mover(-1)}><ChevronLeft className="size-4" /></IconButton>
          <IconButton label={vista === 'mes' ? 'Mes siguiente' : 'Semana siguiente'} className="size-8" onClick={() => mover(1)}><ChevronRight className="size-4" /></IconButton>
          <h3 className="ml-1 min-w-40 text-lg font-semibold tracking-tight" aria-live="polite">{titulo}</h3>
          <Button size="sm" variant="ghost" onClick={() => setAncla(hoy)}>Hoy</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {vencidos > 0 && (
            <button type="button" aria-pressed={soloVencidos} onClick={() => setVerVencidos(!verVencidos)}
              title={soloVencidos ? 'Volver a ver todo' : 'Ver solo lo vencido. Lo atrasado de cualquier mes se junta en hoy'}
              className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors',
                soloVencidos ? 'bg-danger text-white' : 'bg-danger-soft text-danger hover:brightness-95')}>
              <span className={cn('size-1.5 rounded-full', soloVencidos ? 'bg-white' : 'bg-danger')} aria-hidden />
              {vencidos} {vencidos === 1 ? 'vencido' : 'vencidos'}
              {soloVencidos && <X className="size-3.5" aria-hidden />}
            </button>
          )}
          <SelectorCapas capas={capas} conteo={conteo} alternar={alternarCapa}
            restablecer={() => setCapas(new Set(CAPAS.filter((c) => c.porDefecto).map((c) => c.id)))} />
          <div role="group" aria-label="Periodo del calendario" className="inline-flex rounded-lg bg-surface-2 p-0.5">
            {(['mes', 'semana'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)}
                className={cn('rounded-md px-3 py-1 text-[13px] font-medium transition-colors',
                  vista === v ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{v === 'mes' ? 'Mes' : 'Semana'}</button>
            ))}
          </div>
        </div>
      </div>
      {q.isError && (
        <p className="flex flex-wrap items-center gap-2 border-b border-border bg-danger-soft px-4 py-2 text-sm text-danger">
          No se pudieron cargar los hitos, tareas y demás fechas.
          <Button size="sm" variant="ghost" onClick={() => q.refetch()}>Reintentar</Button>
        </p>
      )}

      {/* Escritorio: la cuadrícula del mes o de la semana. Mientras llega otro periodo, la anterior se atenúa. */}
      <div className={cn('hidden transition-opacity sm:block', q.isPlaceholderData && 'opacity-60')}>
        <div className="grid grid-cols-7 border-b border-border text-xs text-muted">
          {DIAS.map((d) => <div key={d} className="px-3 py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {dias.map((d) => {
            const fuera = !enPeriodo(d)
            const items = delDia(d)
            return (
              <div key={d} className={cn('group/dia min-w-0 border-r border-b border-border px-1.5 pt-1.5 pb-2 [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0',
                vista === 'mes' ? 'min-h-32' : 'min-h-[28rem]',
                (inhabil(d) || fuera) && 'bg-[color-mix(in_srgb,var(--bg)_55%,var(--surface))]')}>
                <div className="mb-1 flex items-center gap-1">
                  <button type="button" onClick={() => setAbierto(d)} aria-label={`Ver todo lo del ${diaLargo.format(fechaDe(d))}`}
                    className={cn('flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-sm tabular-nums transition-colors',
                      d === hoy ? 'bg-brand font-semibold text-brand-fg' : fuera ? 'text-muted/50 hover:bg-surface-2' : 'text-fg hover:bg-surface-2')}>
                    {fechaDe(d).getUTCDate()}
                  </button>
                  <Indicadores items={items} tareas={vista === 'mes'} atrasados={d === hoy ? atrasados.length : 0} onClick={() => setAbierto(d)} />
                </div>
                <div className={cn(fuera && 'opacity-50')}>
                  <Dia items={items} porId={porId} vista={vista} onVerTodo={() => setAbierto(d)} />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Móvil: agenda con solo los días que tienen algo. */}
      <div className="sm:hidden">
        {diasConItems.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">
            {capas.size === 0 ? 'Elige en «Mostrar» qué fechas quieres ver.' : `Nada ${vista === 'mes' ? 'este mes' : 'esta semana'} con lo que elegiste mostrar.`}
          </p>
        ) : (
          <ol>
            {diasConItems.map((d) => (
              <li key={d} className="flex gap-3 border-b border-border px-4 py-3 last:border-b-0">
                <button type="button" onClick={() => setAbierto(d)} aria-label={`Ver todo lo del ${diaLargo.format(fechaDe(d))}`}
                  className={cn('flex w-11 shrink-0 flex-col items-center self-start rounded-lg py-1.5 leading-none',
                    d === hoy ? 'bg-brand text-brand-fg' : 'bg-surface-2')}>
                  <span className="text-lg font-semibold tabular-nums">{fechaDe(d).getUTCDate()}</span>
                  <span className={cn('mt-0.5 text-[11px]', d !== hoy && 'text-muted')}>{DIAS[(diaSemana(d) + 6) % 7]}</span>
                </button>
                <div className="min-w-0 flex-1 space-y-1">
                  <Indicadores items={delDia(d)} tareas atrasados={d === hoy ? atrasados.length : 0} onClick={() => setAbierto(d)} amplio />
                  <Dia items={delDia(d)} porId={porId} vista="agenda" onVerTodo={() => setAbierto(d)} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {abierto !== null && (
        <PanelDia dia={abierto} items={delDia(abierto)} porId={porId} onClose={() => setAbierto(null)}
          atrasados={abierto === hoy ? atrasados : []} habilesAtraso={habilesAtraso} />
      )}
    </div>
  )
}

/** Qué mostrar: las capas en una capa flotante, agrupadas y explicadas (hace también de leyenda de los íconos). */
function SelectorCapas({ capas, conteo, alternar, restablecer }: {
  capas: Set<CapaId>; conteo: Map<CapaId, number>; alternar: (id: CapaId) => void; restablecer: () => void
}) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const grupos: { titulo: string; ids: CapaId[] }[] = [
    { titulo: 'Fechas clave', ids: ['proyecto', 'hito', 'etapa'] },
    { titulo: 'Seguimiento', ids: ['tarea', 'bloqueo', 'riesgo', 'pago', 'ausencia'] },
  ]
  return (
    <>
      <Button size="sm" icon={<SlidersHorizontal className="size-4" />} aria-expanded={!!ancla} onClick={(e) => setAncla(ancla ? null : e.currentTarget)}>
        Mostrar
        <span className="rounded-full bg-surface-2 px-1.5 text-xs text-muted tabular-nums">{capas.size}</span>
      </Button>
      {ancla && (
        <Popover anchor={ancla} onClose={() => setAncla(null)} label="Qué mostrar en el calendario" width={320}>
          {grupos.map((g) => (
            <fieldset key={g.titulo} className="border-b border-border p-1.5 last-of-type:border-b-0">
              <legend className="px-2 pt-1.5 pb-1 text-xs font-medium text-muted">{g.titulo}</legend>
              {g.ids.map((id) => {
                const c = CAPAS.find((x) => x.id === id)!
                const Icono = c.icono
                return (
                  <label key={id} className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-surface-2">
                    <input type="checkbox" className="mt-0.5 size-4 accent-[var(--brand)]" checked={capas.has(id)} onChange={() => alternar(id)} />
                    <Icono className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">{c.label}</span>
                      {id === 'proyecto' ? (
                        <span className="mt-0.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-muted">
                          {(['inicio', 'entrega', 'proyectado', 'cierre'] as const).map((t) => {
                            const I = ICONO_PROYECTO[t]
                            return <span key={t} className="inline-flex items-center gap-1"><I className="size-3" aria-hidden />{NOMBRE_PROYECTO[t]}</span>
                          })}
                        </span>
                      ) : <span className="block text-xs text-muted">{c.ayuda}</span>}
                    </span>
                    {capas.has(id) && conteo.get(id) != null && <span className="text-xs text-muted tabular-nums">{conteo.get(id)}</span>}
                  </label>
                )
              })}
            </fieldset>
          ))}
          <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
            <span className="text-xs text-muted">Lo vencido se marca en rojo.</span>
            <Button size="sm" variant="ghost" onClick={restablecer}>Restablecer</Button>
          </div>
        </Popover>
      )}
    </>
  )
}

/** Junto al número del día: en hoy, cuánto está atrasado (de cualquier fecha); cuántas tareas vencen (en rojo si alguna
 * ya venció) y cuántas personas faltan. */
function Indicadores({ items, tareas: conTareas, atrasados, onClick, amplio }: {
  items: Item[]; tareas: boolean; atrasados: number; onClick: () => void; amplio?: boolean
}) {
  const tareas = conTareas ? items.filter((it) => esCapa(it, 'tarea')) : []
  const ausencias = items.filter((it) => esCapa(it, 'ausencia'))
  if (!tareas.length && !ausencias.length && !atrasados) return null
  const vencidas = tareas.filter((t) => t.vencido).length
  const base = cn('inline-flex items-center gap-1 rounded-md px-1.5 tabular-nums hover:bg-surface-2', amplio ? 'h-7 text-sm' : 'h-6 text-xs')
  return (
    <span className={cn('flex items-center gap-0.5', !amplio && 'ml-auto')}>
      {atrasados > 0 && (
        <button type="button" onClick={onClick} className={cn(base, 'bg-danger-soft font-medium text-danger hover:bg-danger-soft hover:brightness-95')}
          title={`${atrasados} ${atrasados === 1 ? 'pendiente atrasado' : 'pendientes atrasados'}: su fecha ya pasó y siguen abiertos`}>
          <AlertTriangle className="size-3.5" aria-hidden />{atrasados}
          <span className={amplio ? undefined : 'sr-only'}>{atrasados === 1 ? 'atrasado' : 'atrasados'}</span>
        </button>
      )}
      {tareas.length > 0 && (
        <button type="button" onClick={onClick} className={cn(base, vencidas ? 'font-medium text-danger' : 'text-muted')}
          title={`${tareas.length} ${tareas.length === 1 ? 'tarea vence' : 'tareas vencen'}${vencidas ? `, ${vencidas} ya ${vencidas === 1 ? 'vencida' : 'vencidas'}` : ''}`}>
          <ListChecks className="size-3.5" aria-hidden />{tareas.length}
          <span className="sr-only">{tareas.length === 1 ? 'tarea' : 'tareas'}{vencidas ? `, ${vencidas} vencidas` : ''}</span>
          {amplio && <span aria-hidden>{tareas.length === 1 ? 'tarea' : 'tareas'}</span>}
        </button>
      )}
      {ausencias.length > 0 && (
        <button type="button" onClick={onClick} className={cn(base, 'text-muted')}
          title={ausencias.map((a) => a.tipo === 'api' ? `${a.ev.titulo} (${a.ev.estado})` : '').join('\n')}>
          <UserX className="size-3.5" aria-hidden />{ausencias.length}
          <span className="sr-only">{ausencias.length === 1 ? 'persona ausente' : 'personas ausentes'}</span>
          {amplio && <span aria-hidden>{ausencias.length === 1 ? 'ausente' : 'ausentes'}</span>}
        </button>
      )}
    </span>
  )
}

/** Los eventos de un día (las ausencias van en los indicadores). En el mes, las tareas también, y a lo más `LIMITE_MES`
 * eventos más «+N más»; en la semana y la agenda, todos (la semana, con sus tareas una por una). */
function Dia({ items, porId, vista, onVerTodo }: {
  items: Item[]; porId: Map<number, ProyectoBase>; vista: Vista | 'agenda'; onVerTodo: () => void
}) {
  const eventos = items.filter((it) => !esCapa(it, 'ausencia') && (vista === 'semana' || !esCapa(it, 'tarea')))
  if (!eventos.length) return null
  const visibles = vista === 'mes' ? eventos.slice(0, LIMITE_MES) : eventos
  const resto = eventos.length - visibles.length
  const amplio = vista === 'agenda'
  return (
    <ul className="space-y-px">
      {visibles.map((it) => <Renglon key={it.clave} it={it} porId={porId} amplio={amplio} />)}
      {resto > 0 && (
        <li>
          <button type="button" onClick={onVerTodo} className="w-full rounded px-1.5 py-0.5 text-left text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg">
            {resto} más
          </button>
        </li>
      )}
    </ul>
  )
}

/** Un evento: ícono discreto (qué es) y su texto. Solo lo vencido cambia de color; las entregas y los hitos, en el color
 * del texto; lo demás, atenuado. */
function Renglon({ it, porId, amplio }: { it: Item; porId: Map<number, ProyectoBase>; amplio?: boolean }) {
  const p = it.tipo === 'proyecto' ? it.ev.p : it.idProyecto != null ? porId.get(it.idProyecto) : undefined
  const Icono = it.tipo === 'proyecto' ? ICONO_PROYECTO[it.ev.tipo] : ICONO_CAPA[it.ev.capa]
  const texto = it.tipo === 'proyecto' ? it.ev.p.nombre_proyecto : textoEvento(it.ev)
  const etiqueta = it.tipo === 'proyecto'
    ? `${it.ev.texto}: ${resumenProyecto(it.ev.p)}`
    : [NOMBRE_CAPA[it.ev.capa], it.ev.titulo, p?.nombre_proyecto, it.ev.estado, it.ev.persona, it.vencido && 'vencido'].filter(Boolean).join(' · ')
  const href = it.tipo === 'proyecto' ? `/proyectos/${it.ev.p.id_proyecto}` : enlace(it.ev, p)
  const destacado = it.tipo === 'proyecto' ? it.ev.tipo === 'entrega' : it.ev.capa === 'hito'
  const clases = cn('flex items-center gap-1.5 rounded leading-snug transition-colors hover:bg-surface-2',
    amplio ? 'px-2 py-1 text-sm' : 'px-1.5 py-0.5 text-xs',
    it.vencido ? 'font-medium text-danger' : destacado ? 'font-medium text-fg' : 'text-muted hover:text-fg')
  const contenido = <>
    <Icono className={cn('size-3.5 shrink-0', !it.vencido && 'opacity-70')} aria-hidden />
    <span className={cn('truncate', p?.estado_proyecto === 'Cancelado' && 'line-through')}>{texto}</span>
    {amplio && it.tipo === 'proyecto' && <span className="ml-auto shrink-0 pl-2 text-xs font-normal text-muted">{it.ev.texto}</span>}
  </>
  return (
    <li>
      {href
        ? <Link to={href} title={etiqueta} aria-label={etiqueta} className={clases}>{contenido}</Link>
        : <span title={etiqueta} className={clases}>{contenido}</span>}
    </li>
  )
}

/** Todo lo de un día, agrupado por proyecto (las ausencias aparte). Panel lateral; se cierra con Escape o fuera. */
function PanelDia({ dia, items, porId, onClose, atrasados, habilesAtraso }: {
  dia: number; items: Item[]; porId: Map<number, ProyectoBase>; onClose: () => void
  /** Solo en hoy: lo abierto con fecha ya pasada, de cualquier mes, de lo más antiguo a lo más reciente. */
  atrasados: Item[]
  habilesAtraso: (dia: number) => number
}) {
  const panel = useRef<HTMLElement>(null)
  const cerrarRef = useRef(onClose)
  cerrarRef.current = onClose
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrarRef.current() }
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('keydown', tecla); previo?.focus() }
  }, [])

  const ausencias = items.filter((it) => esCapa(it, 'ausencia'))
  const grupos = new Map<number, Item[]>()
  for (const it of items) if (it.idProyecto != null) grupos.set(it.idProyecto, [...(grupos.get(it.idProyecto) ?? []), it])
  // Primero los proyectos con algo vencido.
  const orden = [...grupos.entries()].sort(([, a], [, b]) => Number(b.some((i) => i.vencido)) - Number(a.some((i) => i.vencido)))
  const n = items.length + atrasados.length

  return createPortal(
    <>
      <div className="animate-fade-in fixed inset-0 z-40 bg-black/30" onClick={onClose} aria-hidden />
      <section ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="panel-dia-titulo"
        className="animate-slide-in fixed inset-0 z-50 flex flex-col border-l border-border bg-surface shadow-2xl focus:outline-none sm:inset-y-0 sm:right-0 sm:left-auto sm:w-[26rem]">
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 id="panel-dia-titulo" className="text-base font-semibold">{mayuscula(diaLargo.format(fechaDe(dia)))}</h2>
            <p className="mt-0.5 text-sm text-muted">{n === 0 ? 'Nada con lo que elegiste mostrar.' : `${n} ${n === 1 ? 'fecha' : 'fechas'}`}</p>
          </div>
          <IconButton label="Cerrar" onClick={onClose}><X className="size-4" /></IconButton>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {atrasados.length > 0 && (
            <Grupo titulo={`Atrasado (${atrasados.length})`} icono={<AlertTriangle className="size-4 text-danger" aria-hidden />}>
              {atrasados.map((it) => {
                const p = it.idProyecto != null ? porId.get(it.idProyecto) : undefined
                const dias = habilesAtraso(diaDe(it))
                const cuando = `Vencía el ${diaCorto(diaDe(it))}, hace ${dias} ${dias === 1 ? 'día hábil' : 'días hábiles'}`
                return it.tipo === 'proyecto'
                  ? <Linea key={it.clave} icono={ICONO_PROYECTO[it.ev.tipo]} titulo={`${it.ev.texto} de ${it.ev.p.nombre_proyecto}`}
                    href={`/proyectos/${it.ev.p.id_proyecto}`} vencido sinEtiqueta meta={[cuando]} />
                  : <Linea key={it.clave} icono={ICONO_CAPA[it.ev.capa]} titulo={textoEvento(it.ev)} href={enlace(it.ev, p)} vencido sinEtiqueta
                    meta={[cuando, NOMBRE_CAPA[it.ev.capa], p?.nombre_proyecto, it.ev.persona]} />
              })}
            </Grupo>
          )}
          {ausencias.length > 0 && (
            <Grupo titulo="Ausentes" icono={<UserX className="size-4 text-muted" aria-hidden />}>
              {ausencias.map((it) => it.tipo === 'api' && (
                <Linea key={it.clave} icono={UserX} titulo={it.ev.titulo}
                  meta={[it.ev.estado, `${diaCorto(aDia(it.ev.desde))} – ${diaCorto(aDia(it.ev.hasta))}`, it.ev.detalle]} />
              ))}
            </Grupo>
          )}
          {orden.map(([id, lista]) => {
            const p = porId.get(id)
            return (
              <Grupo key={id} titulo={p?.nombre_proyecto ?? `Proyecto ${id}`} href={`/proyectos/${id}`}
                icono={<span className={cn('size-2.5 shrink-0 rounded-full', p ? tonoProyecto(p).punto : 'bg-border-strong')} aria-hidden />}>
                {lista.map((it) => it.tipo === 'proyecto'
                  ? <Linea key={it.clave} icono={ICONO_PROYECTO[it.ev.tipo]} titulo={it.ev.texto} href={`/proyectos/${id}`} vencido={it.vencido}
                    meta={[it.vencido ? 'El fin estimado la rebasa' : null]} />
                  : <Linea key={it.clave} icono={ICONO_CAPA[it.ev.capa]} titulo={textoEvento(it.ev)} href={enlace(it.ev, p)} vencido={it.vencido}
                    meta={[NOMBRE_CAPA[it.ev.capa], it.ev.estado, it.ev.persona, it.ev.detalle]} />)}
              </Grupo>
            )
          })}
        </div>
      </section>
    </>,
    document.body,
  )
}

function Grupo({ titulo, icono, href, children }: { titulo: string; icono: ReactNode; href?: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
        {icono}
        {href ? <Link to={href} className="truncate hover:text-brand hover:underline">{titulo}</Link> : <span className="truncate">{titulo}</span>}
      </h3>
      <ul className="space-y-1">{children}</ul>
    </section>
  )
}

function Linea({ icono: Icono, titulo, meta, href, vencido, sinEtiqueta }: {
  icono: LucideIcon; titulo: string; meta: Array<string | null | undefined>; href?: string | null; vencido?: boolean
  /** Sin la etiqueta «Vencido» (p. ej. dentro de «Atrasado», donde todo lo está). */
  sinEtiqueta?: boolean
}) {
  const texto = meta.filter(Boolean).join(' · ')
  const cuerpo = <>
    <Icono className={cn('mt-0.5 size-4 shrink-0', vencido ? 'text-danger' : 'text-muted')} aria-hidden />
    <span className="min-w-0 flex-1">
      <span className={cn('block', vencido && 'font-medium text-danger')}>{titulo}</span>
      {texto && <span className="block text-xs text-muted">{texto}</span>}
    </span>
    {vencido && !sinEtiqueta && <span className="shrink-0 rounded bg-danger-soft px-1.5 py-px text-xs font-semibold text-danger">Vencido</span>}
  </>
  return (
    <li>
      {href
        ? <Link to={href} className="flex items-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-2">{cuerpo}</Link>
        : <div className="flex items-start gap-2 px-2 py-1.5 text-sm">{cuerpo}</div>}
    </li>
  )
}
