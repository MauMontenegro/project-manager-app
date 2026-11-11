import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Inbox, Pencil, Plus, SearchCheck, Undo2, X } from 'lucide-react'
import { useDemanda, useGuardarSolicitud, useRetirarSolicitud } from '@/api/control'
import { useAreas } from '@/api/hooks'
import { useEmpresaMap, useUsuarioMap } from '@/api/lookups'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge, EstadoBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { TextArea } from '@/components/ui/Field'
import { BuscarTexto, FiltroMenu } from '@/components/ui/Filtros'
import { Card, PageHeader, Table, Td, Th } from '@/components/ui/Layout'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { ProyectoFormModal } from '@/features/proyectos/ProyectoFormModal'
import { SolicitudModal, tonoEstado } from '@/features/solicitudes/SolicitudModal'
import { cn } from '@/lib/cn'
import { formatDate, formatNumber, num } from '@/lib/format'
import { DEPARTAMENTOS, DEPARTAMENTOS_PROYECTO, type EstadoDemanda, type Solicitud } from '@/types/api'

type Bandeja = 'evaluacion' | 'aprobadas' | 'rechazadas' | 'retiradas'
const bandejaDe = (e: EstadoDemanda): Bandeja =>
  e === 'En Ejecución' ? 'aprobadas' : e === 'Rechazado' ? 'rechazadas' : e === 'Retirada' ? 'retiradas' : 'evaluacion'
const EN_EVALUACION: EstadoDemanda[] = ['Solicitado', 'Analizado', 'Priorizado', 'Esperando Capacidad', 'Planeado']
/** Días hábiles sin resolverse a partir de los cuales la solicitud se marca como atrasada. */
const ESPERA_MAXIMA = 10

/** Solicitudes de proyecto: toda persona registra las suyas; Gerentes, Director y Administrador las evalúan contra el
 * portafolio. Al aprobar una (con su análisis completo) se asignan su líder y sus áreas, y nace el proyecto. */
export default function Solicitudes() {
  const { gestionaEquipo } = usePermisos()
  const { sesion } = useAuth()
  const q = useDemanda()
  const { map: empresas } = useEmpresaMap()
  const { map: usuarios } = useUsuarioMap()
  const areas = useAreas()
  const retirar = useRetirarSolicitud()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [bandeja, setBandeja] = useState<Bandeja>('evaluacion')
  const [nueva, setNueva] = useState(false)
  const [editando, setEditando] = useState<Solicitud | null>(null)
  const [analizando, setAnalizando] = useState<Solicitud | null>(null)
  const [aprobando, setAprobando] = useState<Solicitud | null>(null)
  const [rechazando, setRechazando] = useState<Solicitud | null>(null)
  const [retirando, setRetirando] = useState<Solicitud | null>(null)
  const [buscar, setBuscar] = useState('')
  const [empresa, setEmpresa] = useState('')
  const [propone, setPropone] = useState('')
  const [departamento, setDepartamento] = useState('')
  const [estado, setEstado] = useState('')
  const [mias, setMias] = useState(false)

  // Enlaces desde «Solicitar proyecto» (?nueva=1) y desde la campana (?id=).
  const idEnlace = Number(params.get('id')) || null
  const pideNueva = params.has('nueva')
  useEffect(() => {
    if (pideNueva) {
      setNueva(true)
      setParams({}, { replace: true })
    } else if (idEnlace && q.data) {
      const s = q.data.find((x) => x.id_solicitud === idEnlace)
      if (s) { setBandeja(bandejaDe(s.estado_demanda)); setEditando(s) }
      setParams({}, { replace: true })
    }
  }, [pideNueva, idEnlace, q.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const texto = buscar.trim().toLowerCase()
  const filtradas = (q.data ?? []).filter((s) =>
    (!texto || [s.titulo, s.descripcion_necesidad, usuarios.get(s.id_usuario_solicitante)?.nombre ?? ''].some((x) => x.toLowerCase().includes(texto)))
    && (!empresa || s.id_empresa === Number(empresa))
    && (!propone || s.departamento_solicitante === propone)
    && (!departamento || (departamento === 'sin' ? !s.departamento : s.departamento === departamento))
    && (!estado || s.estado_demanda === estado)
    && (!mias || s.id_usuario_solicitante === sesion?.id_usuario))
  // En evaluación, primero las que más llevan esperando; en las demás, las más recientes.
  const cuenta = (b: Bandeja) => filtradas.filter((s) => bandejaDe(s.estado_demanda) === b).length
  const lista = filtradas.filter((s) => bandejaDe(s.estado_demanda) === bandeja)
    .sort((a, b) => bandeja === 'evaluacion' ? a.fecha_solicitud.localeCompare(b.fecha_solicitud) : b.fecha_solicitud.localeCompare(a.fecha_solicitud))
  const filtrando = !!(texto || empresa || propone || departamento || estado || mias)
  const limpiar = () => { setBuscar(''); setEmpresa(''); setPropone(''); setDepartamento(''); setEstado(''); setMias(false) }
  const esMia = (s: Solicitud) => s.id_usuario_solicitante === sesion?.id_usuario
  const editable = (s: Solicitud) => s.estado_demanda === 'Solicitado' && esMia(s)
  const empresasUsadas = [...new Set((q.data ?? []).map((s) => s.id_empresa))]
    .map((id) => ({ valor: String(id), label: empresas.get(id)?.nombre_empresa ?? `Empresa ${id}` }))
    .sort((a, b) => a.label.localeCompare(b.label))

  const solicitante = (s: Solicitud) => (
    <Td className="max-w-48">
      <span className="block truncate">{usuarios.get(s.id_usuario_solicitante)?.nombre ?? '—'}</span>
      <span className="block truncate text-xs text-muted">{s.departamento_solicitante ?? 'Sin departamento'}</span>
    </Td>
  )

  return (
    <>
      <PageHeader title="Solicitudes de proyecto"
        description={gestionaEquipo
          ? 'Evalúa lo que registra la DTI contra el portafolio. Al aprobar una solicitud asignas su líder y sus áreas, y se crea el proyecto.'
          : 'Registra un proyecto para que lo evalúen los Gerentes y la Dirección, y sigue aquí el estado de los tuyos.'}
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setNueva(true)}>Nueva solicitud</Button>} />
      <Card>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3">
          <BuscarTexto value={buscar} onChange={setBuscar} label="Buscar solicitudes" placeholder="Buscar por título, necesidad o quién solicitó…"
            className="w-full sm:w-72" />
          <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-1.5">
            <FiltroMenu etiqueta="Propone" value={propone} onChange={setPropone} opciones={DEPARTAMENTOS.map((d) => ({ valor: d, label: d }))} />
            <FiltroMenu etiqueta="Empresa" value={empresa} onChange={setEmpresa} opciones={empresasUsadas} buscar={empresasUsadas.length > 8} />
            {gestionaEquipo && <>
              <FiltroMenu etiqueta="Departamento DTI" value={departamento} onChange={setDepartamento}
                opciones={[...DEPARTAMENTOS_PROYECTO.map((d) => ({ valor: d, label: d })), { valor: 'sin', label: 'Por asignar' }]} />
              {bandeja === 'evaluacion' && (
                <FiltroMenu etiqueta="Estado" value={estado} onChange={setEstado}
                  opciones={EN_EVALUACION.map((e) => ({ valor: e, label: e === 'Solicitado' ? 'Sin analizar' : e }))} />
              )}
              <label className="flex items-center gap-2 px-1 text-sm text-muted">
                <input type="checkbox" checked={mias} onChange={(e) => setMias(e.target.checked)} /> Registradas por mí
              </label>
            </>}
            {filtrando && <button type="button" onClick={limpiar} className="px-1 text-sm font-medium text-brand hover:underline">Limpiar filtros</button>}
          </div>
        </div>
        <Tabs label="Estado de las solicitudes" value={bandeja} onChange={(b) => { setBandeja(b); setEstado('') }} tabs={[
          { id: 'evaluacion', label: 'En evaluación', count: cuenta('evaluacion'), tone: gestionaEquipo && cuenta('evaluacion') > 0 ? 'warn' : undefined },
          { id: 'aprobadas', label: 'Aprobadas', count: cuenta('aprobadas') },
          { id: 'rechazadas', label: 'Rechazadas', count: cuenta('rechazadas') },
          { id: 'retiradas', label: 'Retiradas', count: cuenta('retiradas') },
        ]} />
        <div role="tabpanel" id={`panel-${bandeja}`} aria-labelledby={`tab-${bandeja}`}>
          {q.isPending ? <div className="p-5"><Skeleton className="h-32" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
            : lista.length === 0 ? (
              <EmptyState icon={<Inbox className="size-6" />} title="Sin solicitudes"
                description={filtrando ? 'Ninguna solicitud coincide con los filtros.' : bandeja === 'evaluacion' ? 'No hay solicitudes por evaluar.' : 'Aún no hay solicitudes en esta bandeja.'}
                action={filtrando ? <Button size="sm" onClick={limpiar}>Limpiar filtros</Button> : undefined} />
            ) : (
              <Table>
                <thead><tr>
                  <Th>Solicitud</Th><Th>Propone</Th><Th>Registro</Th>
                  {bandeja === 'evaluacion' && <><Th>En espera</Th>{gestionaEquipo && <Th className="w-44">Análisis</Th>}<Th>Estado</Th></>}
                  {bandeja === 'aprobadas' && <Th>Proyecto</Th>}
                  {bandeja === 'rechazadas' && <Th>Motivo</Th>}
                  <Th />
                </tr></thead>
                <tbody>
                  {lista.map((s) => (
                    <tr key={s.id_solicitud}>
                      <Td className="max-w-72">
                        <button type="button" className="block max-w-full truncate text-left font-medium hover:text-brand" onClick={() => setEditando(s)}>{s.titulo}</button>
                        <span className="block truncate text-xs text-muted">{empresas.get(s.id_empresa)?.nombre_empresa} · {areas.data?.find((a) => a.id_area === s.id_area)?.nombre_area}</span>
                      </Td>
                      {solicitante(s)}
                      <Td className="whitespace-nowrap">{formatDate(s.fecha_solicitud)}</Td>
                      {bandeja === 'evaluacion' && <>
                        <Td className="whitespace-nowrap"><Espera dias={s.dias_espera} /></Td>
                        {gestionaEquipo && <Td><Analisis s={s} /></Td>}
                        <Td><Badge tone={tonoEstado[s.estado_demanda]} dot>{s.estado_demanda === 'Solicitado' ? 'Sin analizar' : s.estado_demanda}</Badge></Td>
                      </>}
                      {bandeja === 'aprobadas' && (
                        <Td className="whitespace-nowrap">
                          {s.estado_proyecto ? <span className="flex items-center gap-2">
                            <EstadoBadge value={s.estado_proyecto} />
                            <span className="text-xs text-muted tabular-nums">{formatNumber(s.avance_proyecto ?? 0, 0)} %</span>
                          </span> : <span className="text-muted">—</span>}
                        </Td>
                      )}
                      {bandeja === 'rechazadas' && <Td className="max-w-80 text-sm">{s.notas_analisis}</Td>}
                      <Td className="text-right whitespace-nowrap">
                        {s.id_proyecto ? <Link to={`/proyectos/${s.id_proyecto}`} className="text-sm text-brand hover:underline">Ver proyecto</Link> : <>
                          {gestionaEquipo && bandeja === 'evaluacion' && <>
                            <IconButton label="Analizar" onClick={() => setAnalizando(s)}><SearchCheck className="size-4" /></IconButton>
                            <Button size="sm" variant="primary" icon={<Check className="size-4" />} disabled={s.faltantes_analisis.length > 0}
                              title={s.faltantes_analisis.length ? `Para aprobarla falta: ${s.faltantes_analisis.join(', ')}` : undefined}
                              onClick={() => setAprobando(s)}>Aprobar</Button>{' '}
                            <IconButton label="Rechazar" onClick={() => setRechazando(s)}><X className="size-4" /></IconButton>
                          </>}
                          {editable(s) && <IconButton label="Editar" onClick={() => setEditando(s)}><Pencil className="size-4" /></IconButton>}
                          {editable(s) && <IconButton label="Retirar" onClick={() => setRetirando(s)}><Undo2 className="size-4" /></IconButton>}
                        </>}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
        </div>
      </Card>

      {nueva && <SolicitudModal onClose={() => setNueva(false)} />}
      {editando && <SolicitudModal solicitud={editando} onClose={() => setEditando(null)} />}
      {analizando && <SolicitudModal analisis solicitud={analizando} onClose={() => setAnalizando(null)} />}
      {aprobando && <ProyectoFormModal solicitud={aprobando} onClose={() => setAprobando(null)} onSaved={(p) => navigate(`/proyectos/${p.id_proyecto}`)} />}
      {rechazando && <RechazarDialog solicitud={rechazando} onClose={() => setRechazando(null)} />}
      <ConfirmDialog open={!!retirando} title="Retirar solicitud" confirmLabel="Retirar" loading={retirar.isPending} error={retirar.error}
        onClose={() => setRetirando(null)}
        onConfirm={() => retirando && retirar.mutate(retirando.id_solicitud, { onSuccess: () => { toast.success('Solicitud retirada'); setRetirando(null) } })}>
        <p>«{retirando?.titulo}» dejará de evaluarse y pasará a Retiradas. Si la necesidad vuelve, registra una nueva.</p>
      </ConfirmDialog>
    </>
  )
}

function Espera({ dias }: { dias: number | null }) {
  if (dias === null) return <span className="text-muted">—</span>
  const atrasada = dias > ESPERA_MAXIMA
  return (
    <span className={cn('tabular-nums', atrasada ? 'font-medium text-warn' : 'text-muted')}
      title={atrasada ? `Lleva más de ${ESPERA_MAXIMA} días hábiles sin resolverse` : undefined}>
      {dias === 0 ? 'Hoy' : `${dias} ${dias === 1 ? 'día' : 'días'}`}
    </span>
  )
}

/** Puntaje si el análisis está completo; si no, lo que falta para poder aprobarla. */
function Analisis({ s }: { s: Solicitud }) {
  if (s.faltantes_analisis.length) {
    return <span className="block text-xs text-muted" title={`Falta: ${s.faltantes_analisis.join(', ')}`}>
      Falta {s.faltantes_analisis.length === 3 ? 'todo el análisis' : s.faltantes_analisis.join(', ')}
    </span>
  }
  return (
    <span className="block">
      <span className="flex items-center gap-2">
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <span className="block h-full rounded-full bg-brand" style={{ width: `${num(s.puntaje)}%` }} />
        </span>
        <span className="w-7 text-right text-xs font-semibold tabular-nums">{formatNumber(s.puntaje ?? 0, 0)}</span>
      </span>
      <span className="mt-0.5 block truncate text-xs text-muted">{s.departamento}</span>
    </span>
  )
}

function RechazarDialog({ solicitud, onClose }: { solicitud: Solicitud; onClose: () => void }) {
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
