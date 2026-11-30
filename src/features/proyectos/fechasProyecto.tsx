import { useState, type ReactNode } from 'react'
import { Info } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Popover } from '@/components/ui/Popover'
import { formatDate, num } from '@/lib/format'
import { ESTADOS_FINALES, fechaFinProyecto, type ProyectoBase, type Semaforo } from '@/types/api'
import { aDia } from '@/features/tareas/fechas'

export const cerrado = (p: ProyectoBase) => ESTADOS_FINALES.includes(p.estado_proyecto)

/** [inicio, fin] del proyecto en días: de su primera tarea al fin estimado (proyección por ruta crítica o, si ya cerró,
 * cierre real); sin tareas, de su fecha de inicio a la entrega (comprometida o, si no hay, tentativa). Sin inicio o sin
 * fin, `null`. */
export function rangoProyecto(p: ProyectoBase): [number, number] | null {
  const fin = p.fecha_fin_esperada ?? ((cerrado(p) && p.fecha_real_cierre) || fechaFinProyecto(p))
  const inicio = p.fecha_inicio_tareas ?? p.fecha_inicio ?? p.fecha_registro
  if (!inicio || !fin) return null
  const a = aDia(inicio)
  return [a, Math.max(a, aDia(fin))]
}

/** Más de estos días hábiles de desfase es rojo (igual que el semáforo de plazo). */
const DIAS_DESFASE_ROJO = 10
type Tono = 'ok' | 'warn' | 'danger'
export const TEXTO_TONO: Record<Tono, string> = { ok: 'text-ok', warn: 'text-warn', danger: 'text-danger' }
export const BORDE_TONO: Record<Tono, string> = { ok: 'border-ok', warn: 'border-warn', danger: 'border-danger' }
export const FONDO_TONO: Record<Tono, string> = { ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', danger: 'bg-danger-soft text-danger' }
export const ANILLO_TONO: Record<Tono, string> = { ok: '', warn: 'ring-2 ring-warn', danger: 'ring-2 ring-danger' }

export const textoDias = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'día' : 'días'}`

export type Desfase = { dias: number; aprobados: number; texto: string; detalle: string; tono: Tono }

/** Desfase del fin actual contra el plan inicial, en días hábiles (lo calcula el API: es el mismo número en la
 * lista, el cronograma y el calendario). `aprobados`: la parte ya aceptada con cambios aprobados. Sin tareas, `null`. */
export function desfaseProyecto(p: ProyectoBase): Desfase | null {
  const d = p.desfase_dias
  if (d == null) return null
  const aprobados = Math.min(p.desfase_aprobado_dias ?? 0, Math.max(d, 0))
  return {
    dias: d,
    aprobados,
    // Con signo, igual que en el cronograma: + días de atraso, − días de ventaja (signo menos tipográfico).
    texto: d === 0 ? 'A tiempo' : `${d > 0 ? '+' : '−'}${textoDias(d)}`,
    detalle: (d > 0 ? `${textoDias(d)} de atraso · ` : d < 0 ? `${textoDias(d)} de ventaja · ` : '')
      + `Fin planeado ${formatDate(p.fecha_plan_inicial)} · fin estimado ${formatDate(p.fecha_fin_esperada)}`
      + (aprobados ? ` · ${textoDias(aprobados)} aceptados con cambios aprobados` : '')
      + (p.desfase_comprometido_dias != null && p.fecha_comprometida
        ? ` · vs. comprometida ${p.desfase_comprometido_dias === 0 ? 'a tiempo' : `${p.desfase_comprometido_dias > 0 ? '+' : '−'}${textoDias(p.desfase_comprometido_dias)}`}`
        : ''),
    tono: d > DIAS_DESFASE_ROJO ? 'danger' : d > 0 ? 'warn' : 'ok',
  }
}

/** Abierto y con el fin actual después de la entrega comprometida (o tentativa): el compromiso está en riesgo. */
export function entregaEnRiesgo(p: ProyectoBase): boolean {
  const entrega = fechaFinProyecto(p)
  return !cerrado(p) && !!entrega && !!p.fecha_fin_esperada && aDia(p.fecha_fin_esperada) > aDia(entrega)
}

/** Color por semáforo (pista y relleno de avance); los cerrados van en gris. */
export function tonoProyecto(p: Pick<ProyectoBase, 'semaforo' | 'estado_proyecto'>): { pista: string; relleno: string; punto: string; borde: string } {
  if (ESTADOS_FINALES.includes(p.estado_proyecto)) return { pista: 'bg-muted/20', relleno: 'bg-muted/60', punto: 'bg-muted/60', borde: 'border-muted' }
  return TONO_SEMAFORO[p.semaforo]
}
const TONO_SEMAFORO: Record<Semaforo, { pista: string; relleno: string; punto: string; borde: string }> = {
  Verde: { pista: 'bg-ok/20', relleno: 'bg-ok', punto: 'bg-ok', borde: 'border-ok' },
  Amarillo: { pista: 'bg-warn/20', relleno: 'bg-warn', punto: 'bg-warn', borde: 'border-warn' },
  Rojo: { pista: 'bg-danger/20', relleno: 'bg-danger', punto: 'bg-danger', borde: 'border-danger' },
}

export const resumenProyecto = (p: ProyectoBase) => {
  const desfase = desfaseProyecto(p)
  return [
    p.nombre_proyecto, p.estado_proyecto, `Semáforo ${p.semaforo}`, `Avance ${Math.round(num(p.porcentaje_avance))} %`,
    `${p.fecha_inicio ? formatDate(p.fecha_inicio) : 'Sin iniciar'} → ${formatDate(fechaFinProyecto(p))}`,
    ...(entregaEnRiesgo(p) ? [`fin estimado ${formatDate(p.fecha_fin_esperada)}`] : []),
    ...(desfase && desfase.dias !== 0 ? [`Desfase: ${desfase.texto}`] : []),
  ].join(' · ')
}

/** Botón «Leyenda»: abre los colores y marcas de la vista en una capa, para no ocupar una fila de la barra. `children`:
 * marcas propias de la vista (p. ej. los íconos del calendario). */
export function LeyendaProyectos({ vista, children }: { vista: 'cronograma' | 'calendario'; children?: ReactNode }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const items = [
    { clase: TONO_SEMAFORO.Verde.punto, texto: 'En tiempo' },
    { clase: TONO_SEMAFORO.Amarillo.punto, texto: 'En riesgo' },
    { clase: TONO_SEMAFORO.Rojo.punto, texto: 'Crítico' },
    { clase: 'bg-muted/60', texto: 'Cerrado' },
  ]
  return (
    <>
      <Button size="sm" variant="ghost" icon={<Info className="size-4" />} aria-expanded={!!ancla}
        onClick={(e) => setAncla(ancla ? null : e.currentTarget)}>Leyenda</Button>
      {ancla && (
        <Popover anchor={ancla} onClose={() => setAncla(null)} label="Leyenda" width={300}>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-border p-3 text-xs">
            {items.map((i) => <li key={i.texto} className="flex items-center gap-2"><span className={`size-3 rounded-sm ${i.clase}`} aria-hidden />{i.texto}</li>)}
          </ul>
          <ul className="space-y-2 p-3 text-xs">
            {vista === 'cronograma' ? <>
              <li className="flex items-center gap-2">
                <span className="flex h-3 w-6 shrink-0 overflow-hidden rounded-sm bg-ok/20" aria-hidden><span className="w-1/2 bg-ok" /></span>
                Avance, en una barra que llega al fin estimado
              </li>
              <li className="flex items-center gap-2">
                <span className="flex w-6 shrink-0 justify-center" aria-hidden><span className="size-2.5 rotate-45 bg-warn ring-1 ring-surface" /></span>
                Entrega comprometida
              </li>
              <li className="flex items-center gap-2">
                <span className="relative flex w-6 shrink-0 items-center" aria-hidden>
                  <span className="h-[3px] w-3.5 rounded-l-full bg-border-strong" /><span className="h-[3px] flex-1 rounded-r-full bg-warn" />
                  <span className="absolute left-3.5 h-[9px] w-0.5 rounded-full bg-fg/60" />
                </span>
                Línea base: del inicio al fin planeado (la marca). En color, el atraso hasta el fin estimado
              </li>
              <li className="flex items-center gap-2">
                <span className="w-6 shrink-0 border-t-[3px] border-dotted border-border-strong" aria-hidden />
                Plan sin fijar: la línea base aún se mueve con las tareas
              </li>
              <li className="flex items-center gap-2">
                <span className="h-3 w-6 shrink-0 rounded-sm bg-surface-2" aria-hidden />
                Días inhábiles (en la escala de semanas)
              </li>
            </> : <>
              {children}
              <li className="flex items-center gap-2">
                <span className="h-3.5 w-6 shrink-0 rounded-sm border-l-2 border-danger bg-danger-soft" aria-hidden />
                Entrega en riesgo: el fin estimado la rebasa
              </li>
            </>}
          </ul>
        </Popover>
      )}
    </>
  )
}
