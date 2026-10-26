import { useMemo, useState } from 'react'
import { BarChart3, BarChartHorizontal, Gauge, LineChart, PieChart, Rows3, Table2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { SelectField, TextField } from '@/components/ui/Field'
import { cn } from '@/lib/cn'
import { useDebounce } from '@/lib/useDebounce'
import type { CatalogoReporte, FuenteReporte, TipoWidget, WidgetReporte } from '@/types/api'
import { ANCHOS, CuerpoWidget, etiquetaAncho, type FiltrosConsulta } from './WidgetReporte'

const TIPOS: Array<{ id: TipoWidget; label: string; icon: typeof Gauge; ayuda: string }> = [
  { id: 'kpi', label: 'Indicador', icon: Gauge, ayuda: 'Un número total' },
  { id: 'barras', label: 'Barras', icon: BarChartHorizontal, ayuda: 'Comparar categorías' },
  { id: 'columnas', label: 'Columnas', icon: BarChart3, ayuda: 'Comparar en el tiempo o por categoría' },
  { id: 'apiladas', label: 'Barras 100%', icon: Rows3, ayuda: 'Proporción de cada parte por categoría' },
  { id: 'linea', label: 'Línea', icon: LineChart, ayuda: 'Tendencia por mes o semana' },
  { id: 'dona', label: 'Dona', icon: PieChart, ayuda: 'Partes de un total (pocas categorías)' },
  { id: 'tabla', label: 'Tabla', icon: Table2, ayuda: 'Varias medidas por fila' },
]

/** Widgets nuevos: de la primera fuente, contando por departamento. */
export function widgetNuevo(catalogo: CatalogoReporte): WidgetReporte {
  const f = catalogo.fuentes[0]
  return {
    id: Math.random().toString(36).slice(2, 10), titulo: `${f.etiqueta} por departamento`, tipo: 'barras', ancho: 6,
    consulta: { fuente: f.id, medidas: [f.medidas[0].id], agrupar_por: 'departamento', serie: null, filtros: {}, limite: 12 },
  }
}

/** Mantiene la consulta coherente con el tipo y la fuente (quita lo que ya no aplica). */
function ajustar(w: WidgetReporte, fuente: FuenteReporte): WidgetReporte {
  const c = { ...w.consulta }
  const existe = (id: string | null) => !!id && fuente.dimensiones.some((d) => d.id === id)
  c.medidas = c.medidas.filter((m) => fuente.medidas.some((x) => x.id === m))
  if (!c.medidas.length) c.medidas = [fuente.medidas[0].id]
  if (w.tipo !== 'tabla' && w.tipo !== 'kpi') c.medidas = c.medidas.slice(0, 1)
  if (w.tipo === 'kpi') { c.agrupar_por = null; c.serie = null }
  else if (!existe(c.agrupar_por)) c.agrupar_por = fuente.dimensiones[0].id
  const serie = fuente.dimensiones.find((d) => d.id === c.serie)
  if (!serie || !serie.admite_serie || c.serie === c.agrupar_por || w.tipo === 'dona' || w.tipo === 'kpi') c.serie = null
  if (w.tipo === 'apiladas' && !c.serie) {
    c.serie = fuente.dimensiones.find((d) => d.admite_serie && d.id !== c.agrupar_por)?.id ?? null
  }
  c.filtros = Object.fromEntries(Object.entries(c.filtros).filter(([d, v]) => existe(d) && v.length))
  return { ...w, consulta: c }
}

export function WidgetEditorModal({ inicial, catalogo, filtros, onGuardar, onClose }: {
  inicial: WidgetReporte
  catalogo: CatalogoReporte
  filtros: FiltrosConsulta
  onGuardar: (w: WidgetReporte) => void
  onClose: () => void
}) {
  const [w, setW] = useState(inicial)
  const fuente = catalogo.fuentes.find((f) => f.id === w.consulta.fuente) ?? catalogo.fuentes[0]
  const c = w.consulta
  const medida = fuente.medidas.find((m) => m.id === c.medidas[0])
  const dimGrupo = fuente.dimensiones.find((d) => d.id === c.agrupar_por)
  const aditiva = medida?.aditiva ?? true
  const cambiar = (parcial: Partial<WidgetReporte>, consulta?: Partial<WidgetReporte['consulta']>) => {
    const siguiente = { ...w, ...parcial, consulta: { ...w.consulta, ...consulta } }
    const f = catalogo.fuentes.find((x) => x.id === siguiente.consulta.fuente) ?? fuente
    setW(ajustar(siguiente, f))
  }
  const previa = useDebounce(w, 350)
  const problema = useMemo(() => {
    if (!w.titulo.trim()) return 'Ponle un título'
    if ((w.tipo === 'apiladas' || w.tipo === 'dona') && !aditiva) return 'Un promedio o porcentaje no se puede repartir en partes: elige un conteo o una suma'
    if (w.tipo === 'apiladas' && !c.serie) return 'Las barras 100% necesitan una serie'
    return null
  }, [w, aditiva, c.serie])

  const conValores = fuente.dimensiones.filter((d) => d.valores)
  const series = fuente.dimensiones.filter((d) => d.admite_serie && d.id !== c.agrupar_por)
  const admiteSerie = w.tipo !== 'kpi' && w.tipo !== 'dona'
  const multiMedida = w.tipo === 'tabla' || w.tipo === 'kpi'

  return (
    <Modal
      open onClose={onClose} size="xl" title={inicial.titulo ? 'Editar widget' : 'Nuevo widget'}
      description="Elige qué medir, cómo agruparlo y cómo verlo. La vista previa usa los filtros del dashboard."
      footer={
        <>
          {problema && <p className="mr-auto self-center text-xs text-danger">{problema}</p>}
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={!!problema} onClick={() => onGuardar({ ...w, titulo: w.titulo.trim() })}>Guardar widget</Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-5">
          <TextField label="Título" required value={w.titulo} maxLength={120} onChange={(e) => setW({ ...w, titulo: e.target.value })} data-autofocus />

          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-fg">Visualización</legend>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:grid-cols-4">
              {TIPOS.map(({ id, label, icon: Icon, ayuda }) => {
                const bloqueada = (id === 'apiladas' || id === 'dona') && !aditiva
                return (
                  <button
                    key={id} type="button" title={bloqueada ? 'Requiere un conteo o una suma' : ayuda} aria-pressed={w.tipo === id} disabled={bloqueada}
                    onClick={() => cambiar({ tipo: id })}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                      w.tipo === id ? 'border-brand bg-brand-soft text-brand' : 'border-border text-muted hover:bg-surface-2 hover:text-fg',
                    )}
                  >
                    <Icon className="size-4" aria-hidden />{label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <SelectField label="Fuente de datos" hint={fuente.descripcion} value={fuente.id}
            onChange={(e) => cambiar({}, { fuente: e.target.value, filtros: {} })}>
            {catalogo.fuentes.map((f) => <option key={f.id} value={f.id}>{f.etiqueta}</option>)}
          </SelectField>

          <SelectField label={multiMedida ? 'Medida principal' : 'Medida'} hint={medida?.descripcion || undefined} value={c.medidas[0]}
            onChange={(e) => cambiar({}, { medidas: [e.target.value, ...c.medidas.slice(1).filter((m) => m !== e.target.value)] })}>
            {fuente.medidas.map((m) => <option key={m.id} value={m.id}>{m.etiqueta}</option>)}
          </SelectField>

          {multiMedida && (
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium text-fg">{w.tipo === 'tabla' ? 'Columnas adicionales' : 'Indicadores secundarios'}</legend>
              <div className="flex flex-wrap gap-1.5">
                {fuente.medidas.filter((m) => m.id !== c.medidas[0]).map((m) => {
                  const activa = c.medidas.includes(m.id)
                  return (
                    <Chip key={m.id} activo={activa} disabled={!activa && c.medidas.length >= 6}
                      onClick={() => cambiar({}, { medidas: activa ? c.medidas.filter((x) => x !== m.id) : [...c.medidas, m.id] })}>
                      {m.etiqueta}
                    </Chip>
                  )
                })}
              </div>
            </fieldset>
          )}

          {w.tipo !== 'kpi' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Agrupar por" value={c.agrupar_por ?? ''} onChange={(e) => cambiar({}, { agrupar_por: e.target.value })}>
                {fuente.dimensiones.map((d) => <option key={d.id} value={d.id}>{d.etiqueta}</option>)}
              </SelectField>
              {admiteSerie && (
                <SelectField label="Partir en series" value={c.serie ?? ''} onChange={(e) => cambiar({}, { serie: e.target.value || null })}
                  hint={w.tipo === 'linea' ? 'Una línea por valor' : aditiva ? 'Se apilan' : 'Barras lado a lado'}>
                  {w.tipo !== 'apiladas' && <option value="">Sin series</option>}
                  {series.map((d) => <option key={d.id} value={d.id}>{d.etiqueta}</option>)}
                </SelectField>
              )}
            </div>
          )}

          {dimGrupo && !dimGrupo.valores && !dimGrupo.temporal && w.tipo !== 'kpi' && (
            <TextField label="Máximo de grupos" type="number" min={2} max={50} value={c.limite}
              hint="Los de menor valor se juntan en «Otros»"
              onChange={(e) => cambiar({}, { limite: Math.max(2, Math.min(50, Number(e.target.value) || 12)) })} />
          )}

          <fieldset>
            <legend className="mb-1 text-[13px] font-medium text-fg">Filtros del widget</legend>
            <p className="mb-2 text-xs text-muted">Sin selección, incluye todo. {fuente.periodo}.</p>
            <div className="space-y-3">
              {conValores.map((d) => {
                const elegidos = c.filtros[d.id] ?? []
                return (
                  <div key={d.id}>
                    <p className="mb-1 text-xs font-medium text-muted">{d.etiqueta}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {d.valores!.map((v) => {
                        const activo = elegidos.includes(v)
                        return (
                          <Chip key={v} activo={activo}
                            onClick={() => cambiar({}, { filtros: { ...c.filtros, [d.id]: activo ? elegidos.filter((x) => x !== v) : [...elegidos, v] } })}>
                            {v}
                          </Chip>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Ancho" value={w.ancho} onChange={(e) => setW({ ...w, ancho: Number(e.target.value) as WidgetReporte['ancho'] })}>
              {!ANCHOS.some((a) => a.valor === w.ancho) && <option value={w.ancho}>{etiquetaAncho(w.ancho)}</option>}
              {ANCHOS.map((a) => <option key={a.valor} value={a.valor}>{a.label}</option>)}
            </SelectField>
            <TextField label="Nota (opcional)" value={w.descripcion ?? ''} maxLength={300}
              onChange={(e) => setW({ ...w, descripcion: e.target.value || null })} />
          </div>
        </div>

        <div className="lg:sticky lg:top-0 lg:self-start">
          <p className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Vista previa</p>
          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-fg">{w.titulo || 'Sin título'}</h3>
            {w.descripcion && <p className="mt-0.5 text-xs text-muted">{w.descripcion}</p>}
            <div className="mt-3">
              {problema ? <p className="py-8 text-center text-sm text-muted">{problema}</p>
                : <CuerpoWidget widget={previa} fuente={catalogo.fuentes.find((f) => f.id === previa.consulta.fuente)} filtros={filtros} />}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function Chip({ activo, children, ...rest }: { activo: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button" aria-pressed={activo} {...rest}
      className={cn(
        'rounded-full border px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        activo ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-border text-muted hover:bg-surface-2 hover:text-fg',
      )}
    >
      {children}
    </button>
  )
}
