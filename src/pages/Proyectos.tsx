import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarDays, ChevronRight, ChevronsDownUp, ChevronsUpDown, Columns3, FolderKanban, GanttChart, List, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { useDeleteProyectos, useEmpresas, useEtiquetas, usePlantillasProyecto, useProyectos, useUsuarios } from '@/api/hooks'
import { AvisoEquipoTrabajo, useEquipoTrabajoActivo } from '@/features/equipos-trabajo/EquipoTrabajoActivo'
import { useUsuarioMap } from '@/api/lookups'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { EstadoBadge, SemaforoBadge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ThAjustable, useColumnas, type DefColumna } from '@/components/ui/ColumnasAjustables'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { BuscarTexto, FiltroMenu, FiltroMultiple } from '@/components/ui/Filtros'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Card, PageHeader, ProgressBar, Table, Td, Th } from '@/components/ui/Layout'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDate, num } from '@/lib/format'
import { CalendarioProyectos } from '@/features/proyectos/CalendarioProyectos'
import { CronogramaProyectos } from '@/features/proyectos/CronogramaProyectos'
import { cerrado, desfaseProyecto, FONDO_TONO, textoDias } from '@/features/proyectos/fechasProyecto'
import { ConjuntoBadge, DepartamentoBadge, FiltroEtiquetas } from '@/features/proyectos/Etiquetas'
import {
  DEPARTAMENTOS_PROYECTO, ESTADOS_PROYECTO, SEMAFOROS, esDepartamentoProyecto, type DepartamentoProyecto,
  type EstadoProyecto, type Proyecto, type ProyectoBase, type ProyectosFiltro, type Semaforo,
} from '@/types/api'

const LIMIT = 20
/** Casilla (16 px) más el relleno de su celda (12 px por lado), con margen. */
const ANCHO_SELECCION = 44

/** Columnas de la lista: el usuario las reordena y redimensiona (se guarda en su navegador). Proyecto queda fija al
 * inicio: es la que lleva la jerarquía conjunto → subproyectos. */
const COLUMNAS: DefColumna[] = [
  { id: 'proyecto', etiqueta: 'Proyecto', ancho: 300, min: 180, fija: true },
  { id: 'departamento', etiqueta: 'Departamento', ancho: 170 },
  { id: 'lider', etiqueta: 'Líder', ancho: 200 },
  { id: 'etapa', etiqueta: 'Etapa', ancho: 190 },
  { id: 'avance', etiqueta: 'Avance', ancho: 160, min: 110 },
  { id: 'estatus', etiqueta: 'Estatus', ancho: 130 },
  { id: 'costo', etiqueta: 'Costo', ancho: 100 },
  { id: 'plan', etiqueta: 'Fin planeado', ancho: 150 },
  { id: 'fin', etiqueta: 'Fin estimado', ancho: 190, min: 140 },
  { id: 'real', etiqueta: 'Fin real', ancho: 120 },
]
const AYUDA_COLUMNA: Record<string, string> = {
  plan: 'Cuándo terminaba la última tarea en la primera versión del plan (al fijar la línea base)',
  fin: 'Cuándo terminará con los atrasos, pausas y dependencias de hoy (o cuándo cerró), y su desfase en días hábiles contra el fin planeado',
  real: 'Cuándo terminó realmente: se llena al completarse el proyecto',
}
/** Cronograma y calendario muestran todo el portafolio filtrado (sin paginar), hasta el máximo de la API. */
const LIMIT_SEGUIMIENTO = 200

/** Vistas del portafolio: el id viaja en `?vista=` (sin él, la lista). */
const VISTAS = [
  { id: 'lista', label: 'Lista', icon: List },
  { id: 'cronograma', label: 'Cronograma', icon: GanttChart },
  { id: 'calendario', label: 'Calendario', icon: CalendarDays },
] as const
type Vista = (typeof VISTAS)[number]['id']

/** Pestañas de espacio: el slug viaja en `?espacio=`. */
const ESPACIOS = [
  { id: 'todos', label: 'Todos', departamento: undefined },
  { id: 'infraestructura', label: 'Infraestructura', departamento: 'Infraestructura' },
  { id: 'procesos', label: 'Procesos', departamento: 'Procesos' },
  { id: 'desarrollo', label: 'Desarrollo de Software', departamento: 'Desarrollo de Software' },
] as const satisfies ReadonlyArray<{ id: string; label: string; departamento?: DepartamentoProyecto }>
type EspacioId = (typeof ESPACIOS)[number]['id']

export default function Proyectos() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { sesion } = useAuth()
  const { gestionaEquipo, alcanceTotal } = usePermisos()
  const equipoActivo = useEquipoTrabajoActivo()

  // Sin `?espacio=` se abre el del departamento de quien consulta.
  const propio = ESPACIOS.find((e) => esDepartamentoProyecto(sesion?.departamento) && e.departamento === sesion?.departamento)
  const espacio = ESPACIOS.find((e) => e.id === params.get('espacio')) ?? propio ?? ESPACIOS[0]
  const departamento = espacio.departamento
  // En «Todos», uno o varios departamentos: los proyectos en que participa al menos uno de ellos.
  const deptos = departamento ? [] : (params.get('deptos') ?? '').split(',').filter(esDepartamentoProyecto)
  /** Departamentos en los que se enfoca la vista (el del espacio o los filtrados); vacío, todos. */
  const enfoque = departamento ? [departamento] : deptos

  const semaforo = params.get('semaforo') ?? ''
  const estado = params.get('estado') ?? ''
  const etapa = params.get('etapa') ?? ''
  const empresa = params.get('empresa') ?? ''
  const lider = params.get('lider') ?? ''
  const etiquetas = (params.get('etiquetas') ?? '').split(',').filter(Boolean).map(Number)
  const buscar = params.get('q') ?? ''
  const offset = Number(params.get('offset') ?? 0)
  const vista: Vista = VISTAS.find((v) => v.id === params.get('vista'))?.id ?? 'lista'
  const enLista = vista === 'lista'

  const filtro: ProyectosFiltro = {
    limit: enLista ? LIMIT : LIMIT_SEGUIMIENTO, offset: enLista ? offset : 0, departamento,
    departamentos: deptos.length ? deptos : undefined,
    semaforo: (semaforo || undefined) as Semaforo | undefined,
    estado: (estado || undefined) as EstadoProyecto | undefined,
    etapa: etapa || undefined,
    id_empresa: empresa ? Number(empresa) : undefined,
    lider_id: lider ? Number(lider) : undefined,
    etiquetas: etiquetas.length ? etiquetas : undefined,
    buscar: buscar.trim() || undefined,
    id_equipo_trabajo: equipoActivo.id ?? undefined,
  }
  const q = useProyectos(filtro)
  const empresas = useEmpresas()
  const lideres = useUsuarios()
  const todasEtiquetas = useEtiquetas(departamento)
  const opcionesEtiquetas = (todasEtiquetas.data ?? []).filter((e) => !deptos.length || deptos.includes(e.departamento))
  const etapas = useNombresEtapa(departamento, deptos)
  const { map: usuarios } = useUsuarioMap()

  // Selección para eliminar (solo Administrador). Se vacía al cambiar de espacio, filtros o página.
  const [seleccion, setSeleccion] = useState<Set<number>>(new Set())
  const [claveSeleccion, setClaveSeleccion] = useState('')
  const clave = `${params.toString()}|${equipoActivo.id}`
  // Conjuntos abiertos o cerrados a mano; sin elección, se abren en el espacio de un departamento o con filtros (para
  // ver qué subproyecto los cumple). También se reinicia al cambiar de espacio, filtros o página.
  const [expansion, setExpansion] = useState<Record<number, boolean>>({})
  if (clave !== claveSeleccion) { setClaveSeleccion(clave); setSeleccion(new Set()); setExpansion({}) }
  const [confirmando, setConfirmando] = useState(false)
  const items = q.data?.items ?? []
  // Departamento sobra dentro del espacio de un departamento (todas serían iguales).
  const columnas = useColumnas('proyectos:columnas', COLUMNAS.map((c) => (c.id === 'departamento' ? { ...c, oculta: !!departamento } : c)))
  const idsColumnas = columnas.visibles.map((c) => c.id)
  // Solo se seleccionan proyectos de primer nivel: un conjunto se elimina con sus subproyectos.
  const aEliminar = items.filter((p) => seleccion.has(p.id_proyecto))
  const todos = items.length > 0 && items.every((p) => seleccion.has(p.id_proyecto))
  const alternar = (id: number) => setSeleccion((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id); else n.add(id)
    return n
  })
  const seleccionable = alcanceTotal
    ? { seleccion, alternar }
    : undefined

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    next.delete('offset')
    setParams(next, { replace: true })
  }
  const setOffset = (o: number) => {
    const next = new URLSearchParams(params)
    if (o) next.set('offset', String(o)); else next.delete('offset')
    setParams(next, { replace: true })
  }
  // Las etapas y etiquetas son de cada departamento: al cambiar de espacio se limpian esos filtros.
  const setEspacio = (id: EspacioId) => {
    const next = new URLSearchParams(params)
    next.set('espacio', id)
    for (const k of ['etapa', 'etiquetas', 'deptos', 'offset']) next.delete(k)
    setParams(next, { replace: true })
  }
  const secundariosActivos = !!(lider || empresa || etiquetas.length)
  const [masFiltros, setMasFiltros] = useState(false)
  const verSecundarios = masFiltros || secundariosActivos
  const limpiar = () => setParams({ espacio: espacio.id, ...(enLista ? {} : { vista }) }, { replace: true })
  const hasFilters = !!(deptos.length || semaforo || estado || etapa || empresa || lider || etiquetas.length || buscar.trim())
  const criterios: Criterios = { semaforo, estado, etapa, lider, etiquetas, buscar }
  const abiertoPorDefecto = !!departamento || hasFilters
  const conjuntos = items.filter((p) => p.es_conjunto && p.subproyectos.length > 0)
  const estaAbierto = (id: number) => expansion[id] ?? abiertoPorDefecto
  const todosAbiertos = conjuntos.length > 0 && conjuntos.every((p) => estaAbierto(p.id_proyecto))
  const expandirTodos = (abrir: boolean) => setExpansion(Object.fromEntries(conjuntos.map((p) => [p.id_proyecto, abrir])))

  return (
    <>
      <PageHeader title="Proyectos"
        description={departamento ? `Espacio de ${departamento}: sus proyectos y los conjuntos en que participa.` : 'Portafolio completo de los tres departamentos.'}
        actions={<Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/solicitudes?nueva=1')}>Solicitar proyecto</Button>} />

      <AvisoEquipoTrabajo que="los proyectos" />
      {/* Qué parte del portafolio (espacio) y cómo verla (vista). */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Espacio de proyectos" className="flex max-w-full overflow-x-auto rounded-lg bg-surface-2 p-1">
          {ESPACIOS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={espacio.id === id} onClick={() => setEspacio(id)}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors',
                espacio.id === id ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg')}>{label}</button>
          ))}
        </div>
        <div role="group" aria-label="Vista del portafolio" className="inline-flex rounded-lg border border-border bg-surface p-0.5">
          {VISTAS.map(({ id: v, label, icon: Icon }) => (
            <button key={v} type="button" aria-pressed={vista === v} onClick={() => set('vista', v === 'lista' ? '' : v)}
              className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                vista === v ? 'bg-brand-soft text-brand' : 'text-muted hover:text-fg')}>
              <Icon className="size-4" aria-hidden />{label}
            </button>
          ))}
        </div>
      </div>

      <Card>
        {/* Búsqueda, filtros y el resultado en una sola barra. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3">
          <BuscarTexto value={buscar} onChange={(v) => set('q', v)} label="Buscar proyectos por nombre" placeholder="Buscar proyecto…"
            className="w-full sm:w-60" />
          <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-1.5">
            {!departamento && (
              <FiltroMultiple etiqueta="Departamentos" value={deptos} onChange={(v) => set('deptos', v.join(','))}
                opciones={DEPARTAMENTOS_PROYECTO.map((d) => ({ valor: d, label: d }))} />
            )}
            <FiltroMenu etiqueta="Semáforo" value={semaforo} onChange={(v) => set('semaforo', v)}
              opciones={SEMAFOROS.map((s) => ({
                valor: s, label: s,
                contenido: <span className="flex items-center gap-2"><span className={cn('size-2.5 rounded-full', PUNTO_SEMAFORO[s])} aria-hidden />{s}</span>,
              }))} />
            <FiltroMenu etiqueta="Estatus" value={estado} onChange={(v) => set('estado', v)}
              opciones={ESTADOS_PROYECTO.map((s) => ({ valor: s, label: s }))} />
            <FiltroMenu etiqueta="Etapa" value={etapa} onChange={(v) => set('etapa', v)} buscar={etapas.length > 8}
              opciones={etapas.map((n) => ({ valor: n, label: n }))} />
            {verSecundarios && <>
              <FiltroMenu etiqueta="Líder" value={lider} onChange={(v) => set('lider', v)} buscar
                opciones={(lideres.data ?? []).filter((u) => u.tipo_recurso !== 'Activo').map((u) => ({ valor: String(u.id_usuario), label: u.nombre }))} />
              <FiltroMenu etiqueta="Empresa" value={empresa} onChange={(v) => set('empresa', v)} buscar
                opciones={(empresas.data ?? []).map((e) => ({ valor: String(e.id_empresa), label: e.nombre_empresa }))} />
              <FiltroEtiquetas pildora opciones={opcionesEtiquetas} value={etiquetas}
                onChange={(ids) => set('etiquetas', ids.join(','))}
                vacio={<>{departamento ? `${departamento} aún no tiene etiquetas.` : 'Aún no hay etiquetas.'}{gestionaEquipo && <> Créalas en <Link to="/configuracion?seccion=etiquetas" className="text-brand hover:underline">Configuración</Link>.</>}</>} />
            </>}
            {/* Con alguno de estos filtros activo siempre se ven: ocultarlos escondería por qué cambió el resultado. */}
            {!secundariosActivos && (
              <button type="button" aria-expanded={masFiltros} onClick={() => setMasFiltros(!masFiltros)}
                className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-fg">
                <SlidersHorizontal className="size-3.5" aria-hidden />{masFiltros ? 'Menos filtros' : 'Más filtros'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 text-sm text-muted lg:ml-auto" aria-live="polite">
            {q.data && (
              <span className="px-1 whitespace-nowrap">
                <span className="font-medium text-fg tabular-nums">{q.data.total}</span> {q.data.total === 1 ? 'proyecto' : 'proyectos'}
              </span>
            )}
            {hasFilters && <Button size="sm" variant="ghost" icon={<X className="size-4" />} onClick={limpiar}>Limpiar filtros</Button>}
            {enLista && conjuntos.length > 0 && (
              <IconButton label={todosAbiertos ? 'Contraer conjuntos' : 'Expandir conjuntos'} className="size-8" onClick={() => expandirTodos(!todosAbiertos)}>
                {todosAbiertos ? <ChevronsDownUp className="size-4" /> : <ChevronsUpDown className="size-4" />}
              </IconButton>
            )}
            {enLista && columnas.personalizado && (
              <IconButton label="Restablecer el orden y ancho de las columnas" className="size-8" onClick={columnas.restablecer}>
                <Columns3 className="size-4" />
              </IconButton>
            )}
          </div>
        </div>
          {enLista && seleccion.size > 0 && (
            <div className="flex flex-wrap items-center gap-3 border-b border-border bg-brand-soft/40 px-4 py-2.5 text-sm">
              <span className="font-medium">{seleccion.size} {seleccion.size === 1 ? 'proyecto seleccionado' : 'proyectos seleccionados'}</span>
              <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmando(true)}>Eliminar</Button>
              <Button size="sm" variant="ghost" onClick={() => setSeleccion(new Set())}>Cancelar selección</Button>
            </div>
          )}

          {q.isPending ? (
            <div className="space-y-3 p-4">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : q.data.items.length === 0 ? (
            <EmptyState icon={<FolderKanban className="size-6" />}
              title={hasFilters ? 'Ningún proyecto coincide' : departamento ? `${departamento} aún no tiene proyectos` : 'Aún no hay proyectos'}
              description={hasFilters ? 'Prueba con otros filtros.' : 'Solicita el primero: al aprobarse aparecerá aquí.'}
              action={hasFilters ? <Button onClick={limpiar}>Limpiar filtros</Button>
                : <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/solicitudes?nueva=1')}>Solicitar proyecto</Button>} />
          ) : !enLista ? (
            <div className={q.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
              {q.data.total > q.data.items.length && (
                <p className="border-b border-border bg-warn-soft px-4 py-2 text-sm text-warn">
                  Se muestran {q.data.items.length} de {q.data.total} proyectos: usa los filtros para acotar el portafolio.
                </p>
              )}
              {vista === 'cronograma'
                ? <CronogramaProyectos key={espacio.id} proyectos={q.data.items} departamento={departamento} lider={(id) => usuarios.get(id)?.nombre ?? '—'} />
                : <CalendarioProyectos proyectos={q.data.items} departamento={departamento} />}
            </div>
          ) : (
            <>
              {/* Columnas a la medida: se arrastran para reordenarlas y se redimensionan desde su borde. */}
              <Table className="table-fixed [&_td]:overflow-hidden [&_td]:text-ellipsis" style={{ minWidth: columnas.total + (alcanceTotal ? ANCHO_SELECCION : 0) }}>
                <colgroup>
                  {alcanceTotal && <col style={{ width: ANCHO_SELECCION }} />}
                  {columnas.visibles.map((c) => <col key={c.id} style={{ width: columnas.ancho(c.id) }} />)}
                </colgroup>
                <thead>
                  <tr>
                    {alcanceTotal && (
                      <Th className="px-3">
                        <input type="checkbox" className="size-4 accent-[var(--brand)]" aria-label="Seleccionar todos los proyectos de la página"
                          checked={todos} onChange={() => setSeleccion(todos ? new Set() : new Set(items.map((p) => p.id_proyecto)))} />
                      </Th>
                    )}
                    {columnas.visibles.map((c) => (
                      <ThAjustable key={c.id} col={c} columnas={columnas}>
                        {AYUDA_COLUMNA[c.id] ? <span title={AYUDA_COLUMNA[c.id]}>{c.etiqueta}</span> : c.etiqueta}
                      </ThAjustable>
                    ))}
                  </tr>
                </thead>
                <tbody className={q.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
                  {q.data.items.map((p) => (
                    <FilaProyecto key={p.id_proyecto} p={p} columnas={idsColumnas} enfoque={enfoque} seleccionable={seleccionable}
                      lider={(id) => usuarios.get(id)?.nombre ?? '—'}
                      abierto={estaAbierto(p.id_proyecto)} toggle={() => setExpansion((x) => ({ ...x, [p.id_proyecto]: !estaAbierto(p.id_proyecto) }))}
                      criterios={hasFilters ? criterios : undefined} />
                  ))}
                </tbody>
              </Table>
              <Pagination total={q.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
            </>
          )}
      </Card>

      {confirmando && (
        <EliminarSeleccionDialog proyectos={aEliminar}
          onClose={() => setConfirmando(false)} onDone={() => { setConfirmando(false); setSeleccion(new Set()) }} />
      )}
    </>
  )
}

function EliminarSeleccionDialog({ proyectos, onClose, onDone }: {
  proyectos: ProyectoBase[]; onClose: () => void; onDone: () => void
}) {
  const toast = useToast()
  const del = useDeleteProyectos()
  const conjuntos = proyectos.filter((p) => p.es_conjunto).length
  const MAX = 8
  return (
    <ConfirmDialog open danger title={proyectos.length === 1 ? 'Eliminar proyecto' : `Eliminar ${proyectos.length} proyectos`}
      confirmLabel="Eliminar" loading={del.isPending} error={del.error} onClose={onClose}
      onConfirm={() => del.mutate(proyectos.map((p) => p.id_proyecto), {
        onSuccess: ({ eliminados, fallidos }) => {
          if (eliminados) toast.success(eliminados === 1 ? 'Proyecto eliminado' : `${eliminados} proyectos eliminados`)
          for (const f of fallidos) {
            const nombre = proyectos.find((p) => p.id_proyecto === f.id)?.nombre_proyecto ?? `#${f.id}`
            toast.error(`No se eliminó “${nombre}”: ${f.motivo}`)
          }
          onDone()
        },
      })}>
      <p>Se eliminarán de forma permanente, con sus etapas, tareas, asignaciones, pausas y demás registros:</p>
      <ul className="list-disc space-y-0.5 pl-5 text-fg">
        {proyectos.slice(0, MAX).map((p) => <li key={p.id_proyecto}>{p.nombre_proyecto}</li>)}
        {proyectos.length > MAX && <li className="text-muted">y {proyectos.length - MAX} más</li>}
      </ul>
      {conjuntos > 0 && <p>Los proyectos conjuntos se eliminan junto con todos sus subproyectos.</p>}
      <p>Esta acción no se puede deshacer. Si solo quieres detener un proyecto, márcalo como “Cancelado” para conservar su historial.</p>
    </ConfirmDialog>
  )
}

type Seleccionable = {
  seleccion: Set<number>
  alternar: (id: number) => void
}

/** Nombres de etapa para el filtro: los de todas las plantillas del departamento o, en "Todos", los de los tres (o los
 * filtrados) y los de * las plantillas generales (proyectos conjuntos). */
function useNombresEtapa(departamento: DepartamentoProyecto | undefined, deptos: DepartamentoProyecto[]) {
  const infra = usePlantillasProyecto(DEPARTAMENTOS_PROYECTO[0])
  const procesos = usePlantillasProyecto(DEPARTAMENTOS_PROYECTO[1])
  const desarrollo = usePlantillasProyecto(DEPARTAMENTOS_PROYECTO[2])
  const general = usePlantillasProyecto('General')
  return useMemo(() => {
    const listas = [infra.data, procesos.data, desarrollo.data]
    const de = (d: DepartamentoProyecto) => listas[DEPARTAMENTOS_PROYECTO.indexOf(d)]
    const elegidas = departamento ? [de(departamento)] : [general.data, ...(deptos.length ? deptos.map(de) : listas)]
    return [...new Set(elegidas.flatMap((l) => l?.flatMap((p) => p.etapas.map((e) => e.nombre)) ?? []))]
  }, [departamento, deptos.join(), infra.data, procesos.data, desarrollo.data, general.data]) // eslint-disable-line react-hooks/exhaustive-deps
}

type Criterios = { semaforo: string; estado: string; etapa: string; lider: string; etiquetas: number[]; buscar: string }

/** Si un subproyecto cumple todos los filtros activos que se pueden revisar aquí (la empresa no viene en la lista).
 * `undefined`: no hay ninguno que revisar. Un conjunto aparece si él o alguno de sus subproyectos los cumple. */
function cumple(p: ProyectoBase, c: Criterios): boolean | undefined {
  const texto = c.buscar.trim().toLowerCase()
  // Cada filtro activo es una prueba; los inactivos no cuentan.
  const pruebas: boolean[] = []
  if (c.semaforo) pruebas.push(p.semaforo === c.semaforo)
  if (c.estado) pruebas.push(p.estado_proyecto === c.estado)
  if (c.etapa) pruebas.push(p.etapa_actual === c.etapa)
  if (c.lider) pruebas.push(p.lider_id === Number(c.lider))
  if (c.etiquetas.length) pruebas.push(p.etiquetas.some((e) => c.etiquetas.includes(e.id_etiqueta)))
  if (texto) pruebas.push(p.nombre_proyecto.toLowerCase().includes(texto))
  return pruebas.length ? pruebas.every(Boolean) : undefined
}

const PUNTO_SEMAFORO: Record<Semaforo, string> = { Verde: 'bg-ok', Amarillo: 'bg-warn', Rojo: 'bg-danger' }

/** Un proyecto de primer nivel; los conjuntos se despliegan con sus subproyectos. En el espacio de un departamento (o
 * con departamentos filtrados) se atenúan los subproyectos de los otros; con filtros, los que no los cumplen. */
function FilaProyecto({ p, columnas, enfoque, lider, seleccionable, abierto, toggle, criterios }: {
  p: Proyecto; columnas: string[]; enfoque: DepartamentoProyecto[]; lider: (id: number) => string; seleccionable?: Seleccionable
  abierto: boolean
  toggle: () => void
  /** Filtros activos, para resaltar los subproyectos que los cumplen. */
  criterios?: Criterios
}) {
  const subs = p.es_conjunto ? p.subproyectos : []
  // Si ningún subproyecto cumple todos a la vez (el conjunto entra filtro por filtro), no se atenúa ninguno.
  const cumplen = criterios ? subs.map((s) => cumple(s, criterios)) : []
  const n = cumplen.filter(Boolean).length
  const resaltar = n > 0
  return (
    <>
      <Fila p={p} columnas={columnas} lider={lider} seleccionable={seleccionable}
        expandir={p.es_conjunto ? { abierto, toggle } : undefined} />
      {abierto && subs.map((s, i) => {
        const fuera = enfoque.length > 0 && !(s.departamento && enfoque.includes(s.departamento))
        const noCumple = resaltar && !cumplen[i]
        return (
          <Fila key={s.id_proyecto} p={s} columnas={columnas} lider={lider} seleccionable={seleccionable}
            anidado={{ ultimo: i === subs.length - 1 }} atenuado={fuera || noCumple}
            nota={noCumple ? 'No cumple los filtros' : fuera ? `De otro departamento (${s.departamento})` : undefined} />
        )
      })}
    </>
  )
}

function Fila({ p, columnas, lider, expandir, anidado, atenuado, nota, seleccionable }: {
  p: ProyectoBase & { subproyectos?: ProyectoBase[] }
  /** Ids de las columnas visibles, en el orden elegido. */
  columnas: string[]
  lider: (id: number) => string
  seleccionable?: Seleccionable
  expandir?: { abierto: boolean; toggle: () => void }
  /** Subproyecto de un conjunto abierto; `ultimo` cierra la guía del árbol. */
  anidado?: { ultimo: boolean }
  atenuado?: boolean
  /** Por qué va atenuado. */
  nota?: string
}) {
  const navigate = useNavigate()
  const subs = p.subproyectos ?? []
  // Tabla de árbol con tres niveles de fondo de la misma paleta: el conjunto abierto se eleva (hacia surface-2) como
  // encabezado de su grupo, los proyectos van en la superficie de la tarjeta y los subproyectos se hunden (hacia el
  // fondo de la página), colgando de la flecha del conjunto con líneas guía (border-strong), sangrados y más compactos.
  const abierto = !!expandir?.abierto && subs.length > 0
  const celdas: Record<string, ReactNode> = {
    proyecto: (
      <Td className={cn('relative', anidado && 'py-2')}>
        {anidado && <GuiaArbol ultimo={anidado.ultimo} larga={columnas.includes('departamento')} />}
        <div className={cn('flex items-start gap-2', anidado && 'pl-11')}>
          {expandir ? (
            <button type="button" aria-expanded={expandir.abierto}
              aria-label={`${expandir.abierto ? 'Ocultar' : 'Mostrar'} subproyectos de ${p.nombre_proyecto}`}
              onClick={(e) => { e.stopPropagation(); expandir.toggle() }}
              className="mt-0.5 rounded p-0.5 text-muted hover:bg-surface-2 hover:text-fg">
              <ChevronRight className={cn('size-4 transition-transform', expandir.abierto && 'rotate-90')} />
            </button>
          ) : !anidado && <span className="w-5 shrink-0" aria-hidden /> /* alinea los nombres con los de los conjuntos */}
          <div className="flex min-w-0 items-center gap-2">
            <Link to={`/proyectos/${p.id_proyecto}`} onClick={(e) => e.stopPropagation()} title={nota}
              className={cn('truncate hover:text-brand hover:underline', anidado ? 'text-muted' : 'font-medium', !anidado && (atenuado ? 'text-muted' : 'text-fg'))}>
              {/* Un subproyecto se identifica por su departamento, que va en su columna: aquí solo cuelga la guía del
                  árbol (el enlace queda para lectores de pantalla). Si la columna está oculta (espacio de un
                  departamento), el departamento va aquí. */}
              {!anidado ? p.nombre_proyecto
                : columnas.includes('departamento') ? <span className="sr-only">{p.nombre_proyecto}</span>
                  : p.departamento ?? p.nombre_proyecto}
            </Link>
          </div>
        </div>
      </Td>
    ),
    departamento: (
      <Td className="whitespace-nowrap">
        {/* El departamento siempre en su columna: el conjunto se marca como tal y cada subproyecto lleva el suyo. */}
        {p.es_conjunto
          ? <span title={subs.map((s) => s.departamento).join(', ')}><ConjuntoBadge /></span>
          : <DepartamentoBadge value={p.departamento} />}
      </Td>
    ),
    lider: (
      <Td className="whitespace-nowrap">{lider(p.lider_id)}</Td>
    ),
    etapa: (
      <Td className="whitespace-nowrap text-muted">
        {p.etapa_actual ?? (p.es_conjunto ? `${subs.length} departamentos` : null)}
      </Td>
    ),
    avance: (
      <Td>
        <div className="flex items-center gap-2">
          <div className="flex-1"><ProgressBar label={`Avance de ${p.nombre_proyecto}`} value={num(p.porcentaje_avance)} /></div>
          <span className="w-9 text-right text-xs text-muted tabular-nums">{Math.round(num(p.porcentaje_avance))}%</span>
        </div>
      </Td>
    ),
    estatus: (
      <Td><EstadoBadge value={p.estado_proyecto} /></Td>
    ),
    costo: (
      <Td>{p.semaforo_costo ? <span title={p.semaforo_costo_motivo ?? undefined}><SemaforoBadge value={p.semaforo_costo} /></span> : <span className="text-xs text-muted" title={p.semaforo_costo_motivo ?? undefined}>—</span>}</Td>
    ),
    plan: (
      <Td className="whitespace-nowrap"><PlanInicial p={p} /></Td>
    ),
    fin: (
      <Td className="whitespace-nowrap"><FinActual p={p} /></Td>
    ),
    real: (
      <Td className="whitespace-nowrap">
        {p.estado_proyecto === 'Finalizado' && p.fecha_real_cierre
          ? <span className="font-medium text-fg tabular-nums">{formatDate(p.fecha_real_cierre)}</span>
          : <span className="text-xs text-muted">—</span>}
      </Td>
    ),
  }
  return (
    <tr className={cn('cursor-pointer', atenuado && 'text-muted',
      anidado ? 'bg-[color-mix(in_srgb,var(--bg)_55%,var(--surface))] hover:bg-surface-2/60'
        : abierto ? 'bg-surface-2/70 hover:bg-surface-2' : 'hover:bg-surface-2/60',
      // Sin línea entre subproyectos: solo el último la conserva y cierra el grupo.
      anidado && !anidado.ultimo && '[&>td]:border-b-transparent')}
      onClick={() => navigate(`/proyectos/${p.id_proyecto}`)}>
      {seleccionable && (
        <Td className={cn('px-3 !text-clip', anidado && 'py-2')}>
          {!anidado && (
            <input type="checkbox" className="size-4 accent-[var(--brand)]" aria-label={`Seleccionar ${p.nombre_proyecto}`}
              checked={seleccionable.seleccion.has(p.id_proyecto)}
              onClick={(e) => e.stopPropagation()} onChange={() => seleccionable.alternar(p.id_proyecto)} />
          )}
        </Td>
      )}
      {columnas.map((id) => <Fragment key={id}>{celdas[id]}</Fragment>)}
    </tr>
  )
}

/** Líneas guía de un subproyecto: bajan desde la flecha de su conjunto (centrada a 26 px del borde de la celda) y
 * doblan hacia el nombre; en el último, la guía termina en esquina. `larga`: la celda va vacía (el departamento está en
 * su columna) y el brazo se extiende; si no, se detiene antes del texto. */
function GuiaArbol({ ultimo, larga }: { ultimo: boolean; larga: boolean }) {
  return (
    <span aria-hidden>
      {!ultimo && <span className="absolute inset-y-0 left-[25.5px] w-px bg-border-strong/75" />}
      <span className={cn('absolute top-0 left-[25.5px] h-1/2 rounded-bl-md border-b border-l border-border-strong/75', larga ? 'w-16' : 'w-7')} />
    </span>
  )
}

/** Fecha de la línea base; sin fijar, en cursiva porque aún se mueve con las tareas. */
function PlanInicial({ p }: { p: ProyectoBase }) {
  if (!p.fecha_plan_inicial) return <span className="text-xs text-muted">Sin tareas</span>
  return (
    <div className="leading-tight">
      <span className={cn('tabular-nums', p.plan_fijado ? 'text-fg' : 'text-muted italic')}>{formatDate(p.fecha_plan_inicial)}</span>
      {!p.plan_fijado && (
        <p className="mt-1 text-xs text-muted" title="Fija la línea base en «Plan y cambios» cuando el plan esté completo: mientras tanto esta fecha se mueve con las tareas">
          Plan sin fijar
        </p>
      )}
    </div>
  )
}

/** ¿Llega a tiempo? El fin actual con su desfase contra el plan inicial (días hábiles, con signo) y, abajo, cuántos de
 * esos días ya se aceptaron con cambios aprobados. */
function FinActual({ p }: { p: ProyectoBase }) {
  if (!p.fecha_fin_esperada) return <span className="text-xs text-muted">—</span>
  const d = desfaseProyecto(p)
  return (
    <div className="leading-tight" title={d?.detalle}>
      <div className="flex items-center gap-2">
        <span className="font-medium text-fg tabular-nums">{formatDate(p.fecha_fin_esperada)}</span>
        {cerrado(p) ? <span className="text-xs text-muted">cerrado</span>
          : d && <span className={cn('rounded px-1.5 py-px text-xs font-semibold tabular-nums', FONDO_TONO[d.tono])}>{d.texto}</span>}
      </div>
      {d && d.aprobados > 0 && (
        <p className="mt-1 text-xs text-muted">{textoDias(d.aprobados)} {d.aprobados === 1 ? 'aprobado' : 'aprobados'}</p>
      )}
    </div>
  )
}
