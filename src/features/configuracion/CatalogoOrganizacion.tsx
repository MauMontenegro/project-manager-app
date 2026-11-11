import { useState } from 'react'
import { Building2, Plus, Trash2 } from 'lucide-react'
import { useAreas, useEliminarEmpresas, useEmpresas } from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { Card } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { AreaFormModal, EmpresaFormModal } from '@/features/organizacion/OrgModals'
import { cn } from '@/lib/cn'
import type { Empresa, EmpresasEliminadas } from '@/types/api'
import { ACCIONES_FILA, BarraCatalogo, SinCoincidencias, sinAcentos } from './catalogo'

/** Empresas y áreas (sección de Configuración): la base para registrar proyectos, demanda y Product Owners. */
export function CatalogoOrganizacion() {
  const empresas = useEmpresas()
  const areas = useAreas()
  const { alcanceTotal } = usePermisos()
  const [newEmpresa, setNewEmpresa] = useState(false)
  const [newArea, setNewArea] = useState<number | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [seleccion, setSeleccion] = useState<Set<number>>(new Set())
  const [eliminar, setEliminar] = useState<Empresa[] | null>(null)

  const q = sinAcentos(busqueda.trim())
  const visibles = (empresas.data ?? [])
    .filter((e) => !q || sinAcentos(`${e.nombre_empresa} ${e.grupo ?? ''} ${e.division ?? ''}`).includes(q))
    .sort((a, b) => a.nombre_empresa.localeCompare(b.nombre_empresa, 'es', { sensitivity: 'base' }))
  const todasMarcadas = visibles.length > 0 && visibles.every((e) => seleccion.has(e.id_empresa))
  const alternar = (id: number) => setSeleccion((s) => {
    const n = new Set(s)
    if (!n.delete(id)) n.add(id)
    return n
  })
  const marcarVisibles = () => setSeleccion((s) => {
    const n = new Set(s)
    visibles.forEach((e) => (todasMarcadas ? n.delete(e.id_empresa) : n.add(e.id_empresa)))
    return n
  })
  const columnas = cn('grid items-start gap-x-4 gap-y-2 px-5', alcanceTotal
    ? 'grid-cols-[1rem_minmax(0,1fr)] md:grid-cols-[1rem_minmax(0,16rem)_minmax(0,1fr)_auto]'
    : 'md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_auto]')

  if (empresas.isPending) return <Skeleton className="h-64" />
  if (empresas.isError) return <Card><ErrorState error={empresas.error} onRetry={() => empresas.refetch()} /></Card>

  return (
    <>
      {alcanceTotal && seleccion.size > 0 ? (
        <div className="mb-4 flex h-9 flex-wrap items-center gap-3">
          <span className="text-sm font-medium">{seleccion.size} {seleccion.size === 1 ? 'seleccionada' : 'seleccionadas'}</span>
          <Button size="sm" variant="ghost" onClick={() => setSeleccion(new Set())}>Quitar selección</Button>
          <Button size="sm" variant="danger" className="ml-auto" icon={<Trash2 className="size-4" />}
            onClick={() => setEliminar(empresas.data.filter((e) => seleccion.has(e.id_empresa)))}>Eliminar</Button>
        </div>
      ) : (
        <BarraCatalogo busqueda={busqueda} onBusqueda={setBusqueda} placeholder="Buscar empresa, grupo o división"
          conteo={empresas.data.length > 0 && (q ? `${visibles.length} de ${empresas.data.length}` : `${empresas.data.length} empresas`)}>
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setNewEmpresa(true)}>Nueva empresa</Button>
        </BarraCatalogo>
      )}

      <Card>
        {empresas.data.length === 0 ? (
          <EmptyState icon={<Building2 className="size-6" />} title="Aún no hay empresas"
            description="Crea una empresa y luego sus áreas para poder registrar personas y proyectos." />
        ) : (
          <>
            <div className={cn(columnas, 'hidden border-b border-border py-2 text-xs text-muted md:grid')}>
              {alcanceTotal && (
                <input type="checkbox" className="mt-0.5 size-4 cursor-pointer accent-[var(--brand)]" checked={todasMarcadas} onChange={marcarVisibles}
                  aria-label={busqueda ? 'Seleccionar resultados' : 'Seleccionar todas'} />
              )}
              <span>Empresa</span><span>Áreas</span>
            </div>
            {visibles.length === 0 ? <SinCoincidencias texto={busqueda} /> : (
              <ul className="divide-y divide-border">
                {visibles.map((e) => {
                  const propias = areas.data?.filter((a) => a.id_empresa === e.id_empresa) ?? []
                  const marcada = seleccion.has(e.id_empresa)
                  return (
                    <li key={e.id_empresa} className={cn(columnas, 'group py-3', marcada && 'bg-brand-soft/50')}>
                      {alcanceTotal && (
                        <input type="checkbox" className="mt-1 size-4 cursor-pointer accent-[var(--brand)]" checked={marcada}
                          onChange={() => alternar(e.id_empresa)} aria-label={`Seleccionar ${e.nombre_empresa}`} />
                      )}
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-medium">
                          <span className="truncate">{e.nombre_empresa}</span>{!e.activo && <Badge>Inactiva</Badge>}
                        </p>
                        {(e.grupo || e.division) && <p className="truncate text-xs text-muted">{[e.grupo, e.division].filter(Boolean).join(', ')}</p>}
                      </div>
                      <ul className={cn('flex flex-wrap gap-1.5', alcanceTotal && 'col-start-2 md:col-start-auto')}>
                        {propias.map((a) => (
                          <li key={a.id_area} title={a.codigo_area} className="rounded-md bg-surface-2 px-2 py-0.5 text-xs">{a.nombre_area}</li>
                        ))}
                        {propias.length === 0 && <li className="py-0.5 text-xs text-muted">Sin áreas</li>}
                      </ul>
                      <div className={cn(ACCIONES_FILA, alcanceTotal && 'col-start-2 md:col-start-auto')}>
                        <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setNewArea(e.id_empresa)}>Área</Button>
                        {alcanceTotal && (
                          <IconButton label={`Eliminar ${e.nombre_empresa}`} className="size-8 hover:text-danger" onClick={() => setEliminar([e])}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </Card>

      {newEmpresa && <EmpresaFormModal onClose={() => setNewEmpresa(false)} />}
      {newArea !== null && <AreaFormModal empresas={empresas.data} defaultEmpresa={newArea} onClose={() => setNewArea(null)} />}
      {eliminar && (
        <EliminarEmpresasDialog empresas={eliminar} numAreas={(id) => areas.data?.filter((a) => a.id_empresa === id).length ?? 0}
          onClose={() => setEliminar(null)}
          onEliminadas={(ids) => setSeleccion((s) => new Set([...s].filter((id) => !ids.includes(id))))} />
      )}
    </>
  )
}

/** Confirma la eliminación y, al terminar, muestra cuáles no se pudieron eliminar y por qué. */
function EliminarEmpresasDialog({ empresas, numAreas, onClose, onEliminadas }: {
  empresas: Empresa[]
  numAreas: (id: number) => number
  onClose: () => void
  onEliminadas: (ids: number[]) => void
}) {
  const toast = useToast()
  const mutation = useEliminarEmpresas()
  const [resultado, setResultado] = useState<EmpresasEliminadas | null>(null)
  const areasTotales = empresas.reduce((n, e) => n + numAreas(e.id_empresa), 0)
  const una = empresas.length === 1

  const confirmar = () => mutation.mutate(empresas.map((e) => e.id_empresa), {
    onSuccess: (r) => {
      onEliminadas(r.eliminadas)
      if (r.no_eliminadas.length === 0) {
        toast.success(una ? `“${empresas[0].nombre_empresa}” eliminada` : `${r.eliminadas.length} empresas eliminadas`)
        onClose()
      } else setResultado(r)
    },
  })

  if (resultado) {
    return (
      <Modal open onClose={onClose} size="md" title={resultado.eliminadas.length ? 'Eliminación parcial' : 'No se eliminó ninguna empresa'}
        description={`${resultado.eliminadas.length} eliminada(s) · ${resultado.no_eliminadas.length} conservada(s) porque están en uso.`}
        footer={<Button variant="primary" onClick={onClose}>Entendido</Button>}>
        <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
          {resultado.no_eliminadas.map((n) => (
            <li key={n.id_empresa} className="px-3 py-2 text-sm">
              <p className="font-medium">{n.nombre_empresa ?? `Empresa #${n.id_empresa}`}</p>
              <p className="text-xs text-muted">{n.motivo}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Para eliminarlas, primero quítalas de los proyectos o solicitudes que las usan.</p>
      </Modal>
    )
  }

  return (
    <Modal open onClose={onClose} size="sm" title={una ? 'Eliminar empresa' : `Eliminar ${empresas.length} empresas`}
      footer={<>
        <Button onClick={onClose} disabled={mutation.isPending}>Cancelar</Button>
        <Button variant="danger" loading={mutation.isPending} onClick={confirmar}>{una ? 'Eliminar empresa' : `Eliminar ${empresas.length}`}</Button>
      </>}>
      <div className="space-y-3 text-sm text-muted">
        {una
          ? <p>Se eliminará <strong className="text-fg">“{empresas[0].nombre_empresa}”</strong> de forma permanente.</p>
          : (
            <ul className="max-h-48 overflow-y-auto rounded-lg border border-border px-3 py-2 text-fg">
              {empresas.map((e) => <li key={e.id_empresa} className="truncate py-0.5">{e.nombre_empresa}</li>)}
            </ul>
          )}
        {areasTotales > 0 && <p>También se eliminarán sus {areasTotales} área(s).</p>}
        <p>Las empresas que estén en uso en proyectos, solicitudes de demanda o compromisos <strong className="text-fg">no se eliminan</strong>; te diremos cuáles y por qué.</p>
        <FormError error={mutation.error} />
      </div>
    </Modal>
  )
}
