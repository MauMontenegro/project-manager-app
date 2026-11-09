import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Copy, Layers, Plus, Trash2, X } from 'lucide-react'
import { useActualizarPlantilla, useCrearPlantilla, useEliminarPlantilla, useMarcarPlantillaBase, usePlantillasProyecto } from '@/api/hooks'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SelectField, TextField } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { Card } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import type { AmbitoPlantilla, PlantillaProyecto } from '@/types/api'

const MAX_ETAPAS = 12

/** Plantillas de proyecto (etapas) de un departamento o, con `General`, del proyecto general de un conjunto. Las de
 * un departamento las edita su Gerente o el Administrador; las de conjuntos, cualquier Gerente o el Administrador. */
export function ConfiguracionPlantillas({ departamento, editable }: { departamento: AmbitoPlantilla; editable: boolean }) {
  const general = departamento === 'General'
  const toast = useToast()
  const q = usePlantillasProyecto(departamento)
  const marcarBase = useMarcarPlantillaBase()
  const eliminar = useEliminarPlantilla()
  const [elegida, setElegida] = useState<number | null>(null)
  // Cambiar de plantilla con cambios sin guardar pide confirmación.
  const [sucio, setSucio] = useState(false)
  const [pendiente, setPendiente] = useState<number | null>(null)
  const [creando, setCreando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const lista = q.data ?? []
  const actual = lista.find((p) => p.id_plantilla_proyecto === elegida) ?? lista.find((p) => p.es_base) ?? lista[0]

  if (q.isPending) return <Skeleton className="h-80 max-w-6xl" />
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>

  const elegir = (id: number) => {
    if (id === actual?.id_plantilla_proyecto) return
    if (sucio) setPendiente(id); else setElegida(id)
  }

  return (
    <div className="grid max-w-6xl items-start gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="Plantillas">
        <ul className="space-y-0.5">
          {lista.map((p) => {
            const sel = p.id_plantilla_proyecto === actual?.id_plantilla_proyecto
            return (
              <li key={p.id_plantilla_proyecto}>
                <button type="button" aria-current={sel || undefined} onClick={() => elegir(p.id_plantilla_proyecto)}
                  className={cn('flex w-full items-baseline gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors',
                    sel ? 'bg-surface font-medium text-fg shadow-sm ring-1 ring-border' : 'text-muted hover:bg-surface-2 hover:text-fg')}>
                  <span className="min-w-0 truncate">{p.nombre}</span>
                  {p.es_base && <span className="shrink-0 text-xs font-normal text-muted">base</span>}
                  <span className="ml-auto shrink-0 text-xs font-normal text-muted tabular-nums" title={`${p.etapas.length} etapas`}>{p.etapas.length}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {editable && (
          <button type="button" onClick={() => setCreando(true)}
            className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-brand hover:bg-surface-2">
            <Plus className="size-4" aria-hidden />Nueva plantilla
          </button>
        )}
      </nav>

      {actual ? (
        <EditorPlantilla key={actual.id_plantilla_proyecto} plantilla={actual} editable={editable} onSucio={setSucio}
          acciones={actual.es_base ? <Badge tone="info">Base</Badge> : editable && <>
            <Button size="sm" variant="ghost" loading={marcarBase.isPending}
              onClick={() => marcarBase.mutate(actual.id_plantilla_proyecto, { onSuccess: () => toast.success(`«${actual.nombre}» es ahora la base${general ? ' de los proyectos conjuntos' : ` de ${departamento}`}`) })}>
              Usar como base
            </Button>
            <IconButton label="Eliminar plantilla" onClick={() => setBorrando(true)}><Trash2 className="size-4" /></IconButton>
          </>} />
      ) : (
        <Card><EmptyState icon={<Layers className="size-6" />} title="Sin plantillas" description={editable ? 'Crea la primera para definir las etapas de los proyectos.' : undefined} /></Card>
      )}

      {creando && <NuevaPlantillaModal departamento={departamento} plantillas={lista} actual={actual}
        onClose={() => setCreando(false)} onCreada={(p) => setElegida(p.id_plantilla_proyecto)} />}
      <ConfirmDialog open={borrando} title="Eliminar plantilla" danger confirmLabel="Eliminar" loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrando(false)}
        onConfirm={() => actual && eliminar.mutate(actual.id_plantilla_proyecto, { onSuccess: () => { toast.success('Plantilla eliminada'); setElegida(null); setBorrando(false) } })}>
        <p>Se eliminará «{actual?.nombre}». Los proyectos creados con ella conservan sus etapas.</p>
      </ConfirmDialog>
      <ConfirmDialog open={pendiente !== null} title="Cambios sin guardar" danger confirmLabel="Descartar cambios"
        onClose={() => setPendiente(null)} onConfirm={() => { setElegida(pendiente); setPendiente(null); setSucio(false) }}>
        <p>Los cambios en «{actual?.nombre}» se perderán.</p>
      </ConfirmDialog>
    </div>
  )
}

// ---------- Plantillas ----------
function NuevaPlantillaModal({ departamento, plantillas, actual, onClose, onCreada }: {
  departamento: AmbitoPlantilla; plantillas: PlantillaProyecto[]; actual?: PlantillaProyecto
  onClose: () => void; onCreada: (p: PlantillaProyecto) => void
}) {
  const toast = useToast()
  const crear = useCrearPlantilla(departamento)
  const [nombre, setNombre] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [origen, setOrigen] = useState(String(actual?.id_plantilla_proyecto ?? ''))
  return (
    <Modal open onClose={onClose} title={departamento === 'General' ? 'Nueva plantilla de proyecto conjunto' : `Nueva plantilla de ${departamento}`} description="Empieza con las etapas de otra plantilla y ajústalas después."
      footer={<>
        <Button onClick={onClose} disabled={crear.isPending}>Cancelar</Button>
        <Button variant="primary" icon={<Copy className="size-4" />} disabled={!nombre.trim()} loading={crear.isPending}
          onClick={() => crear.mutate({ nombre: nombre.trim(), descripcion: descripcion.trim() || null, copiar_de: origen ? Number(origen) : null },
            { onSuccess: (p) => { toast.success(`Plantilla «${p.nombre}» creada`); onCreada(p); onClose() } })}>Crear</Button>
      </>}>
      <div className="space-y-4">
        <TextField label="Nombre" required data-autofocus maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="p. ej. Implementación de ERP" />
        <TextField label="Descripción" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Para qué tipo de proyecto sirve" />
        <SelectField label="Copiar las etapas de" value={origen} onChange={(e) => setOrigen(e.target.value)}>
          {plantillas.map((p) => <option key={p.id_plantilla_proyecto} value={p.id_plantilla_proyecto}>{p.nombre}{p.es_base ? ' (base)' : ''} · {p.etapas.length} etapas</option>)}
        </SelectField>
        <FormError error={crear.error} />
      </div>
    </Modal>
  )
}

// ---------- Editor de una plantilla ----------
interface FilaEtapa { key: number; nombre: string; descripcion: string }
interface Borrador { nombre: string; descripcion: string; filas: FilaEtapa[] }

let siguienteKey = 0
const aBorrador = (p: PlantillaProyecto): Borrador => ({
  nombre: p.nombre, descripcion: p.descripcion ?? '',
  filas: p.etapas.map((e) => ({
    key: siguienteKey++, nombre: e.nombre, descripcion: e.descripcion ?? '',
  })),
})
const comparable = (b: Borrador) => JSON.stringify({
  nombre: b.nombre.trim(), descripcion: b.descripcion.trim(),
  filas: b.filas.map(({ key: _, ...f }) => ({ ...f, nombre: f.nombre.trim(), descripcion: f.descripcion.trim() })),
})

/** Texto editable en su lugar: sin borde hasta que se pasa el cursor o se enfoca; alineado con el texto de lectura. */
const enLinea = '-mx-2 block w-[calc(100%+1rem)] rounded-md border border-transparent bg-transparent px-2 py-1 placeholder:text-muted/70 hover:border-border focus:border-brand focus:ring-4 focus:ring-[var(--ring)] focus:outline-none'

/** Nombre, descripción y etapas de una plantilla, editables en su lugar y guardados juntos. Los estatus permitidos
 * de cada etapa no se configuran: los asigna el backend según su posición. */
function EditorPlantilla({ plantilla, editable, onSucio, acciones }: {
  plantilla: PlantillaProyecto; editable: boolean; onSucio: (s: boolean) => void; acciones: React.ReactNode
}) {
  const toast = useToast()
  const guardar = useActualizarPlantilla()
  const [b, setB] = useState(() => aBorrador(plantilla))
  const [nueva, setNueva] = useState<number | null>(null)
  useEffect(() => { setB(aBorrador(plantilla)) }, [plantilla])

  const { filas } = b
  const nombres = filas.map((f) => f.nombre.trim().toLowerCase())
  const errorEtapa = (i: number) => !nombres[i] ? 'Escribe un nombre' : nombres.indexOf(nombres[i]) !== i ? 'Nombre repetido' : undefined
  const valido = !!b.nombre.trim() && filas.length > 0 && filas.every((_, i) => !errorEtapa(i))
  const sucio = comparable(b) !== comparable(aBorrador(plantilla))
  useEffect(() => { onSucio(sucio) }, [sucio, onSucio])

  const setFilas = (fn: (l: FilaEtapa[]) => FilaEtapa[]) => setB((x) => ({ ...x, filas: fn(x.filas) }))
  const cambiar = (i: number, cambio: Partial<FilaEtapa>) => setFilas((l) => l.map((f, j) => j === i ? { ...f, ...cambio } : f))
  const mover = (i: number, d: -1 | 1) => setFilas((l) => {
    const n = [...l]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    return n
  })
  const agregar = () => {
    const key = siguienteKey++
    setFilas((l) => [...l, { key, nombre: '', descripcion: '' }])
    setNueva(key)
  }
  const onGuardar = () => guardar.mutate({
    id: plantilla.id_plantilla_proyecto, nombre: b.nombre.trim(), descripcion: b.descripcion.trim() || null,
    etapas: filas.map((f) => ({ nombre: f.nombre.trim(), descripcion: f.descripcion.trim() || null })),
  }, { onSuccess: () => toast.success(`«${b.nombre.trim()}» guardada`) })


  return (
    <div className="min-w-0 space-y-4">
      <Card>
        <header className="flex items-start gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            {editable ? (
              <input aria-label="Nombre de la plantilla" maxLength={100} value={b.nombre} aria-invalid={!b.nombre.trim()}
                onChange={(e) => setB((x) => ({ ...x, nombre: e.target.value }))}
                className={cn(enLinea, 'text-lg font-semibold text-fg', !b.nombre.trim() && 'border-danger')} />
            ) : <h2 className="py-1 text-lg font-semibold">{plantilla.nombre}</h2>}
            {editable ? (
              <input aria-label="Descripción de la plantilla" value={b.descripcion} placeholder="Agrega para qué tipo de proyecto sirve"
                onChange={(e) => setB((x) => ({ ...x, descripcion: e.target.value }))} className={cn(enLinea, 'text-sm text-muted')} />
            ) : plantilla.descripcion && <p className="text-sm text-muted">{plantilla.descripcion}</p>}
            <p className="mt-1 text-xs text-muted">
              {plantilla.proyectos === 0 ? 'Aún no se usa en ningún proyecto' : plantilla.proyectos === 1 ? 'Usada en 1 proyecto' : `Usada en ${plantilla.proyectos} proyectos`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">{acciones}</div>
        </header>

        <ol>
          {filas.map((f, i) => {
            const error = editable ? errorEtapa(i) : undefined
            const nombre = f.nombre.trim() || `Etapa ${i + 1}`
            return (
              <li key={f.key} className="group grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-b border-border/60 px-5 py-2.5 last:border-b-0 md:grid-cols-[1.5rem_minmax(0,1fr)_5.5rem]">
                <span className="pt-1 text-sm text-muted tabular-nums" aria-hidden>{i + 1}</span>
                <div className="min-w-0">
                  {editable ? (
                    <>
                      <input aria-label={`Nombre de la etapa ${i + 1}`} maxLength={100} value={f.nombre} placeholder="Nombre de la etapa"
                        autoFocus={f.key === nueva} aria-invalid={!!error} onChange={(e) => cambiar(i, { nombre: e.target.value })}
                        className={cn(enLinea, 'text-sm font-medium text-fg', error && 'border-danger')} />
                      <input aria-label={`Descripción de ${nombre}`} value={f.descripcion} placeholder="Agrega qué se hace en esta etapa"
                        onChange={(e) => cambiar(i, { descripcion: e.target.value })} className={cn(enLinea, 'py-0.5 text-xs text-muted')} />
                      {error && <p className="mt-0.5 text-xs text-danger">{error}</p>}
                    </>
                  ) : (
                    <>
                      <p className="py-1 text-sm font-medium">{f.nombre}</p>
                      {f.descripcion && <p className="text-xs text-muted">{f.descripcion}</p>}
                    </>
                  )}
                </div>
                {editable && (
                  <div className="col-start-2 flex justify-end transition-opacity md:col-start-auto md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                    <IconButton className="size-7" label={`Subir ${nombre}`} disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp className="size-4" /></IconButton>
                    <IconButton className="size-7" label={`Bajar ${nombre}`} disabled={i === filas.length - 1} onClick={() => mover(i, 1)}><ArrowDown className="size-4" /></IconButton>
                    <IconButton className="size-7" label={`Quitar ${nombre}`} disabled={filas.length === 1}
                      onClick={() => setFilas((l) => l.filter((_, j) => j !== i))}><X className="size-4" /></IconButton>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
        {editable && (
          <button type="button" onClick={agregar} disabled={filas.length >= MAX_ETAPAS}
            title={filas.length >= MAX_ETAPAS ? `Máximo ${MAX_ETAPAS} etapas` : undefined}
            className="flex w-full items-center gap-3 rounded-b-xl border-t border-border px-5 py-3 text-sm text-brand hover:bg-surface-2/60 disabled:text-muted disabled:hover:bg-transparent">
            <Plus className="size-4" aria-hidden />Agregar etapa
          </button>
        )}
        {!editable && filas.length === 0 && <EmptyState icon={<Layers className="size-6" />} title="Sin etapas" />}
      </Card>

      <FormError error={guardar.error} />

      {sucio && editable && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface px-5 py-3 shadow-lg">
          <p className="text-sm">
            <span className="font-medium">Cambios sin guardar.</span>{' '}
            <span className="text-muted">Solo los reciben los proyectos que se creen después; los existentes conservan sus etapas.</span>
          </p>
          <div className="flex gap-2">
            <Button onClick={() => setB(aBorrador(plantilla))} disabled={guardar.isPending}>Descartar</Button>
            <Button variant="primary" loading={guardar.isPending} disabled={!valido} onClick={onGuardar}>Guardar plantilla</Button>
          </div>
        </div>
      )}
    </div>
  )
}
