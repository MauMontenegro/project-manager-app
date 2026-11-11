/** Envíos de reportes a Google Chat: enviar ya, programar y (Administrador) registrar los espacios. */
import { useState } from 'react'
import { CalendarClock, CheckCircle2, MessageSquare, Pause, Pencil, Play, Plus, Send, Trash2, XCircle } from 'lucide-react'
import {
  useActualizarEnvio, useCanalesChat, useCrearCanalChat, useCrearEnvio, useEliminarCanalChat, useEliminarEnvio, useEnviarAhora,
  useEnviarProgramado, useEnvios, useProbarCanalChat,
} from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { SelectField, TextField } from '@/components/ui/Field'
import { Card, CardHeader } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'
import type { DashboardReporte, EnvioIn, EnvioReporte, FrecuenciaEnvio, ResultadoEnvio } from '@/types/api'

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

function avisar(toast: ReturnType<typeof useToast>, r: ResultadoEnvio) {
  if (r.enviado) toast.success(`Informe PDF enviado a Google Chat (${r.widgets} widgets)`)
  else toast.error(r.error ?? 'No se pudo enviar')
}

function SinCanales() {
  const { alcanceTotal } = usePermisos()
  return (
    <EmptyState icon={<MessageSquare className="size-6" />} title="Aún no hay espacios de Google Chat"
      description={alcanceTotal ? 'Registra el webhook de tu espacio en la pestaña «Envíos a Google Chat».' : 'Pide al Administrador o al Director que registre el espacio de Google Chat del grupo.'} />
  )
}

// ---------- Enviar ya ----------
export function EnviarAhoraModal({ dashboard, onClose, onProgramar }: {
  dashboard: DashboardReporte; onClose: () => void; onProgramar: (id_canal: number) => void
}) {
  const toast = useToast()
  const canales = useCanalesChat()
  const enviar = useEnviarAhora()
  const [canal, setCanal] = useState<number | null>(null)
  const idCanal = canal ?? canales.data?.[0]?.id_canal ?? null
  return (
    <Modal open onClose={onClose} title="Enviar informe a Google Chat" description={`«${dashboard.nombre}» completo, como informe PDF.`} size="sm"
      footer={canales.data?.length ? (
        <>
          <Button icon={<CalendarClock className="size-4" />} onClick={() => idCanal && onProgramar(idCanal)}>Programar…</Button>
          <Button variant="primary" icon={<Send className="size-4" />} loading={enviar.isPending} disabled={!idCanal}
            onClick={() => idCanal && enviar.mutate({ id_dashboard: dashboard.id_dashboard, id_canal: idCanal }, {
              onSuccess: (r) => { avisar(toast, r); if (r.enviado) onClose() },
            })}>
            Enviar ahora
          </Button>
        </>
      ) : <Button onClick={onClose}>Cerrar</Button>}>
      {canales.isPending ? <Skeleton className="h-24" /> : !canales.data?.length ? <SinCanales /> : (
        <div className="space-y-4">
          <SelectField label="Espacio" value={idCanal ?? ''} onChange={(e) => setCanal(Number(e.target.value))}>
            {canales.data.map((c) => <option key={c.id_canal} value={c.id_canal}>{c.nombre}</option>)}
          </SelectField>
          <p className="rounded-lg bg-surface-2/60 px-3 py-2.5 text-sm text-muted">
            Se genera el PDF con sus <span className="font-medium text-fg">{dashboard.widgets.length} widgets</span>, en el mismo orden y tamaño
            que el tablero, con sus filtros guardados y tus permisos. Al espacio llega una tarjeta con los indicadores y el botón para descargarlo.
          </p>
          <FormError error={enviar.error} />
        </div>
      )}
    </Modal>
  )
}

// ---------- Programar ----------
export interface BorradorEnvio extends Partial<EnvioIn> { id_envio?: number }

export function EnvioFormModal({ inicial, dashboards, onClose }: { inicial: BorradorEnvio; dashboards: DashboardReporte[]; onClose: () => void }) {
  const toast = useToast()
  const canales = useCanalesChat()
  const crear = useCrearEnvio()
  const actualizar = useActualizarEnvio()
  const [e, setE] = useState<EnvioIn>({
    nombre: '', id_dashboard: dashboards[0]?.id_dashboard ?? 0, id_canal: 0, frecuencia: 'Diaria', hora: '08:00',
    dias_semana: [0, 1, 2, 3, 4], dia_mes: 1, activo: true, ...inicial,
  })
  const idCanal = e.id_canal || canales.data?.[0]?.id_canal || 0
  const dashboard = dashboards.find((d) => d.id_dashboard === e.id_dashboard)
  const nombre = e.nombre || (dashboard ? `${dashboard.nombre} · ${e.frecuencia.toLowerCase()}` : '')
  const mutacion = inicial.id_envio ? actualizar : crear
  const problema = !idCanal ? 'Elige un espacio' : e.frecuencia !== 'Mensual' && !e.dias_semana.length ? 'Elige al menos un día' : null

  const cambiarFrecuencia = (f: FrecuenciaEnvio) => setE({
    ...e, frecuencia: f,
    dias_semana: f === 'Diaria' ? [0, 1, 2, 3, 4] : f === 'Semanal' ? [e.dias_semana[0] ?? 0] : e.dias_semana,
  })
  const alternarDia = (d: number) => setE({
    ...e, dias_semana: e.frecuencia === 'Semanal' && e.dias_semana.length === 1 && !e.dias_semana.includes(d)
      ? [d] : e.dias_semana.includes(d) ? e.dias_semana.filter((x) => x !== d) : [...e.dias_semana, d].sort(),
  })
  const guardar = (ev: React.FormEvent) => {
    ev.preventDefault()
    const cuerpo = { ...e, nombre: nombre.trim(), id_canal: idCanal, dia_mes: e.frecuencia === 'Mensual' ? e.dia_mes : null }
    const opciones = { onSuccess: () => { toast.success(inicial.id_envio ? 'Envío actualizado' : 'Envío programado'); onClose() } }
    if (inicial.id_envio) actualizar.mutate({ id: inicial.id_envio, ...cuerpo }, opciones)
    else crear.mutate(cuerpo, opciones)
  }

  return (
    <Modal open onClose={onClose} title={inicial.id_envio ? 'Editar envío programado' : 'Programar envío'} size="md"
      description="Un informe PDF del dashboard completo, con tus permisos: un Gerente solo comparte la información de su departamento."
      footer={canales.data?.length ? (
        <>
          {problema && <p className="mr-auto self-center text-xs text-danger">{problema}</p>}
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="envio-form" loading={mutacion.isPending} disabled={!!problema}>Guardar</Button>
        </>
      ) : <Button onClick={onClose}>Cerrar</Button>}>
      {canales.isPending ? <Skeleton className="h-40" /> : !canales.data?.length ? <SinCanales /> : (
        <form id="envio-form" onSubmit={guardar} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Dashboard" value={e.id_dashboard} onChange={(ev) => setE({ ...e, id_dashboard: Number(ev.target.value) })}>
              {dashboards.map((d) => <option key={d.id_dashboard} value={d.id_dashboard}>{d.es_plantilla ? `Plantilla: ${d.nombre}` : d.nombre}</option>)}
            </SelectField>
            <SelectField label="Espacio de Google Chat" value={idCanal} onChange={(ev) => setE({ ...e, id_canal: Number(ev.target.value) })}>
              {canales.data.map((c) => <option key={c.id_canal} value={c.id_canal}>{c.nombre}</option>)}
            </SelectField>
          </div>
          <TextField label="Nombre" value={nombre} maxLength={100} onChange={(ev) => setE({ ...e, nombre: ev.target.value })} />

          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-fg">Frecuencia</legend>
            <div className="inline-flex rounded-lg border border-border p-0.5">
              {(['Diaria', 'Semanal', 'Mensual'] as const).map((f) => (
                <button key={f} type="button" aria-pressed={e.frecuencia === f} onClick={() => cambiarFrecuencia(f)}
                  className={cn('rounded-md px-3 py-1.5 text-sm font-medium', e.frecuencia === f ? 'bg-brand-soft text-brand' : 'text-muted hover:text-fg')}>
                  {f}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-end gap-4">
            {e.frecuencia === 'Mensual' ? (
              <TextField label="Día del mes" type="number" min={1} max={31} value={e.dia_mes ?? 1} fieldClassName="w-32"
                hint={(e.dia_mes ?? 0) > 28 ? 'Si el mes es más corto, el último día' : undefined}
                onChange={(ev) => setE({ ...e, dia_mes: Math.max(1, Math.min(31, Number(ev.target.value) || 1)) })} />
            ) : (
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-fg">{e.frecuencia === 'Semanal' ? 'Día' : 'Días'}</legend>
                <div className="flex gap-1">
                  {DIAS.map((d, i) => (
                    <button key={d} type="button" aria-pressed={e.dias_semana.includes(i)} aria-label={DIAS_LARGOS[i]} title={DIAS_LARGOS[i]}
                      onClick={() => alternarDia(i)}
                      className={cn('size-9 rounded-full border text-sm font-medium transition-colors',
                        e.dias_semana.includes(i) ? 'border-brand bg-brand text-brand-fg' : 'border-border text-muted hover:bg-surface-2')}>
                      {d}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <TextField label="Hora" type="time" required value={e.hora.slice(0, 5)} fieldClassName="w-32"
              onChange={(ev) => setE({ ...e, hora: ev.target.value })} />
          </div>

          <p className="text-xs text-muted">Se envía el dashboard completo como informe PDF{dashboard ? ` (${dashboard.widgets.length} widgets)` : ''}, con sus filtros guardados al momento del envío.</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={e.activo} onChange={(ev) => setE({ ...e, activo: ev.target.checked })} /> Activo
          </label>
          <FormError error={mutacion.error} />
        </form>
      )}
    </Modal>
  )
}

// ---------- Panel ----------
export function PanelEnvios({ dashboards }: { dashboards: DashboardReporte[] }) {
  const { alcanceTotal, esYo } = usePermisos()
  const toast = useToast()
  const envios = useEnvios()
  const canales = useCanalesChat()
  const enviar = useEnviarProgramado()
  const actualizar = useActualizarEnvio()
  const eliminar = useEliminarEnvio()
  const [form, setForm] = useState<BorradorEnvio | null>(null)
  const [borrar, setBorrar] = useState<EnvioReporte | null>(null)
  const [enviando, setEnviando] = useState<number | null>(null)

  const error = envios.error ?? canales.error
  if (error) return <ErrorState error={error} onRetry={() => { void envios.refetch(); void canales.refetch() }} />

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Envíos programados" subtitle="Hora de la Ciudad de México. Se calculan con los permisos de quien los programó."
          action={<Button variant="primary" size="sm" icon={<Plus className="size-4" />} disabled={!canales.data?.length} onClick={() => setForm({})}>Programar envío</Button>} />
        {envios.isPending ? <div className="space-y-3 p-5"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
          : !canales.data?.length ? <SinCanales />
          : !envios.data?.length ? (
            <EmptyState icon={<CalendarClock className="size-6" />} title="Sin envíos programados"
              description="Programa el informe PDF de un dashboard para que llegue solo al espacio, por ejemplo cada lunes a las 8:00."
              action={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm({})}>Programar envío</Button>} />
          ) : (
            <ul className="divide-y divide-border">
              {envios.data.map((x) => (
                <li key={x.id_envio} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                      {x.nombre}
                      {!x.activo && <Badge tone="neutral">Pausado</Badge>}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {x.dashboard_nombre} → {x.canal_nombre} · {x.programa}
                      {alcanceTotal && !esYo(x.id_usuario) ? ` · de ${x.usuario_nombre}` : ''}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      {x.activo && x.proximo_envio && <span className="text-muted">Próximo: <span className="text-fg">{formatDateTime(x.proximo_envio)}</span></span>}
                      {x.ultimo_envio && (x.ultimo_error
                        ? <span className="inline-flex items-center gap-1 text-danger" title={x.ultimo_error}><XCircle className="size-3.5" aria-hidden />Falló {formatDateTime(x.ultimo_envio)}: {x.ultimo_error}</span>
                        : <span className="inline-flex items-center gap-1 text-ok"><CheckCircle2 className="size-3.5" aria-hidden />Enviado {formatDateTime(x.ultimo_envio)}</span>)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" icon={<Send className="size-4" />} loading={enviando === x.id_envio}
                      onClick={() => { setEnviando(x.id_envio); enviar.mutate(x.id_envio, { onSuccess: (r) => avisar(toast, r), onSettled: () => setEnviando(null) }) }}>
                      Enviar ahora
                    </Button>
                    <IconButton label={x.activo ? 'Pausar' : 'Reanudar'} onClick={() => actualizar.mutate({ id: x.id_envio, activo: !x.activo })}>
                      {x.activo ? <Pause className="size-4" /> : <Play className="size-4" />}
                    </IconButton>
                    <IconButton label="Editar" onClick={() => setForm({ ...x, hora: x.hora.slice(0, 5) })}><Pencil className="size-4" /></IconButton>
                    <IconButton label="Eliminar" className="hover:text-danger" onClick={() => setBorrar(x)}><Trash2 className="size-4" /></IconButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </Card>

      {alcanceTotal && <CanalesAdmin />}

      {form && <EnvioFormModal inicial={form} dashboards={dashboards} onClose={() => setForm(null)} />}
      <ConfirmDialog open={!!borrar} title="Eliminar envío programado" confirmLabel="Eliminar" danger loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrar(null)} onConfirm={() => borrar && eliminar.mutate(borrar.id_envio, { onSuccess: () => setBorrar(null) })}>
        <p>Dejará de enviarse <strong className="text-fg">{borrar?.nombre}</strong>. El dashboard no se toca.</p>
      </ConfirmDialog>
    </div>
  )
}

function CanalesAdmin() {
  const toast = useToast()
  const canales = useCanalesChat()
  const crear = useCrearCanalChat()
  const probar = useProbarCanalChat()
  const eliminar = useEliminarCanalChat()
  const [nuevo, setNuevo] = useState(false)
  const [nombre, setNombre] = useState('')
  const [url, setUrl] = useState('')
  const [borrar, setBorrar] = useState<number | null>(null)
  const cerrar = () => { setNuevo(false); setNombre(''); setUrl(''); crear.reset() }

  return (
    <Card>
      <CardHeader title="Espacios de Google Chat" subtitle="Solo el Administrador o el Director los registran; todos los Gerentes pueden enviarles reportes."
        action={<Button size="sm" icon={<Plus className="size-4" />} onClick={() => setNuevo(true)}>Agregar espacio</Button>} />
      {canales.isPending ? <div className="p-5"><Skeleton className="h-10" /></div> : !canales.data?.length ? (
        <p className="px-5 py-6 text-sm text-muted">Agrega el webhook del espacio del grupo para empezar a enviar reportes.</p>
      ) : (
        <ul className="divide-y divide-border">
          {canales.data.map((c) => (
            <li key={c.id_canal} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-fg">{c.nombre}</p>
                <p className="text-xs text-muted">Espacio {c.espacio}</p>
              </div>
              <div className="flex items-center gap-1">
                <Button size="sm" loading={probar.isPending && probar.variables === c.id_canal}
                  onClick={() => probar.mutate(c.id_canal, { onSuccess: (r) => (r.enviado ? toast.success('Mensaje de prueba enviado') : toast.error(r.error ?? 'No se pudo enviar')) })}>
                  Probar
                </Button>
                <IconButton label="Eliminar espacio" className="hover:text-danger" onClick={() => setBorrar(c.id_canal)}><Trash2 className="size-4" /></IconButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={nuevo} onClose={cerrar} title="Agregar espacio de Google Chat" size="md"
        footer={<><Button onClick={cerrar}>Cancelar</Button><Button variant="primary" type="submit" form="canal-form" loading={crear.isPending} disabled={!nombre.trim() || !url.trim()}>Agregar</Button></>}>
        <form id="canal-form" className="space-y-4" onSubmit={(ev) => {
          ev.preventDefault()
          crear.mutate({ nombre: nombre.trim(), webhook_url: url.trim() }, { onSuccess: () => { toast.success('Espacio agregado. Usa «Probar» para verificarlo.'); cerrar() } })
        }}>
          <ol className="list-decimal space-y-1 rounded-lg bg-surface-2/60 py-3 pr-3 pl-8 text-sm text-muted">
            <li>En Google Chat, abre el espacio del grupo.</li>
            <li>Nombre del espacio → <span className="text-fg">Apps e integraciones</span> → <span className="text-fg">Webhooks</span> → <span className="text-fg">Agregar webhook</span>.</li>
            <li>Ponle un nombre (p. ej. «Reportes PMO»), guarda y copia la URL.</li>
          </ol>
          <TextField label="Nombre" required value={nombre} maxLength={100} placeholder="DTI · Gerencia" onChange={(ev) => setNombre(ev.target.value)} data-autofocus />
          <TextField label="URL del webhook" required value={url} placeholder="https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…"
            hint="Se guarda en el servidor y no se vuelve a mostrar: quien la tenga puede publicar en el espacio." onChange={(ev) => setUrl(ev.target.value)} />
          <FormError error={crear.error} />
        </form>
      </Modal>

      <ConfirmDialog open={borrar !== null} title="Eliminar espacio" confirmLabel="Eliminar" danger loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrar(null)} onConfirm={() => borrar !== null && eliminar.mutate(borrar, { onSuccess: () => setBorrar(null) })}>
        <p>Se borrarán también los envíos programados a este espacio.</p>
      </ConfirmDialog>
    </Card>
  )
}
