import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/http'
import type {
  Area, AreaCreate, Asignacion, ConfiguracionGuardada, EventoTarea, Involucrado, Notificacion, Notificaciones, ConfiguracionLaboral, HorasLaborales, AsignacionCreate, AsignacionPersona, Ausencia, AusenciaCreate, Bitacora, Bloqueo,
  BloqueoCreate, BloqueosFiltro, BloqueoUpdate, CapacidadFiltro, CapacidadPersona, Departamento, Empresa,
  EmpresaCreate, EmpresasEliminadas, CambioCiclo, DepartamentoProyecto, Etapa, EtapaUpdate, Etiqueta, EtiquetaIn,
  AmbitoPlantilla, PlantillaEtapaIn, PlantillaProyecto, SubproyectoIn, NivelSkill, Paginado, Proyecto, ProyectoCreate,
  ProyectoDetalle, ProyectosFiltro, ProyectoUpdate, Puesto, PuestoCreate, Sesion, SkillCatalogo, Tarea, TareaCreate,
  TareaUpdate, TipoRecurso, SoporteCreate,
  SkillAsignada, Usuario, UsuarioCreate, UsuarioUpdate,
  TareaRecurrente, TareaRecurrenteCreate, TareaRecurrenteUpdate, TareasRecurrentesFiltro, Reprogramacion, ResumenBloqueos,
  EquipoTrabajo, EquipoTrabajoIn,
  CanalChat, EnvioIn, EnvioReporte, ResultadoEnvio, EstadoCalendario, ReunionesMes,
  CostoProyecto, Hito, HitoCreate, HitoEstadoIn, HitoUpdate,
  ContratoIn, ContratoProveedor, ContratoProyecto, ContratoUpdate, PagoIn, PagoUpdate, Proveedor, ProveedorIn, ProveedorUpdate,
  CatalogoReporte, ConsultaReporte, ResultadoReporte, DashboardsReporte, DashboardReporte, DashboardIn, DashboardUpdate, CapaCalendario, EventoCalendario,
} from '@/types/api'

export const keys = {
  empresas: ['empresas'] as const,
  areas: (id_empresa?: number) => ['areas', { id_empresa }] as const,
  sesion: ['sesion'] as const,
  puestos: ['puestos'] as const,
  skills: ['skills'] as const,
  usuarios: (f: object) => ['usuarios', 'list', f] as const,
  usuario: (id: number) => ['usuarios', 'detail', id] as const,
  asignacionesPersona: (id: number) => ['usuarios', 'asignaciones', id] as const,
  ausencias: (id: number) => ['ausencias', id] as const,
  capacidad: (f: object) => ['capacidad', f] as const,
  bitacora: (id: number) => ['bitacora', id] as const,
  proyectos: (f: object) => ['proyectos', 'list', f] as const,
  proyecto: (id: number) => ['proyectos', 'detail', id] as const,
  etapas: (id: number) => ['etapas', id] as const,
  asignaciones: (id: number) => ['asignaciones', id] as const,
  /** Bajo 'proyectos': se recalcula con cualquier cambio de tareas o del proyecto. */
  costo: (id: number) => ['proyectos', 'costo', id] as const,
  hitos: (id: number) => ['hitos', id] as const,
  proveedores: (f: object) => ['proveedores', f] as const,
  contratosProyecto: (id: number) => ['contratos', 'proyecto', id] as const,
  contratosProveedor: (id: number) => ['contratos', 'proveedor', id] as const,
  bloqueos: (f: object) => ['bloqueos', f] as const,
  tareasProyecto: (id: number) => ['tareas', 'proyecto', id] as const,
  tareasPersona: (id_usuario?: number) => ['tareas', 'persona', id_usuario ?? 'yo'] as const,
  configuracion: ['configuracion'] as const,
  involucrados: (id_proyecto: number) => ['involucrados', id_proyecto] as const,
  actividadTarea: (id_tarea: number) => ['tareas', 'actividad', id_tarea] as const,
  notificaciones: ['notificaciones'] as const,
  horasLaborales: (desde: string, hasta: string) => ['configuracion', 'horas', desde, hasta] as const,
  etiquetas: (d?: DepartamentoProyecto) => ['etiquetas', d ?? 'todas'] as const,
  catalogoReportes: ['reportes', 'catalogo'] as const,
  dashboards: ['reportes', 'dashboards'] as const,
  consultaReporte: (q: ConsultaReporte) => ['reportes', 'consulta', q] as const,
  canalesChat: ['envios', 'canales'] as const,
  calendarioEstado: ['calendario', 'estado'] as const,
  reuniones: (mes: string) => ['calendario', 'reuniones', mes] as const,
  envios: ['envios', 'lista'] as const,
}

// ---------- Empresas y áreas ----------
export const useEmpresas = () =>
  useQuery({ queryKey: keys.empresas, queryFn: () => http.get<Empresa[]>('/empresas') })

export function useCreateEmpresa() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: EmpresaCreate) => http.post<Empresa>('/empresas', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['empresas'] }),
  })
}

/** Solo Administrador. Elimina las que no están en uso (con sus áreas) y reporta las demás. */
export function useEliminarEmpresas() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: number[]) => http.post<EmpresasEliminadas>('/empresas/eliminar', { ids }),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['empresas'] }), qc.invalidateQueries({ queryKey: ['areas'] })]),
  })
}

export const useAreas = (id_empresa?: number) =>
  useQuery({ queryKey: keys.areas(id_empresa), queryFn: () => http.get<Area[]>('/areas', { id_empresa }) })

export function useCreateArea() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: AreaCreate) => http.post<Area>('/areas', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['areas'] }),
  })
}

// ---------- Sesión ----------
export const useSesion = (enabled = true) =>
  useQuery({ queryKey: keys.sesion, queryFn: () => http.get<Sesion>('/sesion'), enabled, staleTime: Infinity, retry: false })

// ---------- Puestos ----------
export const usePuestos = () =>
  useQuery({ queryKey: keys.puestos, queryFn: () => http.get<Puesto[]>('/puestos') })

export function useCreatePuesto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: PuestoCreate) => http.post<Puesto>('/puestos', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.puestos }),
  })
}

export function useDeletePuesto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => http.delete(`/puestos/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.puestos }),
  })
}

// ---------- Catálogo de skills ----------
export const useSkills = () =>
  useQuery({ queryKey: keys.skills, queryFn: () => http.get<SkillCatalogo[]>('/skills') })

/** Renombrar, fusionar o eliminar un skill afecta a las personas que lo tienen. */
function useSkillMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.skills }), qc.invalidateQueries({ queryKey: ['usuarios'] })]),
  })
}
export const useRenameSkill = () =>
  useSkillMutation(({ id, nombre }: { id: number; nombre: string }) => http.patch(`/skills/${id}`, { nombre }))
export const useMergeSkill = () =>
  useSkillMutation(({ id, id_destino }: { id: number; id_destino: number }) => http.post(`/skills/${id}/fusionar`, { id_destino }))
export const useDeleteSkill = () => useSkillMutation((id: number) => http.delete(`/skills/${id}`))

// ---------- Usuarios ----------
export interface UsuariosFiltro {
  id_puesto?: number
  departamento?: Departamento
  tipo_recurso?: TipoRecurso
  id_jefe?: number
  skill?: string
  nivel_min?: NivelSkill
  activo?: boolean
  q?: string
  limit?: number
  offset?: number
}

export const useUsuarios = (filtro: UsuariosFiltro = {}) =>
  useQuery({
    queryKey: keys.usuarios(filtro),
    queryFn: () => http.get<Usuario[]>('/usuarios', { limit: 200, ...filtro }),
    placeholderData: keepPreviousData,
  })

export const useUsuario = (id: number, enabled = true) =>
  useQuery({ queryKey: keys.usuario(id), queryFn: () => http.get<Usuario>(`/usuarios/${id}`), enabled })

/** Ficha de quien inició sesión (solo si la sesión está ligada a una persona del Equipo). */
/** Asigna una contraseña temporal (la indicada o una generada por la API) que la persona cambia al entrar. */
export function useRestablecerPassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, nueva }: { id: number; nueva?: string }) =>
      http.post<{ password_temporal: string }>(`/usuarios/${id}/password`, { nueva: nueva || null }),
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['usuarios'] }), qc.invalidateQueries({ queryKey: ['bitacora'] }),
    ]),
  })
}

export const usePerfil = (enabled: boolean) =>
  useQuery({ queryKey: ['usuarios', 'perfil'], queryFn: () => http.get<Usuario>('/perfil'), enabled })

/** Cada persona edita su nombre y sus skills. */
export function useActualizarPerfil() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { nombre?: string; skills?: SkillAsignada[] }) => http.patch<Usuario>('/perfil', body),
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['usuarios'] }), qc.invalidateQueries({ queryKey: ['sesion'] }),
      qc.invalidateQueries({ queryKey: ['skills'] }), qc.invalidateQueries({ queryKey: ['bitacora'] }),
    ]),
  })
}

export const useAsignacionesPersona = (id: number) =>
  useQuery({ queryKey: keys.asignacionesPersona(id), queryFn: () => http.get<AsignacionPersona[]>(`/usuarios/${id}/asignaciones`) })

/** Los últimos 10 cambios de la persona, del más reciente al más antiguo. */
export const useBitacoraPersona = (id: number) =>
  useQuery({ queryKey: keys.bitacora(id), queryFn: () => http.get<Bitacora[]>(`/usuarios/${id}/bitacora`, { limit: 10 }) })

/** Cambios en el Equipo afectan listas, fichas, catálogo de skills, capacidad y bitácora. */
const invalidarEquipo = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all(['usuarios', 'skills', 'capacidad', 'bitacora'].map((k) => qc.invalidateQueries({ queryKey: [k] })))

export function useCreateUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: UsuarioCreate) => http.post<Usuario>('/usuarios', body),
    onSuccess: () => invalidarEquipo(qc),
  })
}

export function useUpdateUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: UsuarioUpdate }) => http.patch<Usuario>(`/usuarios/${id}`, body),
    onSuccess: () => invalidarEquipo(qc),
  })
}

export function useDeactivateUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => http.delete(`/usuarios/${id}`),
    onSuccess: () => invalidarEquipo(qc),
  })
}

// ---------- Ausencias ----------
export const useAusencias = (id_usuario: number) =>
  useQuery({ queryKey: keys.ausencias(id_usuario), queryFn: () => http.get<Ausencia[]>(`/usuarios/${id_usuario}/ausencias`) })

export function useCreateAusencia(id_usuario: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: AusenciaCreate) => http.post<Ausencia>(`/usuarios/${id_usuario}/ausencias`, body),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.ausencias(id_usuario) }), invalidarEquipo(qc)]),
  })
}

export function useDeleteAusencia(id_usuario: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => http.delete(`/ausencias/${id}`),
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: keys.ausencias(id_usuario) }), invalidarEquipo(qc)]),
  })
}

// ---------- Capacidad ----------
export const useCapacidad = (filtro: CapacidadFiltro, enabled = true) =>
  useQuery({
    queryKey: keys.capacidad(filtro),
    queryFn: () => http.get<CapacidadPersona[]>('/capacidad', { ...filtro }),
    placeholderData: keepPreviousData,
    enabled,
  })

// ---------- Proyectos ----------
export const useProyectos = (filtro: ProyectosFiltro = {}) =>
  useQuery({
    queryKey: keys.proyectos(filtro),
    queryFn: () => http.get<Paginado<Proyecto>>('/proyectos', { limit: 50, ...filtro }),
    placeholderData: keepPreviousData,
  })

/** Fechas del calendario del portafolio (hitos, etapas, tareas, bloqueos, pagos, ausencias, riesgos) de esos proyectos
 * entre `desde` y `hasta` (ISO, hasta 62 días) y, además, todo lo abierto cuya fecha ya pasó (lo atrasado), sea del mes
 * que sea. Sin proyectos o sin capas, no consulta. */
export const useCalendarioProyectos = (ids: number[], desde: string, hasta: string, capas: CapaCalendario[]) => {
  const params = { ids: ids.join(','), desde, hasta, capas, atrasados: true }
  return useQuery({
    queryKey: ['calendario-proyectos', params],
    queryFn: () => http.get<EventoCalendario[]>('/calendario-proyectos', params),
    enabled: ids.length > 0 && capas.length > 0,
    placeholderData: keepPreviousData,
  })
}

/** Solo el `total` con los filtros dados (una llamada ligera, `limit=1`). */
export const useProyectosTotal = (filtro: Omit<ProyectosFiltro, 'limit' | 'offset'>) =>
  useQuery({
    queryKey: keys.proyectos({ ...filtro, count: true }),
    queryFn: async () => (await http.get<Paginado<Proyecto>>('/proyectos', { ...filtro, limit: 1 })).total,
  })

export const useProyecto = (id: number) =>
  useQuery({ queryKey: keys.proyecto(id), queryFn: () => http.get<ProyectoDetalle>(`/proyectos/${id}`) })

export function useCreateProyecto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: ProyectoCreate) => http.post<ProyectoDetalle>('/proyectos', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['proyectos'] })
      qc.invalidateQueries({ queryKey: ['demanda'] })
      qc.invalidateQueries({ queryKey: keys.notificaciones })
    },
  })
}

export function useUpdateProyecto(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: ProyectoUpdate) => http.patch<ProyectoDetalle>(`/proyectos/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['proyectos'] }),
  })
}

export function useIniciarProyecto(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => http.post<ProyectoDetalle>(`/proyectos/${id}/iniciar`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['proyectos'] })
      qc.invalidateQueries({ queryKey: keys.etapas(id) })
    },
  })
}

export function useCambiarEstado(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: CambioCiclo) => http.patch<ProyectoDetalle>(`/proyectos/${id}/estado`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['proyectos'] })
      qc.invalidateQueries({ queryKey: keys.etapas(id) })
      qc.invalidateQueries({ queryKey: ['usuarios', 'asignaciones'] })
      qc.invalidateQueries({ queryKey: ['capacidad'] })
    },
  })
}

export function useDeleteProyecto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => http.delete(`/proyectos/${id}`),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: keys.proyecto(id) })
      for (const key of [['proyectos'], ['bloqueos'], ['usuarios', 'asignaciones'], ['capacidad']]) {
        qc.invalidateQueries({ queryKey: key })
      }
    },
  })
}

/** Elimina varios proyectos (uno por uno). No se detiene ante un fallo: devuelve cuáles no se pudieron
 * eliminar y por qué. Incluir un conjunto ya elimina sus subproyectos. */
export function useDeleteProyectos() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: number[]) => {
      const fallidos: { id: number; motivo: string }[] = []
      for (const id of ids) {
        try {
          await http.delete(`/proyectos/${id}`)
          qc.removeQueries({ queryKey: keys.proyecto(id) })
        } catch (e) {
          fallidos.push({ id, motivo: e instanceof Error ? e.message : 'Error desconocido' })
        }
      }
      return { eliminados: ids.length - fallidos.length, fallidos }
    },
    onSettled: () => {
      for (const key of [['proyectos'], ['bloqueos'], ['usuarios', 'asignaciones'], ['capacidad'], ['tareas']]) {
        qc.invalidateQueries({ queryKey: key })
      }
    },
  })
}

/** Suma un departamento a un proyecto conjunto. */
export function useAgregarSubproyecto(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: SubproyectoIn) => http.post<ProyectoDetalle>(`/proyectos/${id}/subproyectos`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['proyectos'] }),
  })
}

/** Quita un departamento del conjunto (solo si su subproyecto no tiene tareas). */
export function useQuitarSubproyecto(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id_subproyecto: number) => http.delete<ProyectoDetalle>(`/proyectos/${id}/subproyectos/${id_subproyecto}`),
    onSuccess: (_, id_subproyecto) => {
      qc.removeQueries({ queryKey: keys.proyecto(id_subproyecto) })
      qc.invalidateQueries({ queryKey: ['proyectos'] })
    },
  })
}

// ---------- Departamentos: plantilla de etapas y etiquetas ----------
const enc = encodeURIComponent

export const usePlantillasProyecto = (d: AmbitoPlantilla | null | undefined) =>
  useQuery({
    queryKey: ['departamentos', d, 'plantillas'],
    queryFn: () => http.get<PlantillaProyecto[]>(`/departamentos/${enc(d!)}/plantillas`),
    enabled: !!d,
  })

function useInvalidarPlantillas() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['departamentos'] })
}

export function useCrearPlantilla(d: AmbitoPlantilla) {
  const invalidar = useInvalidarPlantillas()
  return useMutation({
    mutationFn: (body: { nombre: string; descripcion?: string | null; copiar_de?: number | null; etapas?: PlantillaEtapaIn[] }) =>
      http.post<PlantillaProyecto>(`/departamentos/${enc(d)}/plantillas`, body),
    onSuccess: invalidar,
  })
}

export function useActualizarPlantilla() {
  const invalidar = useInvalidarPlantillas()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: number; nombre?: string; descripcion?: string | null; etapas?: PlantillaEtapaIn[] }) =>
      http.patch<PlantillaProyecto>(`/plantillas/${id}`, body),
    onSuccess: invalidar,
  })
}

export function useMarcarPlantillaBase() {
  const invalidar = useInvalidarPlantillas()
  return useMutation({ mutationFn: (id: number) => http.post<PlantillaProyecto[]>(`/plantillas/${id}/base`), onSuccess: invalidar })
}

export function useEliminarPlantilla() {
  const invalidar = useInvalidarPlantillas()
  return useMutation({ mutationFn: (id: number) => http.delete<void>(`/plantillas/${id}`), onSuccess: invalidar })
}

export const useEtiquetas = (d?: DepartamentoProyecto) =>
  useQuery({ queryKey: keys.etiquetas(d), queryFn: () => http.get<Etiqueta[]>('/etiquetas', { departamento: d }) })

/** Las etiquetas viajan dentro de cada proyecto: al cambiarlas se refrescan también los proyectos. */
function useInvalidarEtiquetas() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['etiquetas'] })
    qc.invalidateQueries({ queryKey: ['proyectos'] })
  }
}

export function useCrearEtiqueta() {
  const invalidar = useInvalidarEtiquetas()
  return useMutation({
    mutationFn: ({ departamento, ...body }: EtiquetaIn & { departamento: DepartamentoProyecto }) =>
      http.post<Etiqueta>(`/departamentos/${enc(departamento)}/etiquetas`, body),
    onSuccess: invalidar,
  })
}

export function useActualizarEtiqueta() {
  const invalidar = useInvalidarEtiquetas()
  return useMutation({
    mutationFn: ({ id_etiqueta, ...body }: EtiquetaIn & { id_etiqueta: number }) =>
      http.patch<Etiqueta>(`/etiquetas/${id_etiqueta}`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarEtiqueta() {
  const invalidar = useInvalidarEtiquetas()
  return useMutation({
    mutationFn: (id_etiqueta: number) => http.delete(`/etiquetas/${id_etiqueta}`),
    onSuccess: invalidar,
  })
}

// ---------- Etapas ----------
export const useEtapas = (id_proyecto: number) =>
  useQuery({ queryKey: keys.etapas(id_proyecto), queryFn: () => http.get<Etapa[]>(`/proyectos/${id_proyecto}/etapas`), enabled: id_proyecto > 0 })

export function useUpdateEtapa(id_proyecto: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id_etapa, ...body }: EtapaUpdate & { id_etapa: number }) =>
      http.patch<Etapa>(`/proyectos/${id_proyecto}/etapas/${id_etapa}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.etapas(id_proyecto) })
      qc.invalidateQueries({ queryKey: ['capacidad'] })
    },
  })
}

// ---------- Asignaciones ----------
/** Proyectos abiertos de la persona, de cualquier departamento, para quien la va a asignar en `id_proyecto`. */
export const useProyectosDeCandidato = (id_proyecto: number, id_usuario: number) =>
  useQuery({
    queryKey: [...keys.asignacionesPersona(id_usuario), 'candidato', id_proyecto],
    queryFn: () => http.get<AsignacionPersona[]>(`/proyectos/${id_proyecto}/asignaciones/candidatos/${id_usuario}/proyectos`),
  })

export const useAsignaciones = (id_proyecto: number) =>
  useQuery({
    queryKey: keys.asignaciones(id_proyecto),
    queryFn: () => http.get<Asignacion[]>(`/proyectos/${id_proyecto}/asignaciones`),
    enabled: id_proyecto > 0,
  })

export function useCreateAsignacion(id_proyecto: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: AsignacionCreate) => http.post<Asignacion>(`/proyectos/${id_proyecto}/asignaciones`, body),
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: keys.asignaciones(id_proyecto) }),
      qc.invalidateQueries({ queryKey: keys.costo(id_proyecto) }),
      ...['capacidad', 'bitacora'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      qc.invalidateQueries({ queryKey: ['usuarios', 'asignaciones'] }),
    ]),
  })
}

// ---------- Costo ----------
export const useCostoProyecto = (id_proyecto: number) =>
  useQuery({
    queryKey: keys.costo(id_proyecto),
    queryFn: () => http.get<CostoProyecto>(`/proyectos/${id_proyecto}/costo`),
    enabled: id_proyecto > 0,
  })

// ---------- Proveedores externos ----------
export const useProveedores = (f: { activo?: boolean } = {}) =>
  useQuery({ queryKey: keys.proveedores(f), queryFn: () => http.get<Proveedor[]>('/proveedores', f) })

/** Los contratos cuelgan del catálogo (conteos), del costo ('proyectos') y de los recursos externos ('usuarios'). */
function useInvalidarProveedores() {
  const qc = useQueryClient()
  return () => { for (const key of [['proveedores'], ['contratos'], ['proyectos'], ['usuarios']]) qc.invalidateQueries({ queryKey: key }) }
}

export function useCrearProveedor() {
  const invalidar = useInvalidarProveedores()
  return useMutation({ mutationFn: (body: ProveedorIn) => http.post<Proveedor>('/proveedores', body), onSuccess: invalidar })
}

export function useActualizarProveedor() {
  const invalidar = useInvalidarProveedores()
  return useMutation({
    mutationFn: ({ id, ...body }: ProveedorUpdate & { id: number }) => http.patch<Proveedor>(`/proveedores/${id}`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarProveedor() {
  const invalidar = useInvalidarProveedores()
  return useMutation({ mutationFn: (id: number) => http.delete(`/proveedores/${id}`), onSuccess: invalidar })
}

/** Contratos de un proveedor en los proyectos visibles. */
export const useContratosProveedor = (id_proveedor: number, enabled = true) =>
  useQuery({
    queryKey: keys.contratosProveedor(id_proveedor),
    queryFn: () => http.get<ContratoProyecto[]>(`/proveedores/${id_proveedor}/contratos`),
    enabled: enabled && id_proveedor > 0,
  })

/** Desde un subproyecto, los de su conjunto. */
export const useContratosProyecto = (id_proyecto: number) =>
  useQuery({
    queryKey: keys.contratosProyecto(id_proyecto),
    queryFn: () => http.get<ContratoProveedor[]>(`/proyectos/${id_proyecto}/proveedores`),
    enabled: id_proyecto > 0,
  })

export function useCrearContrato(id_proyecto: number) {
  const invalidar = useInvalidarProveedores()
  return useMutation({
    mutationFn: (body: ContratoIn) => http.post<ContratoProveedor>(`/proyectos/${id_proyecto}/proveedores`, body),
    onSuccess: invalidar,
  })
}

export function useActualizarContrato(id_proyecto: number) {
  const invalidar = useInvalidarProveedores()
  return useMutation({
    mutationFn: ({ id_contrato, ...body }: ContratoUpdate & { id_contrato: number }) =>
      http.patch<ContratoProveedor>(`/proyectos/${id_proyecto}/proveedores/${id_contrato}`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarContrato(id_proyecto: number) {
  const invalidar = useInvalidarProveedores()
  return useMutation({
    mutationFn: (id_contrato: number) => http.delete(`/proyectos/${id_proyecto}/proveedores/${id_contrato}`),
    onSuccess: invalidar,
  })
}

/** Alta, edición (incluido registrar o deshacer el pago) y baja de pagos de un contrato. */
export function usePagos(id_proyecto: number, id_contrato: number) {
  const invalidar = useInvalidarProveedores()
  const base = `/proyectos/${id_proyecto}/proveedores/${id_contrato}/pagos`
  return {
    crear: useMutation({ mutationFn: (body: PagoIn) => http.post<ContratoProveedor>(base, body), onSuccess: invalidar }),
    actualizar: useMutation({
      mutationFn: ({ id_pago, ...body }: PagoUpdate & { id_pago: number }) => http.patch<ContratoProveedor>(`${base}/${id_pago}`, body),
      onSuccess: invalidar,
    }),
    eliminar: useMutation({ mutationFn: (id_pago: number) => http.delete<ContratoProveedor>(`${base}/${id_pago}`), onSuccess: invalidar }),
  }
}

// ---------- Hitos y entregables ----------
/** Un conjunto incluye los de sus subproyectos. */
export const useHitos = (id_proyecto: number) =>
  useQuery({
    queryKey: keys.hitos(id_proyecto),
    queryFn: () => http.get<Hito[]>(`/proyectos/${id_proyecto}/hitos`),
    enabled: id_proyecto > 0,
  })

/** Los hitos se ven también en las tareas (contador) y en la lista del conjunto. */
function useInvalidarHitos() {
  const qc = useQueryClient()
  // Aprobar un entregable puede liberar el pago de un proveedor.
  return () => { for (const key of [['hitos'], ['tareas'], ['contratos']]) qc.invalidateQueries({ queryKey: key }) }
}

export function useCrearHito(id_proyecto: number) {
  const invalidar = useInvalidarHitos()
  return useMutation({ mutationFn: (body: HitoCreate) => http.post<Hito>(`/proyectos/${id_proyecto}/hitos`, body), onSuccess: invalidar })
}

export function useActualizarHito(id_proyecto: number) {
  const invalidar = useInvalidarHitos()
  return useMutation({
    mutationFn: ({ id_hito, ...body }: HitoUpdate & { id_hito: number }) => http.patch<Hito>(`/proyectos/${id_proyecto}/hitos/${id_hito}`, body),
    onSuccess: invalidar,
  })
}

export function useEstadoHito(id_proyecto: number) {
  const invalidar = useInvalidarHitos()
  return useMutation({
    mutationFn: ({ id_hito, ...body }: HitoEstadoIn & { id_hito: number }) => http.post<Hito>(`/proyectos/${id_proyecto}/hitos/${id_hito}/estado`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarHito(id_proyecto: number) {
  const invalidar = useInvalidarHitos()
  return useMutation({ mutationFn: (id_hito: number) => http.delete(`/proyectos/${id_proyecto}/hitos/${id_hito}`), onSuccess: invalidar })
}

// ---------- Equipos de trabajo ----------
export const useEquiposTrabajo = () =>
  useQuery({ queryKey: ['equipos-trabajo'], queryFn: () => http.get<EquipoTrabajo[]>('/equipos-trabajo') })

function useInvalidarEquiposTrabajo() {
  const qc = useQueryClient()
  return () => { for (const key of [['equipos-trabajo'], ['proyectos'], ['bitacora']]) qc.invalidateQueries({ queryKey: key }) }
}

export function useCrearEquipoTrabajo() {
  const invalidar = useInvalidarEquiposTrabajo()
  return useMutation({ mutationFn: (body: EquipoTrabajoIn) => http.post<EquipoTrabajo>('/equipos-trabajo', body), onSuccess: invalidar })
}

export function useActualizarEquipoTrabajo() {
  const invalidar = useInvalidarEquiposTrabajo()
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<EquipoTrabajoIn> & { id: number }) => http.patch<EquipoTrabajo>(`/equipos-trabajo/${id}`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarEquipoTrabajo() {
  const invalidar = useInvalidarEquiposTrabajo()
  return useMutation({ mutationFn: (id: number) => http.delete(`/equipos-trabajo/${id}`), onSuccess: invalidar })
}

// ---------- Bloqueos ----------
export const useBloqueos = (filtro: BloqueosFiltro = {}, enabled = true) =>
  useQuery({
    queryKey: keys.bloqueos(filtro),
    queryFn: () => http.get<Bloqueo[]>('/bloqueos', { limit: 50, ...filtro }),
    placeholderData: keepPreviousData,
    enabled,
  })

export const useResumenBloqueos = (filtro: {
  id_proyecto?: number; departamento?: DepartamentoProyecto; id_equipo_trabajo?: number; desde?: string; hasta?: string
} = {}) =>
  useQuery({
    queryKey: ['bloqueos', 'resumen', filtro],
    queryFn: () => http.get<ResumenBloqueos>('/bloqueos/resumen', filtro),
    placeholderData: keepPreviousData,
  })

/** Un bloqueo cambia también lo que muestran las tareas (marca, tiempo bloqueado) y su bitácora. */
function useInvalidarBloqueos() {
  const qc = useQueryClient()
  return () => { for (const key of [['bloqueos'], ['tareas']]) qc.invalidateQueries({ queryKey: key }) }
}

export function useCreateBloqueo() {
  const invalidar = useInvalidarBloqueos()
  return useMutation({
    mutationFn: (body: BloqueoCreate) => http.post<Bloqueo>('/bloqueos', body),
    onSuccess: invalidar,
  })
}

export function useUpdateBloqueo() {
  const invalidar = useInvalidarBloqueos()
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: BloqueoUpdate }) => http.patch<Bloqueo>(`/bloqueos/${id}`, body),
    onSuccess: invalidar,
  })
}

export function useCerrarBloqueo() {
  const invalidar = useInvalidarBloqueos()
  return useMutation({
    mutationFn: ({ id, fecha_fin_bloqueo, nota_resolucion }: { id: number; fecha_fin_bloqueo?: string; nota_resolucion?: string | null }) =>
      http.post<Bloqueo>(`/bloqueos/${id}/cerrar`, { ...(fecha_fin_bloqueo && { fecha_fin_bloqueo }), nota_resolucion: nota_resolucion || null }),
    onSuccess: invalidar,
  })
}

export function useDeleteBloqueo() {
  const invalidar = useInvalidarBloqueos()
  return useMutation({
    mutationFn: (id: number) => http.delete(`/bloqueos/${id}`),
    onSuccess: invalidar,
  })
}

export const useReprogramaciones = (id_tarea: number) =>
  useQuery({
    queryKey: ['tareas', 'reprogramaciones', id_tarea],
    queryFn: () => http.get<Reprogramacion[]>(`/tareas/${id_tarea}/reprogramaciones`),
  })

export function useLineaBase() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id_tarea, motivo }: { id_tarea: number; motivo: string }) => http.post<Tarea>(`/tareas/${id_tarea}/linea-base`, { motivo }),
    onSuccess: () => { for (const key of [['tareas'], ['bloqueos'], ['bitacora']]) qc.invalidateQueries({ queryKey: key }) },
  })
}

// ---------- Tareas ----------
export const useTareasProyecto = (id_proyecto: number) =>
  useQuery({
    queryKey: keys.tareasProyecto(id_proyecto),
    queryFn: () => http.get<Tarea[]>(`/proyectos/${id_proyecto}/tareas`),
    enabled: id_proyecto > 0,
  })

/** Sin `id_usuario`, las de quien inició sesión. */
export const useTareasPersona = (id_usuario?: number) =>
  useQuery({
    queryKey: keys.tareasPersona(id_usuario),
    queryFn: () => http.get<Tarea[]>('/tareas', { id_usuario }),
  })

/** Las tareas mueven el avance, la etapa, el estatus y el semáforo del proyecto. */
function useInvalidarTareas() {
  const qc = useQueryClient()
  return () => {
    // Las tareas cuentan en la carga (capacidad) y en las horas en tareas de cada asignación.
    // Borrar una tarea borra sus hitos; el costo cuelga de 'proyectos'.
    // El avance de un proveedor sale de sus tareas.
    for (const key of [['tareas'], ['proyectos'], ['etapas'], ['asignaciones'], ['capacidad'], ['hitos'], ['contratos'], ['horas']]) qc.invalidateQueries({ queryKey: key })
  }
}

export function useCreateTarea(id_proyecto: number) {
  const invalidar = useInvalidarTareas()
  return useMutation({
    mutationFn: (body: TareaCreate) => http.post<Tarea>(`/proyectos/${id_proyecto}/tareas`, body),
    onSuccess: invalidar,
  })
}

/** Registra un soporte (evento no planeado) con sus horas: entra a Mis tareas y al registro de horas. */
export function useRegistrarSoporte() {
  const qc = useQueryClient()
  const invalidar = useInvalidarTareas()
  return useMutation({
    mutationFn: (body: SoporteCreate) => http.post<Tarea>('/tareas/soporte', body),
    onSuccess: () => { invalidar(); qc.invalidateQueries({ queryKey: ['horas'] }) },
  })
}

export function useUpdateTarea() {
  const qc = useQueryClient()
  const invalidar = useInvalidarTareas()
  return useMutation({
    mutationFn: ({ id_tarea, ...body }: TareaUpdate & { id_tarea: number }) => http.patch<Tarea>(`/tareas/${id_tarea}`, body),
    onSuccess: (t) => {
      // La respuesta ya trae la tarea al día: se refleja en las listas al instante, sin esperar a recargarlas.
      qc.setQueriesData<Tarea[]>({ queryKey: ['tareas'] }, (old) => Array.isArray(old) ? old.map((x) => (x.id_tarea === t.id_tarea ? t : x)) : old)
      invalidar()
    },
  })
}

export function useDeleteTarea() {
  const invalidar = useInvalidarTareas()
  return useMutation({ mutationFn: (id_tarea: number) => http.delete(`/tareas/${id_tarea}`), onSuccess: invalidar })
}

// ---------- Configuración ----------
export const useConfiguracion = () =>
  useQuery({ queryKey: keys.configuracion, queryFn: () => http.get<ConfiguracionLaboral>('/configuracion') })

/** Solo Administrador. Recalcula el presupuesto de los proyectos abiertos en modo automático. */
export function useGuardarConfiguracion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: ConfiguracionLaboral) => http.put<ConfiguracionGuardada>('/configuracion', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['configuracion'] })
      qc.invalidateQueries({ queryKey: ['proyectos'] })
    },
  })
}

/** Horas laborales entre dos fechas según el calendario vigente (vista previa del presupuesto). */
export const useHorasLaborales = (desde?: string | null, hasta?: string | null) =>
  useQuery({
    queryKey: keys.horasLaborales(desde ?? '', hasta ?? ''),
    queryFn: () => http.get<HorasLaborales>('/configuracion/horas-laborales', { desde, hasta }),
    enabled: !!desde && !!hasta && hasta >= desde,
  })

// ---------- Colaboración: comentarios, menciones y notificaciones ----------
export const useInvolucrados = (id_proyecto: number) =>
  useQuery({
    queryKey: keys.involucrados(id_proyecto),
    queryFn: () => http.get<Involucrado[]>(`/proyectos/${id_proyecto}/involucrados`),
    enabled: id_proyecto > 0,
  })

/** Quiénes pueden comentar y ser mencionados en una tarea (de proyecto o recurrente). */
export const useInvolucradosTarea = (id_tarea: number) =>
  useQuery({
    queryKey: ['involucrados', 'tarea', id_tarea],
    queryFn: () => http.get<Involucrado[]>(`/tareas/${id_tarea}/involucrados`),
  })

export const useTarea = (id_tarea: number | null) =>
  useQuery({
    queryKey: ['tareas', 'detalle', id_tarea],
    queryFn: () => http.get<Tarea>(`/tareas/${id_tarea}`),
    enabled: id_tarea != null,
  })

// ---------- Tareas recurrentes (operación) ----------
export const useTareasRecurrentes = (filtro: TareasRecurrentesFiltro = {}) =>
  useQuery({
    queryKey: ['recurrentes', filtro],
    queryFn: () => http.get<TareaRecurrente[]>('/tareas-recurrentes', { ...filtro }),
  })

/** Las plantillas generan tareas: al cambiarlas se refrescan también tareas y capacidad. */
function useInvalidarRecurrentes() {
  const qc = useQueryClient()
  return () => { for (const key of [['recurrentes'], ['tareas'], ['capacidad']]) qc.invalidateQueries({ queryKey: key }) }
}

export function useCrearRecurrente() {
  const invalidar = useInvalidarRecurrentes()
  return useMutation({
    mutationFn: (body: TareaRecurrenteCreate) => http.post<TareaRecurrente>('/tareas-recurrentes', body),
    onSuccess: invalidar,
  })
}

export function useActualizarRecurrente() {
  const invalidar = useInvalidarRecurrentes()
  return useMutation({
    mutationFn: ({ id_recurrente, ...body }: TareaRecurrenteUpdate & { id_recurrente: number }) =>
      http.patch<TareaRecurrente>(`/tareas-recurrentes/${id_recurrente}`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarRecurrente() {
  const invalidar = useInvalidarRecurrentes()
  return useMutation({
    mutationFn: (id_recurrente: number) => http.delete(`/tareas-recurrentes/${id_recurrente}`),
    onSuccess: invalidar,
  })
}

/** Cambios y comentarios de la tarea, del más antiguo al más reciente. */
export const useActividadTarea = (id_tarea: number) =>
  useQuery({ queryKey: keys.actividadTarea(id_tarea), queryFn: () => http.get<EventoTarea[]>(`/tareas/${id_tarea}/actividad`) })

export function useComentar(id_tarea: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: { texto: string; menciones: number[] }) => http.post<EventoTarea>(`/tareas/${id_tarea}/comentarios`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tareas'] }),
  })
}

export function useDeleteComentario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id_comentario: number) => http.delete(`/comentarios/${id_comentario}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tareas'] }),
  })
}

/** Menciones de quien inició sesión; se consulta cada minuto. */
export const useNotificaciones = () =>
  useQuery({
    queryKey: keys.notificaciones,
    queryFn: () => http.get<Notificaciones>('/notificaciones'),
    refetchInterval: 60_000,
  })

export function useLeerNotificacion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (n?: Pick<Notificacion, 'id_mencion' | 'id_aviso'>) =>
      http.post<void>(n?.id_aviso ? `/notificaciones/solicitudes/${n.id_aviso}/leer`
        : n?.id_mencion ? `/notificaciones/${n.id_mencion}/leer` : '/notificaciones/leer-todas'),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.notificaciones }),
  })
}

// ---------- Reportes ----------
export const useCatalogoReportes = (enabled = true) =>
  useQuery({ queryKey: keys.catalogoReportes, queryFn: () => http.get<CatalogoReporte>('/reportes/catalogo'), staleTime: Infinity, enabled })

/** Propios y plantillas. La primera vez, la API copia la plantilla general como «Mi dashboard». */
export const useDashboards = (enabled = true) =>
  useQuery({ queryKey: keys.dashboards, queryFn: () => http.get<DashboardsReporte>('/reportes/dashboards'), enabled })

/** Datos de un widget, con los filtros del dashboard. */
export const useConsultaReporte = (q: ConsultaReporte, enabled = true) =>
  useQuery({
    queryKey: keys.consultaReporte(q),
    queryFn: () => http.post<ResultadoReporte>('/reportes/consulta', q),
    enabled, staleTime: 60_000, placeholderData: keepPreviousData,
  })

/** Reemplaza (o agrega) el dashboard en la lista en caché, sin volver a pedirla. */
function useGuardarEnLista() {
  const qc = useQueryClient()
  return (d: DashboardReporte) => qc.setQueryData<DashboardsReporte>(keys.dashboards, (prev) => {
    if (!prev) return prev
    const lista = d.es_plantilla ? 'plantillas' : 'dashboards'
    const otros = prev[lista].filter((x) => x.id_dashboard !== d.id_dashboard)
    const actual = prev[lista].some((x) => x.id_dashboard === d.id_dashboard)
      ? prev[lista].map((x) => (x.id_dashboard === d.id_dashboard ? d : x))
      : [...otros, d]
    const ajustados = d.predeterminado && !d.es_plantilla ? actual.map((x) => (x.id_dashboard === d.id_dashboard ? x : { ...x, predeterminado: false })) : actual
    return { ...prev, [lista]: ajustados }
  })
}

export function useCrearDashboard() {
  const guardar = useGuardarEnLista()
  return useMutation({ mutationFn: (body: DashboardIn) => http.post<DashboardReporte>('/reportes/dashboards', body), onSuccess: guardar })
}

export function useActualizarDashboard() {
  const guardar = useGuardarEnLista()
  return useMutation({
    mutationFn: ({ id, ...body }: DashboardUpdate & { id: number }) => http.patch<DashboardReporte>(`/reportes/dashboards/${id}`, body),
    onSuccess: guardar,
  })
}

export function useRestablecerDashboard() {
  const guardar = useGuardarEnLista()
  return useMutation({ mutationFn: (id: number) => http.post<DashboardReporte>(`/reportes/dashboards/${id}/restablecer`), onSuccess: guardar })
}

export function useEliminarDashboard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => http.delete(`/reportes/dashboards/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.dashboards }),
  })
}

// ---------- Envíos a Google Chat ----------
export const useCanalesChat = (enabled = true) =>
  useQuery({ queryKey: keys.canalesChat, queryFn: () => http.get<CanalChat[]>('/envios/canales'), enabled })

function useMutacionCanal<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: ['envios'] }) })
}
export const useCrearCanalChat = () => useMutacionCanal((b: { nombre: string; webhook_url: string }) => http.post<CanalChat>('/envios/canales', b))
export const useEliminarCanalChat = () => useMutacionCanal((id: number) => http.delete(`/envios/canales/${id}`))
export const useProbarCanalChat = () => useMutation({ mutationFn: (id: number) => http.post<ResultadoEnvio>(`/envios/canales/${id}/probar`) })

/** Programados propios (el Administrador, todos). */
export const useEnvios = (enabled = true) =>
  useQuery({ queryKey: keys.envios, queryFn: () => http.get<EnvioReporte[]>('/envios'), enabled })

export const useCrearEnvio = () => useMutacionCanal((b: EnvioIn) => http.post<EnvioReporte>('/envios', b))
export const useActualizarEnvio = () =>
  useMutacionCanal(({ id, ...b }: Partial<EnvioIn> & { id: number }) => http.patch<EnvioReporte>(`/envios/${id}`, b))
export const useEliminarEnvio = () => useMutacionCanal((id: number) => http.delete(`/envios/${id}`))

/** Envía ya un programado (no mueve su próxima fecha). */
export const useEnviarProgramado = () => useMutacionCanal((id: number) => http.post<ResultadoEnvio>(`/envios/${id}/enviar`))

/** Envía ya el informe PDF de un dashboard completo, sin programarlo. */
export const useEnviarAhora = () =>
  useMutation({ mutationFn: (b: { id_dashboard: number; id_canal: number }) => http.post<ResultadoEnvio>('/envios/ahora', b) })

/** Descarga el informe PDF del dashboard completo. */
export const useDescargarPdf = () =>
  useMutation({ mutationFn: (d: { id: number; nombre: string }) => http.descargar(`/reportes/dashboards/${d.id}/pdf`, `${d.nombre}.pdf`) })

// ---------- Google Calendar (tiempo en reuniones) ----------
export const useEstadoCalendario = () =>
  useQuery({ queryKey: keys.calendarioEstado, queryFn: () => http.get<EstadoCalendario>('/calendario/estado') })

export const useReuniones = (mes: string, enabled: boolean) =>
  useQuery({
    queryKey: keys.reuniones(mes), queryFn: () => http.get<ReunionesMes>('/calendario/reuniones', { mes }),
    enabled, staleTime: 5 * 60_000, retry: false, placeholderData: keepPreviousData,
  })

/** Lleva a Google para autorizar; al volver, la API redirige a /perfil?calendario=… */
export const useConectarCalendario = () =>
  useMutation({ mutationFn: () => http.post<{ url: string }>('/calendario/conectar'), onSuccess: ({ url }) => { window.location.href = url } })

export function useDesconectarCalendario() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: () => http.delete('/calendario'), onSuccess: () => qc.invalidateQueries({ queryKey: ['calendario'] }) })
}
