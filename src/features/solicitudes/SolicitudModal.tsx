import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Paperclip, X } from 'lucide-react'
import { useAprobarSolicitud, useEnviarSolicitud, useGuardarSolicitud, useRevisarSolicitud, useTiposProyecto } from '@/api/control'
import { useDocumentosConfig, useSubirDocumento } from '@/api/documentos'
import { useEstadoIA, useRedactarSolicitud } from '@/api/ia'
import { useAreas, useEmpresas, useUsuarios } from '@/api/hooks'
import { useUsuarioMap } from '@/api/lookups'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { FormError } from '@/components/ui/Feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { Documentos, formatBytes, validar } from '@/features/documentos/Documentos'
import { BotonIA, PropuestaIA } from '@/features/ia/RedaccionIA'
import { cn } from '@/lib/cn'
import { emptyToNull, formatDate } from '@/lib/format'
import {
  DEPARTAMENTOS_PROYECTO, type EstadoDemanda, type RedaccionSolicitud, type Solicitud,
} from '@/types/api'

type Tono = 'neutral' | 'info' | 'brand' | 'warn' | 'ok' | 'danger'

export const tonoEstado: Record<EstadoDemanda, Tono> = {
  Borrador: 'neutral', Solicitado: 'neutral', 'En Análisis': 'info', Aprobada: 'brand', 'En Ejecución': 'ok', Rechazado: 'danger', Retirada: 'neutral',
}
/** Cómo se llama cada estado en pantalla; ninguno se elige a mano. */
export const etiquetaEstado: Record<EstadoDemanda, string> = {
  Borrador: 'Borrador', Solicitado: 'Sin abrir', 'En Análisis': 'En análisis', Aprobada: 'Por armar', 'En Ejecución': 'Aprobada', Rechazado: 'Rechazada', Retirada: 'Retirada',
}
/** Ya no admiten cambios ni adjuntos nuevos. */
export const RESUELTAS: EstadoDemanda[] = ['En Ejecución', 'Rechazado', 'Retirada']

/** Quien registra la solicitud no ve el detalle del análisis: solo en qué fase va y qué sigue. */
export type Fase = 'Borrador' | 'Recibida' | 'En revisión' | 'Aprobada' | 'No aprobada' | 'Retirada'
export const faseDe = (e: EstadoDemanda): Fase =>
  e === 'Borrador' ? 'Borrador' : e === 'Solicitado' ? 'Recibida' : e === 'Aprobada' || e === 'En Ejecución' ? 'Aprobada' : e === 'Rechazado' ? 'No aprobada' : e === 'Retirada' ? 'Retirada' : 'En revisión'
export const tonoFase: Record<Fase, Tono> = { Borrador: 'neutral', Recibida: 'neutral', 'En revisión': 'info', Aprobada: 'ok', 'No aprobada': 'danger', Retirada: 'neutral' }
export const explicaFase: Record<Fase, string> = {
  Borrador: 'Solo tú la ves. Puedes editarla y adjuntarle archivos; envíala cuando esté lista.',
  Recibida: 'Llegó a los Gerentes y a la Dirección y aún nadie la abre. Ya no se puede editar; si deja de hacer falta, puedes retirarla.',
  'En revisión': 'Un Gerente o la Dirección ya la está analizando. Te avisaremos en la campana cuando haya una decisión.',
  Aprobada: 'Se aprobó. Su encargado arma el proyecto; cuando exista, lo verás aquí.',
  'No aprobada': 'No se convertirá en proyecto.',
  Retirada: 'La retiraste antes de que se resolviera.',
}

/** Registra una solicitud de proyecto o, si recibe `solicitud`, la muestra. Mientras es borrador, quien la registró la
 * edita, le adjunta archivos y la envía. Con `analisis`, Gerentes, Director y Administrador también clasifican y deciden
 * las enviadas: la aprueban nombrando a su encargado (queda «Por armar», sin proyecto) o `onRechazar` pide el motivo.
 * Por armar, cambian al encargado; `onArmar` abre el alta del proyecto (para el encargado o un evaluador).
 * El estado no se elige: abrirla la pasa a «En Análisis» y una rechazada se reabre con su botón. */
export function SolicitudModal({ solicitud, analisis = false, onClose, onGuardada, onArmar, onRechazar }: {
  solicitud?: Solicitud; analisis?: boolean; onClose: () => void
  /** Tras guardar el borrador o enviarlo. */
  onGuardada?: (s: Solicitud) => void
  onArmar?: (s: Solicitud) => void; onRechazar?: (s: Solicitud) => void
}) {
  const toast = useToast()
  const guardar = useGuardarSolicitud()
  const enviarla = useEnviarSolicitud()
  const revisar = useRevisarSolicitud()
  const aprobar = useAprobarSolicitud()
  const subir = useSubirDocumento()
  const docs = useDocumentosConfig()
  const { gestionaEquipo } = usePermisos()
  const { sesion } = useAuth()
  const empresas = useEmpresas()
  const { map: usuarios } = useUsuarioMap()
  // Una nueva también es borrador hasta que se envía.
  const esBorrador = !solicitud || solicitud.estado_demanda === 'Borrador'
  const comoAutor = esBorrador && (!solicitud || solicitud.id_usuario_solicitante === sesion?.id_usuario)
  const conAnalisis = analisis && gestionaEquipo && !!solicitud && !esBorrador
  const [v, setV] = useState({
    titulo: solicitud?.titulo ?? '', descripcion: solicitud?.descripcion_necesidad ?? '',
    id_empresa: solicitud ? String(solicitud.id_empresa) : '', id_area: solicitud ? String(solicitud.id_area) : '',
    departamentos: solicitud?.departamentos ?? [], tipo: solicitud?.id_tipo_proyecto ? String(solicitud.id_tipo_proyecto) : '',
    notas: solicitud?.notas_analisis ?? '', encargado: solicitud?.id_encargado ? String(solicitud.id_encargado) : '',
  })
  // Archivos de una solicitud nueva: se suben al guardarla, cuando ya tiene a qué colgarse.
  const [pendientes, setPendientes] = useState<File[]>([])
  const [trabajando, setTrabajando] = useState(false)
  const ia = useEstadoIA()
  const redactar = useRedactarSolicitud()
  const [propuesta, setPropuesta] = useState<RedaccionSolicitud | null>(null)
  // Texto previo a usar la propuesta, para deshacerlo; se olvida al seguir escribiendo.
  const [anterior, setAnterior] = useState<string | null>(null)
  const areas = useAreas(v.id_empresa ? Number(v.id_empresa) : undefined)
  const tipos = useTiposProyecto()
  // Como los líderes de proyecto: personas activas, sin los activos físicos.
  const personas = useUsuarios({ activo: true })
  const encargables = (personas.data ?? []).filter((u) => u.tipo_recurso !== 'Activo').sort((a, b) => a.nombre.localeCompare(b.nombre))
  const set = (k: Exclude<keyof typeof v, 'departamentos'>) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const n = (s: string) => (s === '' ? null : Number(s))
  const soloLectura = !comoAutor && !gestionaEquipo
  const valido = v.titulo.trim() && v.descripcion.trim() && v.id_empresa && v.id_area
  const resuelta = !!solicitud && RESUELTAS.includes(solicitud.estado_demanda)
  const adjunta = !!solicitud && !resuelta && (comoAutor || (gestionaEquipo && !esBorrador))
  // Lo mismo que exige la API para aprobarla.
  const faltan = [...(v.departamentos.length ? [] : ['departamento DTI']), ...(v.encargado ? [] : ['encargado del proyecto'])]
  const decide = conAnalisis && !resuelta
  const porArmar = solicitud?.estado_demanda === 'Aprobada'
  const mismoEncargado = porArmar && v.encargado === String(solicitud.id_encargado ?? '')
  const ocupado = guardar.isPending || aprobar.isPending
  const armable = !!onArmar && porArmar && (gestionaEquipo || solicitud.id_encargado === sesion?.id_usuario)
  const reabre = conAnalisis && solicitud.estado_demanda === 'Rechazado'
  // Si nadie la había abierto, abrirla la pone «En Análisis» (y el solicitante ya no la retira). Viendo como otra
  // persona la API lo niega: se queda como estaba.
  const abierta = useRef(false)
  useEffect(() => {
    if (!conAnalisis || solicitud.estado_demanda !== 'Solicitado' || abierta.current) return
    abierta.current = true
    revisar.mutate(solicitud.id_solicitud, { onError: () => undefined })
  }, [conAnalisis, solicitud, revisar])

  const datos = {
    id_solicitud: solicitud?.id_solicitud, titulo: v.titulo.trim(), descripcion_necesidad: v.descripcion.trim(),
    id_empresa: Number(v.id_empresa), id_area: Number(v.id_area),
  }

  /** Quien la registró: guarda el borrador, sube los archivos que eligió y, si se pide, la envía. */
  const guardarBorrador = async (enviar: boolean) => {
    setTrabajando(true)
    try {
      let s = await guardar.mutateAsync(datos)
      let fallidos = 0
      for (const archivo of pendientes) {
        try {
          await subir.mutateAsync({ archivo, id_solicitud: s.id_solicitud })
        } catch (e) {
          fallidos += 1
          toast.error(`«${archivo.name}»: ${(e as Error).message}`)
        }
      }
      if (enviar && fallidos) {
        toast.error('Se guardó como borrador sin enviarse: vuelve a adjuntar los archivos que fallaron y envíala.')
      } else if (enviar) {
        s = await enviarla.mutateAsync(s.id_solicitud)
        toast.success('Solicitud enviada. Te avisaremos en la campana cuando haya una decisión.')
      } else {
        toast.success('Borrador guardado. Solo tú lo ves hasta que lo envíes.')
      }
      onGuardada?.(s)
      onClose()
    } catch {
      // El error queda a la vista en el formulario.
    } finally {
      setTrabajando(false)
    }
  }

  // Enviada, lo que escribió quien la registró ya no se toca: solo viaja el análisis.
  const guardarAnalisis = (despues?: (s: Solicitud) => void, reabrir = false) => guardar.mutate({
    id_solicitud: solicitud?.id_solicitud,
    ...(conAnalisis && {
      departamentos: v.departamentos, id_tipo_proyecto: n(v.tipo), notas_analisis: emptyToNull(v.notas.trim()),
      ...(reabrir && { estado_demanda: 'En Análisis' as const }),
    }),
  }, {
    onSuccess: (s) => {
      if (despues) return despues(s)
      toast.success(reabrir ? 'Solicitud reabierta: vuelve a estar en análisis' : 'Solicitud actualizada')
      onClose()
    },
  })

  /** Guarda el análisis y la aprueba con su encargado (o, ya aprobada, lo cambia). */
  const aprobarla = () => guardarAnalisis((s) => aprobar.mutate({ id_solicitud: s.id_solicitud, id_encargado: Number(v.encargado) }, {
    onSuccess: (r) => {
      const nombre = usuarios.get(r.id_encargado ?? 0)?.nombre ?? 'su encargado'
      toast.success(porArmar ? `Encargado actualizado. Avisamos a ${nombre}.` : `Solicitud aprobada. Avisamos a ${nombre}.`)
      onClose()
    },
  }))

  const pedirPropuesta = () => redactar.mutate(
    { titulo: v.titulo, descripcion: v.descripcion, id_empresa: n(v.id_empresa), id_area: n(v.id_area) },
    { onSuccess: setPropuesta, onError: (e) => toast.error(e.message) },
  )
  const usarPropuesta = () => {
    if (!propuesta) return
    setAnterior(v.descripcion)
    setV({ ...v, descripcion: propuesta.texto })
    setPropuesta(null)
  }

  const fase = solicitud && faseDe(solicitud.estado_demanda)
  const registro = solicitud && (esBorrador ? `Borrador creado el ${formatDate(solicitud.fecha_solicitud)}` : `Enviada el ${formatDate(solicitud.fecha_solicitud)}`)
  const footer = comoAutor ? <>
    <Button onClick={onClose} disabled={trabajando}>Cancelar</Button>
    <Button disabled={!valido || trabajando} onClick={() => guardarBorrador(false)}>Guardar borrador</Button>
    <Button variant="primary" disabled={!valido} loading={trabajando} onClick={() => guardarBorrador(true)}>Enviar solicitud</Button>
  </> : <>
    {decide && onRechazar && (
      <Button variant="danger" className="sm:mr-auto" disabled={ocupado}
        onClick={() => { onRechazar({ ...solicitud, notas_analisis: emptyToNull(v.notas.trim()) }) }}>Rechazar…</Button>
    )}
    {reabre && (
      <Button className="sm:mr-auto" disabled={guardar.isPending} onClick={() => guardarAnalisis(undefined, true)}>Reabrir</Button>
    )}
    <Button onClick={onClose} disabled={ocupado}>{soloLectura ? 'Cerrar' : 'Cancelar'}</Button>
    {!soloLectura && (
      <Button variant={(decide && !faltan.length && !mismoEncargado) || armable ? 'secondary' : 'primary'} disabled={!valido} loading={guardar.isPending && !aprobar.isPending}
        onClick={() => guardarAnalisis()}>Guardar</Button>
    )}
    {decide && (porArmar ? !mismoEncargado : true) && (
      <Button variant="primary" disabled={!valido || faltan.length > 0 || ocupado} loading={aprobar.isPending} aria-describedby="faltan-aprobar"
        onClick={aprobarla}>{porArmar ? 'Cambiar encargado' : 'Aprobar'}</Button>
    )}
    {armable && (!decide || mismoEncargado) && (
      <Button variant="primary" disabled={ocupado} onClick={() => onArmar(solicitud)}>Armar proyecto</Button>
    )}
  </>

  return (
    <Modal open onClose={onClose} size="lg" footer={footer}
      title={solicitud ? solicitud.titulo : 'Nueva solicitud de proyecto'}
      description={comoAutor
        ? `${registro ? `${registro}. ` : ''}Guárdala como borrador mientras la preparas. Al enviarla llega a los Gerentes y la Dirección, y ya no podrás editarla.`
        : gestionaEquipo ? `Solicitó ${usuarios.get(solicitud!.id_usuario_solicitante)?.nombre ?? '—'} · ${registro}` : registro}>
      {solicitud && porArmar && !gestionaEquipo && solicitud.id_encargado === sesion?.id_usuario && (
        <div className="mb-5 space-y-1 rounded-lg border border-border bg-surface-2/40 px-4 py-3 text-sm">
          <Badge tone="brand" dot>Por armar</Badge>
          <p className="text-muted">Te nombraron encargado. Arma el proyecto: plantilla, fechas, Product Owner y, si es conjunto, el líder de cada departamento. Quedas como su líder.</p>
        </div>
      )}
      {solicitud && fase && !gestionaEquipo && !esBorrador && solicitud.id_usuario_solicitante === sesion?.id_usuario && (
        <div className="mb-5 space-y-1 rounded-lg border border-border bg-surface-2/40 px-4 py-3 text-sm">
          <Badge tone={tonoFase[fase]} dot>{fase}</Badge>
          <p className="text-muted">{explicaFase[fase]}</p>
          {fase === 'No aprobada' && solicitud.notas_analisis && <p><span className="font-medium">Motivo:</span> {solicitud.notas_analisis}</p>}
          {solicitud.id_proyecto && <Link to={`/proyectos/${solicitud.id_proyecto}`} className="inline-block font-medium text-brand hover:underline">Ver el proyecto</Link>}
        </div>
      )}
      {!comoAutor && solicitud && (
        <dl className="space-y-4 text-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <Dato etiqueta="Empresa solicitante">{empresas.data?.find((e) => e.id_empresa === solicitud.id_empresa)?.nombre_empresa ?? '—'}</Dato>
            <Dato etiqueta="Área solicitante">{areas.data?.find((a) => a.id_area === solicitud.id_area)?.nombre_area ?? '—'}</Dato>
          </div>
          <Dato etiqueta="Problema o necesidad"><p className="whitespace-pre-wrap">{solicitud.descripcion_necesidad}</p></Dato>
        </dl>
      )}
      <fieldset disabled={soloLectura || trabajando} className={cn('space-y-4', conAnalisis && 'mt-5')}>
        {comoAutor && <>
        <TextField label="Título" required data-autofocus value={v.titulo} onChange={set('titulo')} maxLength={200}
          hint={solicitud ? undefined : 'Un nombre corto con el que todos la reconozcan, p. ej. «Portal de proveedores».'} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Empresa solicitante" required value={v.id_empresa} onChange={(e) => setV({ ...v, id_empresa: e.target.value, id_area: '' })}>
            <option value="">Selecciona…</option>
            {empresas.data?.map((e) => <option key={e.id_empresa} value={e.id_empresa}>{e.nombre_empresa}</option>)}
          </SelectField>
          <SelectField key={`${v.id_empresa}-${areas.isSuccess}`} label="Área solicitante" required value={v.id_area} onChange={set('id_area')} disabled={!v.id_empresa}
            hint={!v.id_empresa ? 'Elige primero la empresa.' : areas.isSuccess && areas.data.length === 0
              ? 'Esta empresa aún no tiene áreas registradas: pide a tu Gerente que las dé de alta.' : undefined}>
            <option value="">Selecciona…</option>
            {areas.data?.map((a) => <option key={a.id_area} value={a.id_area}>{a.nombre_area}</option>)}
          </SelectField>
        </div>
        <TextArea label="Problema o necesidad" required rows={5} value={v.descripcion}
          onChange={(e) => { setV({ ...v, descripcion: e.target.value }); setAnterior(null) }}
          placeholder={'¿Qué problema hay hoy y a quién afecta?\n¿Qué esperas que cambie?\n¿Qué pasa si no se hace?'}
          hint={solicitud ? undefined : 'Describe la situación actual, no la solución. Entre más contexto des, más rápido se evalúa.'}
          adorno={ia.data?.habilitada && !soloLectura && !propuesta && (
            <BotonIA onClick={pedirPropuesta} cargando={redactar.isPending}
              motivo={v.descripcion.trim().length < 20 ? 'Escribe al menos una o dos frases para que la IA tenga de dónde partir.' : undefined} />
          )}
          debajo={propuesta ? (
            <PropuestaIA propuesta={propuesta} cargando={redactar.isPending} onUsar={usarPropuesta} onOtra={pedirPropuesta}
              onDescartar={() => setPropuesta(null)} />
          ) : anterior !== null && (
            <p role="status" className="text-xs text-muted">
              Se usó la propuesta de la IA.{' '}
              <button type="button" className="font-medium text-brand hover:underline"
                onClick={() => { setV({ ...v, descripcion: anterior }); setAnterior(null) }}>Deshacer</button>
            </p>
          )} />
        </>}

        {conAnalisis && <>
          <Seccion titulo="Clasificación" descripcion="Qué tipo de proyecto es y qué departamentos lo atenderían. Fechas y esfuerzo se definen al planearlo.">
            <div className="grid gap-4 sm:grid-cols-2">
              <fieldset>
                <legend className="text-[13px] font-medium text-fg">Departamentos DTI</legend>
                <div className="mt-1.5 space-y-1.5">
                  {DEPARTAMENTOS_PROYECTO.map((d) => (
                    <label key={d} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={v.departamentos.includes(d)}
                        onChange={(e) => setV({ ...v, departamentos: e.target.checked
                          ? DEPARTAMENTOS_PROYECTO.filter((x) => x === d || v.departamentos.includes(x))
                          : v.departamentos.filter((x) => x !== d) })} />
                      {d}
                    </label>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-muted">
                  {v.departamentos.length > 1 ? 'Al armarla nace un proyecto conjunto con un subproyecto por departamento.' : 'Elige uno o varios.'}
                </p>
              </fieldset>
              <SelectField label="Tipo de proyecto" value={v.tipo} onChange={set('tipo')}
                hint={tipos.isSuccess && tipos.data.length === 0 ? 'Aún no hay tipos: se dan de alta en Configuración › Catálogos.' : undefined}>
                <option value="">Sin clasificar</option>
                {tipos.data?.map((t) => <option key={t.id_tipo_proyecto} value={t.id_tipo_proyecto}>{t.nombre}</option>)}
              </SelectField>
            </div>
          </Seccion>
          <Seccion titulo="Decisión">
            {reabre && (
              <p className="text-sm text-muted">Está rechazada. Si cambió algo, reábrela: vuelve a quedar en análisis y después podrás aprobarla.</p>
            )}
            {!reabre && (
              <SelectField key={`encargado-${personas.isSuccess}`} label="Encargado del proyecto" required={decide} value={v.encargado}
                onChange={set('encargado')} disabled={resuelta}
                hint="Recibe el aviso y arma el proyecto: plantilla, fechas y líderes por departamento. Queda como su líder.">
                <option value="">Selecciona…</option>
                {encargables.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}{u.departamento ? ` · ${u.departamento}` : ''}</option>)}
              </SelectField>
            )}
            <TextArea label="Notas del análisis" rows={2} value={v.notas} onChange={set('notas')}
              hint={reabre ? 'Es el motivo que vio quien la registró.' : 'Solo las ven quienes evalúan, salvo que la rechaces: entonces son el motivo.'} />
            {decide && !porArmar && (
              <p id="faltan-aprobar" className={cn('text-sm', faltan.length ? 'text-fg' : 'text-muted')}>
                {faltan.length
                  ? <>Para aprobarla falta: <span className="font-medium">{faltan.join(', ')}</span>.</>
                  : 'Lista para aprobarse: al aprobarla, su encargado recibe un aviso para armar el proyecto.'}
              </p>
            )}
            {porArmar && (
              <p id="faltan-aprobar" className="text-sm text-muted">
                Aprobada. {usuarios.get(solicitud.id_encargado ?? 0)?.nombre ?? 'Su encargado'} tiene el aviso para armar el proyecto; si cambias de encargado, el nuevo lo recibe.
              </p>
            )}
          </Seccion>
        </>}
        <FormError error={guardar.error ?? enviarla.error ?? aprobar.error} />
      </fieldset>
      {!solicitud && docs.data?.habilitado && (
        <div className="mt-5 border-t border-border pt-5">
          <ArchivosPorSubir archivos={pendientes} onChange={setPendientes} disabled={trabajando} />
        </div>
      )}
      {solicitud && (
        <div className="mt-5 border-t border-border pt-5">
          <Documentos idSolicitud={solicitud.id_solicitud} puedeSubir={adjunta} cerrado={resuelta} compacto />
        </div>
      )}
    </Modal>
  )
}

/** Pide el motivo y la rechaza; quien la registró recibe un aviso con él. */
export function RechazarDialog({ solicitud, onClose }: { solicitud: Solicitud; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarSolicitud()
  const [motivo, setMotivo] = useState(solicitud.notas_analisis ?? '')
  const [faltaMotivo, setFaltaMotivo] = useState(false)
  return (
    <ConfirmDialog open title="Rechazar solicitud" danger confirmLabel="Rechazar" loading={guardar.isPending} error={guardar.error} onClose={onClose}
      onConfirm={() => {
        setFaltaMotivo(!motivo.trim())
        if (!motivo.trim()) return
        guardar.mutate({ id_solicitud: solicitud.id_solicitud, estado_demanda: 'Rechazado', notas_analisis: motivo.trim() }, {
          onSuccess: () => { toast.success('Solicitud rechazada'); onClose() },
        })
      }}>
      <p className="mb-3">«{solicitud.titulo}» no se convertirá en proyecto. Quien la registró recibirá un aviso con el motivo.</p>
      <TextArea label="Motivo" required rows={3} data-autofocus value={motivo} error={faltaMotivo ? 'Indica el motivo' : undefined}
        onChange={(e) => setMotivo(e.target.value)} />
    </ConfirmDialog>
  )
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] font-medium text-muted">{etiqueta}</dt>
      <dd className="mt-1 text-fg">{children}</dd>
    </div>
  )
}

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-border pt-5">
      <div>
        <h3 className="text-sm font-semibold tracking-tight text-fg">{titulo}</h3>
        {descripcion && <p className="mt-0.5 text-sm text-muted">{descripcion}</p>}
      </div>
      {children}
    </section>
  )
}

/** Archivos elegidos para una solicitud que aún no se guarda; se suben al guardarla. */
function ArchivosPorSubir({ archivos, onChange, disabled }: { archivos: File[]; onChange: (a: File[]) => void; disabled: boolean }) {
  const config = useDocumentosConfig()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  if (!config.data?.habilitado) return null
  const cfg = config.data
  const agregar = (lista: FileList) => {
    const validos = Array.from(lista).filter((a) => {
      const problema = validar(a, cfg)
      if (problema) toast.error(problema)
      return !problema
    })
    onChange([...archivos, ...validos])
  }
  return (
    <section aria-labelledby="adjuntos-titulo" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 id="adjuntos-titulo" className="text-sm font-medium">Archivos adjuntos</h3>
        <Button size="sm" icon={<Paperclip className="size-4" />} disabled={disabled} onClick={() => input.current?.click()}>Adjuntar archivos</Button>
      </div>
      <input ref={input} type="file" multiple hidden accept={cfg.extensiones.map((x) => `.${x}`).join(',')}
        onChange={(e) => { if (e.target.files) agregar(e.target.files); e.target.value = '' }} />
      {archivos.length ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {archivos.map((a, i) => (
            <li key={`${a.name}-${i}`} className="flex items-center justify-between gap-3 py-1 pl-3 pr-1 text-sm">
              <span className="min-w-0 truncate">{a.name}</span>
              <span className="flex shrink-0 items-center gap-1">
                <span className="text-xs text-muted tabular-nums">{formatBytes(a.size)}</span>
                <IconButton label={`Quitar ${a.name}`} disabled={disabled} onClick={() => onChange(archivos.filter((_, j) => j !== i))}>
                  <X className="size-4" />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">
          Opcional: minutas, formatos o capturas que ayuden a entender la necesidad. Hasta {formatBytes(cfg.max_bytes)} por archivo.
        </p>
      )}
    </section>
  )
}
