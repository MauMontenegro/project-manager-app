/** Tipos y enums del backend (ver API.md). Los decimales viajan como string. */

/** Áreas de la DTI a las que puede pertenecer una persona del Equipo. */
export const DEPARTAMENTOS = ['Dirección', 'Infraestructura', 'Procesos', 'Desarrollo de Software'] as const
export type Departamento = (typeof DEPARTAMENTOS)[number]

/** Departamentos con espacio propio de proyectos (todos menos Dirección). */
export const DEPARTAMENTOS_PROYECTO = ['Infraestructura', 'Procesos', 'Desarrollo de Software'] as const
export type DepartamentoProyecto = (typeof DEPARTAMENTOS_PROYECTO)[number]
/** De quién es una plantilla de fases: de un departamento o «General» (la del proyecto conjunto). */
export type AmbitoPlantilla = DepartamentoProyecto | 'General'
export const esDepartamentoProyecto = (d: string | null | undefined): d is DepartamentoProyecto =>
  DEPARTAMENTOS_PROYECTO.includes(d as DepartamentoProyecto)

export const TIPOS_RECURSO = ['Interno', 'Externo', 'Activo'] as const
export type TipoRecurso = (typeof TIPOS_RECURSO)[number]

/** Administrador: todo, y es el único que otorga roles y administra cuentas. Director: toda la DTI y su configuración.
 * Gerente: su departamento. Usuario: consulta y trabaja sus propias tareas. Liderar no es un rol: quien es líder de un
 * proyecto (`lider_id`) lo gestiona. */
export const ROLES = ['Administrador', 'Director', 'Gerente', 'Usuario'] as const
export type Rol = (typeof ROLES)[number]

export const NIVELES_SKILL = ['Básico', 'Intermedio', 'Experto'] as const
export type NivelSkill = (typeof NIVELES_SKILL)[number]

export const TIPOS_AUSENCIA = ['Vacaciones', 'Permiso', 'Incapacidad', 'Capacitación', 'Otro'] as const
export type TipoAusencia = (typeof TIPOS_AUSENCIA)[number]

/** Estatus ("salud") del proyecto en su etapa actual; las etapas usan los mismos valores. */
export const ESTADOS_PROYECTO = [
  'Sin atender', 'En curso', 'En Revisión', 'Pausado', 'Cancelado', 'Finalizado',
] as const
export type EstadoProyecto = (typeof ESTADOS_PROYECTO)[number]

export const SEMAFOROS = ['Verde', 'Amarillo', 'Rojo'] as const
export type Semaforo = (typeof SEMAFOROS)[number]

export const NIVELES_IMPACTO = ['Alto', 'Medio', 'Bajo'] as const
export type NivelImpacto = (typeof NIVELES_IMPACTO)[number]

export type EstadoEtapa = EstadoProyecto

/** Causas que se reportan a mano. */
export const CAUSAS_RAIZ = [
  'Cambio de Prioridad', 'Dependencia Externa', 'Falta de Información', 'Recurso Reasignado',
  'Incidente Operativo', 'Cambio de Alcance', 'Retrabajo', 'Espera del Cliente', 'Decisión Pendiente',
] as const
/** La registra el sistema: la tarea llegó a su inicio con dependencias sin terminar. */
export const CAUSA_DEPENDENCIA = 'Dependencia Interna'
export type CausaRaiz = (typeof CAUSAS_RAIZ)[number] | typeof CAUSA_DEPENDENCIA

export const RESPONSABLES_ORIGEN = ['DTI', 'Cliente', 'Tercero'] as const
export type ResponsableOrigen = (typeof RESPONSABLES_ORIGEN)[number]

/** Decimal serializado por el backend. */
export type Decimal = string

/** Estatus definitivos: sin más cambios de ciclo ni nuevas asignaciones. */
export const ESTADOS_FINALES: EstadoProyecto[] = ['Finalizado', 'Cancelado']

export interface Empresa {
  id_empresa: number
  nombre_empresa: string
  division: string | null
  grupo: string | null
  activo: boolean
  fecha_creacion: string
}
/** Resultado de eliminar empresas en lote: las que están en uso se reportan con su motivo. */
export interface EmpresasEliminadas {
  eliminadas: number[]
  no_eliminadas: { id_empresa: number; nombre_empresa: string | null; motivo: string }[]
}
export interface EmpresaCreate {
  nombre_empresa: string
  division?: string | null
  grupo?: string | null
}

export interface Area {
  id_area: number
  id_empresa: number
  nombre_area: string
  codigo_area: string
}
export type AreaCreate = Omit<Area, 'id_area'>

export interface Puesto {
  id_puesto: number
  nombre_puesto: string
}
export type PuestoCreate = Omit<Puesto, 'id_puesto'>

export interface SkillAsignada {
  nombre: string
  nivel: NivelSkill
}

export interface Usuario {
  id_usuario: number
  tipo_recurso: TipoRecurso
  nombre: string
  /** Nulo en activos. */
  correo: string | null
  numero_empleado: string | null
  /** Nulos en personas registradas antes de existir puesto/departamento (y puesto en activos). */
  id_puesto: number | null
  departamento: Departamento | null
  id_jefe: number | null
  rol: Rol
  skills: SkillAsignada[]
  capacidad_horas_semanales: Decimal
  /** % de la capacidad dedicado a proyectos (el resto es operación). */
  porcentaje_proyectos: Decimal
  /** Solo visible para Administrador y Gerentes. */
  costo_hora: Decimal | null
  /** Recurso externo: proveedor del catálogo al que pertenece. */
  id_proveedor: number | null
  nombre_proveedor: string | null
  fecha_fin_contrato: string | null
  activo: boolean
}
export interface UsuarioCreate {
  tipo_recurso?: TipoRecurso
  nombre: string
  correo?: string | null
  numero_empleado?: string | null
  id_puesto?: number | null
  departamento: Departamento
  id_jefe?: number | null
  rol?: Rol
  skills?: SkillAsignada[]
  capacidad_horas_semanales: number | string
  porcentaje_proyectos?: number | string
  costo_hora?: number | string | null
  /** Obligatorio en externos. */
  id_proveedor?: number | null
  fecha_fin_contrato?: string | null
  activo?: boolean
}
export type UsuarioUpdate = Partial<UsuarioCreate>

export interface Sesion {
  id_usuario: number | null
  nombre: string
  correo: string | null
  rol: Rol
  departamento: Departamento | null
  auth_habilitada: boolean
  /** El asistente de IA está configurado para esta sesión. */
  asistente_disponible: boolean
  /** «Ver como»: el Administrador que está viendo la plataforma como esta persona (solo lectura). */
  vista_de: string | null
}

export interface SkillCatalogo {
  id_skill: number
  nombre: string
  personas: number
}

export interface Ausencia {
  id_ausencia: number
  id_usuario: number
  tipo: TipoAusencia
  fecha_inicio: string
  fecha_fin: string
  nota: string | null
}
export type AusenciaCreate = Omit<Ausencia, 'id_ausencia' | 'id_usuario'>

export interface SemanaCapacidad {
  inicio: string
  horas_disponibles: Decimal
  horas_asignadas: Decimal
  /** Nulo si no hay horas disponibles esa semana. */
  utilizacion: Decimal | null
  dias_ausencia: number
  /** Operación (tareas recurrentes) contra la parte de la capacidad que no es de proyectos. */
  horas_operacion_disponibles: Decimal
  horas_operacion_asignadas: Decimal
  utilizacion_operacion: Decimal | null
}
export interface CapacidadPersona {
  id_usuario: number
  capacidad_planificable: Decimal
  /** Capacidad semanal × (100 − % dedicado a proyectos). */
  capacidad_operacion: Decimal
  semanas: SemanaCapacidad[]
}
export interface CapacidadFiltro {
  desde?: string
  semanas?: number
  id_usuario?: number
  departamento?: Departamento
  id_puesto?: number
  tipo_recurso?: TipoRecurso
  skill?: string
  nivel_min?: NivelSkill
}

export interface AsignacionPersona {
  id_asignacion: number
  id_proyecto: number
  nombre_proyecto: string
  estado_proyecto: EstadoProyecto
  fecha_inicio: string | null
  fecha_fin: string | null
  perfil_requerido: string
  /** Horas estimadas de sus tareas en el proyecto (todas, incluidas las finalizadas). */
  horas_en_tareas: Decimal
  /** Proyecto activo. */
  vigente: boolean
  /** horas_en_tareas × costo por hora. */
  costo_estimado: Decimal | null
}

export interface Bitacora {
  id_bitacora: number
  fecha: string
  id_actor: number | null
  actor_nombre: string
  entidad: string
  id_entidad: number
  accion: string
  resumen: string
  cambios: Record<string, [unknown, unknown]> | null
}

/** Entrada de la bitácora de un proyecto: incluye sus tareas, entregables, asignaciones y notas. No se puede
 * modificar ni borrar. */
export type EntidadBitacora = 'proyecto' | 'tarea' | 'hito' | 'asignacion' | 'nota' | 'documento'
export interface BitacoraProyecto extends Bitacora {
  entidad: EntidadBitacora
  id_proyecto: number | null
  /** Si la entrada es de una tarea que aún existe. */
  titulo_tarea: string | null
  /** En un conjunto: de qué subproyecto es. */
  nombre_proyecto: string | null
  departamento: string | null
}
export interface BitacoraFiltro {
  entidad?: EntidadBitacora
  desde?: string
  hasta?: string
  buscar?: string
  limit?: number
  offset?: number
}

/** Documentos de proyectos, tareas y entregables (Cloud Storage). */
export interface DocumentoConfig { habilitado: boolean; max_bytes: number; extensiones: string[] }
export interface Documento {
  id_documento: number
  /** Id de la primera versión: lo comparten todas las versiones del documento. */
  id_grupo: number
  version: number
  id_proyecto: number | null
  id_solicitud: number | null
  id_tarea: number | null
  id_hito: number | null
  nombre: string
  descripcion: string | null
  content_type: string
  tamano_bytes: number
  estado: 'Pendiente' | 'Activo' | 'Eliminado'
  id_subido_por: number | null
  subido_por_nombre: string
  fecha_subida: string
  titulo_tarea: string | null
  nombre_hito: string | null
  versiones: number
  puede_eliminar: boolean
}
export interface SubidaDocumento {
  documento: Documento
  url: string
  metodo: 'PUT'
  encabezados: Record<string, string>
  expira: string
}

export interface NotaProyecto {
  id_nota: number
  id_proyecto: number
  id_autor: number | null
  autor_nombre: string
  texto: string
  fijada: boolean
  fecha_creacion: string
  fecha_edicion: string | null
}
export interface NotaIn {
  texto?: string
  fijada?: boolean
}

export interface EmpresaImpactada {
  id_empresa: number
  /** Obligatoria al crear; nula en proyectos registrados antes de pedirla. */
  id_area: number | null
  nivel_impacto: NivelImpacto
  notas_impacto?: string | null
}

/** Tipo de proyecto; cada departamento administra su catálogo. */
export interface Etiqueta {
  id_etiqueta: number
  departamento: DepartamentoProyecto
  nombre: string
  /** Hexadecimal, p. ej. #2563eb. */
  color: string
}
export type EtiquetaIn = Pick<Etiqueta, 'nombre' | 'color'>

/** Etapa de la plantilla de un departamento (o General): se copia a cada proyecto nuevo. */
export interface PlantillaEtapa {
  departamento: AmbitoPlantilla
  orden: number
  nombre: string
  descripcion: string | null
  estados_permitidos: EstadoProyecto[]
}
/** Plantilla de fases de un departamento o General (conjuntos); una es la base (por defecto). Los proyectos copian sus
 * etapas al crearse. */
export interface PlantillaProyecto {
  id_plantilla_proyecto: number
  departamento: AmbitoPlantilla
  nombre: string
  descripcion: string | null
  es_base: boolean
  etapas: PlantillaEtapa[]
  /** Proyectos creados con ella. */
  proyectos: number
}
export interface PlantillaEtapaIn {
  nombre: string
  descripcion?: string | null
}

export interface ProyectoBase {
  id_proyecto: number
  nombre_proyecto: string
  /** Product Owner: valida los resultados (funge como cliente). Una persona del sistema o una externa (nombre, correo, área). */
  product_owner_id: number | null
  product_owner_nombre: string | null
  product_owner_correo: string | null
  product_owner_id_area: number | null
  problema_oportunidad: string
  objetivo: string
  alcance: string
  fuera_de_alcance: string
  /** Día en que se creó el proyecto. */
  fecha_registro: string
  /** Inicio real: nulo hasta iniciarlo. El fin (comprometida o, si no hay, tentativa) limita las fechas de las tareas. */
  fecha_inicio: string | null
  fecha_tentativa: string | null
  fecha_comprometida: string | null
  fecha_real_cierre: string | null
  /** Presupuesto de horas: las tareas no pueden sumar más (nulo = sin límite). */
  horas_presupuestadas: Decimal | null
  /** false: se calcula con el calendario laboral entre el registro y el fin. true: fijado a mano. */
  horas_presupuestadas_manual: boolean
  id_solicitud: number | null
  lider_id: number
  /** Espacio al que pertenece. Nulo en conjuntos y en proyectos antiguos aún sin asignar. */
  departamento: DepartamentoProyecto | null
  /** Agrupa un subproyecto por departamento; su avance, fechas y semáforo se consolidan de ellos. */
  es_conjunto: boolean
  id_proyecto_padre: number | null
  /** Equipo de trabajo (workspace); opcional. Un subproyecto tiene siempre el de su conjunto. */
  id_equipo_trabajo: number | null
  /** Plantilla de fases con la que se creó (en un conjunto, una «General»; nula en proyectos anteriores a las plantillas). */
  id_plantilla_proyecto: number | null
  /** Nombre de una de sus etapas. En un conjunto la mueve su líder a mano (su estatus se consolida). */
  etapa_actual: string | null
  estado_proyecto: EstadoProyecto
  porcentaje_avance: Decimal
  /** Calculado por el backend a partir del avance y las fechas. */
  semaforo: Semaforo
  /** Por qué el semáforo tiene ese color (p. ej. "Avance 20 % vs. 38 % esperado"). */
  semaforo_motivo: string | null
  /** Valor ganado (CPI y costo estimado al terminar); nulo si aún no hay costo real. */
  semaforo_costo: Semaforo | null
  semaforo_costo_motivo: string | null
  /** Fin proyectado por la ruta crítica de sus tareas. */
  fecha_proyectada: string | null
  /** Inicio de la primera tarea (en un conjunto, de toda su familia); nulo sin tareas. */
  fecha_inicio_tareas?: string | null
  /** Fin de la última tarea en la primera versión del plan (línea base v1); sin ella, del plan actual. */
  fecha_plan_inicial?: string | null
  /** Falso: aún no se fija la línea base y el plan inicial es provisional. */
  plan_fijado?: boolean
  /** Fin actual: cierre real, o fin proyectado con atrasos y bloqueos (no antes de hoy). */
  fecha_fin_esperada?: string | null
  /** Días hábiles del fin actual contra el plan inicial: + tarde, − ventaja. */
  desfase_dias?: number | null
  /** Días ya aceptados con cambios aprobados. */
  desfase_aprobado_dias?: number
  /** Días hábiles del fin actual contra la fecha comprometida: + tarde, − ventaja. Nulo sin comprometida. */
  desfase_comprometido_dias?: number | null
  etiquetas: Etiqueta[]
}
export interface Proyecto extends ProyectoBase {
  /** Solo en un conjunto. */
  subproyectos: ProyectoBase[]
}
export interface ProyectoDetalle extends Proyecto {
  /** Conjunto al que pertenece (subproyectos). */
  padre: { id_proyecto: number; nombre_proyecto: string; lider_id: number } | null
  empresas_impactadas: EmpresaImpactada[]
  /** Suma de horas asignadas en sus tareas. */
  horas_en_tareas: Decimal
  fecha_aceptacion_cierre: string | null
  aceptado_por_nombre: string | null
}
export interface ProyectoCreate {
  nombre_proyecto: string
  /** Persona del sistema, o externa (nombre obligatorio); no ambas. Al editar, si se envía uno se reemplazan los cuatro. */
  product_owner_id?: number | null
  product_owner_nombre?: string | null
  product_owner_correo?: string | null
  product_owner_id_area?: number | null
  problema_oportunidad: string
  objetivo: string
  alcance: string
  fuera_de_alcance: string
  lider_id: number
  fecha_tentativa?: string | null
  fecha_comprometida?: string | null
  /** Con valor: fijado a mano. `null`: cálculo automático. */
  horas_presupuestadas?: number | string | null
  empresas_impactadas?: Array<EmpresaImpactada & { id_area: number }>
  /** Obligatorio salvo en un conjunto. */
  departamento?: DepartamentoProyecto | null
  es_conjunto?: boolean
  /** Solo en un conjunto: un subproyecto por departamento (mínimo dos). */
  subproyectos?: SubproyectoIn[]
  /** Ids de etiquetas de sus departamentos. */
  etiquetas?: number[]
  /** Equipo de trabajo (opcional); los subproyectos lo heredan. */
  id_equipo_trabajo?: number | null
  /** Solicitud de demanda de la que nace (pasa a «En Ejecución»). */
  id_solicitud?: number | null
  /** Plantilla de fases: de su departamento, o «General» en un conjunto. Por omisión, la base. */
  id_plantilla?: number | null
}
export interface SubproyectoIn {
  departamento: DepartamentoProyecto
  lider_id: number
  /** Plantilla de fases de su departamento; por omisión, la base. */
  id_plantilla?: number | null
}
/** `empresas_impactadas` y `etiquetas`, si se envían, reemplazan la lista completa. */
export type ProyectoUpdate = Partial<Omit<ProyectoCreate, 'es_conjunto' | 'subproyectos'>> & {
  /** Por qué cambian la tentativa o la comprometida; obligatorio al mover una comprometida que ya tenía valor. */
  motivo_fechas?: string | null
}
/** Una entrada del historial de fechas del proyecto (en un conjunto, también de sus subproyectos). */
export interface CambioFecha {
  id_cambio_fecha: number; id_proyecto: number; nombre_proyecto: string
  campo: 'fecha_tentativa' | 'fecha_comprometida'
  /** Nula en la fecha inicial. */
  fecha_anterior: string | null; fecha_nueva: string | null
  motivo: string | null; actor_nombre: string; fecha: string
  /** El cambio aprobado que la movió, si fue así. */
  id_solicitud_cambio: number | null
}
export interface Paginado<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}
export interface ProyectosFiltro {
  /** Espacio: sus proyectos y los conjuntos en que participa. */
  departamento?: DepartamentoProyecto
  /** Con cualquiera de estos departamentos: sus proyectos y los conjuntos en que participa al menos uno. */
  departamentos?: DepartamentoProyecto[]
  semaforo?: Semaforo
  id_empresa?: number
  estado?: EstadoProyecto
  etapa?: string
  lider_id?: number
  /** Con cualquiera de estas etiquetas. */
  etiquetas?: number[]
  /** Texto en el nombre (un conjunto, si lo tiene él o alguno de sus subproyectos). */
  buscar?: string
  id_equipo_trabajo?: number
  limit?: number
  offset?: number
}

/** Equipo de trabajo (workspace): personas de cualquier departamento y los proyectos que atienden.
 * Solo organiza (filtros y métricas); los permisos siguen por rol y departamento. */
export interface EquipoTrabajo {
  id_equipo_trabajo: number
  nombre: string
  descripcion: string | null
  color: string
  fecha_creacion: string
  miembros: { id_usuario: number; nombre: string; departamento: string | null }[]
  /** Proyectos de primer nivel (un conjunto cuenta una vez). */
  proyectos: number
  proyectos_abiertos: number
  /** Abiertos con semáforo Amarillo o Rojo. */
  proyectos_en_riesgo: number
  bloqueos_abiertos: number
}
export interface EquipoTrabajoIn {
  nombre: string
  descripcion?: string | null
  color: string
  /** Reemplaza la lista completa. */
  miembros: number[]
}

export interface Etapa {
  id_etapa: number
  id_proyecto: number
  nombre_etapa: string
  orden_secuencia: number
  descripcion: string | null
  estados_permitidos: EstadoProyecto[]
  horas_estimadas: Decimal
  horas_efectivas_reales: Decimal
  fecha_inicio_est: string | null
  fecha_fin_est: string | null
  estado_etapa: EstadoEtapa
}
/** Las etapas se copian de la plantilla del departamento al crear el proyecto; solo se planifican horas y fechas. */
export interface EtapaUpdate {
  horas_estimadas?: number | string
  fecha_inicio_est?: string | null
  fecha_fin_est?: string | null
}

/** El avance no se envía: lo calculan las tareas. */
export interface CambioCiclo {
  etapa_actual?: string
  estado_proyecto?: EstadoProyecto
  fecha_real_cierre?: string
}

/** Periodicidad de una tarea recurrente: una tarea por día laborable, semana o mes. */
export const FRECUENCIAS = ['Diaria', 'Semanal', 'Mensual'] as const
export type Frecuencia = (typeof FRECUENCIAS)[number]

/** Plantilla de operación del día a día: genera una tarea por periodo para su responsable. */
export interface TareaRecurrente {
  id_recurrente: number
  titulo: string
  descripcion: string | null
  id_usuario: number
  frecuencia: Frecuencia
  horas_por_periodo: Decimal
  fecha_inicio: string
  fecha_fin: string | null
  /** false: pausada (no genera tareas). */
  activa: boolean
  generada_hasta: string | null
  fecha_creacion: string
  etiquetas: Etiqueta[]
  /** Tareas generadas aún no finalizadas. */
  tareas_abiertas: number
}
export interface TareaRecurrenteCreate {
  titulo: string
  descripcion?: string | null
  id_usuario: number
  frecuencia: Frecuencia
  horas_por_periodo: number | string
  fecha_inicio: string
  fecha_fin?: string | null
  etiquetas?: number[]
}
/** Aplica a las tareas que se generen después. */
export type TareaRecurrenteUpdate = Partial<Omit<TareaRecurrenteCreate, 'frecuencia' | 'fecha_inicio'>> & { activa?: boolean }
export interface TareasRecurrentesFiltro {
  id_usuario?: number
  departamento?: Departamento
  frecuencia?: Frecuencia
  etiquetas?: number[]
  activa?: boolean
}
export interface PanelOperacionFiltro extends Omit<TareasRecurrentesFiltro, 'activa'> {
  estado?: EstadoTarea
  id_recurrente?: number
  /** Tareas cuyo fin es igual o posterior. */
  desde?: string
  /** Tareas cuyo inicio es igual o anterior. */
  hasta?: string
  /** Solo no finalizadas cuyo fin ya pasó. */
  vencidas?: boolean
}

/** Dónde vive la tarea: su proyecto o, si es recurrente, Mis tareas. */
export const enlaceTarea = (t: Pick<Tarea, 'id_tarea' | 'id_proyecto'>) =>
  t.id_proyecto != null ? `/proyectos/${t.id_proyecto}?tarea=${t.id_tarea}` : `/tareas?tarea=${t.id_tarea}`

/** Un soporte ya atendido (o en atención); sus horas se registran el día en que ocurrió. */
export interface SoporteCreate {
  titulo: string
  descripcion?: string | null
  /** Quién lo atendió; por defecto quien lo registra. */
  id_usuario?: number
  /** Empresa atendida (catálogo). */
  id_empresa: number
  /** Área de esa empresa. */
  id_area?: number | null
  /** Hoy o antes. */
  fecha: string
  horas: number | string
  /** false: sigue en atención (queda En progreso). */
  resuelto: boolean
}

/** Columnas del kanban; solo `Finalizado` cuenta para el avance. */
export const ESTADOS_TAREA = ['Pendiente', 'En progreso', 'En revisión', 'Finalizado'] as const
export type EstadoTarea = (typeof ESTADOS_TAREA)[number]

/** Tarea de proyecto (campos de proyecto y etapa; etapa opcional si es propia de un conjunto) o de un periodo de una tarea recurrente
 * (`id_recurrente`, `frecuencia`, `periodo`, `etiquetas`); los del otro origen van en null. */
export interface Tarea {
  id_tarea: number
  id_proyecto: number | null
  nombre_proyecto: string | null
  estado_proyecto: EstadoProyecto | null
  /** Departamento de su proyecto; null en las propias de un conjunto y en las recurrentes. */
  departamento: DepartamentoProyecto | null
  /** Conjunto al que pertenece su proyecto, si es un subproyecto. */
  id_proyecto_padre: number | null
  /** Equipo de trabajo de su proyecto (null en las recurrentes o sin equipo). */
  id_equipo_trabajo: number | null
  id_etapa: number | null
  nombre_etapa: string | null
  orden_etapa: number | null
  id_recurrente: number | null
  frecuencia: Frecuencia | null
  /** Primer día del periodo (día, lunes de la semana o día 1 del mes). */
  periodo: string | null
  /** Soporte: evento no planeado registrado al ocurrir (operación, sin proyecto ni plantilla). */
  soporte: boolean
  /** Empresa atendida por el soporte y, opcional, su área. */
  id_empresa: number | null
  nombre_empresa: string | null
  id_area: number | null
  nombre_area: string | null
  etiquetas: Etiqueta[]
  id_usuario: number
  nombre_usuario: string
  /** Proveedor que la realiza; `id_usuario` es entonces su supervisor interno. Sin horas. */
  id_proveedor: number | null
  nombre_proveedor: string | null
  titulo: string
  descripcion: string | null
  horas_asignadas: Decimal
  /** Horas que realmente tomó; se registran al finalizarla. */
  horas_reales: Decimal | null
  fecha_inicio: string
  fecha_fin: string
  estado: EstadoTarea
  fecha_creacion: string
  fecha_finalizacion: string | null
  num_comentarios: number
  /** Hitos y entregables de la tarea, y cuántos ya aprobó el Product Owner. */
  num_hitos: number
  hitos_aprobados: number
  /** Tareas que deben estar `Finalizado` antes de que esta salga de `Pendiente`. */
  dependencias: TareaRelacionada[]
  /** Tareas que esperan a esta. */
  dependientes: TareaRelacionada[]
  /** Alguna dependencia sin terminar: no puede salir de `Pendiente`. */
  bloqueada: boolean
  /** Línea base (fechas originales); null en las recurrentes. */
  fecha_inicio_base: string | null
  fecha_fin_base: string | null
  /** Días hábiles de la fecha límite original a la real (finalización, o vigente / hoy si ya venció). Positivo = atraso. */
  desfase_dias: number | null
  num_reprogramaciones: number
  /** Tiempo hábil total con algún bloqueo (los abiertos, hasta ahora). */
  dias_bloqueada: Decimal
  horas_bloqueada: Decimal
  bloqueo_abierto: BloqueoActivo | null
  periodos_bloqueo: { inicio: string; fin: string | null; automatico: boolean; causa_raiz: CausaRaiz }[]
}
export interface BloqueoActivo {
  id_bloqueo: number
  causa_raiz: CausaRaiz
  /** Espera de dependencia: la abre y cierra el sistema. */
  automatico: boolean
  descripcion: string | null
  desde: string
  /** Días hábiles que lleva abierto. */
  dias: Decimal
}
export interface Reprogramacion {
  id_reprogramacion: number
  fecha: string
  actor_nombre: string
  inicio_antes: string
  inicio_despues: string
  fin_antes: string
  fin_despues: string
  /** Cuánto se movió la fecha límite en días hábiles (positivo = se retrasó). */
  dias_habiles: number
  motivo: string | null
  id_bloqueo: number | null
  causa_bloqueo: CausaRaiz | null
  es_linea_base: boolean
}
export interface TareaRelacionada {
  id_tarea: number
  titulo: string
  estado: EstadoTarea
  id_proyecto: number | null
  nombre_proyecto: string | null
  /** Null en las tareas propias de un conjunto. */
  departamento: DepartamentoProyecto | null
}

/** Parte de un proyecto conjunto a la que pertenece la tarea: su departamento, o "General" si es propia del conjunto. */
export const parteTarea = (t: { departamento: DepartamentoProyecto | null }) => t.departamento ?? 'General'
export interface TareaCreate {
  titulo: string
  descripcion?: string | null
  /** Obligatoria, salvo en un proyecto conjunto (opcional, de sus etapas). */
  id_etapa?: number | null
  /** Responsable; si la realiza un proveedor, su supervisor interno. */
  id_usuario: number
  /** Proveedor con contrato en el proyecto que la realiza (sus tareas no llevan horas). */
  id_proveedor?: number | null
  horas_asignadas: number | string
  fecha_inicio: string
  fecha_fin: string
  estado?: EstadoTarea
  /** Ids de tareas del mismo proyecto o, si es parte de un conjunto, del conjunto y sus subproyectos. En la edición reemplaza la lista completa. */
  dependencias?: number[]
}
/** La persona asignada solo puede cambiar `estado` y `horas_reales` (esta, solo en tareas `Finalizado`).
 * Retrasar la fecha límite exige `motivo_cambio`; `id_bloqueo_causa` lo atribuye a un bloqueo de la tarea. */
export type TareaUpdate = Partial<TareaCreate> & {
  horas_reales?: number | string | null
  /** Solo en soportes. Cambiar la empresa sin indicar área quita la anterior. */
  id_empresa?: number
  id_area?: number | null
  motivo_cambio?: string | null
  id_bloqueo_causa?: number | null
}

/** Pendiente → Entregado → Aprobado o Rechazado (se vuelve a entregar). El atraso se calcula (`atrasado`). */
export const ESTADOS_HITO = ['Pendiente', 'Entregado', 'Aprobado', 'Rechazado'] as const
export type EstadoHito = (typeof ESTADOS_HITO)[number]
/** Hito: punto de control con fecha. Entregable: producto concreto que valida el Product Owner. */
export const TIPOS_HITO = ['Entregable', 'Hito'] as const
export type TipoHito = (typeof TIPOS_HITO)[number]

/** Del proyecto (sin etapa ni tarea), de una etapa o de una tarea (su etapa es la de la tarea). */
export interface Hito {
  id_hito: number
  id_proyecto: number
  /** Del proyecto del hito: en un conjunto, la parte a la que pertenece (null = general). */
  departamento: DepartamentoProyecto | null
  tipo: TipoHito
  nombre_entregable: string
  descripcion: string | null
  id_etapa: number | null
  nombre_etapa: string | null
  orden_etapa: number | null
  id_tarea: number | null
  titulo_tarea: string | null
  /** Persona de la tarea: puede entregarlo. */
  id_responsable: number | null
  fecha_comprometida: string | null
  fecha_entrega_real: string | null
  url_evidencia: string | null
  estado_hito: EstadoHito
  atrasado: boolean
  comentario_revision: string | null
  fecha_revision: string | null
  revisado_por_nombre: string | null
  fecha_creacion: string
}
export interface HitoCreate {
  tipo: TipoHito
  nombre_entregable: string
  descripcion?: string | null
  id_etapa?: number | null
  id_tarea?: number | null
  /** Sin fecha, uno de tarea toma su fecha límite y uno de etapa, su fin estimado. Un `Hito` siempre lleva fecha. */
  fecha_comprometida?: string | null
}
export type HitoUpdate = Partial<Pick<HitoCreate, 'tipo' | 'nombre_entregable' | 'descripcion' | 'fecha_comprometida'>>
export interface HitoEstadoIn {
  estado: EstadoHito
  /** Obligatorio al rechazar. */
  comentario?: string | null
  url_evidencia?: string | null
  fecha_entrega_real?: string | null
}

/** Costo calculado al momento: horas de las tareas por colaborador × su costo por hora. Planeado: todas las tareas;
 * ejercido: las horas registradas. Más contratos y gastos. Los montos solo para Gerente o Administrador (`ve_montos`). */
export interface CostoProyecto {
  ve_montos: boolean
  horas_planeadas: Decimal
  horas_ejercidas: Decimal
  monto_planeado: Decimal | null
  monto_ejercido: Decimal | null
  /** Con horas pero sin costo por hora: su monto no se suma. */
  personas_sin_tarifa: number
  por_colaborador: Array<{
    id_usuario: number
    nombre: string
    tipo_recurso: TipoRecurso
    /** Tiene una asignación en el proyecto (puede no tener tareas aún). */
    asignado: boolean
    num_tareas: number
    horas_planeadas: Decimal
    horas_ejercidas: Decimal
    costo_hora: Decimal | null
    monto_planeado: Decimal | null
    monto_ejercido: Decimal | null
  }>
  por_etapa: Array<{
    id_proyecto: number
    /** Null: tareas generales de un conjunto. */
    id_etapa: number | null
    nombre: string
    horas_planeadas: Decimal
    horas_ejercidas: Decimal
    monto_planeado: Decimal | null
  }>
  /** Contratos de proveedores (montos fijos): planeado es el contrato; ejercido, lo pagado. */
  contratos: Array<{ nombre_proveedor: string; monto_total: Decimal | null; monto_pagado: Decimal | null }>
  monto_contratos: Decimal | null
  monto_contratos_pagado: Decimal | null
  monto_gastos?: Decimal | null
  monto_gastos_pagado?: Decimal | null
  /** Horas internas + contratos + gastos. */
  monto_total_planeado: Decimal | null
  monto_total_ejercido: Decimal | null
}

// ---------- Proveedores externos ----------
export interface Proveedor {
  id_proveedor: number
  nombre: string
  contacto_nombre: string | null
  contacto_correo: string | null
  contacto_telefono: string | null
  notas: string | null
  /** Inactivo: ya no se ofrece para contratos ni recursos nuevos. */
  activo: boolean
  fecha_creacion: string
  /** Proyectos (visibles) en que tiene contrato. */
  contratos: number
  contratos_abiertos: number
  recursos_externos: number
  /** Solo Gerente o Administrador. */
  monto_contratado: Decimal | null
  monto_pagado: Decimal | null
}
export interface ProveedorIn {
  nombre: string
  contacto_nombre?: string | null
  contacto_correo?: string | null
  contacto_telefono?: string | null
  notas?: string | null
}
export type ProveedorUpdate = Partial<ProveedorIn> & { activo?: boolean }

export const ESTADOS_PAGO = ['Programado', 'Liberado', 'Pagado'] as const
/** Calculado: `Pagado` si tiene fecha de pago; `Liberado` si no depende de un entregable o ya se aprobó. */
export type EstadoPago = (typeof ESTADOS_PAGO)[number]
export interface PagoProveedor {
  id_pago: number
  concepto: string
  /** Solo Gerente o Administrador. */
  monto: Decimal | null
  /** Entregable cuya aprobación libera el pago. */
  id_hito: number | null
  nombre_hito: string | null
  estado_hito: EstadoHito | null
  fecha_programada: string | null
  fecha_pago: string | null
  referencia: string | null
  estado: EstadoPago
}
export interface PagoIn {
  concepto: string
  monto: number | string
  id_hito?: number | null
  fecha_programada?: string | null
}
/** `fecha_pago` registra el pago (solo si está liberado); `null` lo deshace. */
export type PagoUpdate = Partial<PagoIn> & { fecha_pago?: string | null; referencia?: string | null }
export interface ContratoProveedor {
  id_contrato: number
  id_proyecto: number
  id_proveedor: number
  nombre_proveedor: string
  proveedor_activo: boolean
  contacto_nombre: string | null
  contacto_correo: string | null
  contacto_telefono: string | null
  numero_contrato: string | null
  alcance: string | null
  fecha_inicio: string | null
  fecha_fin: string | null
  id_responsable: number | null
  nombre_responsable: string | null
  fecha_creacion: string
  /** Montos: solo Gerente o Administrador. */
  monto_total: Decimal | null
  monto_programado: Decimal | null
  /** Pagos liberados aún sin pagar. */
  monto_liberado: Decimal | null
  monto_pagado: Decimal | null
  monto_sin_programar: Decimal | null
  pagos: PagoProveedor[]
  avance: {
    tareas: number
    finalizadas: number
    vencidas: number
    porcentaje: Decimal
    entregables_pendientes: number
    entregables_atrasados: number
    /** Tareas de otros sin terminar que esperan alguna tarea del proveedor sin terminar. */
    esperando: TareaRelacionada[]
  }
}
/** Contrato visto desde un proveedor: con su proyecto. */
export interface ContratoProyecto extends ContratoProveedor {
  nombre_proyecto: string
  estado_proyecto: EstadoProyecto
}
export interface ContratoIn {
  id_proveedor: number
  monto_total: number | string
  numero_contrato?: string | null
  alcance?: string | null
  fecha_inicio?: string | null
  fecha_fin?: string | null
  id_responsable?: number | null
}
export type ContratoUpdate = Partial<Omit<ContratoIn, 'id_proveedor'>>

export interface Asignacion {
  id_asignacion: number
  id_proyecto: number
  id_usuario: number
  /** Rol desempeñado en el proyecto. La asignación no lleva horas: la carga sale de las tareas. */
  perfil_requerido: string
  /** Horas estimadas de las tareas de la persona en el proyecto (todas, incluidas las finalizadas). */
  horas_en_tareas: Decimal
}
export interface AsignacionCreate {
  id_usuario: number
  perfil_requerido: string
}

/** Periodo en que una tarea (o, sin tarea, una etapa) no pudo avanzar. La duración es en tiempo hábil. */
export interface Bloqueo {
  id_bloqueo: number
  id_proyecto: number
  nombre_proyecto: string
  id_etapa: number | null
  nombre_etapa: string | null
  id_tarea: number | null
  titulo_tarea: string | null
  /** Persona asignada a la tarea: puede reportar y cerrar sus bloqueos. */
  id_usuario_tarea: number | null
  nombre_usuario_tarea: string | null
  causa_raiz: CausaRaiz
  responsable_origen: ResponsableOrigen
  descripcion: string | null
  /** Quién debe destrabarlo. */
  responsable_resolucion: string | null
  fecha_compromiso: string | null
  compromiso_vencido: boolean
  nota_resolucion: string | null
  /** Espera de dependencia: la abre y cierra el sistema. */
  automatico: boolean
  reportado_por_nombre: string | null
  fecha_inicio_bloqueo: string
  fecha_fin_bloqueo: string | null
  /** Días y horas hábiles (si sigue abierto, hasta ahora). */
  dias_impacto: Decimal
  horas_impacto: Decimal
}
export interface BloqueoCreate {
  /** Tarea bloqueada (su proyecto y etapa se toman de ella) o, sin tarea, `id_proyecto` + `id_etapa`. */
  id_tarea?: number | null
  id_proyecto?: number
  id_etapa?: number
  causa_raiz: CausaRaiz
  responsable_origen: ResponsableOrigen
  descripcion?: string | null
  responsable_resolucion?: string | null
  fecha_compromiso?: string | null
  fecha_inicio_bloqueo?: string
  fecha_fin_bloqueo?: string | null
}
export type BloqueoUpdate = Partial<
  Pick<BloqueoCreate, 'causa_raiz' | 'responsable_origen' | 'descripcion' | 'responsable_resolucion' | 'fecha_compromiso' | 'fecha_inicio_bloqueo' | 'fecha_fin_bloqueo'>
> & { nota_resolucion?: string | null }
export interface BloqueosFiltro {
  /** Un conjunto incluye los de sus subproyectos. */
  id_proyecto?: number
  departamento?: DepartamentoProyecto
  id_equipo_trabajo?: number
  id_etapa?: number
  id_tarea?: number
  causa_raiz?: CausaRaiz
  responsable_origen?: ResponsableOrigen
  abierto?: boolean
  automatico?: boolean
  limit?: number
  offset?: number
}
export interface ConteoTiempo { clave: string; bloqueos: number; dias: Decimal }
/** Bloqueos y desfases de un proyecto, un departamento o el portafolio. */
export interface ResumenBloqueos {
  abiertos: number
  abiertos_automaticos: number
  compromisos_vencidos: number
  bloqueos_periodo: number
  /** Suma por tarea de los días hábiles bloqueada (sus bloqueos unidos). */
  dias_bloqueo: Decimal
  horas_bloqueo: Decimal
  promedio_resolucion_dias: Decimal | null
  tareas_bloqueadas: number
  por_causa: ConteoTiempo[]
  por_origen: ConteoTiempo[]
  por_proyecto: { id_proyecto: number; nombre_proyecto: string; abiertos: number; dias: Decimal; desfase_dias: number }[]
  desfase: {
    total: number
    /** Días que se movieron fechas límite por un bloqueo, por su origen. */
    por_bloqueo: ConteoTiempo[]
    reprogramado_sin_bloqueo: number
    /** Término real vs. fecha límite vigente (negativo si terminó antes). */
    ejecucion: number
  }
  tareas_con_desfase: {
    id_tarea: number; titulo: string; id_proyecto: number; nombre_proyecto: string; nombre_usuario: string; estado: EstadoTarea
    fecha_fin_base: string; fecha_fin: string; desfase_dias: number; dias_bloqueada: Decimal
  }[]
}

/** Fin del proyecto para delimitar tareas: la comprometida o, si no hay, la tentativa. */
export const fechaFinProyecto = (p: ProyectoBase) => p.fecha_comprometida ?? p.fecha_tentativa

/** Proyectos de la lista con sus subproyectos al mismo nivel; `soloConEtapas` deja fuera los conjuntos. */
/** Capa del calendario del portafolio que llega del API (las fechas de los proyectos las arma la app). */
export type CapaCalendario = 'hito' | 'etapa' | 'tarea' | 'bloqueo' | 'pago' | 'ausencia' | 'riesgo'
export interface EventoCalendario {
  capa: CapaCalendario
  /** Id del registro en su capa. */
  id: number
  /** Nulo en ausencias (son de una persona). */
  id_proyecto: number | null
  titulo: string
  desde: string
  /** Igual a `desde`, salvo en ausencias. */
  hasta: string
  estado: string | null
  detalle: string | null
  /** Responsable, proveedor o persona ausente. */
  persona: string | null
  /** Ya pasó y sigue sin cumplirse. */
  vencido: boolean
}

export const aplanarProyectos = (items: Proyecto[], soloConEtapas = false): ProyectoBase[] =>
  items.flatMap((p) => p.es_conjunto ? [...(soloConEtapas ? [] : [p]), ...p.subproyectos] : [p])

/** Lunes a viernes `horas_entre_semana`, sábado `horas_sabado` (0 = no cuenta), domingo nunca. */
export interface ConfiguracionLaboral {
  horas_entre_semana: number | string
  horas_sabado: number | string
  /** Fechas que no cuentan como laborables. */
  dias_inactivos: string[]
}
export interface ConfiguracionGuardada extends ConfiguracionLaboral {
  proyectos_recalculados: number
  proyectos_excedidos: number
}
export interface HorasLaborales {
  desde: string
  hasta: string
  horas: Decimal
  dias_laborables: number
}

/** Persona del proyecto (líder o con asignación): se puede mencionar con @. */
export interface Involucrado {
  id_usuario: number
  nombre: string
  es_lider: boolean
}

/** Entrada de la línea de tiempo de una tarea: un cambio registrado o un comentario. */
export interface EventoTarea {
  tipo: 'cambio' | 'comentario'
  fecha: string
  id_actor: number | null
  actor_nombre: string
  accion: string | null
  resumen: string | null
  cambios: Record<string, [unknown, unknown]> | null
  id_comentario: number | null
  texto: string | null
  menciones: { id_usuario: number; nombre: string }[]
}

/** Una mención en una tarea (`id_mencion`) o el aviso de una solicitud por evaluar (`id_aviso`). */
export interface Notificacion {
  id_mencion: number | null
  id_aviso: number | null
  leida: boolean
  fecha: string
  autor_nombre: string
  /** Comentario, o título de la solicitud. */
  texto: string
  id_tarea: number | null
  titulo_tarea: string | null
  id_solicitud: number | null
  /** Aviso de solicitud: por evaluar, la propia aprobada o rechazada (con `motivo`), o asignada para armar su proyecto. */
  tipo_aviso: 'Evaluar' | 'Aprobada' | 'Rechazada' | 'Asignada' | null
  motivo: string | null
  /** Nulos en una tarea recurrente (viene `id_recurrente`). */
  id_proyecto: number | null
  nombre_proyecto: string | null
  id_recurrente: number | null
}
export interface Notificaciones {
  no_leidas: number
  items: Notificacion[]
}

// ---------- Reportes ----------
export type UnidadMedida = 'n' | 'h' | '%' | 'd' | '$'
export interface DimensionReporte { id: string; etiqueta: string; valores: string[] | null; temporal: 'mes' | 'semana' | null; admite_serie: boolean }
export interface MedidaReporte { id: string; etiqueta: string; unidad: UnidadMedida; descripcion: string; /** Conteo o suma: se puede apilar o repartir en una dona. */ aditiva: boolean }
export interface FuenteReporte { id: string; etiqueta: string; descripcion: string; periodo: string; dimensiones: DimensionReporte[]; medidas: MedidaReporte[] }
export interface CatalogoReporte {
  /** `global`: ve toda la DTI y puede acotar a un departamento; si no, `departamento` es fijo. */
  alcance: { global: boolean; departamento: string | null; departamentos: string[] }
  fuentes: FuenteReporte[]
}

export interface ConsultaWidget {
  fuente: string
  medidas: string[]
  agrupar_por: string | null
  serie: string | null
  filtros: Record<string, string[]>
  limite: number
}
export interface ConsultaReporte extends ConsultaWidget {
  departamento?: string | null
  id_equipo_trabajo?: number | null
  desde?: string | null
  hasta?: string | null
}
export interface FilaReporte { grupo: string; serie: string | null; valores: Array<number | null> }
export interface ResultadoReporte {
  medidas: MedidaReporte[]
  totales: Array<number | null>
  grupos: string[]
  series: string[]
  filas: FilaReporte[]
  recortado: boolean
  filas_origen: number
}

export const TIPOS_WIDGET = ['kpi', 'barras', 'columnas', 'apiladas', 'linea', 'dona', 'tabla'] as const
export type TipoWidget = (typeof TIPOS_WIDGET)[number]
/** Columnas de 12 (2–12). */
export type AnchoWidget = number
export interface WidgetReporte {
  id: string
  titulo: string
  descripcion?: string | null
  tipo: TipoWidget
  ancho: AnchoWidget
  /** Alto en píxeles (120–1200); nulo = según su contenido. */
  alto?: number | null
  consulta: ConsultaWidget
}
export type PeriodoDashboard = 'todo' | 'mes' | 'trimestre' | 'anio' | '30d' | '90d' | 'personalizado'
export interface FiltrosDashboard {
  departamento?: string | null
  id_equipo_trabajo?: number | null
  periodo: PeriodoDashboard
  desde?: string | null
  hasta?: string | null
}
export interface DashboardReporte {
  id_dashboard: number
  nombre: string
  descripcion: string | null
  es_plantilla: boolean
  predeterminado: boolean
  id_plantilla: number | null
  widgets: WidgetReporte[]
  filtros: FiltrosDashboard
  fecha_actualizacion: string
}
export interface DashboardsReporte { dashboards: DashboardReporte[]; plantillas: DashboardReporte[] }
export interface DashboardIn {
  nombre: string
  descripcion?: string | null
  id_origen?: number | null
  widgets?: WidgetReporte[]
  filtros?: FiltrosDashboard
  plantilla?: boolean
}
export type DashboardUpdate = Partial<Pick<DashboardReporte, 'nombre' | 'descripcion' | 'widgets' | 'filtros' | 'predeterminado'>>

// ---------- Envíos a Google Chat ----------
export interface CanalChat { id_canal: number; nombre: string; /** Id del espacio; la URL del webhook nunca se devuelve. */ espacio: string; fecha_creacion: string }
export type FrecuenciaEnvio = 'Diaria' | 'Semanal' | 'Mensual'
export interface EnvioIn {
  nombre: string
  id_dashboard: number
  id_canal: number
  frecuencia: FrecuenciaEnvio
  /** HH:MM, hora local de la empresa. */
  hora: string
  /** 0 = lunes … 6 = domingo. */
  dias_semana: number[]
  dia_mes: number | null
  activo: boolean
}
export interface EnvioReporte extends EnvioIn {
  id_envio: number
  id_usuario: number
  usuario_nombre: string
  dashboard_nombre: string
  canal_nombre: string
  programa: string
  proximo_envio: string | null
  ultimo_envio: string | null
  ultimo_error: string | null
}
export interface ResultadoEnvio { enviado: boolean; widgets: number; error: string | null; fecha: string; /** Enlace del informe PDF publicado. */ enlace: string | null }

// ---------- Google Calendar ----------
export interface EstadoCalendario { disponible: boolean; conectado: boolean; correo_google: string | null; fecha_conexion: string | null }
export interface ReunionesMes {
  mes: string
  horas: number
  reuniones: number
  semanas: Array<{ inicio: string; horas: number }>
  correo_google: string
  calculado: string
}

// ---------- Control PMO ----------
export interface FilaSemanaHoras {
  id_tarea: number
  titulo: string
  id_proyecto: number | null
  nombre_proyecto: string | null
  recurrente: boolean
  soporte: boolean
  estado: EstadoTarea
  horas_asignadas: Decimal
  /** Total registrado en la tarea (todas las semanas). */
  horas_registradas: Decimal
  fecha_inicio: string
  fecha_fin: string
  /** Horas de esta semana por día (YYYY-MM-DD). */
  horas: Record<string, Decimal>
}
/** Lo trabajado por una persona en un periodo (GET /horas/resumen). */
export interface ResumenHoras {
  id_usuario: number
  desde: string
  hasta: string
  total: Decimal
  /** Capacidad de la persona en todo el periodo, prorrateada por jornada. */
  capacidad: Decimal
  capacidad_a_hoy: Decimal
  dias: Array<{ fecha: string; horas: Decimal; jornada: Decimal }>
  /** Con horas en el periodo o finalizadas en él; más horas primero. */
  tareas: Array<{
    id_tarea: number; titulo: string; tipo: 'Proyecto' | 'Recurrente' | 'Soporte'; id_proyecto: number | null; nombre_proyecto: string | null
    nombre_empresa: string | null; estado: EstadoTarea; horas: Decimal; fecha_finalizacion: string | null; finalizada_en_periodo: boolean
  }>
}
export interface SemanaHoras { id_usuario: number; semana: string; dias: string[]; filas: FilaSemanaHoras[]; total: Decimal; capacidad: Decimal }
export interface SemanaHorasIn { id_usuario?: number; celdas: Array<{ id_tarea: number; fecha: string; horas: number }> }
export interface RegistroHoras { id_registro: number; id_tarea: number; id_usuario: number; fecha: string; horas: Decimal; nota: string | null }

export const PARTIDAS = ['Mano de obra', 'Proveedores', 'Otros'] as const
export type Partida = (typeof PARTIDAS)[number]
export interface PresupuestoIn { presupuesto_mano_obra?: number | null; presupuesto_proveedores?: number | null; presupuesto_otros?: number | null }
export interface Presupuesto {
  id_proyecto: number
  presupuesto_mano_obra: Decimal | null
  presupuesto_proveedores: Decimal | null
  presupuesto_otros: Decimal | null
  presupuesto_total: Decimal | null
  incluye_subproyectos: boolean
  partidas: Array<{ partida: Partida; presupuesto: Decimal | null; planeado: Decimal; ejercido: Decimal }>
}

export const CATEGORIAS_GASTO = ['Licencias', 'Infraestructura', 'Servicios', 'Otro'] as const
export type CategoriaGasto = (typeof CATEGORIAS_GASTO)[number]
export interface GastoIn { concepto: string; categoria: CategoriaGasto; monto: number; fecha: string; pagado: boolean; nota?: string | null }
export interface Gasto extends Omit<GastoIn, 'monto'> { id_gasto: number; id_proyecto: number; monto: Decimal; nota: string | null }

export interface ValorGanado {
  /** `$` para Gerente y Administrador; `%` del presupuesto para los demás. */
  unidad: '$' | '%'
  con_presupuesto: boolean
  bac: Decimal; pv: Decimal; ev: Decimal; ac: Decimal; cv: Decimal; sv: Decimal
  cpi: Decimal | null; spi: Decimal | null; eac: Decimal | null; etc: Decimal | null; vac: Decimal | null; tcpi: Decimal | null
  avance_real: Decimal
  avance_esperado: Decimal
  semaforo_costo: Semaforo | null
  semaforo_costo_motivo: string | null
  curva: Array<{ fecha: string; pv: Decimal; ev: Decimal | null; ac: Decimal | null }>
}
export interface MesFlujo {
  mes: string
  plan_mano_obra: Decimal; plan_proveedores: Decimal; plan_gastos: Decimal
  real_mano_obra: Decimal; real_proveedores: Decimal; real_gastos: Decimal
  plan_acumulado: Decimal; real_acumulado: Decimal
}
export interface FlujoCaja { meses: MesFlujo[]; presupuesto_total: Decimal | null }

export interface TareaPronostico {
  id_tarea: number; id_proyecto: number; titulo: string; id_usuario: number; estado: EstadoTarea
  inicio_plan: string; fin_plan: string; fin_base: string; inicio_proyectado: string; fin_proyectado: string
  /** Días hábiles que puede moverse sin mover el fin. */
  holgura: number
  critica: boolean
  /** Días hábiles del fin proyectado contra su línea base. */
  atraso: number
}
export interface Pronostico {
  fecha_proyectada: string | null
  fecha_comprometida: string | null
  desfase_dias: number | null
  ruta_critica: TareaPronostico[]
  tareas: TareaPronostico[]
}

export interface LineaBase {
  id_linea_base: number; version: number; fecha: string; motivo: string; registrado_por_nombre: string; id_cambio: number | null
  fecha_inicio: string | null; fecha_comprometida: string | null; horas_planeadas: Decimal; presupuesto_total: Decimal | null; num_tareas: number
}
export interface LineasBase { versiones: LineaBase[]; actual: LineaBase | null }

export const TIPOS_CAMBIO = ['Alcance', 'Plazo', 'Costo', 'Recursos'] as const
export type TipoCambio = (typeof TIPOS_CAMBIO)[number]
export type EstadoCambio = 'Propuesta' | 'Aprobada' | 'Rechazada'
export interface CambioIn {
  titulo: string; descripcion: string; justificacion?: string | null; tipo: TipoCambio
  impacto_dias: number; impacto_horas: number; impacto_monto: number; partida: Partida
}
export interface Cambio {
  id_cambio: number; id_proyecto: number; titulo: string; descripcion: string; justificacion: string | null; tipo: TipoCambio
  impacto_dias: number; impacto_horas: Decimal; impacto_monto: Decimal | null; partida: Partida; estado: EstadoCambio
  solicitante_nombre: string; fecha_solicitud: string; revisado_por_nombre: string | null; fecha_revision: string | null
  comentario_revision: string | null
}

export const CATEGORIAS_RIESGO = ['Alcance', 'Plazo', 'Costo', 'Calidad', 'Proveedor', 'Tecnología', 'Organizacional'] as const
export type CategoriaRiesgo = (typeof CATEGORIAS_RIESGO)[number]
export const ESTRATEGIAS_RIESGO = ['Evitar', 'Mitigar', 'Transferir', 'Aceptar'] as const
export type EstrategiaRiesgo = (typeof ESTRATEGIAS_RIESGO)[number]
export type EstadoRiesgo = 'Abierto' | 'Materializado' | 'Cerrado'
export interface RiesgoIn {
  titulo: string; descripcion?: string | null; categoria: CategoriaRiesgo; probabilidad: number; impacto: number
  estrategia: EstrategiaRiesgo; plan_respuesta?: string | null; id_responsable?: number | null; fecha_revision?: string | null
}
export interface Riesgo extends RiesgoIn {
  id_riesgo: number; id_proyecto: number; severidad: number; nivel: 'Alto' | 'Medio' | 'Bajo'; revision_vencida: boolean
  estado: EstadoRiesgo; id_bloqueo: number | null; fecha_creacion: string; fecha_cierre: string | null
  descripcion: string | null; plan_respuesta: string | null; id_responsable: number | null; fecha_revision: string | null
}
export interface MaterializarIn { id_tarea?: number | null; causa_raiz: CausaRaiz; responsable_origen: ResponsableOrigen; descripcion?: string | null }

export interface ReporteEstatusIn {
  semana?: string | null; semaforo_lider: Semaforo; logros: string; proximos_pasos: string
  decisiones_requeridas?: string | null; riesgos_problemas?: string | null
}
export interface ReporteEstatus extends ReporteEstatusIn {
  id_reporte: number; id_proyecto: number; semana: string; autor_nombre: string; fecha: string
  porcentaje_avance: Decimal; semaforo: Semaforo; semaforo_costo: Semaforo | null; fecha_proyectada: string | null
  decisiones_requeridas: string | null; riesgos_problemas: string | null
}

export interface BusinessCaseIn {
  ahorro_anual: number; costo_evitado_anual: number; ingreso_anual: number; costo_operacion_anual: number
  capacidad_liberada_horas: number; inversion: number | null; horizonte_meses: number
  beneficios_cualitativos: string | null; supuestos: string | null
}
export interface BusinessCase {
  id_proyecto: number
  definido: boolean
  ahorro_anual: Decimal; costo_evitado_anual: Decimal; ingreso_anual: Decimal; costo_operacion_anual: Decimal
  capacidad_liberada_horas: Decimal; inversion: Decimal | null; horizonte_meses: number
  beneficios_cualitativos: string | null; supuestos: string | null
  evaluacion: {
    inversion: Decimal; inversion_origen: 'Capturada' | 'Presupuesto' | 'Costo planeado'
    beneficio_anual_neto: Decimal; beneficio_horizonte: Decimal
    roi: Decimal | null; payback_meses: Decimal | null; relacion_beneficio_costo: Decimal | null
  } | null
}
export interface Beneficio { id_beneficio: number; periodo: string; monto: Decimal; descripcion: string | null; registrado_por_nombre: string }
export interface Beneficios { registros: Beneficio[]; estimado_mensual: Decimal | null; realizado_total: Decimal; meses_medidos: number; cumplimiento: Decimal | null }

export interface Cierre {
  puntos: Array<{ clave: string; etiqueta: string; cumplido: boolean; detalle: string }>
  listo: boolean
  fecha_aceptacion: string | null
  aceptado_por_nombre: string | null
  comentario: string | null
}
export const TIPOS_LECCION = ['Acierto', 'Mejora'] as const
export type TipoLeccion = (typeof TIPOS_LECCION)[number]
export interface LeccionIn { tipo: TipoLeccion; categoria: CategoriaRiesgo; descripcion: string; recomendacion?: string | null }
export interface Leccion extends LeccionIn { id_leccion: number; id_proyecto: number; autor_nombre: string; fecha: string; recomendacion: string | null }

/** Los asigna el sistema: al enviarla, al abrirla un evaluador (`En Análisis`), al aprobarla con su encargado
 * (`Aprobada`, por armar), al armar su proyecto (`En Ejecución`), rechazarla o retirarla. */
export const ESTADOS_DEMANDA = ['Borrador', 'Solicitado', 'En Análisis', 'Aprobada', 'En Ejecución', 'Rechazado', 'Retirada'] as const
export type EstadoDemanda = (typeof ESTADOS_DEMANDA)[number]
export interface SolicitudIn {
  titulo: string; descripcion_necesidad: string; id_empresa: number; id_area: number
  departamentos?: DepartamentoProyecto[]; horas_estimadas?: number | null; fecha_deseada?: string | null
  beneficio_anual_estimado?: number | null
  valor_negocio?: number | null; urgencia?: number | null; riesgo_no_hacer?: number | null; alineacion_estrategica?: number | null
  notas_analisis?: string | null
}
export interface SolicitudUpdate extends Partial<SolicitudIn> { estado_demanda?: EstadoDemanda; id_tipo_proyecto?: number | null }
/** Catálogo de Configuración con el que quien evalúa clasifica una solicitud. */
export interface TipoProyecto { id_tipo_proyecto: number; nombre: string; solicitudes: number }
export interface Solicitud {
  id_solicitud: number; titulo: string; descripcion_necesidad: string; id_usuario_solicitante: number
  id_empresa: number; id_area: number
  /** Departamentos DTI que la atenderían; las horas estimadas son el total entre todos. */
  departamentos: DepartamentoProyecto[]; id_tipo_proyecto: number | null
  /** Ya no se captura: el esfuerzo se estima al planear el proyecto. */
  horas_estimadas: Decimal | null
  fecha_deseada: string | null; beneficio_anual_estimado: Decimal | null
  valor_negocio: number | null; urgencia: number | null; riesgo_no_hacer: number | null; alineacion_estrategica: number | null
  /** 0–100; nulo si falta algún criterio. */
  puntaje: Decimal | null
  notas_analisis: string | null; estado_demanda: EstadoDemanda; fecha_solicitud: string; id_proyecto: number | null
  /** Quien arma el proyecto y queda como su líder; se nombra al aprobarla. */
  id_encargado: number | null
  /** Lo que falta capturar para poder aprobarla; vacío si está completa o ya se resolvió. */
  faltantes_analisis: string[]
  /** Departamento de la DTI de quien la registró. */
  departamento_solicitante: Departamento | null
  /** Días hábiles desde su registro, mientras espera la decisión. */
  dias_espera: number | null
  estado_proyecto: EstadoProyecto | null
  avance_proyecto: Decimal | null
}
export interface CapacidadDepartamento {
  departamento: DepartamentoProyecto
  personas: number
  meses: Array<{ mes: string; capacidad: Decimal; comprometido: Decimal; demanda: Decimal }>
}

// ---------- IA asistida ----------
export interface EstadoIA { habilitada: boolean }
export interface RedactarSolicitudIn { titulo: string; descripcion: string; id_empresa?: number | null; id_area?: number | null }
/** Propuesta de la IA: no se guarda; la persona decide si la usa. */
export interface RedaccionSolicitud { texto: string; faltantes: string[] }
export interface DefinicionProyecto { objetivo: string; alcance: string; fuera_de_alcance: string }
export interface PromptIA {
  clave: string; modulo: string; nombre: string; uso: string; instrucciones: string; original: string; personalizado: boolean
  fecha_actualizacion: string | null; actualizado_por: string | null
}
