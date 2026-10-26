/** Tiempo en reuniones desde Google Calendar (solo en Mi perfil, de quien inició sesión). */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight, Unplug } from 'lucide-react'
import { useConectarCalendario, useDesconectarCalendario, useEstadoCalendario, useReuniones } from '@/api/hooks'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Card, CardHeader } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { formatNumber, num } from '@/lib/format'

const mesFmt = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' })
const diaFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })

const MENSAJES: Record<string, { ok: boolean; texto: string }> = {
  conectado: { ok: true, texto: 'Google Calendar conectado' },
  cancelado: { ok: false, texto: 'Cancelaste la conexión con Google Calendar' },
  sin_permiso: { ok: false, texto: 'Para calcular tus reuniones hay que permitir ver los eventos de tu calendario' },
  error: { ok: false, texto: 'No se pudo conectar Google Calendar. Intenta de nuevo.' },
}

function mesActual() {
  const h = new Date()
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}`
}
function moverMes(mes: string, delta: number) {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const fecha = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d) }

export function ReunionesCard({ capacidadSemanal }: { capacidadSemanal: number | string }) {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const estado = useEstadoCalendario()
  const conectar = useConectarCalendario()
  const desconectar = useDesconectarCalendario()
  const [mes, setMes] = useState(mesActual)
  const [confirmar, setConfirmar] = useState(false)
  const reuniones = useReuniones(mes, !!estado.data?.conectado)

  // Resultado de la vuelta desde Google (/perfil?calendario=…).
  useEffect(() => {
    const r = params.get('calendario')
    if (!r) return
    const m = MENSAJES[r] ?? MENSAJES.error
    if (m.ok) toast.success(m.texto)
    else toast.error(m.texto)
    setParams((p) => { p.delete('calendario'); return p }, { replace: true })
    void estado.refetch()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Sin cliente OAuth configurado en el servidor, la opción no existe.
  if (estado.isPending || !estado.data?.disponible) return null
  const capacidad = num(capacidadSemanal)
  const [a, m] = mes.split('-').map(Number)
  const etiquetaMes = mesFmt.format(new Date(a, m - 1, 1))

  return (
    <Card>
      <CardHeader title="Tiempo en reuniones" subtitle="Desde tu Google Calendar"
        action={estado.data.conectado && (
          <div className="flex items-center gap-0.5">
            <IconButton label="Mes anterior" className="size-8" onClick={() => setMes((x) => moverMes(x, -1))}><ChevronLeft className="size-4" /></IconButton>
            <IconButton label="Mes siguiente" className="size-8" disabled={mes >= mesActual()} onClick={() => setMes((x) => moverMes(x, 1))}><ChevronRight className="size-4" /></IconButton>
          </div>
        )} />
      <div className="p-5">
        {!estado.data.conectado ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted">Conecta tu calendario para ver aquí cuántas horas pasas en reuniones, igual que en las estadísticas de tiempo de Google Calendar. Solo lectura y solo tú lo ves.</p>
            <Button variant="primary" icon={<CalendarDays className="size-4" />} loading={conectar.isPending} onClick={() => conectar.mutate()}>Conectar Google Calendar</Button>
          </div>
        ) : reuniones.isPending ? <Skeleton className="h-28" />
          : reuniones.error ? <ErrorState error={reuniones.error} onRetry={() => reuniones.refetch()} />
          : (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium tracking-wide text-muted uppercase first-letter:uppercase">{etiquetaMes}</p>
                <p className="mt-1 text-3xl font-semibold text-fg">{formatNumber(reuniones.data.horas, 1)} h <span className="text-base font-normal text-muted">en reuniones</span></p>
                <p className="text-xs text-muted">{reuniones.data.reuniones} {reuniones.data.reuniones === 1 ? 'reunión' : 'reuniones'}</p>
              </div>
              <ul className="space-y-2" aria-label="Horas en reuniones por semana">
                {reuniones.data.semanas.map((s) => {
                  const pct = capacidad > 0 ? Math.min(100, (s.horas / capacidad) * 100) : 0
                  return (
                    <li key={s.inicio} className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-2 text-xs">
                      <span className="text-muted">Sem. {diaFmt.format(fecha(s.inicio)).replace('.', '')}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-brand-soft" title={capacidad ? `${Math.round((s.horas / capacidad) * 100)}% de tu semana de ${formatNumber(capacidad)} h` : undefined}>
                        <span className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="text-right font-medium text-fg tabular-nums">{formatNumber(s.horas, 1)} h</span>
                    </li>
                  )
                })}
              </ul>
              {capacidad > 0 && <p className="text-xs text-muted">La barra es la parte de tu semana de {formatNumber(capacidad)} h.</p>}
              <div className="flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted">
                <span className="truncate">Conectado como {reuniones.data.correo_google}</span>
                <Button size="sm" variant="ghost" icon={<Unplug className="size-3.5" />} onClick={() => setConfirmar(true)}>Desconectar</Button>
              </div>
            </div>
          )}
      </div>
      <ConfirmDialog open={confirmar} title="Desconectar Google Calendar" confirmLabel="Desconectar" loading={desconectar.isPending} error={desconectar.error}
        onClose={() => setConfirmar(false)} onConfirm={() => desconectar.mutate(undefined, { onSuccess: () => { setConfirmar(false); toast.success('Google Calendar desconectado') } })}>
        <p>Se revoca el permiso en Google y la app deja de leer tu calendario. Puedes volver a conectarlo cuando quieras.</p>
      </ConfirmDialog>
    </Card>
  )
}
