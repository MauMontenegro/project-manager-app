import { useId, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { useAreas, useEmpresas, useRegistrarSoporte, useUsuarios } from '@/api/hooks'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { FormError } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { emptyToNull, todayISO } from '@/lib/format'

interface FormValues {
  titulo: string
  descripcion: string
  id_usuario: string
  id_empresa: string
  id_area: string
  fecha: string
  horas: string
  resuelto: boolean
}

const required = 'Este campo es obligatorio'
/** Lo más común en un soporte: un clic en lugar de teclear. */
const HORAS_RAPIDAS = [{ h: '0.25', label: '15 min' }, { h: '0.5', label: '30 min' }, { h: '1', label: '1 h' }, { h: '2', label: '2 h' }, { h: '4', label: '4 h' }]

const ayerISO = () => {
  const d = new Date(`${todayISO()}T12:00:00`)
  d.setDate(d.getDate() - 1)
  return d.toISOString().slice(0, 10)
}

/** Empresas activas del catálogo (alfabético) y las áreas de cada una, para asociar un soporte. `conservar`: la
 * empresa que ya tiene el soporte, aunque se haya desactivado después. */
export function useEmpresasAreas(conservar?: number | null) {
  const empresas = useEmpresas()
  const areas = useAreas()
  return useMemo(() => ({
    listo: empresas.isSuccess && areas.isSuccess,
    empresas: (empresas.data ?? []).filter((e) => e.activo || e.id_empresa === conservar).sort((a, b) => a.nombre_empresa.localeCompare(b.nombre_empresa)),
    areasDe: (idEmpresa: string) => (areas.data ?? []).filter((a) => String(a.id_empresa) === idEmpresa)
      .sort((a, b) => a.nombre_area.localeCompare(b.nombre_area)),
  }), [empresas.data, empresas.isSuccess, areas.data, areas.isSuccess, conservar])
}

/** Registra un soporte: algo que no se pudo planear (un incidente, una solicitud al momento) y ya se atendió o se está
 * atendiendo. Sus horas quedan en el registro del día en que ocurrió. */
export function SoporteFormModal({ idUsuario, onClose }: { idUsuario?: number; onClose: () => void }) {
  const formId = useId()
  const toast = useToast()
  const { sesion } = useAuth()
  const permisos = usePermisos()
  const registrar = useRegistrarSoporte()
  const personas = useUsuarios({ activo: true })
  const catalogo = useEmpresasAreas()

  // Quién lo atendió: uno mismo y, si gestiona, las personas de su departamento (el Administrador, todas).
  const responsables = (personas.data ?? []).filter((u) => u.tipo_recurso !== 'Activo'
    && (u.id_usuario === sesion?.id_usuario || permisos.gestionaDepartamento(u.departamento)))

  const hoy = todayISO()
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormValues>({
    defaultValues: {
      titulo: '', descripcion: '', id_empresa: '', id_area: '', fecha: hoy, horas: '', resuelto: true,
      id_usuario: String(idUsuario ?? sesion?.id_usuario ?? ''),
    },
  })
  const horas = watch('horas')
  const fecha = watch('fecha')
  const resuelto = watch('resuelto')
  const responsable = personas.data?.find((u) => u.id_usuario === Number(watch('id_usuario')))
  const areasEmpresa = catalogo.areasDe(watch('id_empresa'))

  const onSubmit = (v: FormValues) => registrar.mutate({
    titulo: v.titulo.trim(), descripcion: emptyToNull(v.descripcion.trim()), id_usuario: Number(v.id_usuario) || undefined,
    id_empresa: Number(v.id_empresa), id_area: v.id_area ? Number(v.id_area) : null,
    fecha: v.fecha, horas: v.horas, resuelto: v.resuelto,
  }, { onSuccess: () => { toast.success('Soporte registrado'); onClose() } })

  return (
    <Modal open onClose={onClose} size="lg" title="Registrar soporte"
      description="Algo que no se pudo planear: un incidente o una solicitud al momento. Sus horas se suman al día en que ocurrió."
      footer={<>
        <Button onClick={onClose} disabled={registrar.isPending}>Cancelar</Button>
        <Button variant="primary" type="submit" form={formId} loading={registrar.isPending}>Registrar soporte</Button>
      </>}>
      <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <TextField label="¿Qué se atendió?" required maxLength={200} data-autofocus
          placeholder="p. ej. Restablecer el acceso al ERP de Cobranza"
          error={errors.titulo?.message} {...register('titulo', { validate: (v) => v.trim() !== '' || required })} />

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField key={`empresa-${catalogo.listo}`} label="Empresa atendida" required error={errors.id_empresa?.message}
            {...register('id_empresa', { required, onChange: () => setValue('id_area', '') })}>
            <option value="">Selecciona…</option>
            {catalogo.empresas.map((e) => <option key={e.id_empresa} value={e.id_empresa}>{e.nombre_empresa}</option>)}
          </SelectField>
          <SelectField key={`area-${catalogo.listo}`} label="Área" disabled={!watch('id_empresa') || areasEmpresa.length === 0}
            hint={!watch('id_empresa') ? 'Elige primero la empresa.' : areasEmpresa.length === 0 ? 'Esta empresa no tiene áreas en el catálogo.' : undefined}
            {...register('id_area')}>
            <option value="">Sin área</option>
            {areasEmpresa.map((a) => <option key={a.id_area} value={a.id_area}>{a.nombre_area}</option>)}
          </SelectField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <TextField type="date" label="¿Cuándo?" required max={hoy} error={errors.fecha?.message}
              {...register('fecha', { required, validate: (v) => v <= hoy || 'No puede ser una fecha futura' })} />
            <div className="mt-1.5 flex gap-1.5">
              {[{ f: hoy, label: 'Hoy' }, { f: ayerISO(), label: 'Ayer' }].map((x) => (
                <Chip key={x.label} activo={fecha === x.f} onClick={() => setValue('fecha', x.f, { shouldValidate: true })}>{x.label}</Chip>
              ))}
            </div>
          </div>
          <div>
            <TextField type="number" min={0.25} max={24} step="0.25" label="Horas dedicadas" required error={errors.horas?.message}
              {...register('horas', {
                required,
                validate: (v) => (Number(v) > 0 && Number(v) <= 24) || 'Entre 0.25 y 24 horas',
              })} />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {HORAS_RAPIDAS.map((x) => (
                <Chip key={x.h} activo={Number(horas) === Number(x.h)} onClick={() => setValue('horas', x.h, { shouldValidate: true })}>{x.label}</Chip>
              ))}
            </div>
          </div>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-fg">Estado</legend>
          <div role="radiogroup" className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            {[{ v: true, label: 'Resuelto' }, { v: false, label: 'Sigue en atención' }].map((x) => (
              <button key={x.label} type="button" role="radio" aria-checked={resuelto === x.v} onClick={() => setValue('resuelto', x.v)}
                className={cn('rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
                  resuelto === x.v ? 'bg-brand-soft text-brand' : 'text-muted hover:text-fg')}>{x.label}</button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {resuelto ? 'Queda finalizado ese día.'
              : 'Queda en progreso en tu tablero; registra ahí las horas que siga tomando y finalízalo al resolverlo.'}
          </p>
        </fieldset>

        {responsables.length > 1 && (
          <SelectField key={`resp-${personas.isSuccess}`} label="Lo atendió" required error={errors.id_usuario?.message}
            hint={responsable && responsable.id_usuario !== sesion?.id_usuario ? `Las horas se registran a ${responsable.nombre}.` : undefined}
            {...register('id_usuario', { required })}>
            {responsables.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}{u.departamento ? `, ${u.departamento}` : ''}</option>)}
          </SelectField>
        )}

        <TextArea label="Detalle" rows={3} placeholder="Qué pasó, cómo se resolvió o qué falta" {...register('descripcion')} />

        <FormError error={registrar.error} />
      </form>
    </Modal>
  )
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={activo} onClick={onClick}
      className={cn('rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
        activo ? 'border-brand bg-brand-soft text-brand' : 'border-border text-muted hover:border-border-strong hover:text-fg')}>
      {children}
    </button>
  )
}
