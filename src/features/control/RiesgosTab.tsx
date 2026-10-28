import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Pencil, Plus, ShieldAlert, Trash2, Zap } from 'lucide-react'
import { useEliminarRiesgo, useGuardarRiesgo, useMaterializarRiesgo, useRiesgos } from '@/api/control'
import { useTareasProyecto, useUsuarios } from '@/api/hooks'
import { useUsuarioMap } from '@/api/lookups'
import { usePermisos } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { Card, CardHeader } from '@/components/ui/Layout'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { emptyToNull, formatDate } from '@/lib/format'
import {
  CATEGORIAS_RIESGO, CAUSAS_RAIZ, ESTADOS_FINALES, ESTRATEGIAS_RIESGO, RESPONSABLES_ORIGEN,
  type CategoriaRiesgo, type CausaRaiz, type EstrategiaRiesgo, type ProyectoDetalle, type ResponsableOrigen, type Riesgo,
} from '@/types/api'

const tonoNivel = { Alto: 'danger', Medio: 'warn', Bajo: 'ok' } as const
const fondoCelda = (sev: number) => (sev >= 15 ? 'bg-danger-soft' : sev >= 8 ? 'bg-warn-soft' : 'bg-ok-soft')
const NIVELES = ['Muy baja', 'Baja', 'Media', 'Alta', 'Muy alta']

/** Registro de riesgos: matriz probabilidad × impacto y lista. Un riesgo que ocurre se materializa en un bloqueo. */
export function RiesgosTab({ p }: { p: ProyectoDetalle }) {
  const q = useRiesgos(p.id_proyecto)
  const { gestionaProyecto } = usePermisos()
  const { map: usuarios } = useUsuarioMap()
  const gestiona = gestionaProyecto(p) && !ESTADOS_FINALES.includes(p.estado_proyecto)
  const guardar = useGuardarRiesgo()
  const eliminar = useEliminarRiesgo()
  const toast = useToast()
  const [editando, setEditando] = useState<Riesgo | 'nuevo' | null>(null)
  const [materializando, setMaterializando] = useState<Riesgo | null>(null)
  const [borrando, setBorrando] = useState<Riesgo | null>(null)
  const [celda, setCelda] = useState<[number, number] | null>(null)

  if (q.isPending) return <Card className="p-5"><Skeleton className="h-64" /></Card>
  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
  const abiertos = q.data.filter((r) => r.estado === 'Abierto')
  const lista = celda ? q.data.filter((r) => r.probabilidad === celda[0] && r.impacto === celda[1]) : q.data

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <Card>
        <CardHeader title="Matriz de riesgos" subtitle={`${abiertos.length} abiertos · clic en una celda para filtrar`} />
        <div className="p-5">
          <div className="grid grid-cols-[auto_repeat(5,1fr)] gap-1 text-center text-xs">
            {[5, 4, 3, 2, 1].map((prob) => (
              <div key={prob} className="contents">
                <span className="flex items-center justify-end pr-1 text-muted" title={NIVELES[prob - 1]}>P{prob}</span>
                {[1, 2, 3, 4, 5].map((imp) => {
                  const n = abiertos.filter((r) => r.probabilidad === prob && r.impacto === imp).length
                  const activa = celda?.[0] === prob && celda?.[1] === imp
                  return (
                    <button key={imp} type="button" aria-pressed={activa} aria-label={`Probabilidad ${prob}, impacto ${imp}: ${n} riesgos`}
                      onClick={() => setCelda(activa ? null : [prob, imp])}
                      className={cn('aspect-square rounded-md font-semibold tabular-nums', fondoCelda(prob * imp), activa && 'ring-2 ring-brand', !n && 'text-muted/40')}>
                      {n || '·'}
                    </button>
                  )
                })}
              </div>
            ))}
            <span />
            {[1, 2, 3, 4, 5].map((i) => <span key={i} className="pt-1 text-muted">I{i}</span>)}
          </div>
          <p className="mt-3 text-xs text-muted">Severidad = probabilidad × impacto: ≥ 15 alto, ≥ 8 medio. Solo cuenta los abiertos.</p>
        </div>
      </Card>

      <Card>
        <CardHeader title="Registro de riesgos" subtitle={celda ? `Filtrado: P${celda[0]} × I${celda[1]}` : 'Abiertos primero, por severidad'}
          action={gestiona && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditando('nuevo')}>Nuevo riesgo</Button>} />
        {lista.length === 0 ? <EmptyState icon={<ShieldAlert className="size-6" />} title="Sin riesgos registrados" description="Anticipa lo que podría salir mal y su plan de respuesta." /> : (
          <ul className="divide-y divide-border">
            {lista.map((r) => (
              <li key={r.id_riesgo} className={cn('flex flex-wrap items-start justify-between gap-3 px-5 py-3', r.estado !== 'Abierto' && 'opacity-70')}>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {r.titulo}
                    <Badge tone={tonoNivel[r.nivel]}>{r.nivel} · {r.severidad}</Badge>
                    {r.estado !== 'Abierto' && <Badge tone={r.estado === 'Materializado' ? 'danger' : 'ok'}>{r.estado}</Badge>}
                    {r.revision_vencida && <Badge tone="warn">Revisión vencida</Badge>}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {r.categoria} · P{r.probabilidad} × I{r.impacto} · {r.estrategia}
                    {r.id_responsable && ` · ${usuarios.get(r.id_responsable)?.nombre ?? '—'}`}
                    {r.fecha_revision && ` · revisar ${formatDate(r.fecha_revision)}`}
                  </p>
                  {r.plan_respuesta && <p className="mt-1 text-sm">{r.plan_respuesta}</p>}
                </div>
                {gestiona && r.estado === 'Abierto' && (
                  <div className="flex items-center gap-1">
                    <Button size="sm" icon={<Zap className="size-4" />} onClick={() => setMaterializando(r)}>Materializar</Button>
                    <IconButton label="Cerrar riesgo" onClick={() => guardar.mutate({ id_proyecto: r.id_proyecto, id_riesgo: r.id_riesgo, estado: 'Cerrado' }, { onSuccess: () => toast.success('Riesgo cerrado') })}>
                      <CheckCircle2 className="size-4" />
                    </IconButton>
                    <IconButton label="Editar riesgo" onClick={() => setEditando(r)}><Pencil className="size-4" /></IconButton>
                    <IconButton label="Eliminar riesgo" onClick={() => setBorrando(r)}><Trash2 className="size-4" /></IconButton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editando && <RiesgoModal p={p} riesgo={editando === 'nuevo' ? undefined : editando} onClose={() => setEditando(null)} />}
      {materializando && <MaterializarModal p={p} riesgo={materializando} onClose={() => setMaterializando(null)} />}
      <ConfirmDialog open={!!borrando} title="Eliminar riesgo" danger confirmLabel="Eliminar" loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrando(null)}
        onConfirm={() => borrando && eliminar.mutate({ id_proyecto: borrando.id_proyecto, id_riesgo: borrando.id_riesgo }, { onSuccess: () => { toast.success('Riesgo eliminado'); setBorrando(null) } })}>
        <p>Se eliminará «{borrando?.titulo}». Si ya no aplica, mejor ciérralo para conservar el historial.</p>
      </ConfirmDialog>
    </div>
  )
}

function RiesgoModal({ p, riesgo, onClose }: { p: ProyectoDetalle; riesgo?: Riesgo; onClose: () => void }) {
  const toast = useToast()
  const guardar = useGuardarRiesgo()
  const personas = useUsuarios({ activo: true })
  const [v, setV] = useState({
    titulo: riesgo?.titulo ?? '', descripcion: riesgo?.descripcion ?? '', categoria: (riesgo?.categoria ?? 'Plazo') as CategoriaRiesgo,
    probabilidad: String(riesgo?.probabilidad ?? 3), impacto: String(riesgo?.impacto ?? 3),
    estrategia: (riesgo?.estrategia ?? 'Mitigar') as EstrategiaRiesgo, plan: riesgo?.plan_respuesta ?? '',
    responsable: riesgo?.id_responsable ? String(riesgo.id_responsable) : '', revision: riesgo?.fecha_revision ?? '',
  })
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })
  const sev = Number(v.probabilidad) * Number(v.impacto)
  return (
    <Modal open onClose={onClose} size="lg" title={riesgo ? 'Editar riesgo' : 'Nuevo riesgo'}
      footer={<>
        <Button onClick={onClose} disabled={guardar.isPending}>Cancelar</Button>
        <Button variant="primary" disabled={!v.titulo.trim()} loading={guardar.isPending} onClick={() => guardar.mutate({
          id_proyecto: riesgo?.id_proyecto ?? p.id_proyecto, id_riesgo: riesgo?.id_riesgo, titulo: v.titulo.trim(),
          descripcion: emptyToNull(v.descripcion.trim()), categoria: v.categoria, probabilidad: Number(v.probabilidad),
          impacto: Number(v.impacto), estrategia: v.estrategia, plan_respuesta: emptyToNull(v.plan.trim()),
          id_responsable: v.responsable ? Number(v.responsable) : null, fecha_revision: v.revision || null,
        }, { onSuccess: () => { toast.success(riesgo ? 'Riesgo actualizado' : 'Riesgo registrado'); onClose() } })}>{riesgo ? 'Guardar' : 'Registrar'}</Button>
      </>}>
      <div className="space-y-4">
        <TextField label="Riesgo" required data-autofocus value={v.titulo} onChange={set('titulo')} maxLength={200} placeholder="p. ej. Usuarios clave sin disponibilidad para UAT" />
        <TextArea label="Descripción (causa y efecto)" rows={2} value={v.descripcion} onChange={set('descripcion')} />
        <div className="grid gap-4 sm:grid-cols-4">
          <SelectField label="Categoría" value={v.categoria} onChange={set('categoria')}>{CATEGORIAS_RIESGO.map((c) => <option key={c}>{c}</option>)}</SelectField>
          <SelectField label="Probabilidad" value={v.probabilidad} onChange={set('probabilidad')}>{NIVELES.map((n, i) => <option key={n} value={i + 1}>{i + 1} · {n}</option>)}</SelectField>
          <SelectField label="Impacto" value={v.impacto} onChange={set('impacto')}>{NIVELES.map((n, i) => <option key={n} value={i + 1}>{i + 1} · {n}</option>)}</SelectField>
          <div className="flex items-end pb-2"><Badge tone={tonoNivel[sev >= 15 ? 'Alto' : sev >= 8 ? 'Medio' : 'Bajo']}>Severidad {sev}</Badge></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="Estrategia" value={v.estrategia} onChange={set('estrategia')}>{ESTRATEGIAS_RIESGO.map((c) => <option key={c}>{c}</option>)}</SelectField>
          <SelectField label="Responsable" value={v.responsable} onChange={set('responsable')}>
            <option value="">Sin asignar</option>
            {personas.data?.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}</option>)}
          </SelectField>
          <TextField label="Próxima revisión" type="date" value={v.revision} onChange={set('revision')} />
        </div>
        <TextArea label="Plan de respuesta" rows={2} value={v.plan} onChange={set('plan')} />
        <FormError error={guardar.error} />
      </div>
    </Modal>
  )
}

function MaterializarModal({ p, riesgo, onClose }: { p: ProyectoDetalle; riesgo: Riesgo; onClose: () => void }) {
  const toast = useToast()
  const materializar = useMaterializarRiesgo()
  const tareas = useTareasProyecto(p.id_proyecto)
  const abiertas = (tareas.data ?? []).filter((t) => t.estado !== 'Finalizado')
  const [tarea, setTarea] = useState('')
  const [causa, setCausa] = useState<CausaRaiz>('Dependencia Externa')
  const [origen, setOrigen] = useState<ResponsableOrigen>('Tercero')
  const [descripcion, setDescripcion] = useState('')
  return (
    <Modal open onClose={onClose} title={`Materializar «${riesgo.titulo}»`} description="Se registra un bloqueo y el riesgo queda ligado a él."
      footer={<>
        <Button onClick={onClose} disabled={materializar.isPending}>Cancelar</Button>
        <Button variant="danger" icon={<AlertTriangle className="size-4" />} loading={materializar.isPending} disabled={p.es_conjunto && !tarea}
          onClick={() => materializar.mutate({
            id_proyecto: riesgo.id_proyecto, id_riesgo: riesgo.id_riesgo, id_tarea: tarea ? Number(tarea) : null,
            causa_raiz: causa, responsable_origen: origen, descripcion: emptyToNull(descripcion.trim()),
          }, { onSuccess: () => { toast.success('Riesgo materializado: se registró el bloqueo'); onClose() } })}>Registrar bloqueo</Button>
      </>}>
      <div className="space-y-4">
        <SelectField label="Tarea bloqueada" value={tarea} onChange={(e) => setTarea(e.target.value)}
          hint={p.es_conjunto ? 'En un conjunto, elige la tarea' : 'Sin tarea, el bloqueo es de la etapa actual'}>
          {!p.es_conjunto && <option value="">Etapa actual del proyecto</option>}
          {p.es_conjunto && <option value="">Selecciona…</option>}
          {abiertas.map((t) => <option key={t.id_tarea} value={t.id_tarea}>{t.titulo}</option>)}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Causa" value={causa} onChange={(e) => setCausa(e.target.value as CausaRaiz)}>{CAUSAS_RAIZ.map((c) => <option key={c}>{c}</option>)}</SelectField>
          <SelectField label="Origen" value={origen} onChange={(e) => setOrigen(e.target.value as ResponsableOrigen)}>{RESPONSABLES_ORIGEN.map((c) => <option key={c}>{c}</option>)}</SelectField>
        </div>
        <TextArea label="Qué pasó" rows={2} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
        <FormError error={materializar.error} />
      </div>
    </Modal>
  )
}
