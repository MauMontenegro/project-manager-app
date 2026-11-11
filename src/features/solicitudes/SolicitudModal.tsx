import { useState } from 'react'
import { useCapacidadPortafolio, useDemanda, useGuardarSolicitud } from '@/api/control'
import { useDocumentosConfig } from '@/api/documentos'
import { useAreas, useEmpresas } from '@/api/hooks'
import { useUsuarioMap } from '@/api/lookups'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { FormError } from '@/components/ui/Feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { Documentos } from '@/features/documentos/Documentos'
import { etiquetaMes } from '@/features/control/comun'
import { cn } from '@/lib/cn'
import { emptyToNull, formatDate, formatHours, formatMoney as dinero, formatNumber, num } from '@/lib/format'
import {
  DEPARTAMENTOS_PROYECTO, ESTADOS_DEMANDA, type DepartamentoProyecto, type EstadoDemanda, type Solicitud,
} from '@/types/api'

export const tonoEstado: Record<EstadoDemanda, 'neutral' | 'info' | 'brand' | 'warn' | 'ok' | 'danger'> = {
  Solicitado: 'neutral', Analizado: 'info', Priorizado: 'info', 'Esperando Capacidad': 'warn', Planeado: 'info',
  'En Ejecución': 'ok', Rechazado: 'danger', Retirada: 'neutral',
}
/** Ya no admiten cambios ni adjuntos nuevos. */
export const RESUELTAS: EstadoDemanda[] = ['En Ejecución', 'Rechazado', 'Retirada']

/** Mismo cálculo que la API: 0–100 con los cuatro criterios de 1 a 5; nulo si falta alguno. */
export function calcularPuntaje(v: Partial<Record<(typeof CRITERIOS)[number]['campo'], string | number | null>>): number | null {
  let total = 0
  for (const c of CRITERIOS) {
    const x = Number(v[c.campo])
    if (!x) return null
    total += (c.peso / 100) * ((x - 1) / 4) * 100
  }
  return Math.round(total * 10) / 10
}
export const CRITERIOS = [
  { campo: 'valor_negocio', etiqueta: 'Valor de negocio', peso: 35 },
  { campo: 'urgencia', etiqueta: 'Urgencia', peso: 25 },
  { campo: 'riesgo_no_hacer', etiqueta: 'Riesgo de no hacerlo', peso: 20 },
  { campo: 'alineacion_estrategica', etiqueta: 'Alineación estratégica', peso: 20 },
] as const

/** Registra una solicitud de proyecto o, si recibe `solicitud`, la muestra para editarla. Con `analisis` (Portafolio),
 * Gerentes y Administrador también capturan lo que alimenta la priorización y la capacidad. */
export function SolicitudModal({ solicitud: inicial, analisis = false, onClose }: { solicitud?: Solicitud; analisis?: boolean; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarSolicitud()
  const docs = useDocumentosConfig()
  // Al registrarla, el modal sigue abierto sobre la solicitud nueva para poder adjuntarle archivos.
  const [solicitud, setSolicitud] = useState(inicial)
  const { gestionaEquipo } = usePermisos()
  const { sesion } = useAuth()
  const empresas = useEmpresas()
  const { map: usuarios } = useUsuarioMap()
  const conAnalisis = analisis && gestionaEquipo && !!solicitud
  const [v, setV] = useState({
    titulo: solicitud?.titulo ?? '', descripcion: solicitud?.descripcion_necesidad ?? '',
    id_empresa: solicitud ? String(solicitud.id_empresa) : '', id_area: solicitud ? String(solicitud.id_area) : '',
    departamento: (solicitud?.departamento ?? '') as DepartamentoProyecto | '', horas: solicitud?.horas_estimadas ?? '',
    fecha: solicitud?.fecha_deseada ?? '', beneficio: solicitud?.beneficio_anual_estimado ?? '',
    valor_negocio: String(solicitud?.valor_negocio ?? ''), urgencia: String(solicitud?.urgencia ?? ''),
    riesgo_no_hacer: String(solicitud?.riesgo_no_hacer ?? ''), alineacion_estrategica: String(solicitud?.alineacion_estrategica ?? ''),
    notas: solicitud?.notas_analisis ?? '', estado: (solicitud?.estado_demanda ?? 'Solicitado') as EstadoDemanda,
  })
  const areas = useAreas(v.id_empresa ? Number(v.id_empresa) : undefined)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const n = (s: string) => (s === '' ? null : Number(s))
  const soloLectura = !!solicitud && !gestionaEquipo && (solicitud.estado_demanda !== 'Solicitado' || solicitud.id_usuario_solicitante !== sesion?.id_usuario)
  const valido = v.titulo.trim() && v.descripcion.trim() && v.id_empresa && v.id_area
  const enviar = () => guardar.mutate({
    id_solicitud: solicitud?.id_solicitud, titulo: v.titulo.trim(), descripcion_necesidad: v.descripcion.trim(),
    id_empresa: Number(v.id_empresa), id_area: Number(v.id_area),
    ...(conAnalisis && {
      departamento: v.departamento || null, horas_estimadas: n(String(v.horas)), fecha_deseada: v.fecha || null,
      beneficio_anual_estimado: n(String(v.beneficio)), valor_negocio: n(v.valor_negocio), urgencia: n(v.urgencia), riesgo_no_hacer: n(v.riesgo_no_hacer),
      alineacion_estrategica: n(v.alineacion_estrategica), notas_analisis: emptyToNull(v.notas.trim()),
      ...(solicitud && solicitud.estado_demanda !== 'En Ejecución' && { estado_demanda: v.estado }),
    }),
  }, {
    onSuccess: (s) => {
      if (!solicitud && docs.data?.habilitado) {
        toast.success('Solicitud registrada. Si tienes archivos de apoyo, adjúntalos aquí.')
        setSolicitud(s)
        return
      }
      toast.success(solicitud ? 'Solicitud actualizada' : 'Solicitud registrada')
      onClose()
    },
  })
  const resuelta = !!solicitud && RESUELTAS.includes(solicitud.estado_demanda)
  const adjunta = !!solicitud && !resuelta
    && (gestionaEquipo || (solicitud.id_usuario_solicitante === sesion?.id_usuario && solicitud.estado_demanda === 'Solicitado'))

  return (
    <Modal open onClose={onClose} size="lg" title={solicitud ? 'Solicitud de proyecto' : 'Nueva solicitud de proyecto'}
      footer={<>
        <Button onClick={onClose} disabled={guardar.isPending}>{soloLectura || (solicitud && !inicial) ? 'Cerrar' : 'Cancelar'}</Button>
        {!soloLectura && <Button variant="primary" disabled={!valido} loading={guardar.isPending} onClick={enviar}>{solicitud ? 'Guardar' : 'Registrar'}</Button>}
      </>}>
      <fieldset disabled={soloLectura} className="space-y-4">
        {solicitud && (
          <p className="text-sm text-muted">
            Solicitó <span className="font-medium text-fg">{usuarios.get(solicitud.id_usuario_solicitante)?.nombre ?? '—'}</span> · Registrada el {formatDate(solicitud.fecha_solicitud)}
          </p>
        )}
        <TextField label="Título" required data-autofocus value={v.titulo} onChange={set('titulo')} maxLength={200} />
        <TextArea label="Necesidad" required rows={3} value={v.descripcion} onChange={set('descripcion')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Empresa solicitante" required value={v.id_empresa} onChange={(e) => setV({ ...v, id_empresa: e.target.value, id_area: '' })}>
            <option value="">Selecciona…</option>
            {empresas.data?.map((e) => <option key={e.id_empresa} value={e.id_empresa}>{e.nombre_empresa}</option>)}
          </SelectField>
          <SelectField key={`${v.id_empresa}-${areas.isSuccess}`} label="Área solicitante" required value={v.id_area} onChange={set('id_area')} disabled={!v.id_empresa}
            hint={areas.isSuccess && areas.data.length === 0 ? 'Esta empresa aún no tiene áreas: deben registrarse en Configuración para poder elegirla.' : undefined}>
            <option value="">Selecciona…</option>
            {areas.data?.map((a) => <option key={a.id_area} value={a.id_area}>{a.nombre_area}</option>)}
          </SelectField>
        </div>
        {conAnalisis && (
          <div className="space-y-4 rounded-lg border border-border bg-surface-2/40 p-4">
            <p className="text-sm font-medium">Análisis y priorización</p>
            <div className="grid gap-4 sm:grid-cols-4">
              <SelectField label="Departamento DTI" value={v.departamento} onChange={set('departamento')}>
                <option value="">Por asignar</option>
                {DEPARTAMENTOS_PROYECTO.map((d) => <option key={d}>{d}</option>)}
              </SelectField>
              <TextField label="Horas estimadas" type="number" min={0} value={v.horas} onChange={set('horas')} />
              <TextField label="Fecha deseada" type="date" value={v.fecha} onChange={set('fecha')} />
              <TextField label="Beneficio anual" type="number" min={0} value={v.beneficio} onChange={set('beneficio')} hint={v.beneficio ? dinero(v.beneficio) : undefined} />
            </div>
            <div className="grid gap-4 sm:grid-cols-4">
              {CRITERIOS.map((c) => (
                <SelectField key={c.campo} label={`${c.etiqueta} (${c.peso} %)`} value={v[c.campo]} onChange={set(c.campo)}>
                  <option value="">—</option>
                  {[1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>{x}</option>)}
                </SelectField>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
              <SelectField label="Estado" value={v.estado} onChange={set('estado')} disabled={solicitud.estado_demanda === 'En Ejecución'}>
                {ESTADOS_DEMANDA.filter((e) => e !== 'Retirada' && (e !== 'En Ejecución' || solicitud.estado_demanda === 'En Ejecución')).map((e) => <option key={e}>{e}</option>)}
              </SelectField>
              <TextField label="Notas del análisis" value={v.notas} onChange={set('notas')} />
            </div>
            {!resuelta && (
              <ContraPortafolio id={solicitud.id_solicitud} departamento={v.departamento || null} horas={n(String(v.horas))}
                puntaje={calcularPuntaje(v)} />
            )}
          </div>
        )}
        <FormError error={guardar.error} />
      </fieldset>
      {solicitud && (
        <div className="mt-5 border-t border-border pt-5">
          <Documentos idSolicitud={solicitud.id_solicitud} puedeSubir={adjunta} cerrado={resuelta} compacto />
        </div>
      )}
    </Modal>
  )
}

/** La solicitud frente al portafolio actual: qué lugar ocupa por puntaje entre lo que está en cartera y cuánta
 * capacidad le queda a su departamento los próximos meses (descontando lo comprometido y la demanda ya en cartera). */
function ContraPortafolio({ id, departamento, horas, puntaje }: {
  id: number; departamento: DepartamentoProyecto | null; horas: number | null; puntaje: number | null
}) {
  const demanda = useDemanda()
  const capacidad = useCapacidadPortafolio(3)
  const cartera = (demanda.data ?? []).filter((s) => s.id_solicitud !== id && s.puntaje !== null
    && ['Priorizado', 'Esperando Capacidad', 'Planeado'].includes(s.estado_demanda))
  const lugar = puntaje === null ? null : 1 + cartera.filter((s) => num(s.puntaje) > puntaje).length
  const depto = capacidad.data?.find((d) => d.departamento === departamento)
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="text-sm font-medium">Frente al portafolio actual</p>
      <p className="text-sm text-muted">
        {lugar === null ? 'Con los cuatro criterios se calcula su puntaje y su lugar en la cartera.'
          : <>Puntaje <span className="font-semibold text-fg tabular-nums">{formatNumber(puntaje, 0)}</span>: quedaría en el lugar{' '}
            <span className="font-semibold text-fg tabular-nums">{lugar}</span> de {cartera.length + 1} solicitudes en cartera.</>}
      </p>
      {!departamento ? <p className="text-sm text-muted">Elige el departamento DTI para ver su capacidad.</p> : depto && (
        <table className="w-full text-sm">
          <caption className="sr-only">Capacidad de {departamento} en los próximos meses</caption>
          <thead><tr className="text-left text-xs text-muted">
            <th className="py-1 font-medium">{departamento}</th><th className="py-1 text-right font-medium">Capacidad</th>
            <th className="py-1 text-right font-medium">Comprometido</th><th className="py-1 text-right font-medium">En cartera</th>
            <th className="py-1 text-right font-medium">Libre</th>
          </tr></thead>
          <tbody>
            {depto.meses.map((m) => {
              const libre = num(m.capacidad) - num(m.comprometido) - num(m.demanda)
              return (
                <tr key={m.mes} className="border-t border-border tabular-nums">
                  <td className="py-1">{etiquetaMes(m.mes)}</td>
                  <td className="py-1 text-right">{formatHours(m.capacidad)}</td>
                  <td className="py-1 text-right">{formatHours(m.comprometido)}</td>
                  <td className="py-1 text-right">{formatHours(m.demanda)}</td>
                  <td className={cn('py-1 text-right font-medium', libre <= 0 && 'text-danger')}>{formatHours(Math.max(0, libre))}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {departamento && depto && horas !== null && (() => {
        const libre = depto.meses.reduce((t, m) => t + Math.max(0, num(m.capacidad) - num(m.comprometido) - num(m.demanda)), 0)
        return (
          <p className={cn('text-sm', horas > libre ? 'text-danger' : 'text-muted')}>
            Esta solicitud pide {formatHours(horas)}; en los próximos 3 meses quedan {formatHours(libre)} libres en {departamento}.
            {horas > libre && ' No alcanza: considera «Esperando Capacidad» o una fecha deseada posterior.'}
          </p>
        )
      })()}
    </div>
  )
}
