import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, ChevronRight, Pencil, Plus, Power, Trash2 } from 'lucide-react'
import { useActualizarProveedor, useContratosProveedor, useEliminarProveedor, useProveedores } from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Badge, EstadoBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Card, Table, Td, Th } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { EstadoPagoBadge } from '@/features/proveedores/ProveedorChip'
import { ProveedorFormModal } from '@/features/proveedores/ProveedorFormModal'
import { cn } from '@/lib/cn'
import { formatMoney, num } from '@/lib/format'
import type { Proveedor } from '@/types/api'
import { ACCIONES_FILA, BarraCatalogo, SinCoincidencias, sinAcentos } from './catalogo'

/** Catálogo de proveedores externos (sección de Configuración), con sus contratos en los proyectos visibles. */
export function CatalogoProveedores() {
  const q = useProveedores()
  const { gestionaEquipo } = usePermisos()
  const [form, setForm] = useState<{ proveedor?: Proveedor } | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [verInactivos, setVerInactivos] = useState(false)
  const [abierto, setAbierto] = useState<number | null>(null)

  if (q.isPending) return <Skeleton className="h-64" />
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>

  const texto = sinAcentos(busqueda.trim())
  const lista = q.data.filter((p) => (verInactivos || p.activo) && (!texto || sinAcentos(`${p.nombre} ${p.contacto_nombre ?? ''}`).includes(texto)))
  const activos = q.data.filter((p) => p.activo).length
  const inactivos = q.data.length - activos

  return (
    <>
      <BarraCatalogo busqueda={busqueda} onBusqueda={setBusqueda} placeholder="Buscar proveedor o contacto"
        conteo={q.data.length > 0 && `${activos} ${activos === 1 ? 'activo' : 'activos'}`}>
        {inactivos > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
            <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} />
            Ver inactivos ({inactivos})
          </label>
        )}
        {gestionaEquipo && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm({})}>Nuevo proveedor</Button>}
      </BarraCatalogo>

      <Card>
        {q.data.length === 0 ? (
          <EmptyState icon={<Building2 className="size-6" />} title="Aún no hay proveedores"
            description="Regístralos para agregarlos a proyectos con su contrato, asignarles tareas y ligar a sus recursos externos." />
        ) : lista.length === 0 ? <SinCoincidencias texto={busqueda} /> : (
          <ul className="divide-y divide-border">
            {lista.map((p) => (
              <FilaProveedor key={p.id_proveedor} proveedor={p} gestiona={gestionaEquipo} abierto={abierto === p.id_proveedor}
                onAlternar={() => setAbierto((x) => (x === p.id_proveedor ? null : p.id_proveedor))} onEditar={() => setForm({ proveedor: p })} />
            ))}
          </ul>
        )}
      </Card>

      {form && <ProveedorFormModal proveedor={form.proveedor} onClose={() => setForm(null)} />}
    </>
  )
}

function FilaProveedor({ proveedor: p, gestiona, abierto, onAlternar, onEditar }: {
  proveedor: Proveedor; gestiona: boolean; abierto: boolean; onAlternar: () => void; onEditar: () => void
}) {
  const toast = useToast()
  const actualizar = useActualizarProveedor()
  const eliminar = useEliminarProveedor()
  const [borrando, setBorrando] = useState(false)
  const enUso = p.contratos > 0 || p.recursos_externos > 0
  const panel = `proveedor-${p.id_proveedor}`
  const contacto = [p.contacto_nombre, p.contacto_correo, p.contacto_telefono].filter(Boolean)

  return (
    <li className={cn(!p.activo && 'text-muted')}>
      <div className="group flex flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3">
        <button type="button" onClick={onAlternar} aria-expanded={abierto} aria-controls={panel}
          className="flex min-w-0 flex-1 basis-60 items-start gap-2 text-left">
          <ChevronRight className={cn('mt-0.5 size-4 shrink-0 text-muted transition-transform', abierto && 'rotate-90')} aria-hidden />
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-sm font-medium">{p.nombre}{!p.activo && <Badge>Inactivo</Badge>}</span>
            {contacto.length > 0 && <span className="block truncate text-xs text-muted">{contacto.join(', ')}</span>}
          </span>
        </button>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 pl-6 text-sm md:pl-0">
          <Dato label="Proyectos" valor={p.contratos ? `${p.contratos_abiertos} de ${p.contratos} abiertos` : '—'} />
          <Dato label="Recursos" valor={p.recursos_externos || '—'} />
          {p.monto_contratado != null && (
            <Dato label="Pagado" valor={num(p.monto_contratado) > 0 ? `${formatMoney(p.monto_pagado)} de ${formatMoney(p.monto_contratado)}` : '—'} />
          )}
        </dl>
        {gestiona && (
          <div className={ACCIONES_FILA}>
            <IconButton label={`Editar ${p.nombre}`} className="size-8" onClick={onEditar}><Pencil className="size-4" /></IconButton>
            <IconButton label={p.activo ? `Desactivar ${p.nombre}` : `Reactivar ${p.nombre}`} className="size-8" disabled={actualizar.isPending}
              onClick={() => actualizar.mutate({ id: p.id_proveedor, activo: !p.activo }, {
                onSuccess: () => toast.success(p.activo ? 'Proveedor desactivado' : 'Proveedor reactivado'),
              })}>
              <Power className="size-4" />
            </IconButton>
            {!enUso && <IconButton label={`Eliminar ${p.nombre}`} className="size-8 hover:text-danger" onClick={() => setBorrando(true)}><Trash2 className="size-4" /></IconButton>}
          </div>
        )}
      </div>
      {abierto && (
        <div id={panel} className="bg-surface-2/40">
          {p.notas && <p className="border-t border-border px-5 py-2.5 pl-11 text-sm whitespace-pre-line text-muted">{p.notas}</p>}
          <ContratosDeProveedor idProveedor={p.id_proveedor} />
        </div>
      )}
      <ConfirmDialog open={borrando} danger title={`¿Eliminar a ${p.nombre}?`} confirmLabel="Eliminar" loading={eliminar.isPending}
        error={eliminar.error} onClose={() => { setBorrando(false); eliminar.reset() }}
        onConfirm={() => eliminar.mutate(p.id_proveedor, { onSuccess: () => { toast.success('Proveedor eliminado'); setBorrando(false) } })}>
        No tiene contratos, tareas ni recursos externos. Si los tuviera, se desactiva en lugar de eliminarse.
      </ConfirmDialog>
    </li>
  )
}

function ContratosDeProveedor({ idProveedor }: { idProveedor: number }) {
  const q = useContratosProveedor(idProveedor)
  if (q.isPending) return <div className="border-t border-border p-5"><Skeleton className="h-16" /></div>
  if (q.isError) return <div className="border-t border-border"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
  if (q.data.length === 0) return <p className="border-t border-border px-5 py-3 text-sm text-muted">Sin contratos en proyectos que puedas ver.</p>
  const veMontos = q.data.some((c) => c.monto_total != null)
  return (
    <div className="border-t border-border">
      <Table>
        <thead>
          <tr>
            <Th>Proyecto</Th><Th>Sus tareas</Th><Th>Entregables por aprobar</Th>
            {veMontos && <><Th className="text-right">Contrato</Th><Th className="text-right">Pagado</Th></>}
            <Th>Pagos</Th>
          </tr>
        </thead>
        <tbody>
          {q.data.map((c) => (
            <tr key={c.id_contrato}>
              <Td>
                <Link to={`/proyectos/${c.id_proyecto}?tab=proveedores`} className="font-medium hover:text-brand hover:underline">{c.nombre_proyecto}</Link>
                <span className="ml-2"><EstadoBadge value={c.estado_proyecto} /></span>
              </Td>
              <Td className="tabular-nums">
                {c.avance.tareas ? `${c.avance.finalizadas}/${c.avance.tareas}` : '—'}
                {c.avance.vencidas > 0 && <span className="ml-1.5 text-xs font-medium text-danger">{c.avance.vencidas} vencida(s)</span>}
              </Td>
              <Td className="tabular-nums">{c.avance.entregables_pendientes}</Td>
              {veMontos && <>
                <Td className="text-right whitespace-nowrap tabular-nums">{formatMoney(c.monto_total)}</Td>
                <Td className="text-right whitespace-nowrap tabular-nums">
                  {formatMoney(c.monto_pagado)}
                  {num(c.monto_total) > 0 && <span className="block text-xs text-muted">{Math.round((num(c.monto_pagado) / num(c.monto_total)) * 100)} %</span>}
                </Td>
              </>}
              <Td>
                <span className="flex flex-wrap gap-1">
                  {c.pagos.length === 0 ? <span className="text-xs text-muted">Sin programar</span>
                    : c.pagos.map((x) => <span key={x.id_pago} title={x.concepto}><EstadoPagoBadge estado={x.estado} /></span>)}
                </span>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  )
}

function Dato({ label, valor }: { label: string; valor: React.ReactNode }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="font-medium tabular-nums">{valor}</dd></div>
}
