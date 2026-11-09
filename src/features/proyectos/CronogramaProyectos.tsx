import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, GanttChart } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/Feedback'
import { cn } from '@/lib/cn'
import { formatDate, num } from '@/lib/format'
import { DEPARTAMENTOS_PROYECTO, fechaFinProyecto, type DepartamentoProyecto, type Proyecto, type ProyectoBase } from '@/types/api'
import { aDia, diaSemana, fechaDe, hoyDia, mayuscula, useDiaInhabil } from '@/features/tareas/fechas'
import {
  cerrado, desfaseProyecto, entregaEnRiesgo, LeyendaProyectos, rangoProyecto, TEXTO_TONO, textoDias, tonoProyecto,
} from './fechasProyecto'

type Escala = 'ajustar' | 'semana' | 'mes' | 'trimestre'
const ESCALAS: { id: Escala; label: string; px: number }[] = [
  { id: 'ajustar', label: 'Ajustar', px: 0 },
  { id: 'semana', label: 'Semanas', px: 20 },
  { id: 'mes', label: 'Meses', px: 6 },
  { id: 'trimestre', label: 'Trimestres', px: 2.5 },
]
type Agrupar = 'ninguno' | 'departamento' | 'semaforo' | 'lider'
const AGRUPAR: { id: Agrupar; label: string }[] = [
  { id: 'ninguno', label: 'Sin agrupar' },
  { id: 'departamento', label: 'Departamento' },
  { id: 'semaforo', label: 'Semáforo' },
  { id: 'lider', label: 'Líder' },
]
type Orden = 'inicio' | 'fin' | 'desfase'
const ORDENAR: { id: Orden; label: string }[] = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'fin', label: 'Fin estimado' },
  { id: 'desfase', label: 'Mayor desfase' },
]
/** Alto de cada tipo de fila: proyecto, subproyecto y encabezado de grupo. */
const ALTO = { proyecto: 48, sub: 38, grupo: 34 }
const CABECERA = 56
/** Ancho de la columna de nombres en escritorio (para ajustar la escala al espacio visible). */
const IZQ = 320

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-MX', { ...o, timeZone: 'UTC' })
const mesLargo = fmt({ month: 'long', year: 'numeric' })
const mesCorto = fmt({ month: 'short' })
const anio = fmt({ year: 'numeric' })
const diaMes = fmt({ day: 'numeric', month: 'short' })
const corta = (d: number) => diaMes.format(fechaDe(d)).replace('.', '')

/** Agrupación y orden elegidos: preferencia de este navegador (si no hay almacenamiento, se usan los de siempre). */
const PREF = 'proyectos:cronograma'
type Pref = { agrupar?: Agrupar; orden?: Orden }
const leerPref = (): Pref => { try { return JSON.parse(localStorage.getItem(PREF) ?? '{}') ?? {} } catch { return {} } }

type Rango = [number, number]
type FilaProyecto = { tipo: 'proyecto'; clave: string; p: ProyectoBase; rango: Rango | null; anidado: boolean; atenuado: boolean; subproyectos: number }
type FilaGrupo = { tipo: 'grupo'; clave: string; titulo: string; n: number; rango: Rango | null; punto?: string }
type Fila = (FilaProyecto | FilaGrupo) & { top: number; alto: number }

/** Grupo de un proyecto de primer nivel; `orden` acomoda los grupos (los críticos primero en «Semáforo»). */
function grupoDe(p: Proyecto, agrupar: Agrupar, lider: (id: number) => string): { clave: string; titulo: string; orden: number | string; punto?: string } {
  if (agrupar === 'departamento') {
    if (p.es_conjunto) return { clave: 'conjuntos', titulo: 'Varios departamentos', orden: 9 }
    const d = p.departamento ?? 'Sin departamento'
    return { clave: d, titulo: d, orden: DEPARTAMENTOS_PROYECTO.indexOf(d as DepartamentoProyecto) }
  }
  if (agrupar === 'semaforo') {
    const punto = tonoProyecto(p).punto
    if (cerrado(p)) return { clave: 'cerrado', titulo: 'Cerrados', orden: 3, punto }
    return { Rojo: { clave: 'Rojo', titulo: 'Crítico', orden: 0, punto }, Amarillo: { clave: 'Amarillo', titulo: 'En riesgo', orden: 1, punto },
      Verde: { clave: 'Verde', titulo: 'En tiempo', orden: 2, punto } }[p.semaforo]
  }
  const nombre = lider(p.lider_id)
  return { clave: String(p.lider_id), titulo: nombre, orden: nombre }
}

/** Del menor inicio al mayor fin de los proyectos que tienen fechas. */
function abarca(ps: ProyectoBase[]): Rango | null {
  const rs = ps.map(rangoProyecto).filter((r): r is Rango => !!r)
  return rs.length ? [Math.min(...rs.map((r) => r[0])), Math.max(...rs.map((r) => r[1]))] : null
}

const LINEA_TONO = { ok: 'bg-ok', warn: 'bg-warn', danger: 'bg-danger' } as const

/** Diagrama de Gantt del portafolio: una barra por proyecto (inicio → fin estimado: proyección o cierre) con su avance y
 * el color de su semáforo; debajo, su línea base (inicio → fin planeado) con el tramo de atraso en color, y el rombo de
 * la entrega comprometida. Se agrupa por departamento, semáforo o líder, y se ordena por inicio, fin o desfase. Los
 * conjuntos se despliegan con sus subproyectos; en el espacio de un departamento se abren por defecto y atenúan los
 * subproyectos de otros departamentos. */
export function CronogramaProyectos({ proyectos, departamento, lider }: {
  proyectos: Proyecto[]
  departamento?: DepartamentoProyecto
  lider: (id: number) => string
}) {
  const [elegida, setElegida] = useState<Escala>('ajustar')
  const [agrupar, setAgrupar] = useState<Agrupar>(() => leerPref().agrupar ?? 'ninguno')
  const [orden, setOrden] = useState<Orden>(() => leerPref().orden ?? 'inicio')
  useEffect(() => { try { localStorage.setItem(PREF, JSON.stringify({ agrupar, orden })) } catch { /* solo preferencia */ } }, [agrupar, orden])
  const [abiertos, setAbiertos] = useState<Set<number>>(
    () => new Set(departamento ? proyectos.filter((p) => p.es_conjunto).map((p) => p.id_proyecto) : []),
  )
  const [gruposCerrados, setGruposCerrados] = useState<Set<string>>(new Set())
  const [tip, setTip] = useState<{ p: ProyectoBase; x: number; y: number } | null>(null)
  /** Fila bajo el mouse: se resalta en la columna de nombres y en la línea de tiempo. */
  const [encima, setEncima] = useState<number | null>(null)
  const [visible, setVisible] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inhabil = useDiaInhabil()
  const hoy = hoyDia()

  // Primero los que tienen fechas; al final, los que no.
  const ordenados = useMemo(() => [...proyectos].sort((a, b) => {
    const ra = rangoProyecto(a), rb = rangoProyecto(b)
    if (!ra || !rb) return ra ? -1 : rb ? 1 : a.nombre_proyecto.localeCompare(b.nombre_proyecto)
    const d = orden === 'inicio' ? ra[0] - rb[0]
      : orden === 'fin' ? ra[1] - rb[1]
      : (b.desfase_dias ?? -1e6) - (a.desfase_dias ?? -1e6)
    return d || a.nombre_proyecto.localeCompare(b.nombre_proyecto)
  }), [proyectos, orden])

  const filasDe = (p: Proyecto): FilaProyecto[] => [
    { tipo: 'proyecto', clave: `p${p.id_proyecto}`, p, rango: rangoProyecto(p), anidado: false, atenuado: false, subproyectos: p.subproyectos.length },
    ...(p.es_conjunto && abiertos.has(p.id_proyecto) ? p.subproyectos.map((s): FilaProyecto => ({
      tipo: 'proyecto', clave: `p${s.id_proyecto}`, p: s, rango: rangoProyecto(s), anidado: true,
      atenuado: !!departamento && s.departamento !== departamento, subproyectos: 0,
    })) : []),
  ]
  const sinPosicion: Array<FilaProyecto | FilaGrupo> = agrupar === 'ninguno' ? ordenados.flatMap(filasDe) : (() => {
    const grupos = new Map<string, { info: ReturnType<typeof grupoDe>; ps: Proyecto[] }>()
    for (const p of ordenados) {
      const info = grupoDe(p, agrupar, lider)
      const g = grupos.get(info.clave) ?? { info, ps: [] }
      g.ps.push(p)
      grupos.set(info.clave, g)
    }
    return [...grupos.values()]
      .sort((a, b) => typeof a.info.orden === 'number' && typeof b.info.orden === 'number'
        ? a.info.orden - b.info.orden : String(a.info.orden).localeCompare(String(b.info.orden)))
      .flatMap(({ info, ps }) => [
        { tipo: 'grupo' as const, clave: `g${info.clave}`, titulo: info.titulo, n: ps.length, rango: abarca(ps), punto: info.punto },
        ...(gruposCerrados.has(info.clave) ? [] : ps.flatMap(filasDe)),
      ])
  })()
  let y = 0
  const filas: Fila[] = sinPosicion.map((f) => {
    const alto = f.tipo === 'grupo' ? ALTO.grupo : f.anidado ? ALTO.sub : ALTO.proyecto
    const fila = { ...f, top: y, alto }
    y += alto
    return fila
  })
  const alto = y

  const { inicio, finDatos } = useMemo(() => {
    // Las barras, la línea base y la entrega comprometida (pueden quedar después del fin estimado).
    const puntos = proyectos.flatMap((p) => [p, ...p.subproyectos]).flatMap((p) => [
      ...(rangoProyecto(p) ?? []), ...(p.fecha_comprometida ? [aDia(p.fecha_comprometida)] : []),
      ...(p.fecha_plan_inicial ? [aDia(p.fecha_plan_inicial)] : []),
    ])
    if (!puntos.length) return { inicio: 0, finDatos: 0 }
    puntos.push(hoy)
    let inicio = Math.min(...puntos) - 7
    inicio -= (diaSemana(inicio) + 6) % 7 // desde un lunes
    return { inicio, finDatos: Math.max(...puntos) + 14 }
  }, [proyectos, hoy])

  // "Ajustar" estira el portafolio al ancho visible; la cabecera usa semanas, meses o trimestres según el espacio.
  const util = Math.max(visible - IZQ, 320)
  const px = elegida === 'ajustar'
    ? Math.min(Math.max(util / (finDatos - inicio + 1), 1.5), 30)
    : ESCALAS.find((e) => e.id === elegida)!.px
  const escala: Escala = px >= 10 ? 'semana' : px >= 4 ? 'mes' : 'trimestre'
  const fin = Math.max(finDatos, inicio + Math.ceil(util / px)) // la línea de tiempo llena el ancho visible
  const x = (dia: number) => (dia - inicio) * px
  const conFechas = proyectos.some((p) => rangoProyecto(p) || p.subproyectos.some(rangoProyecto))

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    setVisible(el.clientWidth)
    const obs = new ResizeObserver(() => setVisible(el.clientWidth))
    obs.observe(el)
    return () => obs.disconnect()
  }, [conFechas])

  const irA = (dia: number, suave = true) => {
    const el = scrollRef.current
    if (el) el.scrollTo({ left: Math.max((dia - inicio) * px - (el.clientWidth - IZQ) / 3, 0), behavior: suave ? 'smooth' : 'auto' })
  }
  useEffect(() => { irA(hoy, false) }, [px, inicio]) // eslint-disable-line react-hooks/exhaustive-deps

  const alternar = (id: number) => setAbiertos((s) => {
    const n = new Set(s)
    if (!n.delete(id)) n.add(id)
    return n
  })
  const alternarGrupo = (clave: string) => setGruposCerrados((s) => {
    const n = new Set(s)
    if (!n.delete(clave)) n.add(clave)
    return n
  })

  if (!conFechas) {
    return (
      <EmptyState icon={<GanttChart className="size-6" />} title="Nada que mostrar en el cronograma"
        description="Los proyectos aparecen aquí cuando tienen fecha de inicio y fecha de entrega (tentativa o comprometida)." />
    )
  }

  const dias = Array.from({ length: fin - inicio + 1 }, (_, i) => inicio + i)
  // Cabecera: arriba meses (o años); abajo semanas, meses o trimestres.
  const esPrimeroDeMes = (d: number) => fechaDe(d).getUTCDate() === 1
  const grupoArriba = (d: number) => escala === 'semana' ? esPrimeroDeMes(d) : esPrimeroDeMes(d) && fechaDe(d).getUTCMonth() === 0
  const segmentos = dias.filter((d, i) => i === 0 || grupoArriba(d))
  const marcas = escala === 'semana' ? dias.filter((d) => diaSemana(d) === 1)
    : escala === 'mes' ? dias.filter(esPrimeroDeMes)
    : dias.filter((d) => esPrimeroDeMes(d) && fechaDe(d).getUTCMonth() % 3 === 0)
  const textoMarca = (d: number) => escala === 'semana' ? corta(d)
    : escala === 'mes' ? mayuscula(mesCorto.format(fechaDe(d)).replace('.', ''))
    : `T${fechaDe(d).getUTCMonth() / 3 + 1}`
  const filaEn = (yRel: number) => { const i = filas.findIndex((f) => yRel >= f.top && yRel < f.top + f.alto); return i < 0 ? null : i }
  const resaltada = (i: number) => encima === i && 'bg-brand-soft/50'

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2">
        <div role="group" aria-label="Escala del cronograma" className="inline-flex rounded-lg bg-surface-2 p-0.5">
          {ESCALAS.map((e) => (
            <button key={e.id} type="button" aria-pressed={elegida === e.id} onClick={() => setElegida(e.id)}
              title={e.id === 'ajustar' ? 'Todo el portafolio a lo ancho de la pantalla' : undefined}
              className={cn('rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                elegida === e.id ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{e.label}</button>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={() => irA(hoy)}>Ir a hoy</Button>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          Agrupar
          <select value={agrupar} onChange={(e) => { setAgrupar(e.target.value as Agrupar); setGruposCerrados(new Set()) }}
            className="h-8 rounded-lg border border-border-strong bg-surface px-2 text-sm text-fg focus:border-brand focus:ring-4 focus:ring-[var(--ring)] focus:outline-none">
            {AGRUPAR.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          Ordenar
          <select value={orden} onChange={(e) => setOrden(e.target.value as Orden)}
            className="h-8 rounded-lg border border-border-strong bg-surface px-2 text-sm text-fg focus:border-brand focus:ring-4 focus:ring-[var(--ring)] focus:outline-none">
            {ORDENAR.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <div className="ml-auto"><LeyendaProyectos vista="cronograma" /></div>
      </div>

      <div ref={scrollRef} className="overflow-x-auto" onScroll={() => setTip(null)}>
        <div className="flex w-max min-w-full">
          {/* Columna fija con los nombres */}
          <div className="sticky left-0 z-30 w-56 shrink-0 border-r border-border bg-surface shadow-[4px_0_8px_-6px_rgb(0_0_0/0.25)] sm:w-80"
            onMouseLeave={() => setEncima(null)}>
            <div style={{ height: CABECERA + 18 }} className="flex items-end justify-between border-b border-border px-4 pb-2 text-xs font-medium text-muted">
              <span>Proyecto</span><span>Avance</span>
            </div>
            {filas.map((f, i) => {
              if (f.tipo === 'grupo') {
                const clave = f.clave.slice(1)
                const abierto = !gruposCerrados.has(clave)
                return (
                  <button key={f.clave} type="button" aria-expanded={abierto} onClick={() => alternarGrupo(clave)} onMouseEnter={() => setEncima(i)}
                    style={{ height: f.alto }}
                    className={cn('flex w-full items-center gap-2 border-b border-border bg-surface-2 pr-3 pl-3 text-left text-sm font-semibold', resaltada(i))}>
                    <ChevronRight className={cn('size-4 shrink-0 text-muted transition-transform', abierto && 'rotate-90')} aria-hidden />
                    {f.punto && <span className={cn('size-2.5 shrink-0 rounded-full', f.punto)} aria-hidden />}
                    <span className="min-w-0 flex-1 truncate">{f.titulo}</span>
                    <span className="shrink-0 text-xs font-normal text-muted tabular-nums">{f.n} {f.n === 1 ? 'proyecto' : 'proyectos'}</span>
                  </button>
                )
              }
              const p = f.p
              return (
                <div key={f.clave} style={{ height: f.alto }} onMouseEnter={() => setEncima(i)}
                  className={cn('flex items-center gap-2 border-b border-border pr-3', f.anidado ? 'pl-9' : 'pl-3', f.atenuado && 'opacity-60', resaltada(i))}>
                  {!f.anidado && (p.es_conjunto ? (
                    <button type="button" aria-expanded={abiertos.has(p.id_proyecto)} onClick={() => alternar(p.id_proyecto)}
                      aria-label={`${abiertos.has(p.id_proyecto) ? 'Ocultar' : 'Mostrar'} subproyectos de ${p.nombre_proyecto}`}
                      className="rounded p-0.5 text-muted hover:bg-surface-2 hover:text-fg">
                      <ChevronRight className={cn('size-4 transition-transform', abiertos.has(p.id_proyecto) && 'rotate-90')} />
                    </button>
                  ) : <span className="w-5 shrink-0" />)}
                  <span className={cn('size-2.5 shrink-0 rounded-full', tonoProyecto(p).punto)} title={`Semáforo ${p.semaforo}`} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/proyectos/${p.id_proyecto}`}
                      className={cn('block truncate font-medium hover:text-brand hover:underline', f.anidado ? 'text-[13px]' : 'text-sm',
                        p.estado_proyecto === 'Cancelado' && 'text-muted line-through')}>
                      {f.anidado && p.departamento ? p.departamento : p.nombre_proyecto}
                    </Link>
                    {!f.anidado && (
                      <p className="truncate text-xs text-muted">
                        {agrupar !== 'lider' && <>{lider(p.lider_id)} · </>}
                        {p.es_conjunto ? `${f.subproyectos} departamentos${!cerrado(p) && p.etapa_actual ? ` · ${p.etapa_actual}` : ''}` : cerrado(p) ? p.estado_proyecto : p.etapa_actual}
                      </p>
                    )}
                  </div>
                  <span className="w-9 shrink-0 text-right text-xs text-muted tabular-nums">{Math.round(num(p.porcentaje_avance))}%</span>
                </div>
              )
            })}
          </div>

          {/* Línea de tiempo */}
          <div className="relative flex-1" style={{ minWidth: (fin - inicio + 1) * px }}>
            <div className="relative border-b border-border">
              <div className="relative h-7 border-b border-border">
                {segmentos.map((m, k) => {
                  const largo = (segmentos[k + 1] ?? fin + 1) - m
                  const texto = escala === 'semana' ? (largo * px > 120 ? mesLargo : mesCorto).format(fechaDe(m)) : anio.format(fechaDe(m))
                  return (
                    <div key={m} className="absolute inset-y-0 flex items-center overflow-hidden border-l border-border px-2 text-xs font-semibold whitespace-nowrap"
                      style={{ left: x(m), width: largo * px }}>{largo * px > 28 && mayuscula(texto)}</div>
                  )
                })}
              </div>
              <div className="relative h-7 border-b border-border/60 text-[11px] text-muted tabular-nums">
                {marcas.map((d) => (
                  <span key={d} className="absolute inset-y-0 flex items-center border-l border-border pl-1.5 whitespace-nowrap" style={{ left: x(d) }}>
                    {textoMarca(d)}
                  </span>
                ))}
              </div>
              <div className="relative h-[18px]">
                <span className="absolute top-0.5 z-10 -translate-x-1/2 rounded bg-danger px-1.5 font-mono text-[10px] leading-[14px] text-surface"
                  style={{ left: x(hoy + 0.5) }}>Hoy</span>
              </div>
            </div>

            <div className="relative" style={{ height: alto }}
              onMouseMove={(e) => setEncima(filaEn(e.clientY - e.currentTarget.getBoundingClientRect().top))}
              onMouseLeave={() => setEncima(null)}>
              {filas.map((f, i) => (
                <div key={f.clave} className={cn('absolute inset-x-0 border-b border-border', f.tipo === 'grupo' && 'bg-surface-2', resaltada(i))}
                  style={{ top: f.top, height: f.alto }} />
              ))}
              {/* Con días a la vista, los inhábiles se sombrean. */}
              {escala === 'semana' && dias.filter(inhabil).map((d) => (
                <div key={d} className="absolute inset-y-0 bg-surface-2/70" style={{ left: x(d), width: px }} aria-hidden />
              ))}
              {marcas.map((d) => <div key={d} className="absolute inset-y-0 border-l border-border/70" style={{ left: x(d) }} aria-hidden />)}
              <div className="absolute inset-y-0 z-20 w-0.5 bg-danger" style={{ left: x(hoy + 0.5) - 1 }} aria-hidden />

              {filas.map((f) => {
                if (f.tipo === 'grupo') {
                  // El grupo completo: del primer inicio al último fin de sus proyectos.
                  if (!f.rango) return null
                  return (
                    <div key={f.clave} className="absolute h-1.5 rounded-full bg-border-strong" aria-hidden
                      style={{ top: f.top + f.alto / 2 - 3, left: x(f.rango[0]), width: Math.max(x(f.rango[1] + 1) - x(f.rango[0]), 6) }} />
                  )
                }
                const p = f.p
                const { top } = f
                if (!f.rango) {
                  return (
                    <span key={f.clave} className="absolute flex items-center text-xs text-muted italic"
                      style={{ top, height: f.alto, left: x(hoy) + 8 }}>Sin fechas definidas</span>
                  )
                }
                const [a, b] = f.rango
                const w = Math.max((b - a + 1) * px, 6)
                const tono = tonoProyecto(p)
                const desfase = desfaseProyecto(p)
                const atraso = desfase && desfase.dias > 0 ? desfase : null
                const plan = p.fecha_plan_inicial ? aDia(p.fecha_plan_inicial) : null
                const entrega = p.fecha_comprometida ? aDia(p.fecha_comprometida) : null
                const altoBarra = f.anidado ? 14 : 20
                // La barra sube un poco para dejar abajo la línea base.
                const yBarra = top + (f.alto - altoBarra) / 2 - (plan !== null ? 3 : 0)
                const yBase = yBarra + altoBarra + 3
                // Con el mouse, la tarjeta sigue al cursor; con el teclado, se ancla al centro de la barra.
                const abrirTip = (el: HTMLElement) => { const r = el.getBoundingClientRect(); setTip({ p, x: r.left + r.width / 2, y: r.top + r.height / 2 }) }
                const seguirMouse = (e: React.MouseEvent) => setTip({ p, x: e.clientX, y: e.clientY })
                return (
                  <div key={f.clave} className={cn(f.atenuado && 'opacity-50')}>
                    {/* Línea base: del inicio al fin planeado (punteada mientras el plan no se fija); el tramo del fin planeado al
                        fin estimado, en el color del desfase. */}
                    {plan !== null && (
                      <div aria-hidden title={desfase?.detalle}>
                        <span className={cn('absolute z-10', p.plan_fijado ? 'h-[3px] rounded-full bg-border-strong' : 'h-0 border-t-[3px] border-dotted border-border-strong')}
                          style={{ top: yBase, left: x(a), width: Math.max(x(plan + 1) - x(a), 2) }} />
                        {plan < b && (
                          <span className={cn('absolute z-10 h-[3px] rounded-r-full', LINEA_TONO[atraso?.tono ?? 'warn'])}
                            style={{ top: yBase, left: x(plan + 1), width: x(b + 1) - x(plan + 1) }} />
                        )}
                        <span className="absolute z-10 h-[9px] w-0.5 rounded-full bg-fg/60" style={{ top: yBase - 3, left: x(plan + 1) - 1 }} />
                      </div>
                    )}
                    {atraso && (
                      <span title={atraso.detalle}
                        className={cn('absolute z-10 flex items-center text-[11px] font-semibold whitespace-nowrap tabular-nums', TEXTO_TONO[atraso.tono])}
                        style={{ top: yBarra, height: altoBarra, left: Math.max(x(b + 1), plan !== null ? x(plan + 1) : 0) + 6 }}>+{textoDias(atraso.dias)}</span>
                    )}
                    <Link to={`/proyectos/${p.id_proyecto}`} aria-label={`${p.nombre_proyecto}: abrir`}
                      onMouseEnter={seguirMouse} onMouseMove={seguirMouse} onMouseLeave={() => setTip(null)}
                      onFocus={(e) => abrirTip(e.currentTarget)} onBlur={() => setTip(null)}
                      className={cn('absolute z-10 overflow-hidden rounded-md transition-[filter,box-shadow] hover:shadow-md hover:brightness-110',
                        tono.pista, p.estado_proyecto === 'Cancelado' && 'opacity-50')}
                      style={{ top: yBarra, height: altoBarra, left: x(a), width: w }}>
                      <span className={cn('block h-full', tono.relleno)} style={{ width: `${Math.min(num(p.porcentaje_avance), 100)}%` }} />
                    </Link>
                    {/* La entrega comprometida, cuando la barra no termina en ella (el fin estimado la rebasa o queda antes). */}
                    {entrega !== null && entrega !== b && (
                      <span title={`Entrega comprometida: ${formatDate(p.fecha_comprometida)}${entregaEnRiesgo(p) ? ' · el fin estimado la rebasa' : ''}`}
                        className="absolute z-20 size-2.5 -translate-x-1/2 rotate-45 bg-warn ring-1 ring-surface"
                        style={{ top: yBarra + altoBarra / 2 - 5, left: x(entrega + 1) }} />
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      {tip && <TarjetaProyecto p={tip.p} x={tip.x} y={tip.y} lider={lider} />}
    </div>
  )
}

/** Tarjeta flotante al pasar sobre una barra. */
/** Separación entre el cursor y la tarjeta, y margen mínimo contra los bordes de la ventana. */
const SEPARACION = 16
const MARGEN = 8

/** Tarjeta flotante junto al cursor: a su derecha si cabe y, si no, a su izquierda; verticalmente, a la altura del
 * cursor sin salirse de la ventana. Se mide al pintarse, así que se ajusta a su alto real. */
function TarjetaProyecto({ p, x, y, lider }: { p: ProyectoBase; x: number; y: number; lider: (id: number) => string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const derecha = x + SEPARACION + width <= window.innerWidth - MARGEN
    const left = derecha ? x + SEPARACION : Math.max(x - SEPARACION - width, MARGEN)
    const top = Math.min(Math.max(y - height / 2, MARGEN), window.innerHeight - height - MARGEN)
    setPos({ left, top })
  }, [x, y, p])
  const desfase = desfaseProyecto(p)
  return (
    <div ref={ref} role="tooltip" className="pointer-events-none fixed z-50 w-76 rounded-xl border border-border bg-surface p-3 text-sm shadow-xl"
      style={pos ?? { left: 0, top: 0, visibility: 'hidden' }}>
      <div className="flex items-start gap-2">
        <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', tonoProyecto(p).punto)} />
        <p className="leading-snug font-semibold">{p.nombre_proyecto}</p>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-muted">Estatus</dt><dd>{p.estado_proyecto}{p.etapa_actual && ` · ${p.etapa_actual}`}</dd>
        <dt className="text-muted">Avance</dt><dd>{Math.round(num(p.porcentaje_avance))} %</dd>
        <dt className="text-muted">Semáforo</dt><dd>{p.semaforo}{p.semaforo_motivo && <span className="text-muted"> · {p.semaforo_motivo}</span>}</dd>
        <dt className="text-muted">Líder</dt><dd className="truncate">{lider(p.lider_id)}</dd>
        <dt className="text-muted">Inicio</dt>
        <dd>{formatDate(p.fecha_inicio_tareas ?? p.fecha_inicio)}{!p.fecha_inicio_tareas && p.fecha_inicio && <span className="text-muted"> (sin tareas)</span>}</dd>
        <dt className="text-muted">Entrega</dt>
        <dd>{formatDate(fechaFinProyecto(p))}{!p.fecha_comprometida && p.fecha_tentativa && ' (tentativa)'}</dd>
        {p.fecha_plan_inicial && <>
          <dt className="text-muted">Fin planeado</dt>
          <dd>{formatDate(p.fecha_plan_inicial)}{!p.plan_fijado && <span className="text-muted"> (sin fijar)</span>}</dd>
        </>}
        {cerrado(p)
          ? p.fecha_real_cierre && <><dt className="text-muted">Cierre</dt><dd>{formatDate(p.fecha_real_cierre)}</dd></>
          : p.fecha_fin_esperada && <>
            <dt className="text-muted">Fin estimado</dt>
            <dd>{formatDate(p.fecha_fin_esperada)}{entregaEnRiesgo(p) && <span className="text-danger"> · rebasa la entrega</span>}</dd>
          </>}
        {desfase && <>
          <dt className="text-muted">Desfase</dt>
          <dd>
            <span className={cn('font-medium', TEXTO_TONO[desfase.tono])}>{desfase.texto}</span>
            {desfase.aprobados > 0 && <span className="text-muted"> · {textoDias(desfase.aprobados)} aprobados</span>}
          </dd>
        </>}
      </dl>
      <p className="mt-2 text-[11px] text-muted">Clic para abrir el proyecto</p>
    </div>
  )
}
