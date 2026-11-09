import { useId, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { useActualizarEquipoTrabajo, useCrearEquipoTrabajo, usePuestos, useUsuarios } from '@/api/hooks'
import { Button } from '@/components/ui/Button'
import { TextArea, TextField } from '@/components/ui/Field'
import { BuscarTexto } from '@/components/ui/Filtros'
import { FormError } from '@/components/ui/Feedback'
import { Avatar } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { COLORES_ETIQUETA } from '@/features/proyectos/Etiquetas'
import { DEPARTAMENTOS, type EquipoTrabajo } from '@/types/api'

const SIN_DEPARTAMENTO = 'Sin departamento'

/** Crea o edita un equipo de trabajo: nombre, color y sus personas (de cualquier departamento). */
export function EquipoTrabajoFormModal({ equipo, onClose, onGuardado }: {
  equipo?: EquipoTrabajo; onClose: () => void; onGuardado?: (e: EquipoTrabajo) => void
}) {
  const formId = useId()
  const toast = useToast()
  const crear = useCrearEquipoTrabajo()
  const actualizar = useActualizarEquipoTrabajo()
  const mutation = equipo ? actualizar : crear
  const personas = useUsuarios({ activo: true })
  const puestos = usePuestos()
  const [nombre, setNombre] = useState(equipo?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(equipo?.descripcion ?? '')
  const [color, setColor] = useState(equipo?.color ?? COLORES_ETIQUETA[0])
  const [miembros, setMiembros] = useState(() => new Set(equipo?.miembros.map((m) => m.id_usuario)))
  const [busqueda, setBusqueda] = useState('')
  const [intentado, setIntentado] = useState(false)

  const puestoNombre = useMemo(() => new Map(puestos.data?.map((p) => [p.id_puesto, p.nombre_puesto])), [puestos.data])
  // Solo personas (no activos), para la lista y para los chips de elegidas.
  const candidatas = useMemo(() => (personas.data ?? []).filter((u) => u.tipo_recurso !== 'Activo'), [personas.data])
  // Agrupadas por departamento en el orden de la DTI; la búsqueda filtra por nombre o correo.
  const grupos = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    const lista = candidatas.filter((u) => !texto || u.nombre.toLowerCase().includes(texto) || u.correo?.toLowerCase().includes(texto))
    return [...DEPARTAMENTOS, SIN_DEPARTAMENTO]
      .map((d) => ({ depto: d, lista: lista.filter((u) => (u.departamento ?? SIN_DEPARTAMENTO) === d) }))
      .filter((g) => g.lista.length > 0)
  }, [candidatas, busqueda])
  // Elegidas en el orden alfabético de la lista; las que ya no están activas se conservan con el nombre que trae el equipo.
  const elegidas = useMemo(() => {
    const nombres = new Map(equipo?.miembros.map((m) => [m.id_usuario, m.nombre]))
    for (const u of candidatas) nombres.set(u.id_usuario, u.nombre)
    return [...miembros].map((id) => ({ id, nombre: nombres.get(id) ?? `#${id}` })).sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [miembros, candidatas, equipo])

  const alternar = (id: number) => setMiembros((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
  const alternarGrupo = (ids: number[], todas: boolean) =>
    setMiembros((s) => { const n = new Set(s); for (const id of ids) { if (todas) n.delete(id); else n.add(id) } return n })
  const errorNombre = intentado && !nombre.trim() ? 'Obligatorio' : undefined

  const guardar = () => {
    setIntentado(true)
    if (!nombre.trim()) return
    const body = { nombre: nombre.trim(), descripcion: descripcion.trim() || null, color, miembros: [...miembros] }
    const listo = (e: EquipoTrabajo) => { toast.success(equipo ? 'Equipo de trabajo actualizado' : 'Equipo de trabajo creado'); onGuardado?.(e); onClose() }
    if (equipo) actualizar.mutate({ id: equipo.id_equipo_trabajo, ...body }, { onSuccess: listo })
    else crear.mutate(body, { onSuccess: listo })
  }

  return (
    <Modal open onClose={onClose} size="lg" title={equipo ? 'Editar equipo de trabajo' : 'Nuevo equipo de trabajo'}
      description="Agrupa a las personas de un mismo frente, sin importar su departamento."
      footer={<>
        <span className="text-center text-sm text-muted sm:mr-auto sm:self-center sm:text-left">
          <span className="font-medium text-fg tabular-nums">{miembros.size}</span> {miembros.size === 1 ? 'persona elegida' : 'personas elegidas'}
        </span>
        <Button onClick={onClose} disabled={mutation.isPending}>Cancelar</Button>
        <Button variant="primary" type="submit" form={formId} loading={mutation.isPending}>{equipo ? 'Guardar' : 'Crear equipo'}</Button>
      </>}>
      <form id={formId} noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); guardar() }}>
        <section className="space-y-4">
          <TextField label="Nombre" required maxLength={100} data-autofocus value={nombre} onChange={(e) => setNombre(e.target.value)}
            placeholder="p. ej. Servicios Corporativos en Software" error={errorNombre} />
          <TextArea label="Descripción" rows={2} maxLength={2000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
            placeholder="¿A quién atiende este equipo y qué tipo de proyectos lleva?" />
          <fieldset className="flex flex-wrap items-center gap-3">
            <legend className="sr-only">Color</legend>
            <span aria-hidden className="text-[13px] font-medium text-fg">Color</span>
            <div role="radiogroup" aria-label="Color del equipo" className="flex flex-wrap gap-1.5">
              {COLORES_ETIQUETA.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} onClick={() => setColor(c)}
                  className={cn('size-6 rounded-full ring-offset-2 ring-offset-surface transition-transform hover:scale-110',
                    'focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none', color === c && 'ring-2 ring-fg')}
                  style={{ background: c }} />
              ))}
            </div>
          </fieldset>
        </section>

        <fieldset className="space-y-3 border-t border-border pt-5">
          <div>
            <legend className="text-[13px] font-medium text-fg">Personas</legend>
            <p className="mt-0.5 text-xs text-muted">Una persona puede estar en varios equipos de trabajo; su departamento no cambia.</p>
          </div>

          {/* Quiénes ya están, a la vista y fáciles de quitar sin buscarlos en la lista. */}
          {elegidas.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-strong px-3 py-2.5 text-sm text-muted">Aún no eliges a nadie. Márcalas en la lista de abajo.</p>
          ) : (
            <ul aria-label="Personas elegidas" className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
              {elegidas.map((p) => (
                <li key={p.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2/60 py-0.5 pr-1 pl-0.5 text-sm">
                  <Avatar name={p.nombre} className="size-5 text-[9px]" />
                  <span className="max-w-40 truncate">{p.nombre}</span>
                  <button type="button" aria-label={`Quitar a ${p.nombre}`} onClick={() => alternar(p.id)}
                    className="rounded-full p-0.5 text-muted hover:bg-surface hover:text-fg focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none">
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="overflow-hidden rounded-lg border border-border">
            <div className="border-b border-border p-2">
              <BuscarTexto value={busqueda} onChange={setBusqueda} espera={120} label="Buscar persona" placeholder="Buscar por nombre o correo…" />
            </div>
            <div className="max-h-72 overflow-y-auto">
              {personas.isPending ? <p className="p-3 text-sm text-muted">Cargando personas…</p>
                : grupos.length === 0 ? <p className="p-3 text-sm text-muted">Nadie coincide con la búsqueda.</p>
                : grupos.map(({ depto, lista }) => {
                  const ids = lista.map((u) => u.id_usuario)
                  const marcadas = ids.filter((i) => miembros.has(i)).length
                  const todas = marcadas === ids.length
                  return (
                    <div key={depto}>
                      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-surface-2 px-3 py-1.5 text-xs">
                        <span className="font-medium text-fg">{depto} <span className="font-normal text-muted tabular-nums">{marcadas}/{ids.length}</span></span>
                        <button type="button" onClick={() => alternarGrupo(ids, todas)}
                          className="rounded px-1.5 py-0.5 font-medium text-brand hover:bg-brand-soft focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none">
                          {todas ? 'Quitar a todos' : 'Elegir a todos'}
                        </button>
                      </div>
                      <ul>
                        {lista.map((u) => {
                          const marcada = miembros.has(u.id_usuario)
                          const detalle = u.tipo_recurso === 'Externo' ? `Externo · ${u.nombre_proveedor ?? 'sin proveedor'}`
                            : (u.id_puesto && puestoNombre.get(u.id_puesto)) || u.correo
                          return (
                            <li key={u.id_usuario}>
                              <label className={cn('flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-2', marcada && 'bg-brand-soft/30')}>
                                <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={marcada} onChange={() => alternar(u.id_usuario)} />
                                <Avatar name={u.nombre} className={cn('size-7 text-[10px]', u.tipo_recurso === 'Externo' && 'bg-warn-soft text-warn')} />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-fg">{u.nombre}</span>
                                  {detalle && <span className="block truncate text-xs text-muted">{detalle}</span>}
                                </span>
                              </label>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )
                })}
            </div>
          </div>
        </fieldset>
        <FormError error={mutation.error} />
      </form>
    </Modal>
  )
}
