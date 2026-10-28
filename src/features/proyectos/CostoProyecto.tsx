import { Link } from 'react-router-dom'
import { Calculator, Info } from 'lucide-react'
import { useCostoProyecto } from '@/api/hooks'
import { ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Card, CardHeader, Table, Td, Th } from '@/components/ui/Layout'
import { formatHours, formatMoney as dinero, num } from '@/lib/format'

/** Costo calculado al momento por el backend: horas de las tareas por colaborador × su costo por hora (ejercido: las
 * horas registradas), más los contratos de proveedores (ejercido = lo pagado) y los gastos (ejercido = los pagados).
 * Los montos, solo para Gerente o Administrador. */
export function CostoProyectoCard({ idProyecto, conjunto }: { idProyecto: number; conjunto: boolean }) {
  const q = useCostoProyecto(idProyecto)

  return (
    <Card>
      <CardHeader title="Costo del proyecto"
        subtitle={`Horas de cada colaborador${conjunto ? ' en todos los subproyectos' : ''} más contratos y gastos; lo ejercido sale del registro de horas.`} />
      {q.isPending ? <div className="space-y-3 p-5"><Skeleton className="h-16" /><Skeleton className="h-32" /></div>
        : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : (() => {
          const c = q.data
          const maxEtapa = Math.max(...c.por_etapa.map((e) => num(e.horas_planeadas)), 0)
          const etapas = c.por_etapa.filter((e) => num(e.horas_planeadas) > 0)
          return (
            <>
              <dl className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-4">
                <Kpi label="Horas planeadas" valor={formatHours(c.horas_planeadas)} nota="Todas las tareas" />
                <Kpi label="Horas ejercidas" valor={formatHours(c.horas_ejercidas)} nota="Registro de horas" />
                {c.ve_montos && (c.contratos.length > 0 || num(c.monto_gastos) > 0 ? <>
                  <Kpi label="Costo total planeado" valor={dinero(c.monto_total_planeado)} nota={`Horas ${dinero(c.monto_planeado)} + contratos ${dinero(c.monto_contratos)} + gastos ${dinero(c.monto_gastos)}`} destacado />
                  <Kpi label="Costo total ejercido" valor={dinero(c.monto_total_ejercido)} nota={`Horas ${dinero(c.monto_ejercido)} + pagos ${dinero(c.monto_contratos_pagado)} + gastos ${dinero(c.monto_gastos_pagado)}`} />
                </> : <>
                  <Kpi label="Costo planeado" valor={dinero(c.monto_planeado)} destacado />
                  <Kpi label="Costo ejercido" valor={dinero(c.monto_ejercido)} />
                </>)}
              </dl>
              {c.ve_montos && c.personas_sin_tarifa > 0 && (
                <p className="flex items-start gap-1.5 border-b border-border bg-warn-soft px-5 py-2 text-xs text-warn">
                  <Info className="mt-px size-3.5 shrink-0" aria-hidden />
                  {c.personas_sin_tarifa === 1 ? '1 persona con horas no tiene' : `${c.personas_sin_tarifa} personas con horas no tienen`} costo por hora: sus horas cuentan, su monto no. Defínelo en su ficha de Equipo.
                </p>
              )}
              {c.por_colaborador.length === 0 ? (
                <p className="flex items-center gap-2 p-5 text-sm text-muted"><Calculator className="size-4" aria-hidden />Sin tareas ni recursos asignados todavía{c.contratos.length ? ' (solo cuentan los contratos)' : ': el costo es cero'}.</p>
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>Colaborador</Th><Th className="text-right">Tareas</Th><Th className="text-right">Planeadas</Th><Th className="text-right">Ejercidas</Th>
                      {c.ve_montos && <><Th className="text-right">Costo/h</Th><Th className="text-right">Costo planeado</Th></>}
                    </tr>
                  </thead>
                  <tbody>
                    {c.por_colaborador.map((p) => (
                      <tr key={p.id_usuario}>
                        <Td>
                          <Link to={`/equipo/${p.id_usuario}`} className="font-medium whitespace-nowrap hover:text-brand hover:underline">{p.nombre}</Link>
                          {p.tipo_recurso === 'Externo' && <span className="ml-1.5 text-xs text-muted">Externo</span>}
                          {p.asignado && p.num_tareas === 0 && <span className="ml-1.5 text-xs text-muted">· asignado, sin tareas</span>}
                        </Td>
                        <Td className="text-right tabular-nums text-muted">{p.num_tareas}</Td>
                        <Td className="text-right whitespace-nowrap tabular-nums">{formatHours(p.horas_planeadas)}</Td>
                        <Td className="text-right whitespace-nowrap tabular-nums text-muted">{formatHours(p.horas_ejercidas)}</Td>
                        {c.ve_montos && <>
                          <Td className="text-right whitespace-nowrap tabular-nums text-muted">{dinero(p.costo_hora)}</Td>
                          <Td className="text-right whitespace-nowrap tabular-nums">{dinero(p.monto_planeado)}</Td>
                        </>}
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
              {c.contratos.length > 0 && (
                <div className="border-t border-border p-5">
                  <h3 className="mb-3 text-xs font-medium tracking-wide text-muted uppercase">Contratos de proveedores</h3>
                  <ul className="space-y-1.5 text-sm">
                    {c.contratos.map((k) => (
                      <li key={k.nombre_proveedor} className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span>{k.nombre_proveedor}</span>
                        <span className="tabular-nums text-muted">
                          {c.ve_montos ? <>{dinero(k.monto_total)} · pagado {dinero(k.monto_pagado)}</> : 'Monto visible para Gerentes y Administrador'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {etapas.length > 0 && (
                <div className="border-t border-border p-5">
                  <h3 className="mb-3 text-xs font-medium tracking-wide text-muted uppercase">Por etapa</h3>
                  <ul className="space-y-2.5">
                    {etapas.map((e) => (
                      <li key={`${e.id_proyecto}-${e.id_etapa}`} className="grid items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(0,14rem)_1fr_auto]">
                        <span className="truncate" title={e.nombre}>{e.nombre}</span>
                        <span className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                          <span className="block h-full rounded-full bg-brand" style={{ width: `${maxEtapa ? (num(e.horas_planeadas) / maxEtapa) * 100 : 0}%` }} />
                        </span>
                        <span className="text-right whitespace-nowrap tabular-nums text-muted">
                          {formatHours(e.horas_planeadas)}{c.ve_montos && ` · ${dinero(e.monto_planeado)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )
        })()}
    </Card>
  )
}

function Kpi({ label, valor, nota, destacado }: { label: string; valor: string; nota?: string; destacado?: boolean }) {
  return (
    <div className="bg-surface px-5 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={destacado ? 'mt-0.5 text-lg font-semibold tabular-nums text-brand' : 'mt-0.5 text-lg font-semibold tabular-nums'}>{valor}</dd>
      {nota && <dd className="text-xs text-muted">{nota}</dd>}
    </div>
  )
}
