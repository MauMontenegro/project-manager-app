import { useState } from 'react'
import { Check, Pencil, Trash2, X } from 'lucide-react'
import { useActualizarEtiqueta, useCrearEtiqueta, useEliminarEtiqueta, useEtiquetas } from '@/api/hooks'
import { IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { Card } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { COLORES_ETIQUETA, EtiquetaChip } from '@/features/proyectos/Etiquetas'
import { DEPARTAMENTOS_PROYECTO, type DepartamentoProyecto, type Etiqueta } from '@/types/api'
import { ACCIONES_FILA, FilaNueva } from './catalogo'

/** Etiquetas de los tres departamentos lado a lado, el propio primero. Cada una la edita su Gerente o el Administrador. */
export function CatalogoEtiquetas({ propio, editable }: {
  propio?: string | null; editable: (d: DepartamentoProyecto) => boolean
}) {
  const orden = [...DEPARTAMENTOS_PROYECTO].sort((a, b) => Number(b === propio) - Number(a === propio))
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2 2xl:grid-cols-3">
      {orden.map((d) => <EtiquetasDepartamento key={d} departamento={d} editable={editable(d)} />)}
    </div>
  )
}

/** Selector de color compacto: una muestra que abre el selector nativo. */
function Color({ value, onChange, label }: { value: string; onChange: (c: string) => void; label: string }) {
  return (
    <label className="relative size-5 shrink-0 cursor-pointer rounded-full ring-1 ring-border-strong focus-within:ring-2 focus-within:ring-brand"
      style={{ backgroundColor: value }} title={label}>
      <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
    </label>
  )
}

function EtiquetasDepartamento({ departamento, editable }: { departamento: DepartamentoProyecto; editable: boolean }) {
  const toast = useToast()
  const q = useEtiquetas(departamento)
  const crear = useCrearEtiqueta()
  const eliminar = useEliminarEtiqueta()
  const [color, setColor] = useState(COLORES_ETIQUETA[0])
  const [editando, setEditando] = useState<number | null>(null)
  const [borrando, setBorrando] = useState<Etiqueta | null>(null)

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2 border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold">{departamento}</h2>
        <span className="text-xs text-muted">{editable ? q.data && `${q.data.length}` : 'Solo consulta'}</span>
      </div>
      {q.isPending ? <div className="space-y-2 p-5"><Skeleton className="h-6" /><Skeleton className="h-6" /></div>
        : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : (
          <ul>
            {q.data.map((e) => editando === e.id_etiqueta ? (
              <EtiquetaEdicion key={e.id_etiqueta} etiqueta={e} onClose={() => setEditando(null)} />
            ) : (
              <li key={e.id_etiqueta} className="group flex min-h-11 items-center justify-between gap-2 px-5 py-1">
                <EtiquetaChip etiqueta={e} />
                {editable && (
                  <div className={ACCIONES_FILA}>
                    <IconButton className="size-8" label={`Editar ${e.nombre}`} onClick={() => setEditando(e.id_etiqueta)}><Pencil className="size-4" /></IconButton>
                    <IconButton className="size-8 hover:text-danger" label={`Eliminar ${e.nombre}`} onClick={() => setBorrando(e)}><Trash2 className="size-4" /></IconButton>
                  </div>
                )}
              </li>
            ))}
            {q.data.length === 0 && (
              <li className="px-5 py-4 text-sm text-muted">{editable ? 'Sin etiquetas. Agrega la primera abajo.' : 'Este departamento aún no define etiquetas.'}</li>
            )}
          </ul>
        )}
      {editable && q.data && (
        <>
          <FilaNueva placeholder="Nueva etiqueta" maxLength={60} pendiente={crear.isPending}
            inicio={<Color value={color} onChange={setColor} label="Color de la nueva etiqueta" />}
            onAgregar={(nombre, limpiar) => crear.mutate({ departamento, nombre, color }, {
              onSuccess: (e) => {
                toast.success(`Etiqueta «${e.nombre}» creada`)
                limpiar()
                setColor(COLORES_ETIQUETA[(q.data.length + 1) % COLORES_ETIQUETA.length])
              },
            })} />
          {crear.error && <div className="px-5 pb-3"><FormError error={crear.error} /></div>}
        </>
      )}
      {borrando && (
        <ConfirmDialog open title="Eliminar etiqueta" confirmLabel="Eliminar" danger loading={eliminar.isPending}
          error={eliminar.error} onClose={() => { eliminar.reset(); setBorrando(null) }}
          onConfirm={() => eliminar.mutate(borrando.id_etiqueta, {
            onSuccess: () => { toast.success(`Etiqueta «${borrando.nombre}» eliminada`); setBorrando(null) },
          })}>
          <p>Se quitará <strong className="text-fg">«{borrando.nombre}»</strong> de todos los proyectos que la tengan.</p>
        </ConfirmDialog>
      )}
    </Card>
  )
}

function EtiquetaEdicion({ etiqueta, onClose }: { etiqueta: Etiqueta; onClose: () => void }) {
  const toast = useToast()
  const actualizar = useActualizarEtiqueta()
  const [nombre, setNombre] = useState(etiqueta.nombre)
  const [color, setColor] = useState(etiqueta.color)
  const guardar = () => actualizar.mutate({ id_etiqueta: etiqueta.id_etiqueta, nombre: nombre.trim(), color }, {
    onSuccess: () => { toast.success('Etiqueta actualizada'); onClose() },
  })
  return (
    <li className="px-5 py-1.5">
      <div className="flex items-center gap-2">
        <Color value={color} onChange={setColor} label="Color" />
        <input aria-label="Nombre" maxLength={60} value={nombre} autoFocus onChange={(e) => setNombre(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') guardar(); if (e.key === 'Escape') onClose() }}
          className="h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2 text-sm focus:border-brand focus:ring-4 focus:ring-[var(--ring)] focus:outline-none" />
        <IconButton className="size-8" label="Guardar" disabled={!nombre.trim() || actualizar.isPending} onClick={guardar}><Check className="size-4" /></IconButton>
        <IconButton className="size-8" label="Cancelar" onClick={onClose}><X className="size-4" /></IconButton>
      </div>
      <FormError error={actualizar.error} />
    </li>
  )
}
