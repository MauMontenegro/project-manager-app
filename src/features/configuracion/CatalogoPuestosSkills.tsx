import { useState } from 'react'
import { Check, Combine, Pencil, Search, Trash2, X } from 'lucide-react'
import {
  useCreatePuesto, useDeletePuesto, useDeleteSkill, useMergeSkill, usePuestos, useRenameSkill, useSkills,
} from '@/api/hooks'
import { usePermisos } from '@/auth/AuthProvider'
import { Button, IconButton } from '@/components/ui/Button'
import { ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { Card } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import type { SkillCatalogo } from '@/types/api'
import { ACCIONES_FILA, FilaNueva, SinCoincidencias, sinAcentos } from './catalogo'

/** Catálogos del Equipo (sección de Configuración): puestos y skills. Editables por Administrador y Gerentes. */
export function CatalogoPuestosSkills() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Puestos />
      <Skills />
    </div>
  )
}

function Encabezado({ titulo, conteo, detalle, children }: { titulo: string; conteo?: number; detalle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold">{titulo} {conteo !== undefined && <span className="font-normal text-muted tabular-nums">{conteo}</span>}</h2>
        {detalle && <p className="text-xs text-muted">{detalle}</p>}
      </div>
      {children}
    </div>
  )
}

function Puestos() {
  const toast = useToast()
  const { gestionaEquipo } = usePermisos()
  const puestos = usePuestos()
  const create = useCreatePuesto()
  const remove = useDeletePuesto()

  return (
    <Card>
      <Encabezado titulo="Puestos" conteo={puestos.data?.length} detalle="El puesto de cada persona en la DTI" />
      {puestos.isPending ? <ListaSkeleton /> : puestos.isError ? <ErrorState error={puestos.error} onRetry={() => puestos.refetch()} /> : (
        <ul className="max-h-[28rem] overflow-y-auto">
          {puestos.data.map((p) => (
            <li key={p.id_puesto} className="group flex min-h-11 items-center justify-between gap-2 px-5 py-1 text-sm">
              {p.nombre_puesto}
              {gestionaEquipo && (
                <div className={ACCIONES_FILA}>
                  <IconButton className="size-8 hover:text-danger" label={`Eliminar puesto ${p.nombre_puesto}`} disabled={remove.isPending}
                    onClick={() => remove.mutate(p.id_puesto, { onSuccess: () => toast.success('Puesto eliminado') })}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              )}
            </li>
          ))}
          {puestos.data.length === 0 && <li className="px-5 py-4 text-sm text-muted">Aún no hay puestos.</li>}
        </ul>
      )}
      {gestionaEquipo && (
        <FilaNueva placeholder="Nuevo puesto" pendiente={create.isPending}
          onAgregar={(nombre_puesto, limpiar) => create.mutate({ nombre_puesto }, {
            onSuccess: (p) => { toast.success(`Puesto «${p.nombre_puesto}» agregado`); limpiar() },
          })} />
      )}
      {(create.error || remove.error) && <div className="px-5 pb-3"><FormError error={create.error ?? remove.error} /></div>}
    </Card>
  )
}

function Skills() {
  const { gestionaEquipo } = usePermisos()
  const skills = useSkills()
  const [filtro, setFiltro] = useState('')
  const rename = useRenameSkill()
  const merge = useMergeSkill()
  const remove = useDeleteSkill()
  const texto = sinAcentos(filtro.trim())
  const visibles = (skills.data ?? []).filter((s) => sinAcentos(s.nombre).includes(texto))

  return (
    <Card>
      <Encabezado titulo="Skills" conteo={skills.data?.length} detalle="Se crean al asignarlos a una persona; aquí se unifican variantes">
        <label className="relative w-full sm:w-44">
          <span className="sr-only">Buscar skill</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" placeholder="Buscar" value={filtro} onChange={(e) => setFiltro(e.target.value)}
            className="h-8 w-full rounded-md border border-border bg-surface pr-2 pl-8 text-sm placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-[var(--ring)] focus:outline-none" />
        </label>
      </Encabezado>
      {(rename.error || merge.error || remove.error) && <div className="px-5 pt-3"><FormError error={rename.error ?? merge.error ?? remove.error} /></div>}
      {skills.isPending ? <ListaSkeleton /> : skills.isError ? <ErrorState error={skills.error} onRetry={() => skills.refetch()} />
        : skills.data.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Aún no hay skills. Se agregan al editar a una persona en Equipo.</p>
        : visibles.length === 0 ? <SinCoincidencias texto={filtro} />
        : (
          <ul className="max-h-[28rem] overflow-y-auto">
            {visibles.map((s) => (
              <SkillRow key={s.id_skill} skill={s} todos={skills.data} editable={gestionaEquipo}
                onRename={(nombre, done) => rename.mutate({ id: s.id_skill, nombre }, { onSuccess: done })}
                onMerge={(id_destino, done) => merge.mutate({ id: s.id_skill, id_destino }, { onSuccess: done })}
                onDelete={() => remove.mutate(s.id_skill)} busy={rename.isPending || merge.isPending || remove.isPending} />
            ))}
          </ul>
        )}
    </Card>
  )
}

function SkillRow({ skill, todos, editable, busy, onRename, onMerge, onDelete }: {
  skill: SkillCatalogo
  todos: SkillCatalogo[]
  editable: boolean
  busy: boolean
  onRename: (nombre: string, done: () => void) => void
  onMerge: (id: number, done: () => void) => void
  onDelete: () => void
}) {
  const toast = useToast()
  const [modo, setModo] = useState<'ver' | 'renombrar' | 'fusionar' | 'eliminar'>('ver')
  const [nombre, setNombre] = useState(skill.nombre)
  const [destino, setDestino] = useState('')
  const cerrar = () => setModo('ver')
  const control = 'h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2 text-sm focus:border-brand focus:ring-2 focus:ring-[var(--ring)] focus:outline-none'

  return (
    <li className="group flex min-h-11 items-center gap-2 px-5 py-1 text-sm">
      {modo === 'renombrar' ? (
        <form className="flex flex-1 items-center gap-1" onSubmit={(e) => {
          e.preventDefault()
          if (nombre.trim() && nombre.trim() !== skill.nombre) onRename(nombre.trim(), () => { toast.success('Skill renombrado'); cerrar() })
          else cerrar()
        }}>
          <input autoFocus aria-label="Nuevo nombre" value={nombre} maxLength={50} onChange={(e) => setNombre(e.target.value)} className={control} />
          <IconButton label="Guardar" type="submit" disabled={busy}><Check className="size-4" /></IconButton>
          <IconButton label="Cancelar" onClick={cerrar}><X className="size-4" /></IconButton>
        </form>
      ) : modo === 'fusionar' ? (
        <form className="flex flex-1 items-center gap-1" onSubmit={(e) => {
          e.preventDefault()
          if (destino) onMerge(Number(destino), () => { toast.success(`«${skill.nombre}» fusionado`); cerrar() })
        }}>
          <span className="shrink-0 text-muted">{skill.nombre} →</span>
          <select autoFocus aria-label="Fusionar en" value={destino} onChange={(e) => setDestino(e.target.value)} className={control}>
            <option value="">Elige el skill que se conserva…</option>
            {todos.filter((t) => t.id_skill !== skill.id_skill).map((t) => <option key={t.id_skill} value={t.id_skill}>{t.nombre}</option>)}
          </select>
          <IconButton label="Fusionar" type="submit" disabled={busy || !destino}><Check className="size-4" /></IconButton>
          <IconButton label="Cancelar" onClick={cerrar}><X className="size-4" /></IconButton>
        </form>
      ) : modo === 'eliminar' ? (
        <div className="flex flex-1 items-center justify-between gap-2">
          <span className="text-danger">¿Quitar «{skill.nombre}» de {skill.personas} persona(s)?</span>
          <div className="flex gap-1">
            <Button size="sm" variant="danger" loading={busy} onClick={onDelete}>Eliminar</Button>
            <Button size="sm" onClick={cerrar}>No</Button>
          </div>
        </div>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate">{skill.nombre}</span>
          <span className="text-xs text-muted tabular-nums">{skill.personas} {skill.personas === 1 ? 'persona' : 'personas'}</span>
          {editable && (
            <div className={ACCIONES_FILA}>
              <IconButton className="size-8" label={`Renombrar ${skill.nombre}`} onClick={() => setModo('renombrar')}><Pencil className="size-4" /></IconButton>
              <IconButton className="size-8" label={`Fusionar ${skill.nombre} en otro`} onClick={() => setModo('fusionar')}><Combine className="size-4" /></IconButton>
              <IconButton className="size-8 hover:text-danger" label={`Eliminar ${skill.nombre}`} onClick={() => setModo('eliminar')}><Trash2 className="size-4" /></IconButton>
            </div>
          )}
        </>
      )}
    </li>
  )
}

const ListaSkeleton = () => <div className="space-y-2 p-5">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-9" />)}</div>
