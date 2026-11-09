import { useState } from 'react'
import {
  Briefcase, Download, FileText, Flag, History, ListTodo, NotebookPen, Pencil, Pin, PinOff, StickyNote, Trash2, UserPlus, X,
} from 'lucide-react'
import { exportarBitacora, useBitacoraProyecto, useEliminarNota, useGuardarNota, useNotas } from '@/api/historial'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { FilterSelect, TextArea } from '@/components/ui/Field'
import { Card, CardHeader } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDate, formatDateTime } from '@/lib/format'
import { useDebounce } from '@/lib/useDebounce'
import type { BitacoraFiltro, BitacoraProyecto, EntidadBitacora, NotaProyecto, ProyectoDetalle } from '@/types/api'

// ---------- Notas ----------

/** Notas libres de la PMO. Cualquiera que vea el proyecto agrega; el autor edita; el autor o quien gestiona fija y
 * elimina. Todo queda en la bitácora con el texto anterior. */
export function NotasTab({ p }: { p: ProyectoDetalle }) {
  const q = useNotas(p.id_proyecto)
  const { gestionaProyecto } = usePermisos()
  const gestiona = gestionaProyecto(p)
  const guardar = useGuardarNota(p.id_proyecto)
  const toast = useToast()
  const [texto, setTexto] = useState('')
  const [fijar, setFijar] = useState(false)

  const agregar = () => guardar.mutate({ texto: texto.trim(), fijada: fijar }, {
    onSuccess: () => { setTexto(''); setFijar(false); toast.success('Nota agregada') },
  })

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader title="Nueva nota" subtitle="Acuerdos, contexto o pendientes que no son tareas. Queda a tu nombre en la bitácora." />
        <div className="space-y-3 p-5">
          <TextArea label="Nota" rows={3} value={texto} maxLength={10000} placeholder="p. ej. El PO confirmó que el cierre contable queda fuera de alcance."
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && texto.trim()) agregar() }} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            {gestiona ? (
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={fijar} onChange={(e) => setFijar(e.target.checked)} />
                Fijar arriba
              </label>
            ) : <span />}
            <Button variant="primary" size="sm" icon={<NotebookPen className="size-4" />} disabled={!texto.trim()} loading={guardar.isPending} onClick={agregar}>
              Agregar nota
            </Button>
          </div>
          <FormError error={guardar.error} />
        </div>
      </Card>

      {q.isPending ? <Card className="p-5"><Skeleton className="h-32" /></Card>
        : q.isError ? <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
          : q.data.length === 0 ? (
            <Card><EmptyState icon={<StickyNote className="size-6" />} title="Sin notas" description="Las notas de la PMO sobre este proyecto aparecerán aquí." /></Card>
          ) : (
            <ul className="space-y-3">
              {q.data.map((n) => <Nota key={n.id_nota} n={n} gestiona={gestiona} />)}
            </ul>
          )}
    </div>
  )
}

function Nota({ n, gestiona }: { n: NotaProyecto; gestiona: boolean }) {
  const { sesion } = useAuth()
  const toast = useToast()
  const guardar = useGuardarNota(n.id_proyecto)
  const eliminar = useEliminarNota(n.id_proyecto)
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(n.texto)
  const [borrando, setBorrando] = useState(false)
  const esAutor = sesion?.id_usuario != null && sesion.id_usuario === n.id_autor
  const modera = esAutor || gestiona

  return (
    <li className={cn('rounded-xl border bg-surface p-4 shadow-xs', n.fijada ? 'border-brand/40 bg-brand-soft/20' : 'border-border')}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs text-muted">
          {n.fijada && <Pin className="mr-1 inline size-3.5 -translate-y-px text-brand" aria-label="Fijada" />}
          <span className="font-medium text-fg">{n.autor_nombre}</span> · {formatDateTime(n.fecha_creacion)}
          {n.fecha_edicion && <span title={`Editada el ${formatDateTime(n.fecha_edicion)}`}> · editada</span>}
        </p>
        {!editando && (
          <div className="-mt-1.5 -mr-1.5 flex items-center">
            {modera && (
              <IconButton label={n.fijada ? 'Desfijar' : 'Fijar arriba'} className="size-8" disabled={guardar.isPending}
                onClick={() => guardar.mutate({ id_nota: n.id_nota, fijada: !n.fijada })}>
                {n.fijada ? <PinOff className="size-4" /> : <Pin className="size-4" />}
              </IconButton>
            )}
            {esAutor && <IconButton label="Editar nota" className="size-8" onClick={() => { setTexto(n.texto); setEditando(true) }}><Pencil className="size-4" /></IconButton>}
            {modera && <IconButton label="Eliminar nota" className="size-8" onClick={() => setBorrando(true)}><Trash2 className="size-4" /></IconButton>}
          </div>
        )}
      </div>
      {editando ? (
        <div className="mt-2 space-y-2">
          <TextArea label="Editar nota" rows={4} value={texto} maxLength={10000} data-autofocus onChange={(e) => setTexto(e.target.value)} />
          <FormError error={guardar.error} />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setEditando(false)} disabled={guardar.isPending}>Cancelar</Button>
            <Button size="sm" variant="primary" disabled={!texto.trim()} loading={guardar.isPending}
              onClick={() => guardar.mutate({ id_nota: n.id_nota, texto: texto.trim() }, { onSuccess: () => { setEditando(false); toast.success('Nota actualizada') } })}>
              Guardar
            </Button>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm whitespace-pre-line">{n.texto}</p>
      )}
      <ConfirmDialog open={borrando} title="Eliminar nota" danger confirmLabel="Eliminar" loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrando(false)}
        onConfirm={() => eliminar.mutate(n.id_nota, { onSuccess: () => { setBorrando(false); toast.success('Nota eliminada') } })}>
        <p>La nota dejará de mostrarse, pero su texto queda registrado en la bitácora del proyecto.</p>
      </ConfirmDialog>
    </li>
  )
}

// ---------- Bitácora ----------

const TIPOS: Array<{ id: EntidadBitacora; label: string; icon: typeof History }> = [
  { id: 'proyecto', label: 'Proyecto', icon: Briefcase },
  { id: 'tarea', label: 'Tareas', icon: ListTodo },
  { id: 'hito', label: 'Entregables', icon: Flag },
  { id: 'asignacion', label: 'Asignaciones', icon: UserPlus },
  { id: 'nota', label: 'Notas', icon: StickyNote },
  { id: 'documento', label: 'Documentos', icon: FileText },
]
const ICONO = Object.fromEntries(TIPOS.map((t) => [t.id, t.icon])) as Record<EntidadBitacora, typeof History>
const POR_PAGINA = 50

/** Historial auditable del proyecto: quién cambió qué y cuándo. Las entradas no se pueden modificar ni borrar. */
export function BitacoraTab({ p, abrirTarea }: { p: ProyectoDetalle; abrirTarea: (id: number) => void }) {
  const [entidad, setEntidad] = useState<EntidadBitacora | ''>('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [buscar, setBuscar] = useState('')
  const [pagina, setPagina] = useState(0)
  const [exportando, setExportando] = useState(false)
  const toast = useToast()
  const texto = useDebounce(buscar.trim())
  const filtro: BitacoraFiltro = {
    entidad: entidad || undefined, desde: desde || undefined, hasta: hasta || undefined, buscar: texto || undefined,
  }
  const q = useBitacoraProyecto(p.id_proyecto, { ...filtro, limit: POR_PAGINA, offset: pagina * POR_PAGINA })
  const cambiar = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPagina(0) }
  const hayFiltros = !!(entidad || desde || hasta || buscar)

  const exportar = async () => {
    setExportando(true)
    try { await exportarBitacora(p.id_proyecto, filtro) } catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo exportar') } finally { setExportando(false) }
  }

  const total = q.data?.total ?? 0
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))
  const dias = agruparPorDia(q.data?.items ?? [])

  return (
    <Card>
      <CardHeader title="Bitácora"
        subtitle={`Quién cambió qué y cuándo${p.es_conjunto ? ', incluidos sus subproyectos' : ''}. Los registros no se pueden editar ni borrar.`}
        action={<Button size="sm" icon={<Download className="size-4" />} loading={exportando} disabled={!total} onClick={exportar}>Exportar CSV</Button>} />
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
        <FilterSelect label="Tipo" value={entidad} onChange={(v) => cambiar(setEntidad)(v as EntidadBitacora | '')} className="w-40">
          <option value="">Todo</option>
          {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </FilterSelect>
        <label className="flex items-center gap-1.5 text-xs text-muted">Del
          <input type="date" aria-label="Desde" value={desde} max={hasta || undefined} onChange={(e) => cambiar(setDesde)(e.target.value)}
            className="h-9 rounded-lg border border-border-strong bg-surface px-2 text-sm text-fg" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted">al
          <input type="date" aria-label="Hasta" value={hasta} min={desde || undefined} onChange={(e) => cambiar(setHasta)(e.target.value)}
            className="h-9 rounded-lg border border-border-strong bg-surface px-2 text-sm text-fg" />
        </label>
        <input type="search" aria-label="Buscar en la bitácora" placeholder="Buscar…" value={buscar} maxLength={100}
          onChange={(e) => cambiar(setBuscar)(e.target.value)}
          className="h-9 min-w-40 flex-1 rounded-lg border border-border-strong bg-surface px-3 text-sm text-fg placeholder:text-muted/70" />
        {hayFiltros && (
          <Button size="sm" variant="ghost" icon={<X className="size-4" />}
            onClick={() => { setEntidad(''); setDesde(''); setHasta(''); setBuscar(''); setPagina(0) }}>Limpiar</Button>
        )}
      </div>

      {q.isPending ? <div className="p-5"><Skeleton className="h-48" /></div>
        : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
          : total === 0 ? (
            <EmptyState icon={<History className="size-6" />} title={hayFiltros ? 'Sin resultados' : 'Sin registros'}
              description={hayFiltros ? 'Ningún registro coincide con los filtros.' : 'Los cambios del proyecto aparecerán aquí.'} />
          ) : (
            <div className={cn('space-y-6 p-5', q.isPlaceholderData && 'opacity-60')}>
              {dias.map(([dia, items]) => (
                <section key={dia}>
                  <h3 className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">{formatDate(dia)}</h3>
                  <ol className="ml-3 space-y-4 border-l border-border pl-6">
                    {items.map((b) => <Entrada key={b.id_bitacora} b={b} conjunto={p.es_conjunto} abrirTarea={abrirTarea} />)}
                  </ol>
                </section>
              ))}
            </div>
          )}

      {total > POR_PAGINA && (
        <div className="flex items-center justify-between border-t border-border px-5 py-3 text-sm text-muted">
          <span className="tabular-nums">{pagina * POR_PAGINA + 1}–{Math.min(total, (pagina + 1) * POR_PAGINA)} de {total}</span>
          <div className="flex gap-2">
            <Button size="sm" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>Más recientes</Button>
            <Button size="sm" disabled={pagina + 1 >= paginas} onClick={() => setPagina(pagina + 1)}>Anteriores</Button>
          </div>
        </div>
      )}
    </Card>
  )
}

function Entrada({ b, conjunto, abrirTarea }: { b: BitacoraProyecto; conjunto: boolean; abrirTarea: (id: number) => void }) {
  const Icono = ICONO[b.entidad] ?? History
  const cambios = Object.entries(b.cambios ?? {})
  return (
    <li className="relative">
      <span className="absolute top-0.5 -left-[2.2rem] flex size-5 items-center justify-center rounded-full border border-border bg-surface text-muted" aria-hidden>
        <Icono className="size-3" />
      </span>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span className="font-medium text-fg">{b.actor_nombre}</span>
        <span>{new Date(b.fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}</span>
        {conjunto && b.departamento && <Badge>{b.departamento}</Badge>}
      </p>
      {b.entidad === 'tarea' && (
        b.titulo_tarea
          ? <button type="button" onClick={() => abrirTarea(b.id_entidad)} className="mt-0.5 text-left text-sm font-medium text-brand hover:underline">{b.titulo_tarea}</button>
          : <p className="mt-0.5 text-sm font-medium text-muted">Tarea eliminada</p>
      )}
      <p className="mt-0.5 text-sm">{b.resumen}</p>
      {cambios.length > 0 && (
        <details className="mt-1 text-xs">
          <summary className="cursor-pointer text-muted hover:text-fg">Ver antes y después</summary>
          <dl className="mt-2 space-y-2 rounded-lg bg-surface-2 p-3">
            {cambios.map(([campo, [antes, despues]]) => (
              <div key={campo}>
                <dt className="font-medium text-fg">{campo}</dt>
                <dd className="mt-0.5 grid gap-1 sm:grid-cols-2">
                  <span className="whitespace-pre-line text-muted line-through decoration-muted/50">{valor(antes)}</span>
                  <span className="whitespace-pre-line">{valor(despues)}</span>
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </li>
  )
}

function valor(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (Array.isArray(v)) return v.join(', ') || '—'
  return String(v)
}

/** Agrupa por día local, conservando el orden (más reciente primero). */
function agruparPorDia(items: BitacoraProyecto[]): Array<[string, BitacoraProyecto[]]> {
  const dias = new Map<string, BitacoraProyecto[]>()
  for (const b of items) {
    const d = new Date(b.fecha)
    const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    dias.set(dia, [...(dias.get(dia) ?? []), b])
  }
  return [...dias]
}
