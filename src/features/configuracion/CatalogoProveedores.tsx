import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, ChevronDown, Mail, Pencil, Phone, Plus, Power, Search, Trash2, Users } from 'lucide-react'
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

const sinAcentos = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Catálogo de proveedores externos (sección de Configuración), con sus contratos en los proyectos visibles. */
export function CatalogoProveedores() {
  const q = useProveedores()
  const { gestionaEquipo } = usePermisos()
  const [form, setForm] = useState<{ proveedor?: Proveedor } | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [verInactivos, setVerInactivos] = useState(false)
  const [abierto, setAbierto] = useState<number | null>(null)

  const texto = sinAcentos(busqueda.trim())
  const lista = (q.data ?? []).filter((p) => (verInactivos || p.activo) && (!texto || sinAcentos(`${p.nombre} ${p.contacto_nombre ?? ''}`).includes(texto)))
  const inactivos = (q.data ?? []).filter((p) => !p.activo).length

  return (
    <>
      {gestionaEquipo && (
        <div className="mb-4 flex justify-end">
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm({})}>Nuevo proveedor</Button>
        </div>
      )}

      {q.isPending ? <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
        : q.isError ? <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
        : q.data.length === 0 ? (
          <Card>
            <EmptyState icon={<Building2 className="size-6" />} title="Aún no hay proveedores"
              description="Regístralos para agregarlos a proyectos con su contrato, asignarles tareas y ligar a sus recursos externos."
              action={gestionaEquipo && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm({})}>Nuevo proveedor</Button>} />
          </Card>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="relative w-full max-w-sm">
                <span className="sr-only">Buscar proveedor</span>
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre o contacto…"
                  className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm placeholder:text-muted focus:border-brand focus:outline-none" />
              </label>
              {inactivos > 0 && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
                  <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} />
                  Ver inactivos ({inactivos})
                </label>
              )}
            </div>
            {lista.length === 0 ? <p className="text-sm text-muted">Ningún proveedor coincide con la búsqueda.</p>
              : lista.map((p) => (
                <FilaProveedor key={p.id_proveedor} proveedor={p} gestiona={gestionaEquipo} abierto={abierto === p.id_proveedor}
                  onAlternar={() => setAbierto((x) => (x === p.id_proveedor ? null : p.id_proveedor))} onEditar={() => setForm({ proveedor: p })} />
              ))}
          </div>
        )}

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

  return (
    <Card className={cn(!p.activo && 'opacity-75')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
        <button type="button" onClick={onAlternar} aria-expanded={abierto} aria-controls={panel}
          className="flex min-w-0 flex-1 basis-64 items-center gap-3 text-left">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-info"><Building2 className="size-4" aria-hidden /></span>
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2 font-medium">{p.nombre}{!p.activo && <Badge>Inactivo</Badge>}</span>
            <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
              {p.contacto_nombre && <span>{p.contacto_nombre}</span>}
              {p.contacto_correo && <span className="inline-flex items-center gap-1"><Mail className="size-3" aria-hidden />{p.contacto_correo}</span>}
              {p.contacto_telefono && <span className="inline-flex items-center gap-1"><Phone className="size-3" aria-hidden />{p.contacto_telefono}</span>}
            </span>
          </span>
        </button>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Dato label="Proyectos" valor={`${p.contratos_abiertos} abiertos · ${p.contratos} total`} />
          <Dato label="Recursos externos" valor={<span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden />{p.recursos_externos}</span>} />
          {p.monto_contratado != null && <Dato label="Contratado" valor={formatMoney(p.monto_contratado)} />}
          {p.monto_pagado != null && <Dato label="Pagado" valor={formatMoney(p.monto_pagado)} />}
        </dl>
        <div className="flex items-center gap-1">
          {gestiona && <>
            <IconButton label="Editar" className="size-8" onClick={onEditar}><Pencil className="size-4" /></IconButton>
            <IconButton label={p.activo ? 'Desactivar' : 'Reactivar'} className="size-8" disabled={actualizar.isPending}
              onClick={() => actualizar.mutate({ id: p.id_proveedor, activo: !p.activo }, {
                onSuccess: () => toast.success(p.activo ? 'Proveedor desactivado' : 'Proveedor reactivado'),
              })}>
              <Power className="size-4" />
            </IconButton>
            {!enUso && <IconButton label="Eliminar" className="size-8 hover:text-danger" onClick={() => setBorrando(true)}><Trash2 className="size-4" /></IconButton>}
          </>}
          <IconButton label={abierto ? 'Ocultar contratos' : 'Ver contratos'} className="size-8" onClick={onAlternar}>
            <ChevronDown className={cn('size-4 transition-transform', abierto && 'rotate-180')} />
          </IconButton>
        </div>
      </div>
      {p.notas && abierto && <p className="border-t border-border px-5 py-2.5 text-sm whitespace-pre-line text-muted">{p.notas}</p>}
      {abierto && <div id={panel}><ContratosDeProveedor idProveedor={p.id_proveedor} /></div>}
      <ConfirmDialog open={borrando} danger title={`¿Eliminar a ${p.nombre}?`} confirmLabel="Eliminar" loading={eliminar.isPending}
        error={eliminar.error} onClose={() => { setBorrando(false); eliminar.reset() }}
        onConfirm={() => eliminar.mutate(p.id_proveedor, { onSuccess: () => { toast.success('Proveedor eliminado'); setBorrando(false) } })}>
        No tiene contratos, tareas ni recursos externos. Si los tuviera, se desactiva en lugar de eliminarse.
      </ConfirmDialog>
    </Card>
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
