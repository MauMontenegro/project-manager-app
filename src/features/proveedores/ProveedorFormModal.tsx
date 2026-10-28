import { useId, useState } from 'react'
import { useActualizarProveedor, useCrearProveedor } from '@/api/hooks'
import { Button } from '@/components/ui/Button'
import { TextArea, TextField } from '@/components/ui/Field'
import { FormError } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import type { Proveedor } from '@/types/api'

/** Alta o edición de un proveedor del catálogo (Gerentes y Administrador). */
export function ProveedorFormModal({ proveedor, onClose, onGuardado }: {
  proveedor?: Proveedor; onClose: () => void; onGuardado?: (p: Proveedor) => void
}) {
  const formId = useId()
  const toast = useToast()
  const crear = useCrearProveedor()
  const actualizar = useActualizarProveedor()
  const mutation = proveedor ? actualizar : crear
  const [f, setF] = useState({
    nombre: proveedor?.nombre ?? '',
    contacto_nombre: proveedor?.contacto_nombre ?? '',
    contacto_correo: proveedor?.contacto_correo ?? '',
    contacto_telefono: proveedor?.contacto_telefono ?? '',
    notas: proveedor?.notas ?? '',
  })
  const [intentado, setIntentado] = useState(false)
  const campo = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) })
  const correoInvalido = f.contacto_correo.trim() !== '' && !/^\S+@\S+\.\S+$/.test(f.contacto_correo.trim())

  const guardar = () => {
    setIntentado(true)
    if (!f.nombre.trim() || correoInvalido) return
    const body = {
      nombre: f.nombre.trim(),
      contacto_nombre: f.contacto_nombre.trim() || null,
      contacto_correo: f.contacto_correo.trim() || null,
      contacto_telefono: f.contacto_telefono.trim() || null,
      notas: f.notas.trim() || null,
    }
    const listo = (p: Proveedor) => { toast.success(proveedor ? 'Proveedor actualizado' : 'Proveedor registrado'); onGuardado?.(p); onClose() }
    if (proveedor) actualizar.mutate({ id: proveedor.id_proveedor, ...body }, { onSuccess: listo })
    else crear.mutate(body, { onSuccess: listo })
  }

  return (
    <Modal open onClose={onClose} title={proveedor ? 'Editar proveedor' : 'Nuevo proveedor'}
      description="Empresa externa que participa en proyectos con un contrato. Su gente no entra a la app: un supervisor interno actualiza sus tareas."
      footer={<>
        <Button onClick={onClose} disabled={mutation.isPending}>Cancelar</Button>
        <Button variant="primary" type="submit" form={formId} loading={mutation.isPending}>{proveedor ? 'Guardar' : 'Registrar'}</Button>
      </>}>
      <form id={formId} noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); guardar() }}>
        <TextField label="Nombre" required maxLength={150} data-autofocus placeholder="p. ej. Oracle de México"
          error={intentado && !f.nombre.trim() ? 'Obligatorio' : undefined} {...campo('nombre')} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Contacto" maxLength={150} placeholder="Nombre" {...campo('contacto_nombre')} />
          <TextField label="Correo" type="email" maxLength={150} error={intentado && correoInvalido ? 'Correo no válido' : undefined}
            {...campo('contacto_correo')} />
          <TextField label="Teléfono" maxLength={50} {...campo('contacto_telefono')} />
        </div>
        <TextArea label="Notas" rows={3} maxLength={2000} placeholder="Condiciones generales, horario de soporte…" {...campo('notas')} />
        <FormError error={mutation.error} />
      </form>
    </Modal>
  )
}
