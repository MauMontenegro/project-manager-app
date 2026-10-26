import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Copy, GripVertical, Pencil, Table2, Trash2 } from 'lucide-react'
import { useConsultaReporte } from '@/api/hooks'
import { IconButton } from '@/components/ui/Button'
import { ErrorState, Skeleton } from '@/components/ui/Feedback'
import { cn } from '@/lib/cn'
import type { AnchoWidget, ConsultaReporte, FuenteReporte, ResultadoReporte, WidgetReporte } from '@/types/api'
import { BarrasH, Columnas, Dona, Kpi, Lineas, modelo, TablaResultado } from './graficas'

/** Anchos sugeridos en el editor; con el mouse se puede elegir cualquiera de 2 a 12 columnas. */
export const ANCHOS: Array<{ valor: AnchoWidget; label: string }> = [
  { valor: 3, label: '1/4' }, { valor: 4, label: '1/3' }, { valor: 6, label: '1/2' }, { valor: 8, label: '2/3' }, { valor: 12, label: 'Completo' },
]
export const etiquetaAncho = (a: AnchoWidget) => ANCHOS.find((x) => x.valor === a)?.label ?? `${a}/12`

const MIN_COLUMNAS = 2
const MIN_ALTO = 160
const MAX_ALTO = 1200
const PASO_ALTO = 20

// Clases completas (Tailwind no detecta clases armadas por partes). En pantallas medianas, mitad o completo;
// desde `lg`, las columnas exactas.
const SPAN_LG: Record<number, string> = {
  2: 'lg:col-span-2', 3: 'lg:col-span-3', 4: 'lg:col-span-4', 5: 'lg:col-span-5', 6: 'lg:col-span-6', 7: 'lg:col-span-7',
  8: 'lg:col-span-8', 9: 'lg:col-span-9', 10: 'lg:col-span-10', 11: 'lg:col-span-11', 12: 'lg:col-span-12',
}
export const spanWidget = (ancho: number) => cn('col-span-12', ancho <= 6 && 'md:col-span-6', SPAN_LG[ancho] ?? SPAN_LG[6])

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Filtros del dashboard que se suman a la consulta de cada widget. */
export type FiltrosConsulta = Pick<ConsultaReporte, 'departamento' | 'id_equipo_trabajo' | 'desde' | 'hasta'>

export function CuerpoWidget({ widget, fuente, filtros, verTabla = false }: {
  widget: WidgetReporte; fuente?: FuenteReporte; filtros: FiltrosConsulta; verTabla?: boolean
}) {
  const q = useConsultaReporte({ ...widget.consulta, ...filtros }, !!fuente)
  if (!fuente) return <p className="text-sm text-muted">La fuente «{widget.consulta.fuente}» ya no existe.</p>
  if (q.isPending) return <Skeleton className={widget.tipo === 'kpi' ? 'h-10 w-24' : 'h-40'} />
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  return <Visualizacion widget={widget} fuente={fuente} r={q.data} verTabla={verTabla} />
}

function Visualizacion({ widget, fuente, r, verTabla }: { widget: WidgetReporte; fuente: FuenteReporte; r: ResultadoReporte; verTabla: boolean }) {
  const dimGrupo = fuente.dimensiones.find((d) => d.id === widget.consulta.agrupar_por)
  const dimSerie = fuente.dimensiones.find((d) => d.id === widget.consulta.serie)
  // Con alto fijo, las gráficas de ejes crecen o se encogen para ocupar el widget.
  const llenar = !!widget.alto
  if (widget.tipo === 'kpi') return <Kpi r={r} />
  if (!dimGrupo || r.grupos.length === 0) {
    return dimGrupo
      ? <p className="py-8 text-center text-sm text-muted">Sin datos con estos filtros.</p>
      : <Kpi r={r} />
  }
  if (verTabla || widget.tipo === 'tabla') return <TablaResultado r={r} dimGrupo={dimGrupo} dimSerie={dimSerie} />
  const m = modelo(r, dimGrupo, dimSerie)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {widget.tipo === 'barras' && <BarrasH m={m} />}
      {widget.tipo === 'apiladas' && <BarrasH m={m} porcentaje />}
      {widget.tipo === 'columnas' && <Columnas m={m} llenar={llenar} />}
      {widget.tipo === 'linea' && <Lineas m={m} llenar={llenar} />}
      {widget.tipo === 'dona' && <Dona m={m} />}
      {r.recortado && <p className="mt-3 text-xs text-muted">Se muestran los {r.grupos.length - 1} de mayor valor; el resto está en «Otros».</p>}
    </div>
  )
}

type Modo = 'x' | 'y' | 'xy'
const CURSOR: Record<Modo, string> = { x: 'ew-resize', y: 'ns-resize', xy: 'nwse-resize' }

export function TarjetaWidget({
  widget, fuente, filtros, editando, onEditar, onDuplicar, onEliminar, onMover, onTamano, arrastre,
}: {
  widget: WidgetReporte
  fuente?: FuenteReporte
  filtros: FiltrosConsulta
  editando: boolean
  onEditar: () => void
  onDuplicar: () => void
  onEliminar: () => void
  onMover: (delta: -1 | 1) => void
  onTamano: (t: { ancho: AnchoWidget; alto: number | null }) => void
  arrastre: { onDragStart: () => void; onDragOver: (e: React.DragEvent) => void; onDrop: () => void; onDragEnd: () => void; sobre: boolean }
}) {
  const [verTabla, setVerTabla] = useState(false)
  const tarjeta = useRef<HTMLElement>(null)
  // Tamaño mientras se arrastra una agarradera; al soltar se entrega a `onTamano`.
  const [vivo, setVivo] = useState<{ ancho: AnchoWidget; alto: number | null } | null>(null)
  // Reordenar solo se arrastra desde el encabezado, para no chocar con las agarraderas de tamaño.
  const [agarrado, setAgarrado] = useState(false)
  const ancho = vivo?.ancho ?? widget.ancho
  const alto = vivo ? vivo.alto : widget.alto ?? null
  const graficable = widget.tipo !== 'kpi' && widget.tipo !== 'tabla'

  const iniciar = (modo: Modo) => (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const card = tarjeta.current
    const grid = card?.parentElement
    if (!card || !grid) return
    e.preventDefault()
    e.stopPropagation()
    const hueco = parseFloat(getComputedStyle(grid).columnGap) || 0
    const columna = (grid.clientWidth + hueco) / 12
    const [x0, y0, a0, h0] = [e.clientX, e.clientY, widget.ancho, card.getBoundingClientRect().height]
    let actual = { ancho: widget.ancho, alto: widget.alto ?? null }
    const mover = (ev: PointerEvent) => {
      actual = {
        ancho: modo === 'y' ? a0 : limitar(Math.round(a0 + (ev.clientX - x0) / columna), MIN_COLUMNAS, 12),
        alto: modo === 'x' ? widget.alto ?? null : limitar(Math.round((h0 + ev.clientY - y0) / PASO_ALTO) * PASO_ALTO, MIN_ALTO, MAX_ALTO),
      }
      setVivo(actual)
    }
    const soltar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      setVivo(null)
      if (actual.ancho !== widget.ancho || actual.alto !== (widget.alto ?? null)) onTamano(actual)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    document.body.style.cursor = CURSOR[modo]
    document.body.style.userSelect = 'none'
  }

  // Teclado: ← → cambian columnas; ↑ ↓, el alto. Supr vuelve al alto automático.
  const teclas = (e: React.KeyboardEvent) => {
    const h = widget.alto ?? Math.round((tarjeta.current?.getBoundingClientRect().height ?? 300) / PASO_ALTO) * PASO_ALTO
    const cambios: Record<string, () => { ancho: AnchoWidget; alto: number | null }> = {
      ArrowRight: () => ({ ancho: limitar(widget.ancho + 1, MIN_COLUMNAS, 12), alto: widget.alto ?? null }),
      ArrowLeft: () => ({ ancho: limitar(widget.ancho - 1, MIN_COLUMNAS, 12), alto: widget.alto ?? null }),
      ArrowDown: () => ({ ancho: widget.ancho, alto: limitar(h + PASO_ALTO, MIN_ALTO, MAX_ALTO) }),
      ArrowUp: () => ({ ancho: widget.ancho, alto: limitar(h - PASO_ALTO, MIN_ALTO, MAX_ALTO) }),
      Delete: () => ({ ancho: widget.ancho, alto: null }),
      Backspace: () => ({ ancho: widget.ancho, alto: null }),
    }
    if (!cambios[e.key]) return
    e.preventDefault()
    onTamano(cambios[e.key]())
  }
  const altoAutomatico = () => { if (widget.alto) onTamano({ ancho: widget.ancho, alto: null }) }

  return (
    <section
      ref={tarjeta}
      aria-label={widget.titulo}
      draggable={editando && agarrado && !vivo}
      onDragStart={editando ? arrastre.onDragStart : undefined}
      onDragOver={editando ? arrastre.onDragOver : undefined}
      onDrop={editando ? arrastre.onDrop : undefined}
      onDragEnd={editando ? () => { setAgarrado(false); arrastre.onDragEnd() } : undefined}
      style={alto ? { height: alto } : undefined}
      className={cn(
        'relative flex min-w-0 flex-col rounded-xl border bg-surface shadow-sm', spanWidget(ancho),
        !vivo && 'transition-colors',
        editando ? 'border-dashed border-border-strong' : 'border-border',
        (arrastre.sobre || vivo) && 'border-brand ring-4 ring-[var(--ring)]',
      )}
    >
      <header
        onPointerDown={(e) => { if (editando && !(e.target as Element).closest('button,select')) setAgarrado(true) }}
        onPointerUp={() => setAgarrado(false)}
        className={cn('flex items-start justify-between gap-2 px-5 pt-4 pb-2', editando && 'cursor-grab active:cursor-grabbing')}
      >
        <div className="flex min-w-0 items-start gap-1.5">
          {editando && <GripVertical className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-fg">{widget.titulo}</h2>
            {widget.descripcion && <p className="mt-0.5 text-xs text-muted">{widget.descripcion}</p>}
          </div>
        </div>
        <div className="-mt-1 -mr-2 flex shrink-0 items-center">
          {graficable && !editando && (
            <IconButton label={verTabla ? 'Ver gráfica' : 'Ver como tabla'} onClick={() => setVerTabla((v) => !v)}
              className={cn('size-8', verTabla && 'bg-brand-soft text-brand')}>
              <Table2 className="size-4" />
            </IconButton>
          )}
          {editando && (
            <>
              <IconButton label="Mover antes" className="size-8" onClick={() => onMover(-1)}><ArrowLeft className="size-4" /></IconButton>
              <IconButton label="Mover después" className="size-8" onClick={() => onMover(1)}><ArrowRight className="size-4" /></IconButton>
              <IconButton label="Editar widget" className="size-8" onClick={onEditar}><Pencil className="size-4" /></IconButton>
              <IconButton label="Duplicar widget" className="size-8" onClick={onDuplicar}><Copy className="size-4" /></IconButton>
              <IconButton label="Quitar widget" className="size-8 hover:text-danger" onClick={onEliminar}><Trash2 className="size-4" /></IconButton>
            </>
          )}
        </div>
      </header>
      <div className={cn('flex min-h-0 flex-1 flex-col px-5 pb-5', !!alto && 'overflow-auto')}>
        <CuerpoWidget widget={{ ...widget, alto }} fuente={fuente} filtros={filtros} verTabla={verTabla} />
      </div>

      {editando && (
        <>
          {/* Agarraderas: borde derecho (ancho), borde inferior (alto) y esquina (ambos). Solo desde `lg`, donde
              la cuadrícula tiene sus 12 columnas. */}
          <div aria-hidden onPointerDown={iniciar('x')}
            className="group absolute top-3 -right-2 bottom-5 hidden w-4 cursor-ew-resize lg:block">
            <span className="absolute top-1/2 left-1/2 h-10 w-1 -translate-1/2 rounded-full bg-border-strong transition-colors group-hover:bg-brand" />
          </div>
          <div aria-hidden onPointerDown={iniciar('y')} onDoubleClick={altoAutomatico}
            className="group absolute right-5 -bottom-2 left-3 hidden h-4 cursor-ns-resize lg:block">
            <span className="absolute top-1/2 left-1/2 h-1 w-10 -translate-1/2 rounded-full bg-border-strong transition-colors group-hover:bg-brand" />
          </div>
          <button
            type="button" onPointerDown={iniciar('xy')} onDoubleClick={altoAutomatico} onKeyDown={teclas}
            aria-label={`Tamaño: ${etiquetaAncho(ancho)}, alto ${alto ? `${alto} píxeles` : 'automático'}. Flechas para cambiarlo, Suprimir para alto automático.`}
            title="Arrastra para cambiar el tamaño · doble clic: alto automático"
            className="absolute -right-1.5 -bottom-1.5 hidden size-5 cursor-nwse-resize items-center justify-center rounded-md border border-border-strong bg-surface text-muted shadow-sm hover:border-brand hover:text-brand lg:flex"
          >
            <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden><path d="M9 3 3 9M9 6 6 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          </button>
          {vivo && (
            <span className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-1/2 rounded-md bg-fg px-2 py-1 text-xs font-medium text-bg tabular-nums shadow">
              {etiquetaAncho(ancho)} · {alto ? `${alto}px` : 'alto auto'}
            </span>
          )}
        </>
      )}
    </section>
  )
}
