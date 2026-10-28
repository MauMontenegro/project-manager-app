import { useState } from 'react'
import { Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
import {
  useEliminarGasto, useFijarPresupuesto, useFlujoCaja, useGastos, useGuardarGasto, usePresupuesto, useValorGanado,
} from '@/api/control'
import { usePermisos } from '@/auth/AuthProvider'
import { Badge, SemaforoBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { SelectField, TextField } from '@/components/ui/Field'
import { Card, CardHeader, Table, Td, Th } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { CostoProyectoCard } from '@/features/proyectos/CostoProyecto'
import { Columnas, Leyenda, Lineas } from '@/features/reportes/graficas'
import { emptyToNull, formatDate, formatMoney as dinero, formatNumber, num, todayISO } from '@/lib/format'
import { CATEGORIAS_GASTO, ESTADOS_FINALES, type CategoriaGasto, type Gasto, type ProyectoDetalle } from '@/types/api'
import { etiquetaDia, etiquetaMes, Kpi, serie, tonoIndice } from './comun'

/** Finanzas del proyecto: valor ganado (curva S), presupuesto por partida, flujo de caja, gastos y costo por persona. */
export function FinanzasTab({ p }: { p: ProyectoDetalle }) {
  const { veCostos, gestionaProyecto } = usePermisos()
  const gestiona = veCostos && gestionaProyecto(p) && !ESTADOS_FINALES.includes(p.estado_proyecto)
  return (
    <div className="space-y-6">
      <ValorGanadoCard idProyecto={p.id_proyecto} />
      {veCostos && <>
        <PresupuestoCard p={p} gestiona={gestiona} />
        <FlujoCajaCard idProyecto={p.id_proyecto} />
        <GastosCard idProyecto={p.id_proyecto} gestiona={gestiona} />
      </>}
      <CostoProyectoCard idProyecto={p.id_proyecto} conjunto={p.es_conjunto} />
    </div>
  )
}

function ValorGanadoCard({ idProyecto }: { idProyecto: number }) {
  const q = useValorGanado(idProyecto)
  if (q.isPending) return <Card className="p-5"><Skeleton className="h-64" /></Card>
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
  const v = q.data
  const fmt = (x: string | null) => (x === null ? '—' : v.unidad === '$' ? dinero(x) : `${formatNumber(x, 1)} %`)
  const indice = (x: string | null) => (x === null ? '—' : formatNumber(x, 2))
  const m = serie(
    v.curva.map((c) => etiquetaDia(c.fecha)),
    [
      { etiqueta: 'Planeado (PV)', color: 'var(--series-1)', valores: v.curva.map((c) => num(c.pv)) },
      { etiqueta: 'Ganado (EV)', color: 'var(--series-3)', valores: v.curva.map((c) => (c.ev === null ? null : num(c.ev))) },
      { etiqueta: 'Costo real (AC)', color: 'var(--series-2)', valores: v.curva.map((c) => (c.ac === null ? null : num(c.ac))) },
    ],
    v.unidad, 'Valor',
  )
  return (
    <Card>
      <CardHeader title="Valor ganado"
        subtitle={`Contra ${v.con_presupuesto ? 'el presupuesto aprobado' : 'el costo planeado (sin presupuesto en dinero)'}${v.unidad === '%' ? ', en % del total (los montos los ven Gerente y Administrador)' : ''}.`}
        action={v.semaforo_costo ? <SemaforoBadge value={v.semaforo_costo} /> : <Badge>Sin medir</Badge>} />
      <dl className="grid grid-cols-2 gap-px border-y border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Presupuesto (BAC)" valor={fmt(v.bac)} />
        <Kpi label="Planeado a hoy (PV)" valor={fmt(v.pv)} nota={`${formatNumber(v.avance_esperado, 0)} % esperado`} />
        <Kpi label="Ganado (EV)" valor={fmt(v.ev)} nota={`${formatNumber(v.avance_real, 0)} % de avance`} />
        <Kpi label="Costo real (AC)" valor={fmt(v.ac)} />
        <Kpi label="CPI · SPI" valor={<><span className={tonoClase(tonoIndice(v.cpi === null ? null : num(v.cpi)))}>{indice(v.cpi)}</span> · <span className={tonoClase(tonoIndice(v.spi === null ? null : num(v.spi)))}>{indice(v.spi)}</span></>}
          nota="Costo · plazo (1 = en plan)" />
        <Kpi label="Estimado al terminar (EAC)" valor={fmt(v.eac)}
          nota={v.vac !== null ? <>Variación {fmt(v.vac)}{v.tcpi !== null && ` · TCPI ${indice(v.tcpi)}`}</> : 'Sin costo real todavía'}
          tono={v.vac !== null && num(v.vac) < 0 ? 'danger' : undefined} />
      </dl>
      {v.semaforo_costo_motivo && <p className="border-b border-border px-5 py-2 text-xs text-muted">{v.semaforo_costo_motivo}</p>}
      {v.curva.length > 1 ? (
        <div className="p-5">
          <Leyenda series={m.series} />
          <Lineas m={m} />
          <p className="mt-2 text-xs text-muted">
            EV debajo de PV: atraso. AC arriba de EV: se gasta más de lo que se avanza. Iniciada cuenta 50 % y finalizada 100 % del peso de cada tarea.
          </p>
        </div>
      ) : <p className="p-5 text-sm text-muted">Sin fechas suficientes para la curva.</p>}
    </Card>
  )
}

const tonoClase = (t?: 'ok' | 'warn' | 'danger') => (t ? { ok: 'text-ok', warn: 'text-warn', danger: 'text-danger' }[t] : undefined)

function PresupuestoCard({ p, gestiona }: { p: ProyectoDetalle; gestiona: boolean }) {
  const q = usePresupuesto(p.id_proyecto)
  const [editando, setEditando] = useState(false)
  const subproyecto = p.id_proyecto_padre !== null
  return (
    <Card>
      <CardHeader title="Presupuesto"
        subtitle={subproyecto ? 'El presupuesto en dinero se define en el proyecto conjunto; aquí ves lo planeado y ejercido de este departamento.'
          : 'Por partida: aprobado, planeado (tareas × tarifa, contratos y gastos) y ejercido a hoy (horas registradas, pagos devengados y gastos).'}
        action={gestiona && !subproyecto && <Button size="sm" icon={<Pencil className="size-4" />} onClick={() => setEditando(true)}>Editar</Button>} />
      {q.isPending ? <div className="p-5"><Skeleton className="h-24" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <Table>
          <thead><tr><Th>Partida</Th><Th className="text-right">Aprobado</Th><Th className="text-right">Planeado</Th><Th className="text-right">Ejercido</Th><Th>Consumo</Th></tr></thead>
          <tbody>
            {q.data.partidas.map((x) => {
              const base = x.presupuesto !== null ? num(x.presupuesto) : num(x.planeado)
              const consumo = base > 0 ? (num(x.ejercido) / base) * 100 : 0
              return (
                <tr key={x.partida}>
                  <Td className="font-medium">{x.partida}</Td>
                  <Td className="text-right tabular-nums">{x.presupuesto !== null ? dinero(x.presupuesto) : <span className="text-muted">—</span>}</Td>
                  <Td className={`text-right tabular-nums ${x.presupuesto !== null && num(x.planeado) > num(x.presupuesto) ? 'text-danger' : ''}`}>{dinero(x.planeado)}</Td>
                  <Td className="text-right tabular-nums">{dinero(x.ejercido)}</Td>
                  <Td className="w-40">
                    <span className="flex items-center gap-2">
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                        <span className={`block h-full rounded-full ${consumo > 100 ? 'bg-danger' : 'bg-brand'}`} style={{ width: `${Math.min(consumo, 100)}%` }} />
                      </span>
                      <span className="w-10 text-right text-xs tabular-nums text-muted">{Math.round(consumo)} %</span>
                    </span>
                  </Td>
                </tr>
              )
            })}
            <tr className="font-semibold">
              <Td>Total</Td>
              <Td className="text-right tabular-nums">{q.data.presupuesto_total !== null ? dinero(q.data.presupuesto_total) : '—'}</Td>
              <Td className="text-right tabular-nums">{dinero(q.data.partidas.reduce((a, x) => a + num(x.planeado), 0))}</Td>
              <Td className="text-right tabular-nums">{dinero(q.data.partidas.reduce((a, x) => a + num(x.ejercido), 0))}</Td>
              <Td />
            </tr>
          </tbody>
        </Table>
      )}
      {editando && q.data && <PresupuestoModal idProyecto={p.id_proyecto} actual={q.data} onClose={() => setEditando(false)} />}
    </Card>
  )
}

function PresupuestoModal({ idProyecto, actual, onClose }: { idProyecto: number; actual: { presupuesto_mano_obra: string | null; presupuesto_proveedores: string | null; presupuesto_otros: string | null }; onClose: () => void }) {
  const toast = useToast()
  const fijar = useFijarPresupuesto(idProyecto)
  const [v, setV] = useState({
    presupuesto_mano_obra: actual.presupuesto_mano_obra ?? '', presupuesto_proveedores: actual.presupuesto_proveedores ?? '',
    presupuesto_otros: actual.presupuesto_otros ?? '',
  })
  const a = (s: string) => (s.trim() === '' ? null : Number(s))
  return (
    <Modal open onClose={onClose} title="Presupuesto del proyecto" description="Vacío = sin definir. Es la base (BAC) del valor ganado y del semáforo de costo."
      footer={<>
        <Button onClick={onClose} disabled={fijar.isPending}>Cancelar</Button>
        <Button variant="primary" loading={fijar.isPending} onClick={() => fijar.mutate(
          { presupuesto_mano_obra: a(v.presupuesto_mano_obra), presupuesto_proveedores: a(v.presupuesto_proveedores), presupuesto_otros: a(v.presupuesto_otros) },
          { onSuccess: () => { toast.success('Presupuesto actualizado'); onClose() } },
        )}>Guardar</Button>
      </>}>
      <div className="space-y-4">
        <TextField label="Mano de obra" type="number" min={0} step="0.01" value={v.presupuesto_mano_obra} onChange={(e) => setV({ ...v, presupuesto_mano_obra: e.target.value })} hint="Horas del equipo interno × su costo por hora" />
        <TextField label="Proveedores" type="number" min={0} step="0.01" value={v.presupuesto_proveedores} onChange={(e) => setV({ ...v, presupuesto_proveedores: e.target.value })} hint="Contratos de proveedores externos" />
        <TextField label="Otros (licencias, infraestructura, servicios)" type="number" min={0} step="0.01" value={v.presupuesto_otros} onChange={(e) => setV({ ...v, presupuesto_otros: e.target.value })} />
        <FormError error={fijar.error} />
      </div>
    </Modal>
  )
}

function FlujoCajaCard({ idProyecto }: { idProyecto: number }) {
  const q = useFlujoCaja(idProyecto)
  if (q.isPending) return <Card className="p-5"><Skeleton className="h-56" /></Card>
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
  const meses = q.data.meses
  const etiquetas = meses.map((x) => etiquetaMes(x.mes))
  const plan = (x: (typeof meses)[number]) => num(x.plan_mano_obra) + num(x.plan_proveedores) + num(x.plan_gastos)
  const real = (x: (typeof meses)[number]) => num(x.real_mano_obra) + num(x.real_proveedores) + num(x.real_gastos)
  const mensual = serie(etiquetas, [
    { etiqueta: 'Planeado', color: 'var(--series-1)', valores: meses.map(plan) },
    { etiqueta: 'Real', color: 'var(--series-2)', valores: meses.map(real) },
  ], '$', 'Monto')
  const presupuesto = q.data.presupuesto_total !== null ? num(q.data.presupuesto_total) : null
  const acumulado = serie(etiquetas, [
    { etiqueta: 'Planeado acumulado', color: 'var(--series-1)', valores: meses.map((x) => num(x.plan_acumulado)) },
    { etiqueta: 'Real acumulado', color: 'var(--series-2)', valores: meses.map((x) => num(x.real_acumulado)) },
    ...(presupuesto !== null ? [{ etiqueta: 'Presupuesto', color: 'var(--series-otros)', valores: meses.map(() => presupuesto) }] : []),
  ], '$', 'Acumulado')
  return (
    <Card>
      <CardHeader title="Flujo de caja" subtitle="Por mes: mano de obra (tareas repartidas en sus días; real, horas registradas), pagos a proveedores y gastos." />
      {meses.length === 0 ? <p className="p-5 text-sm text-muted">Sin movimientos todavía.</p> : (
        <div className="grid gap-6 p-5 lg:grid-cols-2">
          <div><h3 className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Mensual</h3><Leyenda series={mensual.series} /><Columnas m={mensual} /></div>
          <div><h3 className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Acumulado</h3><Leyenda series={acumulado.series} /><Lineas m={acumulado} /></div>
        </div>
      )}
    </Card>
  )
}

function GastosCard({ idProyecto, gestiona }: { idProyecto: number; gestiona: boolean }) {
  const q = useGastos(idProyecto)
  const eliminar = useEliminarGasto(idProyecto)
  const toast = useToast()
  const [editando, setEditando] = useState<Gasto | 'nuevo' | null>(null)
  const [borrando, setBorrando] = useState<Gasto | null>(null)
  return (
    <Card>
      <CardHeader title="Gastos" subtitle="Licencias, infraestructura y servicios que no son horas ni contratos de proveedores."
        action={gestiona && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditando('nuevo')}>Agregar gasto</Button>} />
      {q.isPending ? <div className="p-5"><Skeleton className="h-20" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : q.data.length === 0 ? <EmptyState icon={<Receipt className="size-6" />} title="Sin gastos registrados" /> : (
          <Table>
            <thead><tr><Th>Concepto</Th><Th>Categoría</Th><Th>Fecha</Th><Th className="text-right">Monto</Th><Th>Estado</Th>{gestiona && <Th />}</tr></thead>
            <tbody>
              {q.data.map((g) => (
                <tr key={g.id_gasto}>
                  <Td className="font-medium">{g.concepto}</Td>
                  <Td>{g.categoria}</Td>
                  <Td className="whitespace-nowrap">{formatDate(g.fecha)}</Td>
                  <Td className="text-right tabular-nums">{dinero(g.monto)}</Td>
                  <Td>{g.pagado ? <Badge tone="ok">Pagado</Badge> : <Badge tone="warn">Comprometido</Badge>}</Td>
                  {gestiona && (
                    <Td className="text-right whitespace-nowrap">
                      <IconButton label="Editar gasto" onClick={() => setEditando(g)}><Pencil className="size-4" /></IconButton>
                      <IconButton label="Eliminar gasto" onClick={() => setBorrando(g)}><Trash2 className="size-4" /></IconButton>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      {editando && <GastoModal idProyecto={idProyecto} gasto={editando === 'nuevo' ? undefined : editando} onClose={() => setEditando(null)} />}
      <ConfirmDialog open={!!borrando} title="Eliminar gasto" danger confirmLabel="Eliminar" loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrando(null)}
        onConfirm={() => borrando && eliminar.mutate(borrando.id_gasto, { onSuccess: () => { toast.success('Gasto eliminado'); setBorrando(null) } })}>
        <p>Se eliminará «{borrando?.concepto}».</p>
      </ConfirmDialog>
    </Card>
  )
}

function GastoModal({ idProyecto, gasto, onClose }: { idProyecto: number; gasto?: Gasto; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarGasto(idProyecto)
  const [concepto, setConcepto] = useState(gasto?.concepto ?? '')
  const [categoria, setCategoria] = useState<CategoriaGasto>(gasto?.categoria ?? 'Licencias')
  const [monto, setMonto] = useState(gasto?.monto ?? '')
  const [fecha, setFecha] = useState(gasto?.fecha ?? todayISO())
  const [pagado, setPagado] = useState(gasto?.pagado ?? false)
  const [nota, setNota] = useState(gasto?.nota ?? '')
  const valido = concepto.trim() && Number(monto) > 0 && fecha
  return (
    <Modal open onClose={onClose} title={gasto ? 'Editar gasto' : 'Nuevo gasto'}
      footer={<>
        <Button onClick={onClose} disabled={guardar.isPending}>Cancelar</Button>
        <Button variant="primary" disabled={!valido} loading={guardar.isPending} onClick={() => guardar.mutate(
          { id_gasto: gasto?.id_gasto, concepto: concepto.trim(), categoria, monto: Number(monto), fecha, pagado, nota: emptyToNull(nota.trim()) },
          { onSuccess: () => { toast.success(gasto ? 'Gasto actualizado' : 'Gasto agregado'); onClose() } },
        )}>{gasto ? 'Guardar' : 'Agregar'}</Button>
      </>}>
      <div className="space-y-4">
        <TextField label="Concepto" required data-autofocus value={concepto} onChange={(e) => setConcepto(e.target.value)} maxLength={200} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaGasto)}>
            {CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}
          </SelectField>
          <TextField label="Monto" required type="number" min={0} step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Fecha" required type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          <SelectField label="Estado" value={pagado ? 'si' : 'no'} onChange={(e) => setPagado(e.target.value === 'si')}>
            <option value="no">Comprometido</option><option value="si">Pagado</option>
          </SelectField>
        </div>
        <TextField label="Nota" value={nota} onChange={(e) => setNota(e.target.value)} />
        <FormError error={guardar.error} />
      </div>
    </Modal>
  )
}
