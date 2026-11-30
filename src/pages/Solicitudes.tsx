import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Pencil, Plus, Send, Trash2, Undo2 } from 'lucide-react'
import { useDemanda, useEliminarBorrador, useEnviarSolicitud, useRetirarSolicitud } from '@/api/control'
import { useAreas } from '@/api/hooks'
import { useEmpresaMap, useUsuarioMap } from '@/api/lookups'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Badge, EstadoBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { BuscarTexto, FiltroColumna, FiltroMenu } from '@/components/ui/Filtros'
import { Card, PageHeader, Table, Td, Th } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { sumarDias } from '@/features/control/comun'
import { ProyectoFormModal } from '@/features/proyectos/ProyectoFormModal'
import { RESUELTAS, RechazarDialog, SolicitudModal, etiquetaEstado, explicaFase, faseDe, tonoEstado, tonoFase } from '@/features/solicitudes/SolicitudModal'
import { cn } from '@/lib/cn'
import { formatDate, formatNumber, todayISO } from '@/lib/format'
import { DEPARTAMENTOS, DEPARTAMENTOS_PROYECTO, ESTADOS_DEMANDA, type DepartamentoProyecto, type EstadoDemanda, type Solicitud } from '@/types/api'

const EN_EVALUACION: EstadoDemanda[] = ['Solicitado', 'En Análisis']
/** Lo que quien evalúa ve al entrar: lo que sigue abierto, sin las resueltas. */
const PENDIENTES: string[] = ['Solicitado', 'En Análisis', 'Aprobada', 'Borrador']
/** Periodos del filtro de la columna Fecha. */
const PERIODOS = [
  { valor: '7', label: 'Últimos 7 días' }, { valor: '30', label: 'Últimos 30 días' }, { valor: '90', label: 'Últimos 3 meses' },
  { valor: 'anio', label: 'Este año' },
]
const desdePeriodo = (p: string) => (p === 'anio' ? `${todayISO().slice(0, 4)}-01-01` : sumarDias(todayISO(), -Number(p)))
const mismos = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))
/** Días hábiles sin resolverse a partir de los cuales la solicitud se marca como atrasada. */
const ESPERA_MAXIMA = 10

/** Solicitudes de proyecto: toda persona registra las suyas (como borrador hasta que las envía); Gerentes, Director y Administrador las evalúan contra el
 * portafolio. Al aprobar una nombran a su encargado, que recibe un aviso y arma el proyecto (también puede hacerlo un evaluador). */
export default function Solicitudes() {
  const { gestionaEquipo } = usePermisos()
  const { sesion } = useAuth()
  const q = useDemanda()
  const { map: empresas } = useEmpresaMap()
  const { map: usuarios } = useUsuarioMap()
  const areas = useAreas()
  const retirar = useRetirarSolicitud()
  const enviar = useEnviarSolicitud()
  const eliminar = useEliminarBorrador()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [nueva, setNueva] = useState(false)
  const [editando, setEditando] = useState<Solicitud | null>(null)
  const [analizando, setAnalizando] = useState<Solicitud | null>(null)
  const [aprobando, setAprobando] = useState<Solicitud | null>(null)
  const [rechazando, setRechazando] = useState<Solicitud | null>(null)
  const [retirando, setRetirando] = useState<Solicitud | null>(null)
  const [enviando, setEnviando] = useState<Solicitud | null>(null)
  const [eliminando, setEliminando] = useState<Solicitud | null>(null)
  const [buscar, setBuscar] = useState('')
  // Filtros de columna; vacío: todas.
  const [empresasFiltro, setEmpresasFiltro] = useState<string[]>([])
  const [propone, setPropone] = useState<string[]>([])
  const [periodo, setPeriodo] = useState<string[]>([])
  const [espera, setEspera] = useState<string[]>([])
  const estadosBase = gestionaEquipo ? PENDIENTES : []
  const [estados, setEstados] = useState<string[]>(estadosBase)
  // Al cambiar de vista (p. ej. «Ver como») vuelve al filtro de estado de ese rol.
  useEffect(() => setEstados(gestionaEquipo ? PENDIENTES : []), [gestionaEquipo])
  const [departamento, setDepartamento] = useState('')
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
      if (s) abrir(s)
      setParams({}, { replace: true })
    }
  }, [pideNueva, idEnlace, q.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const texto = buscar.trim().toLowerCase()
  const filtradas = (q.data ?? []).filter((s) =>
    (!texto || [s.titulo, s.descripcion_necesidad, usuarios.get(s.id_usuario_solicitante)?.nombre ?? ''].some((x) => x.toLowerCase().includes(texto)))
    && (!empresasFiltro.length || empresasFiltro.includes(String(s.id_empresa)))
    && (!propone.length || propone.includes(s.departamento_solicitante ?? 'sin'))
    && (!periodo.length || s.fecha_solicitud.slice(0, 10) >= desdePeriodo(periodo[0]))
    && (!espera.length || (s.dias_espera !== null && espera.includes(s.dias_espera > ESPERA_MAXIMA ? 'atrasada' : 'a-tiempo')))
    && (!departamento || (departamento === 'sin' ? !s.departamentos.length : s.departamentos.includes(departamento as DepartamentoProyecto)))
    && (!estados.length || estados.includes(s.estado_demanda))
    && (!mias || s.id_usuario_solicitante === sesion?.id_usuario))
  // Primero las abiertas, de la que más lleva esperando a la más reciente; después las resueltas, de la más reciente.
  const resuelta = (s: Solicitud) => RESUELTAS.includes(s.estado_demanda)
  // Quien evalúa ve antes que nada las nuevas (sin abrir).
  const sinAbrir = (s: Solicitud) => gestionaEquipo && s.estado_demanda === 'Solicitado'
  const lista = [...filtradas].sort((a, b) => Number(sinAbrir(b)) - Number(sinAbrir(a)) || Number(resuelta(a)) - Number(resuelta(b))
    || (resuelta(a) ? b.fecha_solicitud.localeCompare(a.fecha_solicitud) : a.fecha_solicitud.localeCompare(b.fecha_solicitud)))
  const filtrando = !!(texto || empresasFiltro.length || propone.length || periodo.length || espera.length || departamento || !mismos(estados, estadosBase) || mias)
  const limpiar = () => {
    setBuscar(''); setEmpresasFiltro([]); setPropone([]); setPeriodo([]); setEspera([]); setDepartamento(''); setEstados(estadosBase); setMias(false)
  }
  const esMia = (s: Solicitud) => s.id_usuario_solicitante === sesion?.id_usuario
  const borradorMio = (s: Solicitud) => s.estado_demanda === 'Borrador' && esMia(s)
  const retirable = (s: Solicitud) => s.estado_demanda === 'Solicitado' && esMia(s)
  const puedeArmar = (s: Solicitud) => s.estado_demanda === 'Aprobada' && (gestionaEquipo || s.id_encargado === sesion?.id_usuario)
  // Quien solicita solo ve las suyas: el estado vacío lo invita a registrar la primera.
  const sinNinguna = !gestionaEquipo && q.isSuccess && q.data.length === 0
  const empresasUsadas = [...new Set((q.data ?? []).map((s) => s.id_empresa))]
    .map((id) => ({ valor: String(id), label: empresas.get(id)?.nombre_empresa ?? `Empresa ${id}` }))
    .sort((a, b) => a.label.localeCompare(b.label))

  const abrir = (s: Solicitud) => (gestionaEquipo && s.estado_demanda !== 'Borrador' ? setAnalizando(s) : setEditando(s))
  const vacio = filtrando ? { titulo: 'Sin resultados', texto: 'Ninguna solicitud coincide con los filtros.' }
    : sinNinguna ? { titulo: 'Aún no has registrado solicitudes', texto: 'Cuando necesites un sistema, una mejora o una automatización, regístralo aquí. La DTI lo evalúa y te avisa en la campana.' }
      : gestionaEquipo && estados.length ? { titulo: 'Nada pendiente', texto: 'No hay solicitudes sin abrir, en análisis ni borradores tuyos.' }
      : { titulo: 'Sin solicitudes', texto: 'Aún no hay solicitudes enviadas a la DTI.' }

  // Quien evalúa ve el estado; quien solicita, su fase (son uno a uno).
  const nombreEstado = (e: EstadoDemanda) => (gestionaEquipo ? etiquetaEstado[e] : faseDe(e))
  const estadoDe = (s: Solicitud) => gestionaEquipo
    ? <Badge tone={tonoEstado[s.estado_demanda]} dot>{etiquetaEstado[s.estado_demanda]}</Badge>
    : <span title={explicaFase[faseDe(s.estado_demanda)]}><Badge tone={tonoFase[faseDe(s.estado_demanda)]} dot>{faseDe(s.estado_demanda)}</Badge></span>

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
          ? 'Evalúa lo que registra la DTI contra el portafolio. Al aprobar una solicitud nombras a su encargado, que recibe un aviso y arma el proyecto.'
          : 'Pide aquí un proyecto a la DTI y sigue en qué va cada una de tus solicitudes. Aquí también armas los proyectos que te encarguen.'}
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setNueva(true)}>Nueva solicitud</Button>} />
      <Card>
        {!gestionaEquipo && (
          <ol aria-label="Cómo avanza una solicitud" className="grid gap-x-6 gap-y-2 border-b border-border px-4 py-3 text-sm sm:grid-cols-3">
            <li><span className="font-medium text-fg">1. Registras y envías la necesidad.</span>{' '}
              <span className="text-muted">Mientras es borrador puedes editarla y adjuntar archivos; enviada, ya no.</span></li>
            <li><span className="font-medium text-fg">2. La DTI la evalúa.</span>{' '}
              <span className="text-muted">Gerentes y Dirección la comparan con el portafolio y la capacidad.</span></li>
            <li><span className="font-medium text-fg">3. Te avisamos en la campana.</span>{' '}
              <span className="text-muted">Si se aprueba, su encargado arma el proyecto; si no, verás el motivo.</span></li>
          </ol>
        )}
        {!sinNinguna && <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3">
          <BuscarTexto value={buscar} onChange={setBuscar} label="Buscar solicitudes" placeholder="Buscar por título, problema o quién solicitó…"
            className="w-full sm:w-72" />
          <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-1.5">
            {gestionaEquipo && <>
              <FiltroMenu etiqueta="Departamento DTI" value={departamento} onChange={setDepartamento}
                opciones={[...DEPARTAMENTOS_PROYECTO.map((d) => ({ valor: d, label: d })), { valor: 'sin', label: 'Por asignar' }]} />
              <label className="flex items-center gap-2 px-1 text-sm text-muted">
                <input type="checkbox" checked={mias} onChange={(e) => setMias(e.target.checked)} /> Registradas por mí
              </label>
            </>}
            {filtrando && <button type="button" onClick={limpiar} className="px-1 text-sm font-medium text-brand hover:underline">Limpiar filtros</button>}
          </div>
        </div>}
        {q.isPending ? <div className="p-5"><Skeleton className="h-32" /></div> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
          : lista.length === 0 && !filtrando ? (
            <EmptyState title={vacio.titulo} description={vacio.texto}
              action={filtrando ? <Button size="sm" onClick={limpiar}>Limpiar filtros</Button>
                : sinNinguna ? <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setNueva(true)}>Nueva solicitud</Button>
                : estados.length ? <Button size="sm" onClick={() => setEstados([])}>Ver todas, también las resueltas</Button> : undefined} />
          ) : (
            <Table>
              <thead><tr>
                <Th><FiltroColumna etiqueta="Solicitud" filtro="Empresa" todas="Todas" value={empresasFiltro} onChange={setEmpresasFiltro} opciones={empresasUsadas} /></Th>
                {gestionaEquipo && <Th><FiltroColumna etiqueta="Propone" todas="Todos" value={propone} onChange={setPropone}
                  opciones={[...DEPARTAMENTOS.map((d) => ({ valor: d, label: d })), { valor: 'sin', label: 'Sin departamento' }]} /></Th>}
                <Th><FiltroColumna etiqueta="Fecha" unico todas="Cualquier fecha" value={periodo} onChange={setPeriodo} opciones={PERIODOS} /></Th>
                <Th><FiltroColumna etiqueta="En espera" todas="Todas" value={espera} onChange={setEspera} opciones={[
                  { valor: 'atrasada', label: `Atrasadas (más de ${ESPERA_MAXIMA} días)`, ayuda: 'Siguen sin resolverse' },
                  { valor: 'a-tiempo', label: `A tiempo (hasta ${ESPERA_MAXIMA} días)`, ayuda: 'Siguen sin resolverse' },
                ]} /></Th>
                <Th><FiltroColumna etiqueta="Estado" todas="Todas" value={estados} onChange={setEstados}
                  opciones={ESTADOS_DEMANDA.map((e) => ({ valor: e, label: nombreEstado(e) }))} /></Th>
                <Th />
              </tr></thead>
              <tbody>
                {lista.length === 0 && (
                  <tr><td colSpan={gestionaEquipo ? 6 : 5} className="px-4 py-10 text-center text-sm text-muted">
                    Ninguna solicitud coincide con los filtros.{' '}
                    <button type="button" onClick={limpiar} className="font-medium text-brand hover:underline">Limpiar filtros</button>
                  </td></tr>
                )}
                {lista.map((s) => (
                  <tr key={s.id_solicitud} className={cn(sinAbrir(s) && 'bg-brand-soft/60')}>
                    <Td className={cn('max-w-72', sinAbrir(s) && 'shadow-[inset_3px_0_0_var(--brand)]')}>
                      <span className="flex min-w-0 items-center gap-2">
                        <button type="button" aria-haspopup="dialog" className={cn('block min-w-0 truncate text-left hover:text-brand', sinAbrir(s) ? 'font-semibold' : 'font-medium')}
                          onClick={() => abrir(s)}>{s.titulo}</button>
                        {sinAbrir(s) && <span className="shrink-0 rounded bg-brand px-1.5 py-0.5 text-[11px] font-medium text-brand-fg">Nueva</span>}
                      </span>
                      <span className="block truncate text-xs text-muted">{empresas.get(s.id_empresa)?.nombre_empresa} · {areas.data?.find((a) => a.id_area === s.id_area)?.nombre_area}</span>
                    </Td>
                    {gestionaEquipo && solicitante(s)}
                    <Td className="whitespace-nowrap"><span title={s.estado_demanda === 'Borrador' ? 'Creado' : 'Enviada'}>{formatDate(s.fecha_solicitud)}</span></Td>
                    <Td className="whitespace-nowrap"><Espera dias={s.dias_espera} marca={gestionaEquipo} /></Td>
                    <Td className="max-w-64">
                      {estadoDe(s)}
                      {s.estado_proyecto && (
                        <span className="mt-1 flex items-center gap-2 text-xs text-muted">
                          Proyecto: <EstadoBadge value={s.estado_proyecto} /><span className="tabular-nums">{formatNumber(s.avance_proyecto ?? 0, 0)} %</span>
                        </span>
                      )}
                      {s.estado_demanda === 'Aprobada' && s.id_encargado && (
                        <span className="mt-1 block truncate text-xs text-muted">Encargado: {usuarios.get(s.id_encargado)?.nombre ?? '—'}</span>
                      )}
                      {s.estado_demanda === 'Rechazado' && s.notas_analisis && (
                        <span className="mt-1 block truncate text-xs text-muted" title={s.notas_analisis}>{s.notas_analisis}</span>
                      )}
                    </Td>
                    <Td className="text-right whitespace-nowrap">
                      {s.id_proyecto ? <Link to={`/proyectos/${s.id_proyecto}`} className="text-sm text-brand hover:underline">Ver proyecto</Link> : <>
                        {gestionaEquipo && EN_EVALUACION.includes(s.estado_demanda) && (
                          <Button size="sm" aria-haspopup="dialog" onClick={() => setAnalizando(s)}>Revisar</Button>
                        )}
                        {puedeArmar(s) && (
                          <Button size="sm" variant="primary" aria-haspopup="dialog" onClick={() => setAprobando(s)}>Armar proyecto</Button>
                        )}
                        {borradorMio(s) && <>
                          <IconButton label="Editar borrador" aria-haspopup="dialog" onClick={() => setEditando(s)}><Pencil className="size-4" /></IconButton>
                          <IconButton label="Enviar solicitud" onClick={() => setEnviando(s)}><Send className="size-4" /></IconButton>
                          <IconButton label="Eliminar borrador" className="hover:text-danger" onClick={() => setEliminando(s)}><Trash2 className="size-4" /></IconButton>
                        </>}
                        {retirable(s) && <IconButton label="Retirar" onClick={() => setRetirando(s)}><Undo2 className="size-4" /></IconButton>}
                      </>}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
      </Card>

      {nueva && <SolicitudModal onClose={() => setNueva(false)} />}
      {editando && <SolicitudModal solicitud={editando} onClose={() => setEditando(null)}
        onArmar={(s) => { setEditando(null); setAprobando(s) }} />}
      {analizando && <SolicitudModal analisis solicitud={analizando} onClose={() => setAnalizando(null)}
        onArmar={(s) => { setAnalizando(null); setAprobando(s) }} onRechazar={(s) => { setAnalizando(null); setRechazando(s) }} />}
      {aprobando && <ProyectoFormModal solicitud={aprobando} onClose={() => setAprobando(null)} onSaved={(p) => navigate(`/proyectos/${p.id_proyecto}`)} />}
      {rechazando && <RechazarDialog solicitud={rechazando} onClose={() => setRechazando(null)} />}
      <ConfirmDialog open={!!retirando} title="Retirar solicitud" confirmLabel="Retirar" loading={retirar.isPending} error={retirar.error}
        onClose={() => setRetirando(null)}
        onConfirm={() => retirando && retirar.mutate(retirando.id_solicitud, { onSuccess: () => { toast.success('Solicitud retirada'); setRetirando(null) } })}>
        <p>«{retirando?.titulo}» dejará de evaluarse y quedará como retirada. Si la necesidad vuelve, registra una nueva.</p>
      </ConfirmDialog>
      <ConfirmDialog open={!!enviando} title="Enviar solicitud" confirmLabel="Enviar" loading={enviar.isPending} error={enviar.error}
        onClose={() => setEnviando(null)}
        onConfirm={() => enviando && enviar.mutate(enviando.id_solicitud, {
          onSuccess: () => { toast.success('Solicitud enviada. Te avisaremos en la campana cuando haya una decisión.'); setEnviando(null) },
        })}>
        <p>«{enviando?.titulo}» llegará a los Gerentes y a la Dirección. Ya no podrás editarla ni cambiar sus archivos.</p>
      </ConfirmDialog>
      <ConfirmDialog open={!!eliminando} title="Eliminar borrador" danger confirmLabel="Eliminar" loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setEliminando(null)}
        onConfirm={() => eliminando && eliminar.mutate(eliminando.id_solicitud, { onSuccess: () => { toast.success('Borrador eliminado'); setEliminando(null) } })}>
        <p>«{eliminando?.titulo}» y sus archivos adjuntos se borrarán. No se puede deshacer.</p>
      </ConfirmDialog>
    </>
  )
}

/** Días hábiles esperando; para quien evalúa, marca en texto las que pasan de `ESPERA_MAXIMA`. */
function Espera({ dias, marca }: { dias: number | null; marca: boolean }) {
  if (dias === null) return <span className="text-muted">—</span>
  const atrasada = marca && dias > ESPERA_MAXIMA
  return (
    <span className={cn('tabular-nums', atrasada ? 'font-medium text-warn' : 'text-muted')}
      title={atrasada ? `Lleva más de ${ESPERA_MAXIMA} días hábiles sin resolverse` : undefined}>
      {dias === 0 ? 'Hoy' : `${dias} ${dias === 1 ? 'día' : 'días'}`}{atrasada && ' · atrasada'}
    </span>
  )
}

