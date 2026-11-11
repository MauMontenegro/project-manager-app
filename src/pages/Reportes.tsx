import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BarChart3, Check, Copy, FileDown, LayoutTemplate, MoreHorizontal, Pencil, Plus, RotateCcw, Send, Star, Trash2, X } from 'lucide-react'
import {
  useActualizarDashboard, useCatalogoReportes, useCrearDashboard, useDashboards, useDescargarPdf, useEliminarDashboard, useRestablecerDashboard,
} from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Spinner } from '@/components/ui/Feedback'
import { FilterSelect, TextField } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Layout'
import { Tabs } from '@/components/ui/Tabs'
import { Modal } from '@/components/ui/Modal'
import { MenuOpciones } from '@/components/ui/Popover'
import { useToast } from '@/components/ui/Toast'
import { AvisoEquipoTrabajo, useEquipoTrabajoActivo } from '@/features/equipos-trabajo/EquipoTrabajoActivo'
import { TarjetaWidget, type FiltrosConsulta } from '@/features/reportes/WidgetReporte'
import { WidgetEditorModal, widgetNuevo } from '@/features/reportes/WidgetEditorModal'
import { EnviarAhoraModal, EnvioFormModal, PanelEnvios, type BorradorEnvio } from '@/features/reportes/EnviosChat'
import { cn } from '@/lib/cn'
import type { CatalogoReporte, DashboardReporte, FiltrosDashboard, PeriodoDashboard, WidgetReporte } from '@/types/api'

const PERIODOS: Array<{ id: PeriodoDashboard; label: string }> = [
  { id: 'todo', label: 'Todo el tiempo' },
  { id: 'mes', label: 'Este mes' },
  { id: 'trimestre', label: 'Este trimestre' },
  { id: 'anio', label: 'Este año' },
  { id: '30d', label: 'Últimos 30 días' },
  { id: '90d', label: 'Últimos 90 días' },
  { id: 'personalizado', label: 'Personalizado…' },
]

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Rango de fechas del periodo elegido (se calcula al mirar, así «este mes» siempre es el mes en curso). */
function rango(f: FiltrosDashboard): { desde: string | null; hasta: string | null } {
  const hoy = new Date()
  const a = hoy.getFullYear()
  const m = hoy.getMonth()
  const atras = (dias: number) => { const d = new Date(hoy); d.setDate(d.getDate() - dias); return iso(d) }
  switch (f.periodo) {
    case 'mes': return { desde: iso(new Date(a, m, 1)), hasta: iso(new Date(a, m + 1, 0)) }
    case 'trimestre': { const q = Math.floor(m / 3) * 3; return { desde: iso(new Date(a, q, 1)), hasta: iso(new Date(a, q + 3, 0)) } }
    case 'anio': return { desde: `${a}-01-01`, hasta: `${a}-12-31` }
    case '30d': return { desde: atras(30), hasta: iso(hoy) }
    case '90d': return { desde: atras(90), hasta: iso(hoy) }
    case 'personalizado': return { desde: f.desde ?? null, hasta: f.hasta ?? null }
    default: return { desde: null, hasta: null }
  }
}

export default function Reportes() {
  const { gestionaEquipo } = usePermisos()
  const catalogo = useCatalogoReportes(gestionaEquipo)
  const dashboards = useDashboards(gestionaEquipo)

  if (!gestionaEquipo) {
    return (
      <>
        <PageHeader title="Reportes" />
        <EmptyState icon={<BarChart3 className="size-6" />} title="Reportes para Gerentes y Dirección"
          description="Los dashboards de estatus, salud y carga los usan los Gerentes (de su departamento) y el Director y el Administrador (de toda la DTI)." />
      </>
    )
  }
  const error = catalogo.error ?? dashboards.error
  if (error) return <><PageHeader title="Reportes" /><ErrorState error={error} onRetry={() => { void catalogo.refetch(); void dashboards.refetch() }} /></>
  if (!catalogo.data || !dashboards.data) return <Spinner className="py-24" />
  return <Tablero catalogo={catalogo.data} propios={dashboards.data.dashboards} plantillas={dashboards.data.plantillas} />
}

function Tablero({ catalogo, propios, plantillas }: { catalogo: CatalogoReporte; propios: DashboardReporte[]; plantillas: DashboardReporte[] }) {
  const { alcanceTotal } = usePermisos()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const todos = [...propios, ...plantillas]
  const elegido = todos.find((d) => d.id_dashboard === Number(params.get('d')))
    ?? propios.find((d) => d.predeterminado) ?? propios[0] ?? plantillas[0]
  const elegir = (id: number) => setParams((p) => { p.set('d', String(id)); return p }, { replace: true })
  const editable = !!elegido && (!elegido.es_plantilla || alcanceTotal)

  const actualizar = useActualizarDashboard()
  const restablecer = useRestablecerDashboard()
  const eliminar = useEliminarDashboard()
  const pdf = useDescargarPdf()

  // Edición: se trabaja sobre un borrador y se guarda de una vez.
  const [borrador, setBorrador] = useState<WidgetReporte[] | null>(null)
  const [editor, setEditor] = useState<{ widget: WidgetReporte; indice: number | null } | null>(null)
  const [arrastrado, setArrastrado] = useState<number | null>(null)
  const [sobre, setSobre] = useState<number | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const [renombrar, setRenombrar] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const [enviarChat, setEnviarChat] = useState(false)
  const [programar, setProgramar] = useState<BorradorEnvio | null>(null)
  const vista = params.get('vista') === 'envios' ? 'envios' : 'dashboards'
  const cambiarVista = (v: 'dashboards' | 'envios') => setParams((p) => { if (v === 'envios') p.set('vista', v); else p.delete('vista'); return p }, { replace: true })
  useEffect(() => { setBorrador(null) }, [elegido?.id_dashboard])

  // Filtros del dashboard: se recuerdan en él (si es tuyo) para la próxima vez.
  const [filtros, setFiltros] = useState<FiltrosDashboard>(elegido?.filtros ?? { periodo: 'todo' })
  useEffect(() => { setFiltros(elegido?.filtros ?? { periodo: 'todo' }) }, [elegido?.id_dashboard]) // eslint-disable-line react-hooks/exhaustive-deps
  const cambiarFiltros = (f: FiltrosDashboard) => {
    setFiltros(f)
    if (editable && elegido && (f.periodo !== 'personalizado' || (f.desde && f.hasta))) actualizar.mutate({ id: elegido.id_dashboard, filtros: f })
  }
  const equipoActivo = useEquipoTrabajoActivo()
  const consulta: FiltrosConsulta = useMemo(() => ({
    departamento: catalogo.alcance.global ? filtros.departamento ?? null : null,
    id_equipo_trabajo: equipoActivo.id,
    ...rango(filtros),
  }), [catalogo.alcance.global, filtros, equipoActivo.id])

  if (!elegido) return null
  const widgets = borrador ?? elegido.widgets
  const editando = borrador !== null
  const fuente = (id: string) => catalogo.fuentes.find((f) => f.id === id)

  const cambiarWidgets = (f: (l: WidgetReporte[]) => WidgetReporte[]) => setBorrador((b) => f(b ?? elegido.widgets))
  const mover = (i: number, a: number) => cambiarWidgets((l) => {
    if (a < 0 || a >= l.length || a === i) return l
    const copia = [...l]
    const [w] = copia.splice(i, 1)
    copia.splice(a, 0, w)
    return copia
  })
  const guardar = () => {
    if (!borrador) return
    actualizar.mutate({ id: elegido.id_dashboard, widgets: borrador }, {
      onSuccess: () => { setBorrador(null); toast.success('Dashboard guardado') },
      onError: (e) => toast.error(e.message),
    })
  }

  const alcance = catalogo.alcance.global
    ? filtros.departamento ? `Departamento de ${filtros.departamento}` : 'Toda la DTI'
    : `Departamento de ${catalogo.alcance.departamento}`

  const pestanas = (
    <div className="mb-5">
      <Tabs label="Secciones de reportes" value={vista} onChange={cambiarVista}
        tabs={[{ id: 'dashboards', label: 'Dashboards' }, { id: 'envios', label: 'Envíos a Google Chat' }]} />
    </div>
  )

  if (vista === 'envios') {
    return (
      <>
        <PageHeader title="Reportes" description="Envía tus dashboards al espacio de Google Chat del grupo: al momento o programados." />
        {pestanas}
        <PanelEnvios dashboards={todos} />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Reportes"
        description={`${alcance}. Arma tus dashboards con las métricas, gráficas y filtros que necesitas.`}
        actions={
          editando ? (
            <>
              <Button icon={<X className="size-4" />} onClick={() => setBorrador(null)}>Descartar</Button>
              <Button variant="primary" icon={<Check className="size-4" />} loading={actualizar.isPending} onClick={guardar}>Guardar cambios</Button>
            </>
          ) : (
            <>
              <Button icon={<Plus className="size-4" />} onClick={() => setNuevo(true)}>Nuevo dashboard</Button>
              <Button icon={<FileDown className="size-4" />} disabled={!elegido.widgets.length} loading={pdf.isPending}
                onClick={() => pdf.mutate({ id: elegido.id_dashboard, nombre: elegido.nombre }, { onError: (e) => toast.error(e.message) })}>
                Descargar PDF
              </Button>
              <Button icon={<Send className="size-4" />} disabled={!elegido.widgets.length} onClick={() => setEnviarChat(true)}>Enviar a Chat</Button>
              {editable && <Button variant="primary" icon={<Pencil className="size-4" />} onClick={() => setBorrador(elegido.widgets)}>Personalizar</Button>}
            </>
          )
        }
      />
      {!editando && pestanas}

      {/* Selector de dashboards */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Dashboards" className="flex min-w-0 flex-1 gap-1 overflow-x-auto border-b border-border">
          {todos.map((d) => {
            const activo = d.id_dashboard === elegido.id_dashboard
            return (
              <button key={d.id_dashboard} role="tab" aria-selected={activo} disabled={editando && !activo} onClick={() => elegir(d.id_dashboard)}
                className={cn(
                  '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-40',
                  activo ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-fg',
                )}>
                {d.es_plantilla && <LayoutTemplate className="size-3.5" aria-label="Plantilla" />}
                {d.predeterminado && <Star className="size-3.5 fill-current" aria-label="Predeterminado" />}
                {d.nombre}
              </button>
            )
          })}
        </div>
        {!editando && (
          <Button size="sm" variant="ghost" icon={<MoreHorizontal className="size-4" />} onClick={(e) => setMenu(e.currentTarget)} aria-label="Opciones del dashboard">
            Opciones
          </Button>
        )}
      </div>

      {elegido.es_plantilla && !editando && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-2/60 px-4 py-3 text-sm">
          <p className="text-muted">
            <span className="font-medium text-fg">Plantilla.</span> {elegido.descripcion ?? ''}{' '}
            {alcanceTotal ? 'Los cambios que hagas aquí los verán quienes creen un dashboard desde ella.' : 'Haz una copia para personalizarla.'}
          </p>
          <Button size="sm" icon={<Copy className="size-4" />} onClick={() => setNuevo(true)}>Crear mi copia</Button>
        </div>
      )}

      {/* Filtros del dashboard */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {catalogo.alcance.global ? (
          <FilterSelect label="Departamento" value={filtros.departamento ?? ''} onChange={(v) => cambiarFiltros({ ...filtros, departamento: v || null })}>
            <option value="">Toda la DTI</option>
            {catalogo.alcance.departamentos.map((d) => <option key={d} value={d}>{d}</option>)}
          </FilterSelect>
        ) : (
          <span className="inline-flex h-9 items-center rounded-lg border border-border bg-surface-2/60 px-3 text-sm text-muted">{catalogo.alcance.departamento}</span>
        )}
        <FilterSelect label="Periodo" value={filtros.periodo} onChange={(v) => cambiarFiltros({ ...filtros, periodo: v as PeriodoDashboard })}>
          {PERIODOS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </FilterSelect>
        {filtros.periodo === 'personalizado' && (
          <>
            <input type="date" aria-label="Desde" value={filtros.desde ?? ''} onChange={(e) => cambiarFiltros({ ...filtros, desde: e.target.value || null })}
              className="h-9 rounded-lg border border-border-strong bg-surface px-2 text-sm text-fg" />
            <span className="text-sm text-muted">a</span>
            <input type="date" aria-label="Hasta" value={filtros.hasta ?? ''} min={filtros.desde ?? undefined} onChange={(e) => cambiarFiltros({ ...filtros, hasta: e.target.value || null })}
              className="h-9 rounded-lg border border-border-strong bg-surface px-2 text-sm text-fg" />
          </>
        )}
      </div>
      <AvisoEquipoTrabajo que="los reportes" />

      {editando && (
        <p className="mb-3 text-xs text-muted">Arrastra un widget desde su título para reordenarlo y desde sus bordes o la esquina para cambiar su tamaño (doble clic en la esquina: alto automático). Los cambios se aplican al guardar.</p>
      )}

      {widgets.length === 0 && !editando ? (
        <EmptyState icon={<BarChart3 className="size-6" />} title="Este dashboard está vacío"
          description="Agrega widgets con las métricas que quieres seguir."
          action={editable && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => { setBorrador([]); setEditor({ widget: widgetNuevo(catalogo), indice: null }) }}>Agregar widget</Button>} />
      ) : (
        <div className="grid grid-cols-12 gap-4">
          {widgets.map((w, i) => (
            <TarjetaWidget
              key={w.id} widget={w} fuente={fuente(w.consulta.fuente)} filtros={consulta} editando={editando}
              onEditar={() => setEditor({ widget: w, indice: i })}
              onDuplicar={() => cambiarWidgets((l) => [...l.slice(0, i + 1), { ...w, id: Math.random().toString(36).slice(2, 10), titulo: `${w.titulo} (copia)` }, ...l.slice(i + 1)])}
              onEliminar={() => cambiarWidgets((l) => l.filter((_, k) => k !== i))}
              onMover={(d) => mover(i, i + d)}
              onTamano={(t) => cambiarWidgets((l) => l.map((x, k) => (k === i ? { ...x, ...t } : x)))}
              arrastre={{
                sobre: sobre === i && arrastrado !== i,
                onDragStart: () => setArrastrado(i),
                onDragOver: (e) => { e.preventDefault(); setSobre(i) },
                onDrop: () => { if (arrastrado !== null) mover(arrastrado, i); setArrastrado(null); setSobre(null) },
                onDragEnd: () => { setArrastrado(null); setSobre(null) },
              }}
            />
          ))}
          {editando && (
            <button type="button" onClick={() => setEditor({ widget: widgetNuevo(catalogo), indice: null })}
              className="col-span-12 flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-strong text-sm font-medium text-muted transition-colors hover:border-brand hover:text-brand md:col-span-6 lg:col-span-3">
              <Plus className="size-5" aria-hidden />Agregar widget
            </button>
          )}
        </div>
      )}

      {menu && (
        <MenuOpciones
          anchor={menu} label="Opciones del dashboard" onClose={() => setMenu(null)} width={260}
          opciones={[
            { valor: 'duplicar', label: elegido.es_plantilla ? 'Crear mi copia' : 'Duplicar', contenido: <Opcion icon={Copy}>{elegido.es_plantilla ? 'Crear mi copia' : 'Duplicar'}</Opcion> },
            ...(editable ? [{ valor: 'renombrar', label: 'Renombrar', contenido: <Opcion icon={Pencil}>Renombrar</Opcion> }] : []),
            ...(!elegido.es_plantilla && !elegido.predeterminado ? [{ valor: 'predeterminado', label: 'Abrir al entrar', contenido: <Opcion icon={Star}>Abrir al entrar</Opcion> }] : []),
            ...(!elegido.es_plantilla && elegido.id_plantilla ? [{ valor: 'restablecer', label: 'Restablecer a la plantilla', contenido: <Opcion icon={RotateCcw}>Restablecer a la plantilla</Opcion>, ayuda: 'Vuelve a los widgets de la plantilla' }] : []),
            ...(editable ? [{ valor: 'eliminar', label: 'Eliminar', contenido: <Opcion icon={Trash2} peligro>Eliminar</Opcion> }] : []),
          ]}
          onElegir={(v) => {
            setMenu(null)
            if (v === 'duplicar') setNuevo(true)
            if (v === 'renombrar') setRenombrar(true)
            if (v === 'predeterminado') actualizar.mutate({ id: elegido.id_dashboard, predeterminado: true }, { onSuccess: () => toast.success('Se abrirá al entrar a Reportes') })
            if (v === 'restablecer') restablecer.mutate(elegido.id_dashboard, { onSuccess: () => toast.success('Dashboard restablecido'), onError: (e) => toast.error(e.message) })
            if (v === 'eliminar') setBorrar(true)
          }}
        />
      )}

      {editor && (
        <WidgetEditorModal
          inicial={editor.widget} catalogo={catalogo} filtros={consulta} onClose={() => setEditor(null)}
          onGuardar={(w) => {
            cambiarWidgets((l) => (editor.indice === null ? [...l, w] : l.map((x, k) => (k === editor.indice ? w : x))))
            setEditor(null)
          }}
        />
      )}

      {nuevo && <NuevoDashboardModal origen={elegido} propios={propios} plantillas={plantillas} onClose={() => setNuevo(false)} onCreado={(d) => { setNuevo(false); elegir(d.id_dashboard) }} />}

      {enviarChat && (
        <EnviarAhoraModal dashboard={elegido} onClose={() => setEnviarChat(false)}
          onProgramar={(id_canal) => { setEnviarChat(false); setProgramar({ id_dashboard: elegido.id_dashboard, id_canal }) }} />
      )}
      {programar && <EnvioFormModal inicial={programar} dashboards={todos} onClose={() => setProgramar(null)} />}

      {renombrar && <RenombrarModal dashboard={elegido} onClose={() => setRenombrar(false)} />}

      <ConfirmDialog
        open={borrar} title="Eliminar dashboard" confirmLabel="Eliminar" danger loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrar(false)}
        onConfirm={() => eliminar.mutate(elegido.id_dashboard, {
          onSuccess: () => { setBorrar(false); setParams((p) => { p.delete('d'); return p }, { replace: true }); toast.success('Dashboard eliminado') },
        })}
      >
        <p>Se eliminará <strong className="text-fg">{elegido.nombre}</strong> con sus {elegido.widgets.length} widgets. Los datos no se tocan.</p>
      </ConfirmDialog>
    </>
  )
}

function Opcion({ icon: Icon, peligro, children }: { icon: typeof Copy; peligro?: boolean; children: string }) {
  return <span className={cn('flex items-center gap-2', peligro && 'text-danger')}><Icon className="size-4" aria-hidden />{children}</span>
}

function NuevoDashboardModal({ origen, propios, plantillas, onClose, onCreado }: {
  origen: DashboardReporte; propios: DashboardReporte[]; plantillas: DashboardReporte[]
  onClose: () => void; onCreado: (d: DashboardReporte) => void
}) {
  const { alcanceTotal } = usePermisos()
  const crear = useCrearDashboard()
  const [base, setBase] = useState<string>(String(origen.id_dashboard))
  const [nombre, setNombre] = useState(origen.es_plantilla ? `Mi ${origen.nombre}` : `${origen.nombre} (copia)`)
  const [plantilla, setPlantilla] = useState(false)
  const enviar = (e: React.FormEvent) => {
    e.preventDefault()
    crear.mutate(
      { nombre: nombre.trim(), id_origen: base === 'blanco' ? null : Number(base), plantilla },
      { onSuccess: onCreado },
    )
  }
  return (
    <Modal open onClose={onClose} title="Nuevo dashboard" size="sm"
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="nuevo-dashboard" loading={crear.isPending} disabled={!nombre.trim()}>Crear</Button></>}>
      <form id="nuevo-dashboard" onSubmit={enviar} className="space-y-4">
        <TextField label="Nombre" required value={nombre} maxLength={100} onChange={(e) => setNombre(e.target.value)} data-autofocus />
        <fieldset className="space-y-2">
          <legend className="mb-1 text-[13px] font-medium text-fg">Empezar desde</legend>
          {[
            ...plantillas.map((p) => ({ id: String(p.id_dashboard), label: `Plantilla: ${p.nombre}`, ayuda: `${p.widgets.length} widgets` })),
            ...propios.map((p) => ({ id: String(p.id_dashboard), label: `Copia de: ${p.nombre}`, ayuda: `${p.widgets.length} widgets` })),
            { id: 'blanco', label: 'En blanco', ayuda: 'Agregas los widgets tú' },
          ].map((o) => (
            <label key={o.id} className={cn('flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm', base === o.id ? 'border-brand bg-brand-soft/50' : 'border-border hover:bg-surface-2')}>
              <span className="flex items-center gap-2"><input type="radio" name="base" checked={base === o.id} onChange={() => setBase(o.id)} />{o.label}</span>
              <span className="text-xs text-muted">{o.ayuda}</span>
            </label>
          ))}
        </fieldset>
        {alcanceTotal && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5" checked={plantilla} onChange={(e) => setPlantilla(e.target.checked)} />
            <span>Guardar como plantilla <span className="block text-xs text-muted">La verán todos los Gerentes como punto de partida.</span></span>
          </label>
        )}
        <FormError error={crear.error} />
      </form>
    </Modal>
  )
}

function RenombrarModal({ dashboard, onClose }: { dashboard: DashboardReporte; onClose: () => void }) {
  const actualizar = useActualizarDashboard()
  const [nombre, setNombre] = useState(dashboard.nombre)
  const [descripcion, setDescripcion] = useState(dashboard.descripcion ?? '')
  return (
    <Modal open onClose={onClose} title="Renombrar dashboard" size="sm"
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="renombrar-dashboard" loading={actualizar.isPending} disabled={!nombre.trim()}>Guardar</Button></>}>
      <form id="renombrar-dashboard" className="space-y-4" onSubmit={(e) => {
        e.preventDefault()
        actualizar.mutate({ id: dashboard.id_dashboard, nombre: nombre.trim(), descripcion: descripcion.trim() || null }, { onSuccess: onClose })
      }}>
        <TextField label="Nombre" required value={nombre} maxLength={100} onChange={(e) => setNombre(e.target.value)} data-autofocus />
        <TextField label="Descripción" value={descripcion} maxLength={500} onChange={(e) => setDescripcion(e.target.value)} />
        <FormError error={actualizar.error} />
      </form>
    </Modal>
  )
}
