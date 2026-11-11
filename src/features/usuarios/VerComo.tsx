/** «Ver como»: el Administrador usa la plataforma con el rol y el alcance de otra persona (solo lectura) para revisar
 * sus permisos o reproducir un ticket, y vuelve a su sesión desde el mismo selector. */
import { useQuery } from '@tanstack/react-query'
import { Eye, Undo2 } from 'lucide-react'
import { useAuth } from '@/auth/AuthProvider'
import { http } from '@/lib/http'
import { cn } from '@/lib/cn'
import { ROLES, type Usuario } from '@/types/api'

/** El Administrador real: el que tiene la sesión, aunque esté viendo como otra persona. */
function useAdministradorReal() {
  const { sesion } = useAuth()
  return !!sesion && (sesion.vista_de != null || sesion.rol === 'Administrador')
}

/** Selector de la barra lateral; siempre visible para el Administrador. */
export function SelectorVerComo() {
  const { sesion, verComo, cambiarVista } = useAuth()
  const admin = useAdministradorReal()
  // La lista se pide con la vista propia: la de la persona elegida podría no incluir a todos.
  const personas = useQuery({
    queryKey: ['ver-como'],
    queryFn: () => http.get<Usuario[]>('/usuarios', { activo: true, limit: 200 }, { comoYo: true }),
    enabled: admin,
    staleTime: 60_000,
  })
  if (!admin || !sesion) return null

  const activa = sesion.vista_de != null
  const yo = sesion.vista_de ?? sesion.nombre
  const elegibles = (personas.data ?? []).filter((u) => u.tipo_recurso !== 'Activo' && u.nombre !== yo)
  return (
    <div className={cn('rounded-lg border p-2', activa ? 'border-warn/40 bg-warn-soft' : 'border-border bg-surface-2/40')}>
      <div className="mb-1 flex items-center justify-between px-1">
        <label htmlFor="selector-ver-como" className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
          <Eye className="size-3.5" aria-hidden /> Ver como
        </label>
        {activa && <span className="text-[11px] font-medium text-warn">Solo lectura</span>}
      </div>
      <div className="relative">
        <select id="selector-ver-como" value={verComo ?? ''} onChange={(e) => cambiarVista(Number(e.target.value) || null)}
          className="w-full appearance-none truncate rounded-md border border-border bg-surface py-1.5 pr-7 pl-2.5 text-sm font-medium text-fg focus:border-brand focus:outline-none">
          <option value="">Mi sesión ({yo})</option>
          {ROLES.map((rol) => {
            const grupo = elegibles.filter((u) => u.rol === rol)
            return grupo.length ? (
              <optgroup key={rol} label={rol}>
                {grupo.map((u) => (
                  <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}{u.departamento ? ` · ${u.departamento}` : ''}</option>
                ))}
              </optgroup>
            ) : null
          })}
        </select>
        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted" aria-hidden>▾</span>
      </div>
      {activa && (
        <button type="button" onClick={() => cambiarVista(null)}
          className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-brand hover:bg-surface/60">
          <Undo2 className="size-3.5" aria-hidden /> Volver a mi sesión
        </button>
      )}
    </div>
  )
}

/** Franja sobre el contenido mientras se ve como otra persona, para no confundir su vista con la propia. */
export function AvisoVerComo() {
  const { sesion, cambiarVista } = useAuth()
  if (!sesion?.vista_de) return null
  return (
    <div role="status" className="sticky top-14 z-20 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warn/30 bg-warn-soft px-4 py-2 text-sm sm:px-5 lg:top-0 lg:px-[26px]">
      <Eye className="size-4 shrink-0 text-warn" aria-hidden />
      <p className="min-w-0 flex-1 text-fg">
        Viendo como <span className="font-semibold">{sesion.nombre}</span>
        <span className="text-muted"> · {sesion.rol}{sesion.departamento ? ` · ${sesion.departamento}` : ''} · solo lectura</span>
      </p>
      <button type="button" onClick={() => cambiarVista(null)} className="text-xs font-medium text-brand hover:underline">
        Volver a mi sesión
      </button>
    </div>
  )
}
