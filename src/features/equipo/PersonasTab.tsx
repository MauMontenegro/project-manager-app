import { useEquipoTrabajoActivo } from '@/features/equipos-trabajo/EquipoTrabajoActivo'
import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, SlidersHorizontal, UserX, Users, X } from 'lucide-react'
import { useDeactivateUsuario, usePuestos, useSkills, useUsuarios } from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { BuscarTexto, FiltroMenu } from '@/components/ui/Filtros'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Card, Table, Td, Th } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { UtilizacionBar } from '@/components/ui/Utilizacion'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import {
  DEPARTAMENTOS, NIVELES_SKILL, TIPOS_RECURSO, type CapacidadPersona, type Departamento, type NivelSkill, type TipoRecurso,
  type Usuario,
} from '@/types/api'
import { RecursoAvatar } from './RecursoAvatar'

const SIN_DEPARTAMENTO = 'Sin departamento'
/** Estado vacío = solo activos (lo habitual); los otros dos amplían la lista. */
const ESTADOS = [{ valor: 'inactivos', label: 'Inactivos' }, { valor: 'todos', label: 'Activos e inactivos' }]

type Orden = 'nombre' | 'carga-desc' | 'carga-asc'
const SIGUIENTE: Record<Orden, Orden> = { nombre: 'carga-desc', 'carga-desc': 'carga-asc', 'carga-asc': 'nombre' }

/** Utilización de la semana; con horas asignadas y sin capacidad cuenta como la más alta. Sin dato (inactivos): null. */
const cargaDe = (c?: CapacidadPersona) => {
  const s = c?.semanas[0]
  if (!s) return null
  return s.utilizacion === null ? (num(s.horas_asignadas) > 0 ? Infinity : 0) : num(s.utilizacion)
}

export function PersonasTab({ capacidad, onEdit, onVisibles, departamento, setDepartamento, skill, setSkill }: {
  capacidad: Map<number, CapacidadPersona>; onEdit: (u: Usuario) => void
  /** Avisa quiénes quedan tras los filtros, para los KPIs de la página. */
  onVisibles: (ids: number[] | null) => void
  departamento: string; setDepartamento: (v: string) => void
  skill: string; setSkill: (v: string) => void
}) {
  const toast = useToast()
  const permisos = usePermisos()
  const [q, setQ] = useState('')
  const [puesto, setPuesto] = useState('')
  const [tipo, setTipo] = useState('')
  const [nivel, setNivel] = useState('')
  const [estado, setEstado] = useState('')
  const [masFiltros, setMasFiltros] = useState(false)
  const [orden, setOrden] = useState<Orden>('nombre')
  const [deactivating, setDeactivating] = useState<Usuario | null>(null)

  const usuarios = useUsuarios({
    q: q.trim() || undefined,
    id_puesto: puesto ? Number(puesto) : undefined,
    departamento: (departamento || undefined) as Departamento | undefined,
    tipo_recurso: (tipo || undefined) as TipoRecurso | undefined,
    skill: skill || undefined,
    nivel_min: (skill && nivel ? nivel : undefined) as NivelSkill | undefined,
    activo: estado === 'todos' ? undefined : estado !== 'inactivos',
  })
  const puestos = usePuestos()
  // Con un equipo de trabajo activo, solo sus personas.
  const { id: equipoActivo, miembros } = useEquipoTrabajoActivo()
  const visibles = (usuarios.data ?? []).filter((u) => equipoActivo == null || miembros.has(u.id_usuario))
  const idsVisibles = usuarios.data ? visibles.map((u) => u.id_usuario).join(',') : null
  useEffect(() => { onVisibles(idsVisibles === null ? null : idsVisibles.split(',').filter(Boolean).map(Number)) }, [idsVisibles, onVisibles])
  const skills = useSkills()
  const puestoNombre = new Map(puestos.data?.map((p) => [p.id_puesto, p.nombre_puesto]))
  const deactivate = useDeactivateUsuario()
  const secundariosActivos = !!(puesto || tipo || skill)
  const hasFilters = !!(q || departamento || estado) || secundariosActivos
  const clear = () => { setQ(''); setPuesto(''); setDepartamento(''); setTipo(''); setSkill(''); setNivel(''); setEstado('') }

  // Por nombre: agrupadas por departamento, en el orden de la DTI. Por carga: un solo ranking (los grupos lo partirían).
  // Los que no tienen dato de carga quedan al final en ambos sentidos.
  const porCarga = orden !== 'nombre'
  const grupos = porCarga
    ? [{
      nombre: '', personas: [...visibles].sort((a, b) => {
        const ca = cargaDe(capacidad.get(a.id_usuario)), cb = cargaDe(capacidad.get(b.id_usuario))
        if (ca === null || cb === null) return ca === cb ? 0 : ca === null ? 1 : -1
        return orden === 'carga-desc' ? cb - ca : ca - cb
      }),
    }]
    : [...DEPARTAMENTOS, SIN_DEPARTAMENTO]
      .map((d) => ({ nombre: d, personas: visibles.filter((u) => (u.departamento ?? SIN_DEPARTAMENTO) === d) }))
      .filter((g) => g.personas.length > 0)
  const conEncabezados = !porCarga && !departamento && grupos.length > 1
  const IconoOrden = orden === 'carga-desc' ? ArrowDown : orden === 'carga-asc' ? ArrowUp : ArrowUpDown

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3">
        <BuscarTexto value={q} onChange={setQ} label="Buscar por nombre o correo" placeholder="Buscar por nombre o correo…"
          className="w-full sm:w-64" />
        <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-1.5">
          <FiltroMenu etiqueta="Departamento" value={departamento} onChange={setDepartamento}
            opciones={DEPARTAMENTOS.map((d) => ({ valor: d, label: d }))} />
          <FiltroMenu etiqueta="Estado" value={estado} onChange={setEstado} opciones={ESTADOS} />
          {(masFiltros || secundariosActivos) && <>
            <FiltroMenu etiqueta="Puesto" value={puesto} onChange={setPuesto} buscar={(puestos.data?.length ?? 0) > 8}
              opciones={(puestos.data ?? []).map((p) => ({ valor: String(p.id_puesto), label: p.nombre_puesto }))} />
            <FiltroMenu etiqueta="Tipo" value={tipo} onChange={setTipo} opciones={TIPOS_RECURSO.map((t) => ({ valor: t, label: t }))} />
            <FiltroMenu etiqueta="Skill" value={skill} onChange={(v) => { setSkill(v); if (!v) setNivel('') }} buscar
              opciones={(skills.data ?? []).map((s) => ({ valor: s.nombre, label: s.nombre }))} />
            {skill && (
              <FiltroMenu etiqueta="Nivel mínimo" value={nivel} onChange={setNivel}
                opciones={NIVELES_SKILL.map((n) => ({ valor: n, label: `${n} o más` }))} />
            )}
          </>}
          {/* Con alguno de estos filtros activo siempre se ven: ocultarlos escondería por qué cambió el resultado. */}
          {!secundariosActivos && (
            <button type="button" aria-expanded={masFiltros} onClick={() => setMasFiltros(!masFiltros)}
              className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-fg">
              <SlidersHorizontal className="size-3.5" aria-hidden />{masFiltros ? 'Menos filtros' : 'Más filtros'}
            </button>
          )}
          {hasFilters && <Button size="sm" variant="ghost" icon={<X className="size-4" />} onClick={clear}>Limpiar filtros</Button>}
        </div>
        {usuarios.data && (
          <span className="px-1 text-sm whitespace-nowrap text-muted lg:ml-auto" aria-live="polite">
            <span className="font-medium text-fg tabular-nums">{visibles.length}</span> {visibles.length === 1 ? 'recurso' : 'recursos'}
          </span>
        )}
      </div>

      {usuarios.isPending ? (
        <div className="space-y-3 p-4">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : usuarios.isError ? (
        <ErrorState error={usuarios.error} onRetry={() => usuarios.refetch()} />
      ) : visibles.length === 0 ? (
        <EmptyState icon={<Users className="size-6" />} title="No se encontraron recursos"
          description={hasFilters ? 'Prueba ajustando los filtros.' : 'Agrega a la primera persona del equipo.'}
          action={hasFilters ? <Button onClick={clear}>Limpiar filtros</Button> : undefined} />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Recurso</Th>
              <Th className="hidden md:table-cell">Contacto</Th>
              <Th className="w-56">
                <button type="button" onClick={() => setOrden(SIGUIENTE[orden])}
                  aria-label={`Carga esta semana. ${orden === 'carga-desc' ? 'Ordenado de más a menos cargados' : orden === 'carga-asc' ? 'Ordenado de menos a más cargados' : 'Ordenar por carga'}`}
                  title={orden === 'carga-desc' ? 'Más cargados primero' : orden === 'carga-asc' ? 'Menos cargados primero' : 'Ordenar por carga'}
                  className={cn('-mx-1 inline-flex items-center gap-1 rounded px-1 uppercase hover:text-fg focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none',
                    porCarga && 'text-brand')}>
                  Carga esta semana <IconoOrden className="size-3.5" aria-hidden />
                </button>
              </Th>
              <Th className="w-24"><span className="sr-only">Acciones</span></Th>
            </tr>
          </thead>
          <tbody className={usuarios.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
            {grupos.map((g) => (
              <Fragment key={g.nombre}>
                {conEncabezados && (
                  <tr>
                    <th scope="colgroup" colSpan={4}
                      className="border-b border-border bg-surface-2/40 px-4 pt-4 pb-1.5 text-left text-xs font-semibold text-fg">
                      {g.nombre} <span className="ml-1 font-normal text-muted tabular-nums">{g.personas.length}</span>
                    </th>
                  </tr>
                )}
                {g.personas.map((u) => (
                  <Fila key={u.id_usuario} u={u} conDepartamento={porCarga && !departamento} puesto={u.id_puesto ? puestoNombre.get(u.id_puesto) : undefined}
                    capacidad={capacidad.get(u.id_usuario)} editable={permisos.gestionaDepartamento(u.departamento)}
                    puedeBaja={u.activo && !permisos.esYo(u.id_usuario)} onEdit={onEdit} onBaja={setDeactivating} />
                ))}
              </Fragment>
            ))}
          </tbody>
        </Table>
      )}

      <ConfirmDialog
        open={!!deactivating} title="Dar de baja" confirmLabel="Dar de baja" danger
        loading={deactivate.isPending} error={deactivate.error}
        onClose={() => { setDeactivating(null); deactivate.reset() }}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id_usuario, {
          onSuccess: () => { toast.success(`${deactivating.nombre} dado de baja`); setDeactivating(null) },
        })}
      >
        <p><strong className="text-fg">{deactivating?.nombre}</strong> quedará inactivo y no podrá liderar ni asignarse a nuevas etapas. Puedes reactivarlo editándolo.</p>
      </ConfirmDialog>
    </Card>
  )
}

function Fila({ u, conDepartamento, puesto, capacidad, editable, puedeBaja, onEdit, onBaja }: {
  u: Usuario; conDepartamento: boolean; puesto?: string; capacidad?: CapacidadPersona; editable: boolean; puedeBaja: boolean
  onEdit: (u: Usuario) => void; onBaja: (u: Usuario) => void
}) {
  // Debajo del nombre, lo que identifica al recurso: su puesto (o el proveedor, si es externo).
  // Sin encabezados de grupo (orden por carga), el departamento va aquí.
  const base = u.tipo_recurso === 'Activo' ? 'Activo'
    : u.tipo_recurso === 'Externo' ? `Externo · ${u.nombre_proveedor ?? 'sin proveedor'}`
      : puesto
  const detalle = base && conDepartamento && u.departamento ? `${base} · ${u.departamento}` : base
  return (
    <tr className={cn('group hover:bg-surface-2/50', !u.activo && 'text-muted')}>
      <Td>
        <div className="flex items-center gap-3">
          <RecursoAvatar usuario={u} className={cn(!u.activo && 'opacity-50')} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Link to={`/equipo/${u.id_usuario}`} className="truncate font-medium text-fg hover:text-brand hover:underline">{u.nombre}</Link>
              {!u.activo && <Badge tone="neutral">Inactivo</Badge>}
            </div>
            {detalle
              ? <p className="truncate text-xs text-muted">{detalle}</p>
              : <p className="text-xs text-warn">Sin puesto asignado</p>}
          </div>
        </div>
      </Td>
      <Td className="hidden max-w-64 truncate text-muted md:table-cell">
        {u.tipo_recurso === 'Activo' || !u.correo ? '—' : <a href={`mailto:${u.correo}`} className="hover:text-brand hover:underline">{u.correo}</a>}
      </Td>
      <Td>{u.activo ? <UtilizacionBar semana={capacidad?.semanas[0]} /> : <span className="text-muted">—</span>}</Td>
      <Td>
        {editable && (
          // En pantallas con puntero, las acciones aparecen al pasar por la fila para no saturar la lista.
          <div className="flex justify-end transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
            <IconButton label={`Editar a ${u.nombre}`} onClick={() => onEdit(u)}><Pencil className="size-4" /></IconButton>
            {puedeBaja && <IconButton label={`Dar de baja a ${u.nombre}`} onClick={() => onBaja(u)}><UserX className="size-4" /></IconButton>}
          </div>
        )}
      </Td>
    </tr>
  )
}
