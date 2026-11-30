import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useFieldArray, useForm, type UseFormReturn } from 'react-hook-form'
import { Check, Layers, Plus, Sparkles, Trash2 } from 'lucide-react'
import { FlujoFases } from './FlujoFases'
import {
  useAreas, useCreateProyecto, useEmpresas, useEtiquetas, useHorasLaborales, usePlantillasProyecto, useUpdateProyecto,
  useUsuarios, useEquiposTrabajo } from '@/api/hooks'
import { useDefinirProyecto, useEstadoIA } from '@/api/ia'
import { usePermisos } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { SelectField, TextArea, TextField } from '@/components/ui/Field'
import { FormError } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { emptyToNull, formatHours, num, todayISO } from '@/lib/format'
import { http } from '@/lib/http'
import {
  DEPARTAMENTOS_PROYECTO, NIVELES_IMPACTO, type AmbitoPlantilla, type DepartamentoProyecto, type Empresa, type NivelImpacto,
  type DefinicionProyecto, type ProyectoDetalle, type Solicitud, type Usuario,
} from '@/types/api'
import { EtiquetasSelector } from './Etiquetas'
import { NuevaEtiqueta } from './NuevaEtiqueta'

interface FormValues {
  nombre_proyecto: string
  objetivo: string
  problema_oportunidad: string
  alcance: string
  fuera_de_alcance: string
  lider_id: string
  fecha_tentativa: string
  fecha_comprometida: string
  horas_presupuestadas: string
  /** true: el presupuesto se fija a mano; false: se calcula con el calendario laboral. */
  presupuesto_manual: boolean
  empresas: Array<{ id_empresa: string; id_area: string; nivel_impacto: NivelImpacto; notas_impacto: string }>
  /** Al crear: los departamentos participantes. Uno = proyecto del departamento; dos o más = conjunto. */
  deptos: DepartamentoProyecto[]
  /** Al crear un conjunto: líder del subproyecto de cada departamento. */
  lideres: Partial<Record<DepartamentoProyecto, string>>
  /** Plantilla de fases elegida por departamento (id); por omisión, la base. */
  /** Plantilla elegida por departamento y, en un conjunto, la del proyecto general («General»). */
  plantillas: Partial<Record<AmbitoPlantilla, string>>
  /** Al editar un proyecto normal: su departamento. */
  departamento: DepartamentoProyecto | ''
  etiquetas: number[]
  /** Equipo de trabajo (opcional); '' = sin equipo. */
  id_equipo_trabajo: string
  /** Product Owner: nadie aún, una persona del sistema o una externa (sin cuenta). */
  po_tipo: TipoProductOwner
  product_owner_id: string
  po_nombre: string
  po_correo: string
  /** Solo para elegir el área; no se envía. */
  po_id_empresa: string
  po_id_area: string
  motivo_fechas: string
}

type TipoProductOwner = 'ninguno' | 'usuario' | 'externo'
const TIPOS_PO: Array<{ id: TipoProductOwner; label: string }> = [
  { id: 'ninguno', label: 'Sin definir' }, { id: 'usuario', label: 'Persona del sistema' }, { id: 'externo', label: 'Externo' },
]

const required = 'Este campo es obligatorio'
const notBlank = (v: string) => v.trim() !== '' || required

/** Arma el proyecto de una `solicitud` aprobada (su encargado queda como líder) o, si recibe `proyecto`, edita sus
 * campos editables. Al crear, el tipo sale de los departamentos elegidos: con uno es un proyecto del departamento; con
 * varios, un proyecto conjunto. */
export function ProyectoFormModal({ proyecto, solicitud, onClose, onSaved }: {
  proyecto?: ProyectoDetalle
  /** Al crear: la solicitud aprobada que se arma (precarga sus datos y la pasa a «En Ejecución»). */
  solicitud?: Solicitud
  onClose: () => void
  onSaved?: (p: ProyectoDetalle) => void
}) {
  const editing = !!proyecto
  const formId = useId()
  const toast = useToast()
  const permisos = usePermisos()
  const create = useCreateProyecto()
  const update = useUpdateProyecto(proyecto?.id_proyecto ?? 0)
  const mutation = editing ? update : create
  const [errorDeptos, setErrorDeptos] = useState<string>()

  const personas = useUsuarios({ activo: true })
  const empresas = useEmpresas()
  const todasEtiquetas = useEtiquetas()
  const equiposTrabajo = useEquiposTrabajo()
  const lideres = (personas.data ?? []).filter((u) => u.tipo_recurso !== 'Activo')
  const todasAreas = useAreas()
  const areaPO = todasAreas.data?.find((a) => a.id_area === proyecto?.product_owner_id_area)

  // Al editar: departamentos a los que puede moverlo (solo Gerente o Administrador).
  const permitidos = DEPARTAMENTOS_PROYECTO.filter((d) => d === proyecto?.departamento || permisos.gestionaDepartamentoProyecto(d))
  const esSubproyecto = !!proyecto?.id_proyecto_padre

  const form = useForm<FormValues>({
    defaultValues: {
      nombre_proyecto: proyecto?.nombre_proyecto ?? solicitud?.titulo ?? '',
      objetivo: proyecto?.objetivo ?? '',
      problema_oportunidad: proyecto?.problema_oportunidad ?? solicitud?.descripcion_necesidad ?? '',
      alcance: proyecto?.alcance ?? '',
      fuera_de_alcance: proyecto?.fuera_de_alcance ?? '',
      // Al armar, el líder es el encargado que se nombró al aprobar la solicitud.
      lider_id: proyecto ? String(proyecto.lider_id) : solicitud?.id_encargado ? String(solicitud.id_encargado) : '',
      fecha_tentativa: proyecto?.fecha_tentativa ?? '',
      fecha_comprometida: proyecto?.fecha_comprometida ?? '',
      horas_presupuestadas: proyecto?.horas_presupuestadas != null ? String(num(proyecto.horas_presupuestadas)) : '',
      presupuesto_manual: proyecto?.horas_presupuestadas_manual ?? false,
      empresas: proyecto?.empresas_impactadas.map((e) => ({
        id_empresa: String(e.id_empresa),
        id_area: e.id_area === null ? '' : String(e.id_area),
        nivel_impacto: e.nivel_impacto,
        notas_impacto: e.notas_impacto ?? '',
      })) ?? (solicitud ? [{ id_empresa: String(solicitud.id_empresa), id_area: String(solicitud.id_area), nivel_impacto: 'Medio', notas_impacto: '' }] : []),
      deptos: solicitud?.departamentos ?? [],
      // Al editar un conjunto, el líder actual de cada subproyecto (por departamento).
      lideres: Object.fromEntries(proyecto?.es_conjunto ? proyecto.subproyectos.map((s) => [s.departamento, String(s.lider_id)]) : []),
      plantillas: {},
      departamento: proyecto?.departamento ?? '',
      etiquetas: proyecto?.etiquetas.map((e) => e.id_etiqueta) ?? [],
      id_equipo_trabajo: String(proyecto?.id_equipo_trabajo ?? ''),
      po_tipo: proyecto?.product_owner_id != null ? 'usuario' : proyecto?.product_owner_nombre ? 'externo' : 'ninguno',
      product_owner_id: proyecto?.product_owner_id != null ? String(proyecto.product_owner_id) : '',
      po_nombre: proyecto?.product_owner_nombre ?? '',
      po_correo: proyecto?.product_owner_correo ?? '',
      po_id_empresa: '',
      po_id_area: proyecto?.product_owner_id_area != null ? String(proyecto.product_owner_id_area) : '',
      motivo_fechas: '',
    },
  })
  const { register, handleSubmit, control, setError, setValue, getValues, watch, formState: { errors } } = form
  // Al editar, la empresa del Product Owner externo sale de su área (cuando llegan las áreas).
  useEffect(() => {
    if (areaPO && !getValues('po_id_empresa')) setValue('po_id_empresa', String(areaPO.id_empresa))
  }, [areaPO]) // eslint-disable-line react-hooks/exhaustive-deps
  const deptos = watch('deptos')
  const departamento = watch('departamento')
  const conjunto = editing ? proyecto!.es_conjunto : deptos.length > 1
  // El líder lo nombra el Gerente del departamento, el Director o el Administrador; el propio líder no lo cambia.
  const fijaLider = editing && !permisos.asignaLider(proyecto!)
  // Al editar, cada cambio de fechas queda en su historial; mover una comprometida existente pide el motivo.
  const [tentativa, comprometida] = watch(['fecha_tentativa', 'fecha_comprometida'])
  const cambianFechas = editing
    && (tentativa !== (proyecto!.fecha_tentativa ?? '') || comprometida !== (proyecto!.fecha_comprometida ?? ''))
  const pideMotivo = cambianFechas && !!proyecto!.fecha_comprometida && comprometida !== proyecto!.fecha_comprometida
  // Al armar no se elige: es el encargado de la solicitud.
  const encargado = !editing ? solicitud?.id_encargado ?? null : null
  const hintEncargado = 'Es el encargado que se nombró al aprobar la solicitud.'

  // En un conjunto, cada subproyecto lo lidera por defecto el Gerente de su departamento.
  const gerenteDe = (d: DepartamentoProyecto) => lideres.find((u) => u.rol === 'Gerente' && u.departamento === d)
  useEffect(() => {
    if (editing) return
    for (const d of deptos) {
      const g = gerenteDe(d)
      if (!getValues(`lideres.${d}`) && g) setValue(`lideres.${d}`, String(g.id_usuario))
    }
  }, [deptos, personas.data]) // eslint-disable-line react-hooks/exhaustive-deps

  // Departamentos cuyas etiquetas aplican: el del proyecto o los participantes del conjunto.
  const departamentosEtiquetas: string[] = editing
    ? proyecto!.es_conjunto ? proyecto!.subproyectos.map((s) => s.departamento!) : departamento ? [departamento] : []
    : deptos
  const opcionesEtiquetas = todasEtiquetas.data?.filter((e) => departamentosEtiquetas.includes(e.departamento)) ?? []
  const etiquetas = watch('etiquetas')
  // Etiquetas nuevas: solo en los departamentos del proyecto que gestiona quien captura.
  const puedeCrearEn = DEPARTAMENTOS_PROYECTO.filter((d) => departamentosEtiquetas.includes(d) && permisos.gestionaDepartamentoProyecto(d))

  // El presupuesto automático y las fechas de fin parten del día de registro.
  const registro = proyecto?.fecha_registro ?? todayISO()
  const fin = watch('fecha_comprometida') || watch('fecha_tentativa')
  const manual = watch('presupuesto_manual')
  const calculo = useHorasLaborales(registro, fin || null)
  const enTareas = editing ? num(proyecto!.horas_en_tareas) : 0
  const antesDelRegistro = (v: string) => !v || v >= registro || 'No puede ser anterior al registro del proyecto'
  const { fields, append, insert, remove } = useFieldArray({ control, name: 'empresas' })

  const validarDeptos = (lista: DepartamentoProyecto[]) => lista.length === 0 ? 'Elige al menos un departamento' : undefined
  const alternarDepto = (d: DepartamentoProyecto) => {
    const lista = deptos.includes(d) ? deptos.filter((x) => x !== d) : DEPARTAMENTOS_PROYECTO.filter((x) => x === d || deptos.includes(x))
    setValue('deptos', lista)
    if (errorDeptos) setErrorDeptos(validarDeptos(lista))
  }

  const onSubmit = async (v: FormValues) => {
    if (!editing) {
      const err = validarDeptos(v.deptos)
      setErrorDeptos(err)
      if (err) return
    }
    const base = {
      nombre_proyecto: v.nombre_proyecto.trim(),
      objetivo: v.objetivo.trim(),
      problema_oportunidad: v.problema_oportunidad.trim(),
      alcance: v.alcance.trim(),
      fuera_de_alcance: v.fuera_de_alcance.trim(),
      lider_id: fijaLider ? proyecto!.lider_id : encargado ?? Number(v.lider_id),
      fecha_tentativa: emptyToNull(v.fecha_tentativa),
      fecha_comprometida: emptyToNull(v.fecha_comprometida),
      // null = cálculo automático (el backend lo calcula con el calendario laboral).
      horas_presupuestadas: v.presupuesto_manual ? emptyToNull(v.horas_presupuestadas) : null,
      // Las de departamentos que ya no aplican se descartan.
      etiquetas: v.etiquetas.filter((id) => opcionesEtiquetas.some((e) => e.id_etiqueta === id)),
      // Un subproyecto toma el de su conjunto: no se envía.
      ...(!esSubproyecto && { id_equipo_trabajo: v.id_equipo_trabajo ? Number(v.id_equipo_trabajo) : null }),
      // Siempre los cuatro: al cambiar de persona del sistema a externa (o al quitarlo) se limpian los otros.
      product_owner_id: v.po_tipo === 'usuario' ? Number(v.product_owner_id) : null,
      product_owner_nombre: v.po_tipo === 'externo' ? v.po_nombre.trim() : null,
      product_owner_correo: v.po_tipo === 'externo' ? emptyToNull(v.po_correo.trim()) : null,
      product_owner_id_area: v.po_tipo === 'externo' && v.po_id_area ? Number(v.po_id_area) : null,
      ...(solicitud && !editing && { id_solicitud: solicitud.id_solicitud }),
    }
    // Una empresa puede repetirse con otra área; la misma empresa + área no.
    const pares = v.empresas.map((e) => `${e.id_empresa}-${e.id_area}`)
    const dup = pares.findIndex((par, i) => pares.indexOf(par) !== i)
    if (dup >= 0) return setError(`empresas.${dup}.id_area`, { message: 'Esta área ya está en la lista' })
    const empresas_impactadas = v.empresas.map((e) => ({
      id_empresa: Number(e.id_empresa),
      id_area: Number(e.id_area),
      nivel_impacto: e.nivel_impacto,
      notas_impacto: emptyToNull(e.notas_impacto),
    }))

    const done = (p: ProyectoDetalle) => {
      toast.success(editing ? 'Proyecto actualizado' : 'Proyecto creado')
      onSaved?.(p)
      onClose()
    }

    if (editing) {
      // El presupuesto de un conjunto se suma de sus subproyectos; sus fechas son propias.
      const { horas_presupuestadas, ...resto } = base
      const cambios = {
        ...resto, ...(!proyecto!.es_conjunto && { horas_presupuestadas }),
        ...(cambianFechas && { motivo_fechas: emptyToNull(v.motivo_fechas.trim()) }),
      }
      const depto = !proyecto!.es_conjunto && !esSubproyecto && v.departamento ? { departamento: v.departamento } : {}
      // En un conjunto, primero los líderes de los subproyectos que cambiaron (cada uno con su permiso).
      const lideresNuevos = proyecto!.es_conjunto ? proyecto!.subproyectos.filter((s) =>
        s.departamento && v.lideres[s.departamento] && Number(v.lideres[s.departamento]) !== s.lider_id
        && permisos.asignaLiderSubproyecto(s, proyecto!.lider_id)) : []
      for (const s of lideresNuevos) {
        try {
          await http.patch(`/proyectos/${s.id_proyecto}`, { lider_id: Number(v.lideres[s.departamento!]) })
        } catch (e) {
          toast.error(`Líder en ${s.departamento}: ${(e as Error).message}`)
          return
        }
      }
      return update.mutate({ ...cambios, ...depto, empresas_impactadas }, { onSuccess: done })
    }
    if (conjunto) {
      const { horas_presupuestadas: _, ...resto } = base
      return create.mutate({
        ...resto, empresas_impactadas, es_conjunto: true,
        id_plantilla: v.plantillas.General ? Number(v.plantillas.General) : null,
        subproyectos: v.deptos.map((d) => ({ departamento: d, lider_id: Number(v.lideres[d]), id_plantilla: v.plantillas[d] ? Number(v.plantillas[d]) : null })),
      }, { onSuccess: done })
    }
    const id_plantilla = v.plantillas[v.deptos[0]] ? Number(v.plantillas[v.deptos[0]]) : null
    create.mutate({ ...base, empresas_impactadas, departamento: v.deptos[0], id_plantilla }, { onSuccess: done })
  }

  const descripcion = editing
    ? proyecto!.es_conjunto ? 'El presupuesto, el avance y el semáforo se consolidan de los subproyectos.' : 'La etapa, el estatus y el avance se cambian con “Actualizar ciclo”.'
    : 'Elige plantilla, fechas, Product Owner y, si es conjunto, el líder de cada departamento. El proyecto se crea sin iniciar.'

  return (
    <Modal
      open onClose={onClose} size="lg"
      title={editing ? (proyecto!.es_conjunto ? 'Editar proyecto conjunto' : 'Editar proyecto') : conjunto ? 'Armar proyecto conjunto' : 'Armar proyecto'}
      description={descripcion}
      footer={
        <>
          <Button onClick={onClose} disabled={mutation.isPending}>Cancelar</Button>
          <Button variant="primary" type="submit" form={formId} loading={mutation.isPending}>
            {editing ? 'Guardar cambios' : conjunto ? `Crear conjunto (${deptos.length})` : 'Crear proyecto'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate className="divide-y divide-border [&>section]:py-5 [&>section:first-child]:pt-0">
        <Seccion titulo="Datos generales">
          <TextField label="Nombre del proyecto" required maxLength={200} data-autofocus
            placeholder="p. ej. Migración del ERP a la nube" error={errors.nombre_proyecto?.message}
            {...register('nombre_proyecto', { validate: notBlank })} />

          {editing ? (
            !proyecto!.es_conjunto && (esSubproyecto ? (
              <TextField label="Departamento" value={proyecto!.departamento ?? ''} disabled
                hint={`Subproyecto de “${proyecto!.padre?.nombre_proyecto ?? 'un proyecto conjunto'}”; su departamento no se cambia.`} />
            ) : (
              <SelectField key={permitidos.length} label="Departamento" required error={errors.departamento?.message}
                hint={departamento !== proyecto!.departamento ? 'Conserva sus etapas; se quitan las etiquetas del departamento anterior.' : undefined}
                {...register('departamento', { required })}>
                <option value="">Selecciona…</option>
                {permitidos.map((d) => <option key={d}>{d}</option>)}
              </SelectField>
            ))
          ) : (
            <SelectorDepartamentos value={deptos} onToggle={alternarDepto} error={errorDeptos} fijos={!!solicitud}
              resumen={deptos.length === 1
                ? `Proyecto de ${deptos[0]}: sus fases salen de la plantilla que elijas abajo.`
                : deptos.length > 1 && `Proyecto conjunto: se creará un subproyecto por departamento, cada uno con su plantilla de fases, su líder y su equipo.`} />
          )}

          {conjunto && !editing ? (
            <div className="space-y-3 rounded-lg border border-border bg-surface-2/40 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField key={`coordinador-${personas.isSuccess}`} label="Coordinador del conjunto" required error={errors.lider_id?.message}
                  hint={encargado ? hintEncargado : 'Da seguimiento al proyecto completo, avanza su etapa y puede editarlo.'}
                  disabled={!!encargado} {...register('lider_id', { required: !encargado && required })}>
                  <option value="">Selecciona…</option>
                  <OpcionesLider usuarios={lideres} />
                </SelectField>
                <SelectorPlantilla form={form} departamento="General" etiqueta="Flujo del Proyecto en Conjunto" />
              </div>
              <div className="space-y-3">
                {deptos.map((d) => (
                  <div key={d} className="grid gap-3 sm:grid-cols-2">
                    <SelectField key={`${d}-${personas.isSuccess}`} label={`Líder en ${d}`} required error={errors.lideres?.[d]?.message}
                      {...register(`lideres.${d}`, { validate: (v) => !getValues('deptos').includes(d) || !!v || required })}>
                      <option value="">Selecciona…</option>
                      <OpcionesLider usuarios={lideres} primero={d} />
                    </SelectField>
                    <SelectorPlantilla form={form} departamento={d} etiqueta={`Flujo del Proyecto de ${d}`} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
            {!editing && deptos.length === 1 && <SelectorPlantilla form={form} departamento={deptos[0]} etiqueta="Flujo del Proyecto" />}
            <SelectField key={`lider-${personas.isSuccess}`} label={conjunto ? 'Coordinador del conjunto' : 'Líder'} required
              error={errors.lider_id?.message}
              hint={fijaLider ? 'Lo asigna el Gerente del departamento, el Director o el Administrador.' : encargado ? hintEncargado
                : conjunto ? 'Da seguimiento al proyecto completo y nombra a los líderes de cada departamento.' : personas.data && lideres.length === 0 ? 'No hay personas activas en el Equipo.' : undefined}
              disabled={fijaLider || !!encargado} {...register('lider_id', { required: !encargado && required })}>
              <option value="">Selecciona un líder…</option>
              <OpcionesLider usuarios={lideres} primero={editing ? proyecto!.departamento ?? undefined : deptos[0]} />
            </SelectField>
            {editing && proyecto!.es_conjunto && (
              <div className="grid gap-3 sm:grid-cols-2">
                {proyecto!.subproyectos.filter((s) => s.departamento).map((s) => {
                  const puede = permisos.asignaLiderSubproyecto(s, proyecto!.lider_id)
                  return (
                    <SelectField key={`${s.id_proyecto}-${personas.isSuccess}`} label={`Líder en ${s.departamento}`} disabled={!puede}
                      hint={puede ? undefined : 'Lo cambian el coordinador, el Gerente de ese departamento, el Director o el Administrador.'}
                      {...register(`lideres.${s.departamento!}`)}>
                      <OpcionesLider usuarios={lideres} primero={s.departamento!} />
                    </SelectField>
                  )
                })}
              </div>
            )}
            </>
          )}

          <ProductOwnerFields form={form} personas={lideres} empresas={empresas.data ?? []} conjunto={conjunto && !editing} />

          {esSubproyecto ? (
            proyecto!.id_equipo_trabajo != null && (
              <p className="text-sm text-muted">
                Equipo de trabajo: <span className="font-medium text-fg">{equiposTrabajo.data?.find((e) => e.id_equipo_trabajo === proyecto!.id_equipo_trabajo)?.nombre ?? '—'}</span> (el de su conjunto).
              </p>
            )
          ) : (
            <SelectField key={`et-${equiposTrabajo.data?.length}`} label={<>Equipo de trabajo <Opcional /></>}
              hint={conjunto ? 'Sus subproyectos lo heredan.' : 'Equipo que atiende el proyecto (p. ej. Servicios Corporativos).'}
              {...register('id_equipo_trabajo')}>
              <option value="">Sin equipo de trabajo</option>
              {equiposTrabajo.data?.map((e) => <option key={e.id_equipo_trabajo} value={e.id_equipo_trabajo}>{e.nombre}</option>)}
            </SelectField>
          )}

          {/* Al aprobar no se piden: se ponen ya con el proyecto en marcha. */}
          {editing && <div>
            <p className="mb-1.5 text-[13px] font-medium text-fg">Etiquetas <Opcional /></p>
            <EtiquetasSelector label="Etiquetas del proyecto" opciones={opcionesEtiquetas} value={etiquetas}
              onChange={(ids) => setValue('etiquetas', ids, { shouldDirty: true })}
              vacio={!departamentosEtiquetas.length ? 'Elige un departamento para ver sus etiquetas.'
                : !puedeCrearEn.length ? 'Sus departamentos aún no tienen etiquetas.' : undefined} />
            {puedeCrearEn.length > 0 && (
              <NuevaEtiqueta departamentos={puedeCrearEn} sugerido={opcionesEtiquetas.length}
                onCreada={(id) => setValue('etiquetas', [...getValues('etiquetas'), id], { shouldDirty: true })} />
            )}
          </div>}
        </Seccion>

        <Seccion titulo="Definición" descripcion={editing
          ? 'El objetivo es lo único obligatorio; el resto puede completarse durante el análisis.'
          : 'El objetivo es lo único obligatorio. Fechas y horas se definen al editar el proyecto, ya con las tareas planeadas.'}>
          {!editing && solicitud && <DefinicionIA form={form} idSolicitud={solicitud.id_solicitud} />}
          <TextArea label="Objetivo" required rows={2} placeholder="Qué se quiere lograr" error={errors.objetivo?.message}
            {...register('objetivo', { validate: notBlank })} />
          <TextArea label={<>Problema u oportunidad <Opcional /></>} rows={2} placeholder="Por qué se hace"
            {...register('problema_oportunidad')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextArea label={<>Alcance <Opcional /></>} placeholder="Qué incluye" {...register('alcance')} />
            <TextArea label={<>Fuera de alcance <Opcional /></>} placeholder="Qué no incluye" {...register('fuera_de_alcance')} />
          </div>
        </Seccion>

        {/* Al aprobar aún no hay plan: fechas y horas se ponen al editar el proyecto, ya con las tareas. */}
        {editing && <Seccion titulo="Planificación" opcional
          descripcion="Las fechas no limitan las tareas: marcan desde dónde se cuenta el desfase. La fecha de inicio se fija al iniciar el proyecto.">
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField type="date" label="Fin tentativo" hint="Estimación inicial" error={errors.fecha_tentativa?.message}
                {...register('fecha_tentativa', { validate: antesDelRegistro })} />
              <TextField type="date" label="Fin comprometido" hint="Pactado con el solicitante" error={errors.fecha_comprometida?.message}
                {...register('fecha_comprometida', { validate: antesDelRegistro })} />
            </div>
            {cambianFechas && (
              <TextArea label={<>Motivo del cambio de fechas {!pideMotivo && <Opcional />}</>} rows={2}
                hint="Queda en el historial de fechas del proyecto." error={errors.motivo_fechas?.message}
                {...register('motivo_fechas', { validate: (m) => !pideMotivo || !!m.trim() || 'Indica por qué cambia la fecha comprometida' })} />
            )}
            {conjunto ? (
              <p className="rounded-lg border border-border bg-surface-2/50 px-3 py-2 text-sm text-muted">
                Las horas presupuestadas se suman de los subproyectos.
              </p>
            ) : (
              <div className="rounded-lg border border-border bg-surface-2/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-fg">Horas presupuestadas</p>
                  <label className="flex items-center gap-2 text-sm text-muted">
                    <input type="checkbox" className="size-4 accent-[var(--brand)]" {...register('presupuesto_manual')} />
                    Fijar a mano
                  </label>
                </div>
                {manual ? (
                  <TextField fieldClassName="mt-2" type="number" min={0} step="0.5" label="Horas" error={errors.horas_presupuestadas?.message}
                    hint={`${calculo.data ? `El cálculo automático daría ${formatHours(calculo.data.horas)}. ` : ''}${enTareas > 0 ? `Las tareas ya suman ${formatHours(enTareas)}. ` : ''}Vacío = sin límite.`}
                    {...register('horas_presupuestadas', {
                      min: { value: 0, message: 'No puede ser negativo' },
                      validate: (v) => !v || Number(v) >= enTareas || 'Es menor que las horas ya asignadas en tareas',
                    })} />
                ) : (
                  <p className="mt-1 text-sm tabular-nums">
                    {!fin ? <span className="text-muted">Se calculan con el calendario laboral al definir el fin; mientras, sin límite.</span>
                      : calculo.isPending ? <span className="text-muted">Calculando…</span>
                      : calculo.data ? <><strong>{formatHours(calculo.data.horas)}</strong> <span className="text-muted">· {calculo.data.dias_laborables} días laborables</span></>
                      : <span className="text-danger">No se pudo calcular.</span>}
                  </p>
                )}
                {!manual && calculo.data && num(calculo.data.horas) < enTareas && (
                  <p className="mt-1 text-xs text-danger">Las tareas ya suman {formatHours(enTareas)}: amplía las fechas o fija el presupuesto a mano.</p>
                )}
              </div>
            )}
          </>
        </Seccion>}

        <Seccion titulo="Empresas impactadas" opcional
          accion={<Button size="sm" icon={<Plus className="size-4" />} disabled={!empresas.data?.length}
            onClick={() => append({ id_empresa: '', id_area: '', nivel_impacto: 'Medio', notas_impacto: '' })}>Agregar empresa</Button>}>
          {fields.length === 0 && <p className="text-sm text-muted">Agrega las empresas y áreas que se verán afectadas por el proyecto; una empresa puede tener varias áreas.</p>}
          {fields.map((f, i) => (
            <EmpresaImpactadaRow key={f.id} form={form} index={i} empresas={empresas.data ?? []} onRemove={() => remove(i)}
              onOtraArea={() => insert(i + 1, {
                id_empresa: getValues(`empresas.${i}.id_empresa`), id_area: '', nivel_impacto: 'Medio', notas_impacto: '',
              })} />
          ))}
        </Seccion>

        <FormError error={mutation.error} />
      </form>
    </Modal>
  )
}

const Opcional = () => <span className="ml-1 text-xs font-normal text-muted">(opcional)</span>

const CAMPOS_DEFINICION = ['objetivo', 'alcance', 'fuera_de_alcance'] as const

/** Al aprobar, la IA propone objetivo, alcance y fuera de alcance a partir de la solicitud y los rellena como
 * recomendación. Solo llena los campos vacíos (o que siguen con su propuesta anterior): lo que la persona escribió no
 * se toca. */
function DefinicionIA({ form, idSolicitud }: { form: UseFormReturn<FormValues>; idSolicitud: number }) {
  const ia = useEstadoIA()
  const definir = useDefinirProyecto()
  const { getValues, setValue } = form
  const [propuesta, setPropuesta] = useState<DefinicionProyecto | null>(null)
  const pedida = useRef(false)

  const pedir = useCallback((previa: DefinicionProyecto | null) => {
    definir.mutate(idSolicitud, {
      onSuccess: (p) => {
        for (const c of CAMPOS_DEFINICION) {
          const actual = getValues(c).trim()
          if (!actual || (previa && actual === previa[c])) setValue(c, p[c], { shouldDirty: true, shouldValidate: c === 'objetivo' })
        }
        setPropuesta(p)
      },
    })
  }, [definir, idSolicitud, getValues, setValue])

  useEffect(() => {
    if (!ia.data?.habilitada || pedida.current) return
    pedida.current = true
    pedir(null)
  }, [ia.data?.habilitada, pedir])

  const quitar = () => {
    for (const c of CAMPOS_DEFINICION) if (propuesta && getValues(c).trim() === propuesta[c]) setValue(c, '', { shouldDirty: true })
    setPropuesta(null)
  }

  if (!ia.data?.habilitada) return null
  return (
    <div role="status" aria-live="polite"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-brand/30 bg-brand-soft/40 px-3 py-2 text-xs">
      <Sparkles className="size-3.5 shrink-0 text-brand" aria-hidden />
      <p className="min-w-0 flex-1 text-fg">
        {definir.isPending ? 'Proponiendo objetivo y alcance a partir de la solicitud…'
          : definir.isError ? <span className="text-danger">{(definir.error as Error).message}</span>
          : propuesta ? <>Propuesta de la IA a partir de la solicitud <span className="text-muted">· revísala y ajústala</span></>
          : 'Sin propuesta de la IA.'}
      </p>
      {!definir.isPending && (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => pedir(propuesta)}>{propuesta ? 'Otra versión' : 'Proponer'}</Button>
          {propuesta && <Button size="sm" variant="ghost" onClick={quitar}>Quitar</Button>}
        </div>
      )}
    </div>
  )
}

function Seccion({ titulo, descripcion, opcional, accion, children }: {
  titulo: string; descripcion?: string; opcional?: boolean; accion?: ReactNode; children: ReactNode
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-fg">{titulo}{opcional && <Opcional />}</h3>
          {descripcion && <p className="mt-0.5 text-xs text-muted">{descripcion}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
  )
}

/** Departamentos participantes como tarjetas conmutables: el tipo de proyecto se deduce de cuántos se eligen. */
/** Con `fijos`, solo muestra los departamentos (los aprobó Dirección en la solicitud; se cambian ahí). */
function SelectorDepartamentos({ value, onToggle, error, resumen, fijos = false }: {
  value: DepartamentoProyecto[]; onToggle: (d: DepartamentoProyecto) => void; error?: string; resumen?: ReactNode; fijos?: boolean
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-medium text-fg">
        Departamentos <span className="text-danger" aria-hidden>*</span>
        <span className="ml-1 font-normal text-muted">{fijos ? '· los aprobó Dirección en la solicitud' : '· elige más de uno para un proyecto conjunto'}</span>
      </legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {DEPARTAMENTOS_PROYECTO.map((d) => {
          const activo = value.includes(d)
          return (
            <button key={d} type="button" aria-pressed={activo} onClick={() => onToggle(d)} disabled={fijos}
              className={cn('flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors disabled:cursor-default',
                activo ? 'border-brand bg-brand-soft text-brand' : 'border-border text-fg', !fijos && !activo && 'hover:border-border-strong',
                fijos && !activo && 'opacity-50')}>
              <span className={cn('flex size-4 shrink-0 items-center justify-center rounded border',
                activo ? 'border-brand bg-brand text-brand-fg' : 'border-border-strong')} aria-hidden>
                {activo && <Check className="size-3" />}
              </span>
              {d}
            </button>
          )
        })}
      </div>
      {error ? <p role="alert" className="mt-1.5 text-xs text-danger">{error}</p>
        : resumen && (
          <p className="mt-1.5 flex items-start gap-1.5 text-xs text-muted">
            {value.length > 1 && <Layers className="mt-px size-3.5 shrink-0 text-info" aria-hidden />}{resumen}
          </p>
        )}
    </fieldset>
  )
}

/** Personas que pueden liderar; con `primero`, las de ese departamento van al inicio. */
function OpcionesLider({ usuarios, primero }: { usuarios: Usuario[]; primero?: DepartamentoProyecto }) {
  const opcion = (u: Usuario) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}{u.rol === 'Gerente' ? ' · Gerente' : ''}</option>
  if (!primero) return <>{usuarios.map(opcion)}</>
  const del = usuarios.filter((u) => u.departamento === primero)
  const otros = usuarios.filter((u) => u.departamento !== primero)
  return <>
    {del.length > 0 && <optgroup label={primero}>{del.map(opcion)}</optgroup>}
    {otros.length > 0 && <optgroup label="Otros departamentos">{otros.map(opcion)}</optgroup>}
  </>
}

/** Product Owner: valida que los resultados sean correctos (funge como cliente). Una persona del sistema (puede aprobar
 * entregables en la app) o una externa sin cuenta (quien gestiona registra su aprobación). */
function ProductOwnerFields({ form, personas, empresas, conjunto }: {
  form: UseFormReturn<FormValues>; personas: Usuario[]; empresas: Empresa[]; conjunto: boolean
}) {
  const { register, watch, setValue, formState: { errors } } = form
  const tipo = watch('po_tipo')
  const idEmpresa = watch('po_id_empresa')
  const areas = useAreas(idEmpresa ? Number(idEmpresa) : undefined)
  const empresaReg = register('po_id_empresa')
  const tituloId = useId()

  return (
    <div role="group" aria-labelledby={tituloId} className="space-y-3 rounded-lg border border-border bg-surface-2/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p id={tituloId} className="text-[13px] font-medium text-fg">Product Owner <Opcional /></p>
          <p className="text-xs text-muted">
            Valida que los resultados sean correctos y aprueba los entregables; funge como el cliente.{conjunto && ' Sus subproyectos lo heredan.'}
          </p>
        </div>
        <div role="radiogroup" aria-label="Tipo de Product Owner" className="inline-flex rounded-lg border border-border bg-surface p-0.5">
          {TIPOS_PO.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={tipo === t.id} onClick={() => setValue('po_tipo', t.id)}
              className={cn('rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                tipo === t.id ? 'bg-brand-soft text-brand' : 'text-muted hover:text-fg')}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {tipo === 'usuario' && (
        <SelectField key={`po-${personas.length}`} label="Persona" required error={errors.product_owner_id?.message}
          hint="Podrá ver el proyecto y aprobar o rechazar sus entregables."
          {...register('product_owner_id', { validate: (v) => watch('po_tipo') !== 'usuario' || !!v || required })}>
          <option value="">Selecciona…</option>
          {personas.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}{u.departamento ? ` · ${u.departamento}` : ''}</option>)}
        </SelectField>
      )}
      {tipo === 'externo' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Nombre" required maxLength={150} placeholder="p. ej. Laura Pérez" error={errors.po_nombre?.message}
            {...register('po_nombre', { validate: (v) => watch('po_tipo') !== 'externo' || v.trim() !== '' || required })} />
          <TextField type="email" label="Correo" maxLength={150} placeholder="nombre@empresa.com" error={errors.po_correo?.message}
            {...register('po_correo', { pattern: { value: /^\S+@\S+\.\S+$/, message: 'Correo no válido' } })} />
          <SelectField key={`poe-${empresas.length}`} label="Empresa" {...empresaReg}
            onChange={(e) => { setValue('po_id_area', ''); return empresaReg.onChange(e) }}>
            <option value="">Sin especificar</option>
            {empresas.map((e) => <option key={e.id_empresa} value={e.id_empresa}>{e.nombre_empresa}</option>)}
          </SelectField>
          <SelectField key={`poa-${idEmpresa}-${areas.isSuccess}`} label="Área que representa" disabled={!idEmpresa || areas.isPending}
            {...register('po_id_area')}>
            <option value="">{idEmpresa ? 'Sin especificar' : 'Elige la empresa primero'}</option>
            {(idEmpresa ? areas.data ?? [] : []).map((a) => <option key={a.id_area} value={a.id_area}>{a.nombre_area}</option>)}
          </SelectField>
          <p className="text-xs text-muted sm:col-span-2">Sin cuenta en el sistema: el líder registra en su nombre la aprobación de los entregables.</p>
        </div>
      )}
    </div>
  )
}

/** Un área impactada de una empresa: el área se elige entre las de la empresa seleccionada. */
function EmpresaImpactadaRow({ form, index: i, empresas, onRemove, onOtraArea }: {
  form: UseFormReturn<FormValues>; index: number; empresas: Empresa[]; onRemove: () => void; onOtraArea: () => void
}) {
  const { register, watch, setValue, formState: { errors } } = form
  const idEmpresa = watch(`empresas.${i}.id_empresa`)
  const areas = useAreas(idEmpresa ? Number(idEmpresa) : undefined)
  const opciones = idEmpresa ? areas.data ?? [] : []
  const empresaReg = register(`empresas.${i}.id_empresa`, { required })

  return (
    <div className="grid gap-3 rounded-lg border border-border bg-surface-2/40 p-3 sm:grid-cols-[1fr_1fr_8rem_auto]">
      {/* Los select se remontan al llegar sus opciones para que muestren el valor precargado al editar. */}
      <SelectField key={empresas.length} label="Empresa" required error={errors.empresas?.[i]?.id_empresa?.message}
        {...empresaReg}
        onChange={(e) => { setValue(`empresas.${i}.id_area`, ''); return empresaReg.onChange(e) }}>
        <option value="">Selecciona…</option>
        {empresas.map((e) => <option key={e.id_empresa} value={e.id_empresa}>{e.nombre_empresa}</option>)}
      </SelectField>
      <SelectField key={`${idEmpresa}-${areas.isSuccess}`} label="Área" required disabled={!idEmpresa || areas.isPending}
        error={errors.empresas?.[i]?.id_area?.message}
        hint={idEmpresa && areas.data?.length === 0 ? 'Esta empresa no tiene áreas. Créalas en Organización.' : undefined}
        {...register(`empresas.${i}.id_area`, { required })}>
        <option value="">{idEmpresa ? 'Selecciona…' : 'Elige la empresa primero'}</option>
        {opciones.map((a) => <option key={a.id_area} value={a.id_area}>{a.nombre_area}</option>)}
      </SelectField>
      <SelectField label="Impacto" {...register(`empresas.${i}.nivel_impacto`)}>
        {NIVELES_IMPACTO.map((n) => <option key={n}>{n}</option>)}
      </SelectField>
      <div className="flex items-end">
        <Button variant="ghost" aria-label="Quitar área" onClick={onRemove}><Trash2 className="size-4" /></Button>
      </div>
      <TextField fieldClassName="sm:col-span-4" label="Notas de impacto" {...register(`empresas.${i}.notas_impacto`)} />
      {opciones.length > 1 && (
        <div className="sm:col-span-4">
          <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={onOtraArea}>Otra área de esta empresa</Button>
        </div>
      )}
    </div>
  )
}

/** Plantilla de fases para un departamento (o «General», la del proyecto conjunto): preselecciona la base y muestra sus fases. */
function SelectorPlantilla({ form, departamento, etiqueta }: { form: UseFormReturn<FormValues>; departamento: AmbitoPlantilla; etiqueta: string }) {
  const q = usePlantillasProyecto(departamento)
  const { register, watch, setValue } = form
  const valor = watch(`plantillas.${departamento}`)
  useEffect(() => {
    const base = q.data?.find((p) => p.es_base)
    if (!valor && base) setValue(`plantillas.${departamento}`, String(base.id_plantilla_proyecto))
  }, [q.data, valor, departamento, setValue])
  const elegida = q.data?.find((p) => String(p.id_plantilla_proyecto) === valor)
  return (
    <div className="space-y-2">
      <SelectField key={`pl-${departamento}-${q.isSuccess}`} label={etiqueta} disabled={!q.data}
        {...register(`plantillas.${departamento}`)}>
        {q.data?.map((p) => <option key={p.id_plantilla_proyecto} value={p.id_plantilla_proyecto}>{p.nombre}{p.es_base ? ' (base)' : ''}</option>)}
      </SelectField>
      {elegida && <FlujoFases etapas={elegida.etapas} />}
    </div>
  )
}
