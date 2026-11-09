import { useState } from 'react'
import { ChevronLeft, ChevronRight, Clock, Save } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useGuardarHoras, useSemanaHoras } from '@/api/control'
import { Button, IconButton } from '@/components/ui/Button'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { Card, CardHeader, Table, Td, Th } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDate, formatHours, num, todayISO } from '@/lib/format'
import { etiquetaDia, lunesDe, sumarDias } from '@/features/control/comun'

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

/** Registro semanal de horas: una fila por tarea, una columna por día. Lo registrado alimenta las horas reales de
 * cada tarea y el costo ejercido (valor ganado) de su proyecto. */
export function HorasSemana({ idUsuario }: { idUsuario?: number }) {
  const hoy = todayISO()
  const [semana, setSemana] = useState(lunesDe(hoy))
  const q = useSemanaHoras(semana, idUsuario)
  const guardar = useGuardarHoras()
  const toast = useToast()
  // Ediciones pendientes: "id_tarea|fecha" → texto capturado.
  const [cambios, setCambios] = useState<Record<string, string>>({})
  const [ultimaSemana, setUltimaSemana] = useState(semana)
  if (ultimaSemana !== semana) { setUltimaSemana(semana); setCambios({}) }

  const valor = (id: number, fecha: string, original?: string) => cambios[`${id}|${fecha}`] ?? (original && num(original) ? String(num(original)) : '')
  const porDia = (q.data?.dias ?? []).map((d) => (q.data?.filas ?? []).reduce((a, f) => a + (Number(valor(f.id_tarea, d, f.horas[d])) || 0), 0))
  const totales = { porDia, semana: porDia.reduce((a, b) => a + b, 0) }
  const pendientes = Object.keys(cambios).length

  const guardarSemana = () => {
    const celdas = Object.entries(cambios).map(([k, v]) => {
      const [id, fecha] = k.split('|')
      return { id_tarea: Number(id), fecha, horas: Number(v) || 0 }
    })
    guardar.mutate({ id_usuario: idUsuario, celdas }, { onSuccess: () => { toast.success('Horas guardadas'); setCambios({}) } })
  }

  return (
    <Card>
      <CardHeader title="Registro de horas"
        subtitle="Captura lo que trabajaste cada día en cada tarea. Alimenta las horas reales y el costo real del proyecto; no se registra en días futuros."
        action={<div className="flex items-center gap-1">
          <IconButton label="Semana anterior" onClick={() => setSemana(sumarDias(semana, -7))}><ChevronLeft className="size-4" /></IconButton>
          <span className="min-w-36 text-center text-sm font-medium tabular-nums">{etiquetaDia(semana)} – {etiquetaDia(sumarDias(semana, 6))}</span>
          <IconButton label="Semana siguiente" onClick={() => setSemana(sumarDias(semana, 7))} disabled={sumarDias(semana, 7) > hoy}><ChevronRight className="size-4" /></IconButton>
          {semana !== lunesDe(hoy) && <Button size="sm" variant="ghost" onClick={() => setSemana(lunesDe(hoy))}>Hoy</Button>}
        </div>} />
      {q.isPending ? <div className="p-5"><Skeleton className="h-40" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : q.data.filas.length === 0 ? <EmptyState icon={<Clock className="size-6" />} title="Sin tareas en esta semana" description="Aparecen las tareas abiertas (y las vencidas recientes) y las que tienen horas registradas." /> : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Tarea</Th>
                  {q.data.dias.map((d, i) => <Th key={d} className={cn('w-16 text-center', d === hoy && 'text-brand')}>{DIAS[i]}<span className="block font-normal">{d.slice(8)}</span></Th>)}
                  <Th className="text-right">Semana</Th>
                  <Th className="text-right">Total / asignadas</Th>
                </tr>
              </thead>
              <tbody>
                {q.data.filas.map((f) => {
                  const enSemana = q.data.dias.reduce((a, d) => a + (Number(valor(f.id_tarea, d, f.horas[d])) || 0), 0)
                  const registradasFuera = num(f.horas_registradas) - Object.values(f.horas).reduce((a, h) => a + num(h), 0)
                  const total = registradasFuera + enSemana
                  const excede = num(f.horas_asignadas) > 0 && total > num(f.horas_asignadas)
                  return (
                    <tr key={f.id_tarea}>
                      <Td className="max-w-72">
                        <span className="block truncate font-medium" title={f.titulo}>{f.titulo}</span>
                        <span className="block truncate text-xs text-muted">
                          {f.id_proyecto ? <Link to={`/proyectos/${f.id_proyecto}?tarea=${f.id_tarea}`} className="hover:underline">{f.nombre_proyecto}</Link> : f.soporte ? 'Soporte' : 'Tarea recurrente'}
                          {' · '}{f.estado} · vence {formatDate(f.fecha_fin)}
                        </span>
                      </Td>
                      {q.data.dias.map((d) => {
                        const fuera = d > hoy || d < f.fecha_inicio
                        return (
                          <Td key={d} className="px-1 text-center">
                            <input type="number" min={0} max={24} step={0.5} inputMode="decimal" disabled={d > hoy}
                              aria-label={`${f.titulo}, ${d}`} value={valor(f.id_tarea, d, f.horas[d])}
                              onChange={(e) => setCambios({ ...cambios, [`${f.id_tarea}|${d}`]: e.target.value })}
                              className={cn('h-8 w-14 rounded-md border border-border bg-surface px-1 text-center text-sm tabular-nums focus:border-brand focus:outline-none disabled:opacity-40',
                                fuera && d <= hoy && 'bg-surface-2', `${f.id_tarea}|${d}` in cambios && 'border-brand')} />
                          </Td>
                        )
                      })}
                      <Td className="text-right tabular-nums font-medium">{formatHours(enSemana)}</Td>
                      <Td className={cn('text-right whitespace-nowrap tabular-nums', excede ? 'text-danger' : 'text-muted')}>
                        {formatHours(total)} / {formatHours(f.horas_asignadas)}
                      </Td>
                    </tr>
                  )
                })}
                <tr className="font-semibold">
                  <Td>Total del día</Td>
                  {totales.porDia.map((h, i) => <Td key={i} className={cn('text-center tabular-nums', h > 10 && 'text-warn')}>{h ? formatHours(h) : ''}</Td>)}
                  <Td className={cn('text-right tabular-nums', totales.semana > num(q.data.capacidad) && 'text-warn')}>{formatHours(totales.semana)}</Td>
                  <Td className="text-right text-xs font-normal text-muted">Capacidad {formatHours(q.data.capacidad)}</Td>
                </tr>
              </tbody>
            </Table>
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border px-5 py-3">
              <FormError error={guardar.error} />
              {pendientes > 0 && <span className="text-sm text-muted">{pendientes} {pendientes === 1 ? 'cambio sin guardar' : 'cambios sin guardar'}</span>}
              {pendientes > 0 && <Button onClick={() => setCambios({})} disabled={guardar.isPending}>Descartar</Button>}
              <Button variant="primary" icon={<Save className="size-4" />} disabled={!pendientes} loading={guardar.isPending} onClick={guardarSemana}>Guardar horas</Button>
            </div>
          </>
        )}
    </Card>
  )
}
