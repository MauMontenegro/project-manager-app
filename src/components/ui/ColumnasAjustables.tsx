import { useState, type ReactNode } from 'react'
import { GripVertical } from 'lucide-react'
import { cn } from '@/lib/cn'

/** Columna de una tabla ajustable. `fija`: no se mueve (siempre al inicio, en el orden de la definición) pero sí cambia
 * de ancho. `oculta`: no se muestra ahora (p. ej. depende de un filtro) pero conserva su lugar en el orden guardado. */
export type DefColumna = { id: string; etiqueta: string; ancho: number; min?: number; fija?: boolean; oculta?: boolean }

type Guardado = { orden?: string[]; anchos?: Record<string, number> }
const MIN = 72
const PASO = 16
const MIME = 'application/x-columna'

const leer = (clave: string): Guardado => {
  try { return JSON.parse(localStorage.getItem(clave) ?? '{}') ?? {} } catch { return {} }
}
const guardar = (clave: string, g: Guardado) => {
  try { localStorage.setItem(clave, JSON.stringify(g)) } catch { /* solo preferencia */ }
}

/** Orden y ancho de las columnas de una tabla, guardados en este navegador bajo `clave` (es una preferencia: si el
 * almacenamiento no está disponible, la tabla funciona igual con sus valores por defecto). */
export function useColumnas(clave: string, defs: DefColumna[]) {
  const [g, setG] = useState<Guardado>(() => leer(clave))
  const actualizar = (f: (g: Guardado) => Guardado) => setG((prev) => {
    const n = f(prev)
    guardar(clave, n)
    return n
  })

  const movibles = defs.filter((d) => !d.fija).map((d) => d.id)
  const guardadas = (g.orden ?? []).filter((id) => movibles.includes(id))
  // Las columnas nuevas (que no estaban en el orden guardado) van al final.
  const orden = [...defs.filter((d) => d.fija).map((d) => d.id), ...guardadas, ...movibles.filter((id) => !guardadas.includes(id))]
  const porId = new Map(defs.map((d) => [d.id, d]))
  const visibles = orden.map((id) => porId.get(id)!).filter((d) => !d.oculta)

  const ancho = (id: string) => g.anchos?.[id] ?? porId.get(id)!.ancho
  const minimo = (id: string) => porId.get(id)!.min ?? MIN

  /** Mueve `id` antes o después de `destino` (ambas movibles). */
  const mover = (id: string, destino: string, lado: 'antes' | 'despues') => {
    if (id === destino || porId.get(destino)?.fija) return
    actualizar((prev) => {
      const sin = orden.filter((c) => !porId.get(c)!.fija && c !== id)
      const i = sin.indexOf(destino) + (lado === 'despues' ? 1 : 0)
      return { ...prev, orden: [...sin.slice(0, i), id, ...sin.slice(i)] }
    })
  }
  /** Mueve `id` un lugar a la izquierda (−1) o a la derecha (+1) entre las columnas visibles movibles. */
  const moverPaso = (id: string, delta: -1 | 1) => {
    const vecinas = visibles.filter((d) => !d.fija).map((d) => d.id)
    const vecina = vecinas[vecinas.indexOf(id) + delta]
    if (vecina) mover(id, vecina, delta < 0 ? 'antes' : 'despues')
  }
  const redimensionar = (id: string, w: number) =>
    actualizar((prev) => ({ ...prev, anchos: { ...prev.anchos, [id]: Math.max(Math.round(w), minimo(id)) } }))
  const anchoPorDefecto = (id: string) => actualizar((prev) => {
    const anchos = { ...prev.anchos }
    delete anchos[id]
    return { ...prev, anchos }
  })

  return {
    visibles,
    ancho,
    total: visibles.reduce((s, d) => s + ancho(d.id), 0),
    mover,
    moverPaso,
    redimensionar,
    anchoPorDefecto,
    restablecer: () => actualizar(() => ({})),
    personalizado: !!g.orden?.length || Object.keys(g.anchos ?? {}).length > 0,
  }
}

type Columnas = ReturnType<typeof useColumnas>

/** Encabezado de una columna ajustable: se arrastra (desde su título) para cambiarla de lugar y se redimensiona desde su
 * borde derecho (doble clic: ancho por defecto). Con teclado: el asa ⋮⋮ la mueve con ← →; el borde, el ancho. */
export function ThAjustable({ col, columnas, children, className }: {
  col: DefColumna
  columnas: Columnas
  children: ReactNode
  className?: string
}) {
  const [lado, setLado] = useState<'antes' | 'despues' | null>(null)
  const ancho = columnas.ancho(col.id)

  const ladoDe = (e: React.DragEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return e.clientX < r.left + r.width / 2 ? 'antes' : 'despues'
  }
  const aceptaSoltar = !col.fija

  const iniciarAncho = (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const x0 = e.clientX
    const mover = (ev: PointerEvent) => columnas.redimensionar(col.id, ancho + ev.clientX - x0)
    const fin = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', fin)
      document.body.style.removeProperty('cursor')
      document.body.style.removeProperty('user-select')
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', fin)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

  return (
    <th scope="col"
      className={cn('group/col relative border-b border-border bg-surface-2/60 px-4 py-2.5 text-xs font-medium tracking-wide whitespace-nowrap text-muted uppercase',
        lado === 'antes' && 'shadow-[inset_2px_0_0_var(--brand)]', lado === 'despues' && 'shadow-[inset_-2px_0_0_var(--brand)]', className)}
      onDragOver={aceptaSoltar ? (e) => {
        if (!e.dataTransfer.types.includes(MIME)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        setLado(ladoDe(e))
      } : undefined}
      onDragLeave={() => setLado(null)}
      onDrop={aceptaSoltar ? (e) => {
        const id = e.dataTransfer.getData(MIME)
        setLado(null)
        if (id) { e.preventDefault(); columnas.mover(id, col.id, ladoDe(e)) }
      } : undefined}>
      <div className={cn('flex min-w-0 items-center gap-1', !col.fija && 'cursor-grab active:cursor-grabbing')}
        draggable={!col.fija}
        onDragStart={(e) => { e.dataTransfer.setData(MIME, col.id); e.dataTransfer.effectAllowed = 'move' }}>
        {!col.fija && (
          <button type="button" aria-label={`Mover la columna ${col.etiqueta} (flechas izquierda y derecha)`}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); columnas.moverPaso(col.id, e.key === 'ArrowLeft' ? -1 : 1) }
            }}
            className="-ml-2.5 shrink-0 rounded text-muted/50 opacity-0 group-hover/col:opacity-100 hover:text-fg focus-visible:opacity-100">
            <GripVertical className="size-3.5" aria-hidden />
          </button>
        )}
        <span className="min-w-0 truncate">{children}</span>
      </div>
      <span role="separator" aria-orientation="vertical" tabIndex={0}
        aria-label={`Ancho de la columna ${col.etiqueta}`} aria-valuenow={ancho} aria-valuemin={col.min ?? MIN}
        title="Arrastra para cambiar el ancho · doble clic: ancho por defecto"
        onPointerDown={iniciarAncho} onDoubleClick={() => columnas.anchoPorDefecto(col.id)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); columnas.redimensionar(col.id, ancho + (e.key === 'ArrowLeft' ? -PASO : PASO)) }
        }}
        className="absolute inset-y-0 -right-1 z-10 flex w-2 cursor-col-resize justify-center outline-none
          after:h-full after:w-px after:bg-transparent hover:after:bg-brand focus-visible:after:bg-brand group-hover/col:after:bg-border-strong" />
    </th>
  )
}
