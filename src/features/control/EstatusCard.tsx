import { useState } from 'react'
import { History, PenLine } from 'lucide-react'
import { useEstatus, useGuardarEstatus } from '@/api/control'
import { usePermisos } from '@/auth/AuthProvider'
import { SemaforoBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { TextArea } from '@/components/ui/Field'
import { Card, CardHeader } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { emptyToNull, formatDate, formatDateTime, num, todayISO } from '@/lib/format'
import { ESTADOS_FINALES, SEMAFOROS, type ProyectoDetalle, type ReporteEstatus, type Semaforo } from '@/types/api'
import { lunesDe } from './comun'

/** Último reporte de estatus semanal del líder (su lectura + foto de indicadores), con historial. */
export function EstatusCard({ p }: { p: ProyectoDetalle }) {
  const q = useEstatus(p.id_proyecto)
  const { gestionaProyecto } = usePermisos()
  const [escribiendo, setEscribiendo] = useState(false)
  const [historial, setHistorial] = useState(false)
  const puede = gestionaProyecto(p) && !ESTADOS_FINALES.includes(p.estado_proyecto)
  const semanaActual = lunesDe(todayISO())
  const ultimo = q.data?.[0]
  const deEstaSemana = ultimo?.semana === semanaActual

  return (
    <Card>
      <CardHeader title="Estatus semanal"
        subtitle={ultimo ? `Semana del ${formatDate(ultimo.semana)} · ${ultimo.autor_nombre}` : 'El líder resume la semana: logros, siguientes pasos y decisiones que necesita.'}
        action={<div className="flex gap-1">
          {(q.data?.length ?? 0) > 1 && <Button size="sm" variant="ghost" icon={<History className="size-4" />} onClick={() => setHistorial(true)}>Historial</Button>}
          {puede && <Button size="sm" icon={<PenLine className="size-4" />} onClick={() => setEscribiendo(true)}>{deEstaSemana ? 'Editar el de esta semana' : 'Escribir el de esta semana'}</Button>}
        </div>} />
      {q.isPending ? <div className="p-5"><Skeleton className="h-24" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
        : !ultimo ? <p className="px-5 pb-5 text-sm text-muted">Sin reportes todavía.</p> : (
          <>
            {!deEstaSemana && <p className="mx-5 mb-3 rounded-md bg-warn-soft px-3 py-2 font-mono text-xs text-warn">Falta el reporte de esta semana.</p>}
            <Reporte r={ultimo} />
          </>
        )}
      {escribiendo && <EstatusModal p={p} actual={deEstaSemana ? ultimo : undefined} onClose={() => setEscribiendo(false)} />}
      {historial && q.data && (
        <Modal open size="lg" onClose={() => setHistorial(false)} title="Historial de estatus">
          <div className="-mx-6 divide-y divide-border">
            {q.data.map((r) => (
              <div key={r.id_reporte}>
                <p className="px-6 pt-3 text-xs font-medium text-muted">Semana del {formatDate(r.semana)} · {r.autor_nombre}</p>
                <Reporte r={r} />
              </div>
            ))}
          </div>
        </Modal>
      )}
    </Card>
  )
}

function Reporte({ r }: { r: ReporteEstatus }) {
  const bloque = (titulo: string, texto: string | null, alerta = false) => texto && (
    <div>
      <h3 className={cn('text-sm font-medium', alerta ? 'text-warn' : 'text-fg')}>{titulo}</h3>
      <p className="mt-0.5 max-w-[68ch] text-sm leading-relaxed whitespace-pre-line text-muted">{texto}</p>
    </div>
  )
  return (
    <div className="space-y-4 px-5 pt-1 pb-5">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-muted tabular-nums">
        <span className="flex items-center gap-1.5">Lectura del líder <SemaforoBadge value={r.semaforo_lider} /></span>
        <span className="flex items-center gap-1.5">Plazo <SemaforoBadge value={r.semaforo} /></span>
        {r.semaforo_costo && <span className="flex items-center gap-1.5">Costo <SemaforoBadge value={r.semaforo_costo} /></span>}
        <span>Avance {Math.round(num(r.porcentaje_avance))} %</span>
        {r.fecha_proyectada && <span>Fin proyectado {formatDate(r.fecha_proyectada)}</span>}
        <span>{formatDateTime(r.fecha)}</span>
      </p>
      {bloque('Logros', r.logros)}
      {bloque('Próximos pasos', r.proximos_pasos)}
      {bloque('Decisiones requeridas', r.decisiones_requeridas, true)}
      {bloque('Riesgos y problemas', r.riesgos_problemas)}
    </div>
  )
}

function EstatusModal({ p, actual, onClose }: { p: ProyectoDetalle; actual?: ReporteEstatus; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarEstatus(p.id_proyecto)
  const [semaforo, setSemaforo] = useState<Semaforo>(actual?.semaforo_lider ?? p.semaforo)
  const [v, setV] = useState({
    logros: actual?.logros ?? '', proximos: actual?.proximos_pasos ?? '',
    decisiones: actual?.decisiones_requeridas ?? '', riesgos: actual?.riesgos_problemas ?? '',
  })
  const valido = v.logros.trim() && v.proximos.trim()
  return (
    <Modal open onClose={onClose} size="lg" title="Reporte de estatus de esta semana"
      description="Se guarda con una foto del avance, los semáforos y la fecha proyectada de hoy."
      footer={<>
        <Button onClick={onClose} disabled={guardar.isPending}>Cancelar</Button>
        <Button variant="primary" disabled={!valido} loading={guardar.isPending} onClick={() => guardar.mutate({
          semaforo_lider: semaforo, logros: v.logros.trim(), proximos_pasos: v.proximos.trim(),
          decisiones_requeridas: emptyToNull(v.decisiones.trim()), riesgos_problemas: emptyToNull(v.riesgos.trim()),
        }, { onSuccess: () => { toast.success('Reporte guardado'); onClose() } })}>Guardar</Button>
      </>}>
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Tu lectura del proyecto" className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">Tu lectura del proyecto</span>
          {SEMAFOROS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={semaforo === s} onClick={() => setSemaforo(s)}
              className={cn('rounded-full border px-2 py-0.5', semaforo === s ? 'border-brand' : 'border-transparent opacity-60 hover:opacity-100')}>
              <SemaforoBadge value={s} />
            </button>
          ))}
          <span className="text-xs text-muted">El calculado hoy: {p.semaforo}</span>
        </div>
        <TextArea label="Logros de la semana" required rows={3} data-autofocus value={v.logros} onChange={(e) => setV({ ...v, logros: e.target.value })} />
        <TextArea label="Próximos pasos" required rows={3} value={v.proximos} onChange={(e) => setV({ ...v, proximos: e.target.value })} />
        <TextArea label="Decisiones requeridas" rows={2} value={v.decisiones} onChange={(e) => setV({ ...v, decisiones: e.target.value })} hint="Qué necesitas de la dirección o del Product Owner" />
        <TextArea label="Riesgos y problemas" rows={2} value={v.riesgos} onChange={(e) => setV({ ...v, riesgos: e.target.value })} />
        <FormError error={guardar.error} />
      </div>
    </Modal>
  )
}
