/** Gráficas de los widgets de reportes (SVG/HTML propio, sin dependencias).
 *
 * Reglas de la casa: color por entidad y no por rango (el orden del catálogo fija el color de cada valor), semáforo
 * con los colores de estado, barras de ≤24px con punta redondeada de 4px y base recta, 2px de separación entre
 * segmentos, líneas de 2px, cuadrícula tenue, leyenda con ≥2 series y tooltip al pasar el cursor. El texto nunca
 * lleva el color de la serie. */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { DimensionReporte, MedidaReporte, ResultadoReporte, UnidadMedida } from '@/types/api'

// ---------- Formato ----------
const compacto = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 })
const entero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 })
const mesFmt = new Intl.DateTimeFormat('es-MX', { month: 'short', year: 'numeric' })
const diaFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })

export function formatValor(v: number | null | undefined, unidad: UnidadMedida, corto = false): string {
  if (v === null || v === undefined) return '—'
  const n = corto && Math.abs(v) >= 10_000 ? compacto.format(v) : entero.format(v)
  return { n, h: `${n} h`, '%': `${n}%`, d: `${n} d`, $: `$${n}` }[unidad]
}

export function etiquetaGrupo(dim: DimensionReporte | undefined, valor: string): string {
  if (dim?.temporal === 'mes' && /^\d{4}-\d{2}$/.test(valor)) {
    const [a, m] = valor.split('-').map(Number)
    return mesFmt.format(new Date(a, m - 1, 1)).replace('.', '')
  }
  if (dim?.temporal === 'semana' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [a, m, d] = valor.split('-').map(Number)
    return diaFmt.format(new Date(a, m - 1, d)).replace('.', '')
  }
  return valor
}

// ---------- Color ----------
const ESTADO: Record<string, string> = { Verde: 'var(--ok)', Amarillo: 'var(--warn)', Rojo: 'var(--danger)' }
const SLOTS = 8

/** Color fijo del valor `valor` de la dimensión: semáforo con colores de estado; los demás, por su lugar en el
 * catálogo (o en `orden` si la dimensión no tiene valores fijos). «Otros», gris. */
export function colorDe(dim: DimensionReporte | undefined, valor: string | null, orden: string[]): string {
  if (valor === null) return 'var(--series-1)'
  if (valor === 'Otros') return 'var(--series-otros)'
  if ((dim?.id === 'semaforo' || dim?.id === 'semaforo_costo') && ESTADO[valor]) return ESTADO[valor]
  const base = dim?.valores ?? orden
  const i = base.indexOf(valor)
  return i >= 0 && i < SLOTS ? `var(--series-${i + 1})` : 'var(--series-otros)'
}

// ---------- Modelo ----------
export interface SerieGrafica { clave: string | null; etiqueta: string; color: string; valores: Array<number | null> }
export interface ModeloGrafica {
  grupos: string[]
  etiquetas: string[]
  series: SerieGrafica[]
  medida: MedidaReporte
  dimGrupo?: DimensionReporte
}

/** Primera medida, alineada a los grupos y partida en series (una sola si no hay serie). */
export function modelo(r: ResultadoReporte, dimGrupo?: DimensionReporte, dimSerie?: DimensionReporte): ModeloGrafica {
  const claves: Array<string | null> = r.series.length ? r.series : [null]
  const celda = new Map(r.filas.map((f) => [`${f.grupo}\u0000${f.serie ?? ''}`, f.valores[0]]))
  return {
    grupos: r.grupos,
    etiquetas: r.grupos.map((g) => etiquetaGrupo(dimGrupo, g)),
    medida: r.medidas[0],
    dimGrupo,
    series: claves.map((s) => ({
      clave: s,
      etiqueta: s ?? r.medidas[0].etiqueta,
      color: colorDe(dimSerie, s, r.series),
      valores: r.grupos.map((g) => celda.get(`${g}\u0000${s ?? ''}`) ?? null),
    })),
  }
}

/** Escala "bonita": 0 hasta un máximo redondo con 4–5 marcas. Un porcentaje llega al menos a 100. */
function escala(max: number, unidad: UnidadMedida): number[] {
  const tope = unidad === '%' ? Math.max(100, max) : max
  if (tope <= 0) return [0, 1]
  const paso0 = tope / 4
  const mag = 10 ** Math.floor(Math.log10(paso0))
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= paso0) ?? 10 * mag
  const marcas = []
  for (let v = 0; v < tope + paso * 0.001; v += paso) marcas.push(Number(v.toFixed(6)))
  if (marcas[marcas.length - 1] < tope) marcas.push(Number((marcas[marcas.length - 1] + paso).toFixed(6)))
  return marcas
}

/** Ancho y alto del contenedor, al píxel. */
function useTamano<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [tamano, setTamano] = useState({ ancho: 0, alto: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const medir = (w: number, h: number) => setTamano({ ancho: Math.floor(w), alto: Math.floor(h) })
    const ro = new ResizeObserver(([e]) => medir(e.contentRect.width, e.contentRect.height))
    ro.observe(el)
    const caja = el.getBoundingClientRect()
    medir(caja.width, caja.height)
    return () => ro.disconnect()
  }, [])
  return [ref, tamano.ancho, tamano.alto] as const
}

// ---------- Tooltip y leyenda ----------
interface Punta { x: number; y: number; titulo: string; filas: Array<{ color: string; etiqueta: string; valor: string }> }

function useTooltip() {
  const contenedor = useRef<HTMLDivElement>(null)
  const [punta, setPunta] = useState<Punta | null>(null)
  const mostrar = (e: React.PointerEvent | React.FocusEvent, datos: Omit<Punta, 'x' | 'y'>) => {
    const caja = contenedor.current?.getBoundingClientRect()
    if (!caja) return
    const [cx, cy] = 'clientX' in e
      ? [e.clientX, e.clientY]
      : (() => { const r = (e.target as Element).getBoundingClientRect(); return [r.left + r.width / 2, r.top] })()
    setPunta({ ...datos, x: cx - caja.left, y: cy - caja.top })
  }
  const nodo = punta && (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 min-w-36 rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg"
      style={{
        left: Math.min(punta.x + 12, (contenedor.current?.clientWidth ?? 0) - 160), top: Math.max(0, punta.y - 12),
        transform: 'translateY(-100%)',
      }}
    >
      <p className="mb-1 font-medium text-fg">{punta.titulo}</p>
      {punta.filas.map((f) => (
        <p key={f.etiqueta} className="flex items-center justify-between gap-3 text-muted">
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: f.color }} />{f.etiqueta}</span>
          <span className="font-medium text-fg tabular-nums">{f.valor}</span>
        </p>
      ))}
    </div>
  )
  return { contenedor, mostrar, ocultar: () => setPunta(null), nodo }
}

export function Leyenda({ series }: { series: Array<Pick<SerieGrafica, 'etiqueta' | 'color'>> }) {
  if (series.length < 2) return null
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Leyenda">
      {series.map((s) => (
        <li key={s.etiqueta} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />{s.etiqueta}
        </li>
      ))}
    </ul>
  )
}

function filasPunta(m: ModeloGrafica, i: number) {
  return m.series.map((s) => ({ color: s.color, etiqueta: s.etiqueta, valor: formatValor(s.valores[i], m.medida.unidad) }))
}

// ---------- KPI ----------
export function Kpi({ r }: { r: ResultadoReporte }) {
  const [principal, ...resto] = r.medidas
  return (
    <div className="flex h-full flex-col justify-center">
      <p className="text-4xl font-semibold tracking-tight text-fg">{formatValor(r.totales[0], principal.unidad, true)}</p>
      {resto.length > 0 && (
        <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {resto.map((m, i) => (
            <div key={m.id} className="flex gap-1.5"><dt className="text-muted">{m.etiqueta}</dt><dd className="font-medium text-fg tabular-nums">{formatValor(r.totales[i + 1], m.unidad)}</dd></div>
          ))}
        </dl>
      )}
    </div>
  )
}

// ---------- Barras horizontales (simples, agrupadas, apiladas o 100%) ----------
export function BarrasH({ m, porcentaje = false }: { m: ModeloGrafica; porcentaje?: boolean }) {
  const t = useTooltip()
  const apilar = porcentaje || (m.series.length > 1 && m.medida.aditiva)
  const totales = m.grupos.map((_, i) => m.series.reduce((a, s) => a + (s.valores[i] ?? 0), 0))
  const max = porcentaje ? 100 : apilar ? Math.max(...totales, 0) : Math.max(...m.series.flatMap((s) => s.valores.map((v) => v ?? 0)), 0)
  const tope = escala(max, porcentaje ? '%' : m.medida.unidad).at(-1)!
  const grosor = m.series.length > 1 && !apilar ? 10 : 18

  return (
    <div ref={t.contenedor} className="relative">
      <Leyenda series={m.series} />
      <ul className="space-y-2.5">
        {m.grupos.map((g, i) => {
          const datos = { titulo: m.etiquetas[i], filas: filasPunta(m, i) }
          const total = totales[i]
          return (
            <li
              key={g} tabIndex={0} aria-label={`${m.etiquetas[i]}: ${datos.filas.map((f) => `${f.etiqueta} ${f.valor}`).join(', ')}`}
              onPointerMove={(e) => t.mostrar(e, datos)} onPointerLeave={t.ocultar} onFocus={(e) => t.mostrar(e, datos)} onBlur={t.ocultar}
              className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 rounded text-sm outline-offset-2 sm:grid-cols-[minmax(0,12rem)_1fr_auto]"
            >
              <span className="truncate text-muted" title={m.etiquetas[i]}>{m.etiquetas[i]}</span>
              {apilar ? (
                <span className="flex gap-[2px]" style={{ height: grosor }}>
                  {m.series.map((s) => {
                    const v = s.valores[i] ?? 0
                    const w = porcentaje ? (total ? (v / total) * 100 : 0) : (v / tope) * 100
                    return v > 0 && <span key={s.etiqueta} className="first:rounded-l-[2px] last:rounded-r-[4px]" style={{ width: `${w}%`, background: s.color }} />
                  })}
                </span>
              ) : (
                <span className="flex flex-col gap-[2px]">
                  {m.series.map((s) => (
                    <span key={s.etiqueta} className="block rounded-r-[4px] transition-[width] duration-500"
                      style={{ height: grosor, width: `${((s.valores[i] ?? 0) / tope) * 100}%`, minWidth: (s.valores[i] ?? 0) > 0 ? 2 : 0, background: s.color }} />
                  ))}
                </span>
              )}
              <span className="min-w-12 text-right font-medium text-fg tabular-nums">
                {porcentaje ? formatValor(total, m.medida.unidad, true) : apilar || m.series.length === 1
                  ? formatValor(apilar ? total : m.series[0].valores[i], m.medida.unidad, true) : ''}
              </span>
            </li>
          )
        })}
      </ul>
      {t.nodo}
    </div>
  )
}

// ---------- Columnas (simples, agrupadas o apiladas) ----------
/** Alto de una gráfica de ejes cuando el widget tiene alto automático. */
const ALTO_BASE = 220
const MARGEN = { arriba: 16, abajo: 28, izq: 44, der: 8 }

function EjeY({ marcas, y, ancho, unidad }: { marcas: number[]; y: (v: number) => number; ancho: number; unidad: UnidadMedida }) {
  return (
    <g>
      {marcas.map((v) => (
        <g key={v}>
          <line x1={MARGEN.izq} x2={ancho - MARGEN.der} y1={y(v)} y2={y(v)} stroke={v === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)'} strokeWidth={1} />
          <text x={MARGEN.izq - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular-nums">{formatValor(v, unidad, true)}</text>
        </g>
      ))}
    </g>
  )
}

/** Etiquetas del eje X que caben: si no caben todas, una de cada N. */
function cadaN(anchoBanda: number) {
  return Math.max(1, Math.ceil(56 / Math.max(anchoBanda, 1)))
}

export function Columnas({ m, llenar = false }: { m: ModeloGrafica; llenar?: boolean }) {
  const [ref, ancho, altoMedido] = useTamano<HTMLDivElement>()
  // Con alto fijo en el widget, la gráfica ocupa el espacio que le queda.
  const ALTO = llenar ? Math.max(120, altoMedido) : ALTO_BASE
  const t = useTooltip()
  const apilar = m.series.length > 1 && m.medida.aditiva
  const totales = m.grupos.map((_, i) => m.series.reduce((a, s) => a + (s.valores[i] ?? 0), 0))
  const max = apilar ? Math.max(...totales, 0) : Math.max(...m.series.flatMap((s) => s.valores.map((v) => v ?? 0)), 0)
  const marcas = escala(max, m.medida.unidad)
  const tope = marcas.at(-1)!
  const y = (v: number) => MARGEN.arriba + (1 - v / tope) * (ALTO - MARGEN.arriba - MARGEN.abajo)
  const banda = (ancho - MARGEN.izq - MARGEN.der) / Math.max(m.grupos.length, 1)
  const porSerie = apilar || m.series.length === 1 ? 1 : m.series.length
  const grosor = Math.min(24, (banda * 0.7) / porSerie)
  const salto = cadaN(banda)
  const rotulos = !apilar && m.series.length === 1 && banda >= 36

  return (
    <div ref={t.contenedor} className="relative flex min-h-0 flex-1 flex-col">
      <Leyenda series={m.series} />
      <div ref={ref} className={cn('relative', llenar ? 'min-h-[120px] flex-1' : 'h-[220px]')}>
        {ancho > 0 && (
          <svg width={ancho} height={ALTO} className="absolute inset-0" role="img" aria-label={`${m.medida.etiqueta} por ${m.dimGrupo?.etiqueta ?? 'grupo'}`}>
            <EjeY marcas={marcas} y={y} ancho={ancho} unidad={m.medida.unidad} />
            {m.grupos.map((g, i) => {
              const x0 = MARGEN.izq + banda * i
              const centro = x0 + banda / 2
              const datos = { titulo: m.etiquetas[i], filas: filasPunta(m, i) }
              let acumulado = 0
              return (
                <g key={g}>
                  {/* Zona de cursor: toda la banda, más grande que la barra. */}
                  <rect x={x0} y={MARGEN.arriba} width={banda} height={ALTO - MARGEN.arriba - MARGEN.abajo} fill="transparent"
                    tabIndex={0} aria-label={`${m.etiquetas[i]}: ${datos.filas.map((f) => `${f.etiqueta} ${f.valor}`).join(', ')}`}
                    onPointerMove={(e) => t.mostrar(e, datos)} onPointerLeave={t.ocultar} onFocus={(e) => t.mostrar(e, datos)} onBlur={t.ocultar} />
                  {m.series.map((s, k) => {
                    const v = s.valores[i] ?? 0
                    if (v <= 0) return null
                    if (apilar) {
                      const base = acumulado
                      acumulado += v
                      const arriba = k === m.series.length - 1 || m.series.slice(k + 1).every((o) => !(o.valores[i] ?? 0))
                      const alto = y(base) - y(acumulado) - (base > 0 ? 2 : 0)
                      return <BarraV key={s.etiqueta} x={centro - grosor / 2} y={y(acumulado)} w={grosor} h={Math.max(alto, 1)} color={s.color} redondear={arriba} />
                    }
                    const x = centro - (grosor * porSerie) / 2 + grosor * k + (porSerie > 1 ? 1 : 0)
                    return <BarraV key={s.etiqueta} x={x} y={y(v)} w={porSerie > 1 ? grosor - 2 : grosor} h={y(0) - y(v)} color={s.color} redondear />
                  })}
                  {rotulos && m.series[0].valores[i] !== null && (
                    <text x={centro} y={y(m.series[0].valores[i] ?? 0) - 5} textAnchor="middle" className="pointer-events-none fill-fg text-[11px] font-medium tabular-nums">
                      {formatValor(m.series[0].valores[i], m.medida.unidad, true)}
                    </text>
                  )}
                  {i % salto === 0 && (
                    <text x={centro} y={ALTO - 8} textAnchor="middle" className="pointer-events-none fill-muted text-[11px]">
                      {recortar(m.etiquetas[i], Math.max(6, Math.floor((banda * salto) / 7)))}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        )}
      </div>
      {t.nodo}
    </div>
  )
}

/** Columna con punta redondeada de 4px y base recta. */
function BarraV({ x, y, w, h, color, redondear }: { x: number; y: number; w: number; h: number; color: string; redondear: boolean }) {
  const r = redondear ? Math.min(4, w / 2, h) : 0
  const d = `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
  return <path d={d} fill={color} className="pointer-events-none" />
}

function recortar(texto: string, max: number) {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto
}

// ---------- Líneas ----------
export function Lineas({ m, llenar = false }: { m: ModeloGrafica; llenar?: boolean }) {
  const [ref, ancho, altoMedido] = useTamano<HTMLDivElement>()
  // Con alto fijo en el widget, la gráfica ocupa el espacio que le queda.
  const ALTO = llenar ? Math.max(120, altoMedido) : ALTO_BASE
  const t = useTooltip()
  const [activo, setActivo] = useState<number | null>(null)
  const max = Math.max(...m.series.flatMap((s) => s.valores.map((v) => v ?? 0)), 0)
  const marcas = escala(max, m.medida.unidad)
  const tope = marcas.at(-1)!
  const y = (v: number) => MARGEN.arriba + (1 - v / tope) * (ALTO - MARGEN.arriba - MARGEN.abajo)
  const n = m.grupos.length
  const util = ancho - MARGEN.izq - MARGEN.der - 16
  const x = (i: number) => MARGEN.izq + 8 + (n <= 1 ? util / 2 : (util * i) / (n - 1))
  const salto = cadaN(util / Math.max(n - 1, 1))

  // Una línea por tramo continuo: un valor nulo corta la línea en vez de inventar un cero.
  const tramos = (s: SerieGrafica) => {
    const res: string[] = []
    let actual = ''
    s.valores.forEach((v, i) => {
      if (v === null) { if (actual) res.push(actual); actual = ''; return }
      actual += `${actual ? 'L' : 'M'}${x(i)},${y(v)} `
    })
    if (actual) res.push(actual)
    return res
  }

  const mover = (e: React.PointerEvent<SVGRectElement>) => {
    const caja = e.currentTarget.getBoundingClientRect()
    const rel = e.clientX - caja.left + MARGEN.izq
    const i = Math.max(0, Math.min(n - 1, Math.round(((rel - MARGEN.izq - 8) / Math.max(util, 1)) * (n - 1))))
    setActivo(i)
    t.mostrar(e, { titulo: m.etiquetas[i], filas: filasPunta(m, i) })
  }

  return (
    <div ref={t.contenedor} className="relative flex min-h-0 flex-1 flex-col">
      <Leyenda series={m.series} />
      <div ref={ref} className={cn('relative', llenar ? 'min-h-[120px] flex-1' : 'h-[220px]')}>
        {ancho > 0 && (
          <svg width={ancho} height={ALTO} className="absolute inset-0" role="img" aria-label={`${m.medida.etiqueta} por ${m.dimGrupo?.etiqueta ?? 'grupo'}`}>
            <EjeY marcas={marcas} y={y} ancho={ancho} unidad={m.medida.unidad} />
            {activo !== null && <line x1={x(activo)} x2={x(activo)} y1={MARGEN.arriba} y2={y(0)} stroke="var(--chart-axis)" strokeWidth={1} />}
            {m.series.map((s) => (
              <g key={s.etiqueta}>
                {tramos(s).map((d) => <path key={d} d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
                {s.valores.map((v, i) => v !== null && (n <= 1 || i === activo || i === n - 1) && (
                  <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
                ))}
              </g>
            ))}
            {m.grupos.map((g, i) => i % salto === 0 && (
              <text key={g} x={x(i)} y={ALTO - 8} textAnchor="middle" className="fill-muted text-[11px]">{m.etiquetas[i]}</text>
            ))}
            <rect x={MARGEN.izq} y={MARGEN.arriba} width={Math.max(0, ancho - MARGEN.izq - MARGEN.der)} height={ALTO - MARGEN.arriba - MARGEN.abajo}
              fill="transparent" onPointerMove={mover} onPointerLeave={() => { setActivo(null); t.ocultar() }} />
          </svg>
        )}
      </div>
      {t.nodo}
    </div>
  )
}

// ---------- Dona ----------
export function Dona({ m }: { m: ModeloGrafica }) {
  const t = useTooltip()
  const s = m.series[0]
  // Una dona con más de 6 partes no se lee: el resto va a «Otros».
  const partes = m.grupos.map((g, i) => ({ g, etiqueta: m.etiquetas[i], v: s.valores[i] ?? 0 })).filter((p) => p.v > 0)
  const ordenadas = [...partes].sort((a, b) => b.v - a.v)
  const visibles = ordenadas.length > 6 ? ordenadas.slice(0, 5) : ordenadas
  const resto = ordenadas.length > 6 ? ordenadas.slice(5).reduce((a, p) => a + p.v, 0) : 0
  const lista = [...visibles, ...(resto ? [{ g: 'Otros', etiqueta: 'Otros', v: resto }] : [])]
  const total = lista.reduce((a, p) => a + p.v, 0)
  const color = (g: string) => colorDe(m.dimGrupo, g, m.grupos)
  const R = 70
  const r = 46
  let angulo = -Math.PI / 2

  const arco = (desde: number, hasta: number) => {
    const largo = hasta - desde > Math.PI ? 1 : 0
    const p = (a: number, radio: number) => `${100 + radio * Math.cos(a)},${100 + radio * Math.sin(a)}`
    return `M${p(desde, R)} A${R},${R} 0 ${largo} 1 ${p(hasta, R)} L${p(hasta, r)} A${r},${r} 0 ${largo} 0 ${p(desde, r)} Z`
  }

  return (
    <div ref={t.contenedor} className="relative flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 200 200" className="size-44 shrink-0" role="img" aria-label={`${m.medida.etiqueta} por ${m.dimGrupo?.etiqueta ?? 'grupo'}`}>
        {total > 0 && lista.length === 1 ? (
          <circle cx={100} cy={100} r={(R + r) / 2} fill="none" stroke={color(lista[0].g)} strokeWidth={R - r} />
        ) : lista.map((p) => {
          const desde = angulo
          angulo += (p.v / total) * Math.PI * 2
          // 2px de separación entre partes (≈ 0.025 rad en este radio).
          const datos = { titulo: p.etiqueta, filas: [{ color: color(p.g), etiqueta: m.medida.etiqueta, valor: `${formatValor(p.v, m.medida.unidad)} · ${Math.round((p.v / total) * 100)}%` }] }
          return (
            <path key={p.g} d={arco(desde + 0.0125, Math.max(desde + 0.0125, angulo - 0.0125))} fill={color(p.g)}
              tabIndex={0} aria-label={`${p.etiqueta}: ${datos.filas[0].valor}`}
              onPointerMove={(e) => t.mostrar(e, datos)} onPointerLeave={t.ocultar} onFocus={(e) => t.mostrar(e, datos)} onBlur={t.ocultar} />
          )
        })}
        <text x={100} y={96} textAnchor="middle" className="fill-fg text-[22px] font-semibold">{formatValor(total, m.medida.unidad, true)}</text>
        <text x={100} y={116} textAnchor="middle" className="fill-muted text-[11px]">total</text>
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {lista.map((p) => (
          <li key={p.g} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-muted"><span className="size-2.5 shrink-0 rounded-sm" style={{ background: color(p.g) }} /><span className="truncate">{p.etiqueta}</span></span>
            <span className="font-medium text-fg tabular-nums">{Math.round((p.v / total) * 100)}%</span>
          </li>
        ))}
      </ul>
      {t.nodo}
    </div>
  )
}

// ---------- Tabla ----------
export function TablaResultado({ r, dimGrupo, dimSerie }: { r: ResultadoReporte; dimGrupo?: DimensionReporte; dimSerie?: DimensionReporte }) {
  // Con serie: una columna por valor de la serie (primera medida). Sin serie: una columna por medida.
  const columnas: Array<{ clave: string; etiqueta: ReactNode; valor: (g: string) => string }> = r.series.length
    ? r.series.map((s) => ({
      clave: s,
      etiqueta: <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: colorDe(dimSerie, s, r.series) }} />{s}</span>,
      valor: (g) => formatValor(r.filas.find((f) => f.grupo === g && f.serie === s)?.valores[0], r.medidas[0].unidad),
    }))
    : r.medidas.map((m, k) => ({
      clave: m.id, etiqueta: m.etiqueta,
      valor: (g) => formatValor(r.filas.find((f) => f.grupo === g)?.valores[k], m.unidad),
    }))
  return (
    <div className="relative -mx-5 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th scope="col" className="border-b border-border px-5 py-2 text-xs font-medium text-muted">{dimGrupo?.etiqueta ?? ''}</th>
            {columnas.map((c) => <th key={c.clave} scope="col" className="border-b border-border px-3 py-2 text-right text-xs font-medium whitespace-nowrap text-muted last:pr-5">{c.etiqueta}</th>)}
          </tr>
        </thead>
        <tbody>
          {r.grupos.map((g) => (
            <tr key={g} className="hover:bg-surface-2/60">
              <td className="max-w-64 truncate border-b border-border px-5 py-2 text-fg" title={g}>{etiquetaGrupo(dimGrupo, g)}</td>
              {columnas.map((c) => <td key={c.clave} className="border-b border-border px-3 py-2 text-right whitespace-nowrap text-fg tabular-nums last:pr-5">{c.valor(g)}</td>)}
            </tr>
          ))}
        </tbody>
        {!r.series.length && r.grupos.length > 1 && (
          <tfoot>
            <tr>
              <td className="px-5 py-2 text-xs font-medium text-muted">Total</td>
              {r.medidas.map((m, k) => <td key={m.id} className={cn('px-3 py-2 text-right font-medium whitespace-nowrap text-fg tabular-nums last:pr-5')}>{formatValor(r.totales[k], m.unidad)}</td>)}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
