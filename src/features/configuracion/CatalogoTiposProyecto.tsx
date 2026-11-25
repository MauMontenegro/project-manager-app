import { useState } from 'react'
import { Check, Pencil, Trash2, X } from 'lucide-react'
import { useEliminarTipoProyecto, useGuardarTipoProyecto, useTiposProyecto } from '@/api/control'
import { usePermisos } from '@/auth/AuthProvider'
import { Button, IconButton } from '@/components/ui/Button'
import { ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { Card } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import type { TipoProyecto } from '@/types/api'
import { ACCIONES_FILA, FilaNueva } from './catalogo'

/** Tipos de proyecto (sección de Configuración): con ellos quien evalúa clasifica cada solicitud. Los editan el
 * Administrador, el Director y los Gerentes; un tipo que ya usa alguna solicitud se renombra, no se elimina. */
export function CatalogoTiposProyecto() {
  const toast = useToast()
  const { gestionaEquipo } = usePermisos()
  const tipos = useTiposProyecto()
  const guardar = useGuardarTipoProyecto()
  const eliminar = useEliminarTipoProyecto()

  return (
    <Card className="max-w-2xl">
      <div className="border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold">Tipos de proyecto {tipos.data && <span className="font-normal text-muted tabular-nums">{tipos.data.length}</span>}</h2>
        <p className="text-xs text-muted">Se asignan al analizar una solicitud</p>
      </div>
      {tipos.isPending ? <div className="space-y-2 p-5">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
        : tipos.isError ? <ErrorState error={tipos.error} onRetry={() => tipos.refetch()} />
        : (
          <ul className="max-h-[28rem] overflow-y-auto">
            {tipos.data.map((t) => (
              <Fila key={t.id_tipo_proyecto} tipo={t} editable={gestionaEquipo} busy={guardar.isPending || eliminar.isPending}
                onRenombrar={(nombre, listo) => guardar.mutate({ id: t.id_tipo_proyecto, nombre }, { onSuccess: () => { toast.success('Tipo renombrado'); listo() } })}
                onEliminar={() => eliminar.mutate(t.id_tipo_proyecto, { onSuccess: () => toast.success(`«${t.nombre}» eliminado`) })} />
            ))}
            {tipos.data.length === 0 && <li className="px-5 py-4 text-sm text-muted">Aún no hay tipos de proyecto.</li>}
          </ul>
        )}
      {gestionaEquipo && (
        <FilaNueva placeholder="Nuevo tipo de proyecto" pendiente={guardar.isPending}
          onAgregar={(nombre, limpiar) => guardar.mutate({ nombre }, {
            onSuccess: (t) => { toast.success(`Tipo «${t.nombre}» agregado`); limpiar() },
          })} />
      )}
      {(guardar.error || eliminar.error) && <div className="px-5 pb-3"><FormError error={guardar.error ?? eliminar.error} /></div>}
    </Card>
  )
}

function Fila({ tipo, editable, busy, onRenombrar, onEliminar }: {
  tipo: TipoProyecto; editable: boolean; busy: boolean
  onRenombrar: (nombre: string, listo: () => void) => void; onEliminar: () => void
}) {
  const [modo, setModo] = useState<'ver' | 'renombrar' | 'eliminar'>('ver')
  const [nombre, setNombre] = useState(tipo.nombre)
  const cerrar = () => { setModo('ver'); setNombre(tipo.nombre) }

  return (
    <li className="group flex min-h-11 items-center gap-2 px-5 py-1 text-sm">
      {modo === 'renombrar' ? (
        <form className="flex flex-1 items-center gap-1" onSubmit={(e) => {
          e.preventDefault()
          if (nombre.trim() && nombre.trim() !== tipo.nombre) onRenombrar(nombre.trim(), () => setModo('ver'))
          else cerrar()
        }}>
          <input autoFocus aria-label="Nuevo nombre" value={nombre} maxLength={100} onChange={(e) => setNombre(e.target.value)}
            className="h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2 text-sm focus:border-brand focus:ring-2 focus:ring-[var(--ring)] focus:outline-none" />
          <IconButton label="Guardar" type="submit" disabled={busy}><Check className="size-4" /></IconButton>
          <IconButton label="Cancelar" onClick={cerrar}><X className="size-4" /></IconButton>
        </form>
      ) : modo === 'eliminar' ? (
        <div className="flex flex-1 items-center justify-between gap-2">
          <span className="text-danger">¿Eliminar «{tipo.nombre}»?</span>
          <div className="flex gap-1">
            <Button size="sm" variant="danger" loading={busy} onClick={onEliminar}>Eliminar</Button>
            <Button size="sm" onClick={cerrar}>No</Button>
          </div>
        </div>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate">{tipo.nombre}</span>
          <span className="text-xs text-muted tabular-nums">{tipo.solicitudes} {tipo.solicitudes === 1 ? 'solicitud' : 'solicitudes'}</span>
          {editable && (
            <div className={ACCIONES_FILA}>
              <IconButton className="size-8" label={`Renombrar ${tipo.nombre}`} onClick={() => setModo('renombrar')}><Pencil className="size-4" /></IconButton>
              <IconButton className="size-8 hover:text-danger" label={tipo.solicitudes ? `${tipo.nombre} está en uso: renómbralo en lugar de eliminarlo` : `Eliminar ${tipo.nombre}`}
                disabled={tipo.solicitudes > 0} onClick={() => setModo('eliminar')}><Trash2 className="size-4" /></IconButton>
            </div>
          )}
        </>
      )}
    </li>
  )
}
