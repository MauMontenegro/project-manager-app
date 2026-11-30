/** Hooks del control PMO: horas, finanzas, pronóstico, líneas base, cambios, riesgos, estatus, valor, cierre y portafolio. */
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/http'
import type {
  BusinessCase, BusinessCaseIn, Beneficios, Cambio, CambioFecha, CambioIn, CapacidadDepartamento, Cierre, FlujoCaja, Gasto, GastoIn,
  Leccion, LeccionIn, LineaBase, LineasBase, MaterializarIn, Presupuesto, PresupuestoIn, Pronostico, RegistroHoras,
  ReporteEstatus, ReporteEstatusIn, ResumenHoras, Riesgo, RiesgoIn, SemanaHoras, SemanaHorasIn, Solicitud, SolicitudIn, SolicitudUpdate,
  TipoProyecto, ValorGanado,
} from '@/types/api'

export const keysControl = {
  semanaHoras: (semana: string, id_usuario?: number) => ['horas', 'semana', semana, id_usuario ?? 'yo'] as const,
  resumenHoras: (desde: string, hasta: string, id_usuario?: number) => ['horas', 'resumen', desde, hasta, id_usuario ?? 'yo'] as const,
  horasTarea: (id: number) => ['horas', 'tarea', id] as const,
  // Bajo 'proyectos': cualquier cambio en tareas o en el proyecto los recalcula.
  presupuesto: (id: number) => ['proyectos', 'presupuesto', id] as const,
  gastos: (id: number) => ['proyectos', 'gastos', id] as const,
  valorGanado: (id: number) => ['proyectos', 'valor-ganado', id] as const,
  flujoCaja: (id: number) => ['proyectos', 'flujo-caja', id] as const,
  pronostico: (id: number) => ['proyectos', 'pronostico', id] as const,
  lineasBase: (id: number) => ['proyectos', 'lineas-base', id] as const,
  historialFechas: (id: number) => ['proyectos', 'historial-fechas', id] as const,
  cambios: (id: number) => ['proyectos', 'cambios', id] as const,
  riesgos: (id: number) => ['proyectos', 'riesgos', id] as const,
  estatus: (id: number) => ['proyectos', 'estatus', id] as const,
  businessCase: (id: number) => ['proyectos', 'business-case', id] as const,
  beneficios: (id: number) => ['proyectos', 'beneficios', id] as const,
  cierre: (id: number) => ['proyectos', 'cierre', id] as const,
  lecciones: (id: number) => ['proyectos', 'lecciones', id] as const,
  demanda: ['demanda'] as const,
  capacidadPortafolio: (meses: number) => ['portafolio', 'capacidad', meses] as const,
}

/** Casi todo lo del control mueve semáforos, avance o costo: se refresca lo del proyecto y lo que cuelga de él. */
function useInvalidarProyecto() {
  const qc = useQueryClient()
  return () => { for (const key of [['proyectos'], ['tareas'], ['bloqueos'], ['horas'], ['contratos']]) qc.invalidateQueries({ queryKey: key }) }
}

// ---------- Horas ----------
export function useSemanaHoras(semana: string, id_usuario?: number) {
  return useQuery({
    queryKey: keysControl.semanaHoras(semana, id_usuario),
    queryFn: () => http.get<SemanaHoras>('/horas/semana', { semana, id_usuario }),
    placeholderData: keepPreviousData,
  })
}

/** Lo trabajado en un periodo: horas por día y por tarea, y las tareas finalizadas. Cuelga de 'horas', que también
 * se invalida al cambiar tareas (finalizar una lo cambia). */
export function useResumenHoras(desde: string, hasta: string, id_usuario?: number) {
  return useQuery({
    queryKey: keysControl.resumenHoras(desde, hasta, id_usuario),
    queryFn: () => http.get<ResumenHoras>('/horas/resumen', { desde, hasta, id_usuario }),
    placeholderData: keepPreviousData,
  })
}

export function useGuardarHoras() {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (body: SemanaHorasIn) => http.put<SemanaHoras>('/horas/semana', body), onSuccess: invalidar })
}

export function useHorasTarea(id_tarea: number | undefined) {
  return useQuery({
    queryKey: keysControl.horasTarea(id_tarea ?? 0),
    queryFn: () => http.get<RegistroHoras[]>(`/tareas/${id_tarea}/horas`),
    enabled: !!id_tarea,
  })
}

// ---------- Finanzas ----------
export function usePresupuesto(id: number, enabled = true) {
  return useQuery({ queryKey: keysControl.presupuesto(id), queryFn: () => http.get<Presupuesto>(`/proyectos/${id}/presupuesto`), enabled })
}

export function useFijarPresupuesto(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (body: PresupuestoIn) => http.put<Presupuesto>(`/proyectos/${id}/presupuesto`, body), onSuccess: invalidar })
}

export function useGastos(id: number, enabled = true) {
  return useQuery({ queryKey: keysControl.gastos(id), queryFn: () => http.get<Gasto[]>(`/proyectos/${id}/gastos`), enabled })
}

export function useGuardarGasto(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: ({ id_gasto, ...body }: GastoIn & { id_gasto?: number }) =>
      id_gasto ? http.patch<Gasto>(`/proyectos/${id}/gastos/${id_gasto}`, body) : http.post<Gasto>(`/proyectos/${id}/gastos`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarGasto(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (id_gasto: number) => http.delete<void>(`/proyectos/${id}/gastos/${id_gasto}`), onSuccess: invalidar })
}

export function useValorGanado(id: number) {
  return useQuery({ queryKey: keysControl.valorGanado(id), queryFn: () => http.get<ValorGanado>(`/proyectos/${id}/valor-ganado`) })
}

export function useFlujoCaja(id: number, enabled = true) {
  return useQuery({ queryKey: keysControl.flujoCaja(id), queryFn: () => http.get<FlujoCaja>(`/proyectos/${id}/flujo-caja`), enabled })
}

// ---------- Plan ----------
export function usePronostico(id: number) {
  return useQuery({ queryKey: keysControl.pronostico(id), queryFn: () => http.get<Pronostico>(`/proyectos/${id}/pronostico`) })
}

/** Pronóstico por tarea de varios proyectos (p. ej. las tarjetas de «Mis tareas»): id_tarea → su proyección.
 * Comparte caché con `usePronostico`; un proyecto que no se pueda consultar simplemente no aporta datos. */
export function usePronosticosTareas(ids: number[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: keysControl.pronostico(id), queryFn: () => http.get<Pronostico>(`/proyectos/${id}/pronostico`), retry: false,
    })),
    combine: (rs) => new Map(rs.flatMap((r) => r.data?.tareas.map((t) => [t.id_tarea, t] as const) ?? [])),
  })
}

export function useLineasBase(id: number) {
  return useQuery({ queryKey: keysControl.lineasBase(id), queryFn: () => http.get<LineasBase>(`/proyectos/${id}/lineas-base`) })
}

/** Cambios de la fecha tentativa y la comprometida con su motivo, más reciente primero. */
export function useHistorialFechas(id: number) {
  return useQuery({ queryKey: keysControl.historialFechas(id), queryFn: () => http.get<CambioFecha[]>(`/proyectos/${id}/historial-fechas`) })
}

export function useFijarLineaBase(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: (body: { motivo: string; actualizar_tareas: boolean }) => http.post<LineaBase>(`/proyectos/${id}/lineas-base`, body),
    onSuccess: invalidar,
  })
}

export function useCambios(id: number) {
  return useQuery({ queryKey: keysControl.cambios(id), queryFn: () => http.get<Cambio[]>(`/proyectos/${id}/cambios`) })
}

export function useGuardarCambio(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: ({ id_cambio, ...body }: CambioIn & { id_cambio?: number }) =>
      id_cambio ? http.patch<Cambio>(`/proyectos/${id}/cambios/${id_cambio}`, body) : http.post<Cambio>(`/proyectos/${id}/cambios`, body),
    onSuccess: invalidar,
  })
}

export function useDecidirCambio(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: ({ id_cambio, ...body }: { id_cambio: number; aprobar: boolean; comentario?: string | null }) =>
      http.post<Cambio>(`/proyectos/${id}/cambios/${id_cambio}/decision`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarCambio(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (id_cambio: number) => http.delete<void>(`/proyectos/${id}/cambios/${id_cambio}`), onSuccess: invalidar })
}

// ---------- Riesgos ----------
export function useRiesgos(id: number) {
  return useQuery({ queryKey: keysControl.riesgos(id), queryFn: () => http.get<Riesgo[]>(`/proyectos/${id}/riesgos`) })
}

/** `id_proyecto` es el del riesgo (en un conjunto, puede ser el de un subproyecto). */
export function useGuardarRiesgo() {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: ({ id_proyecto, id_riesgo, ...body }: Partial<RiesgoIn> & { id_proyecto: number; id_riesgo?: number; estado?: 'Abierto' | 'Cerrado' }) =>
      id_riesgo ? http.patch<Riesgo>(`/proyectos/${id_proyecto}/riesgos/${id_riesgo}`, body) : http.post<Riesgo>(`/proyectos/${id_proyecto}/riesgos`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarRiesgo() {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: ({ id_proyecto, id_riesgo }: { id_proyecto: number; id_riesgo: number }) => http.delete<void>(`/proyectos/${id_proyecto}/riesgos/${id_riesgo}`),
    onSuccess: invalidar,
  })
}

export function useMaterializarRiesgo() {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: ({ id_proyecto, id_riesgo, ...body }: MaterializarIn & { id_proyecto: number; id_riesgo: number }) =>
      http.post<Riesgo>(`/proyectos/${id_proyecto}/riesgos/${id_riesgo}/materializar`, body),
    onSuccess: invalidar,
  })
}

// ---------- Estatus ----------
export function useEstatus(id: number) {
  return useQuery({ queryKey: keysControl.estatus(id), queryFn: () => http.get<ReporteEstatus[]>(`/proyectos/${id}/estatus`) })
}

export function useGuardarEstatus(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (body: ReporteEstatusIn) => http.put<ReporteEstatus>(`/proyectos/${id}/estatus`, body), onSuccess: invalidar })
}

// ---------- Valor y cierre ----------
export function useBusinessCase(id: number, enabled = true) {
  return useQuery({ queryKey: keysControl.businessCase(id), queryFn: () => http.get<BusinessCase>(`/proyectos/${id}/business-case`), enabled })
}

export function useGuardarBusinessCase(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (body: BusinessCaseIn) => http.put<BusinessCase>(`/proyectos/${id}/business-case`, body), onSuccess: invalidar })
}

export function useBeneficios(id: number, enabled = true) {
  return useQuery({ queryKey: keysControl.beneficios(id), queryFn: () => http.get<Beneficios>(`/proyectos/${id}/beneficios`), enabled })
}

export function useRegistrarBeneficio(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: (body: { periodo: string; monto: number; descripcion?: string | null }) => http.post<Beneficios>(`/proyectos/${id}/beneficios`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarBeneficio(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (id_beneficio: number) => http.delete<void>(`/proyectos/${id}/beneficios/${id_beneficio}`), onSuccess: invalidar })
}

export function useCierre(id: number) {
  return useQuery({ queryKey: keysControl.cierre(id), queryFn: () => http.get<Cierre>(`/proyectos/${id}/cierre`) })
}

export function useAceptarCierre(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (body: { comentario?: string | null }) => http.post<Cierre>(`/proyectos/${id}/cierre/aceptacion`, body), onSuccess: invalidar })
}

export function useLecciones(id: number) {
  return useQuery({ queryKey: keysControl.lecciones(id), queryFn: () => http.get<Leccion[]>(`/proyectos/${id}/lecciones`) })
}

export function useRegistrarLeccion(id: number) {
  const invalidar = useInvalidarProyecto()
  return useMutation({ mutationFn: (body: LeccionIn) => http.post<Leccion>(`/proyectos/${id}/lecciones`, body), onSuccess: invalidar })
}

export function useEliminarLeccion() {
  const invalidar = useInvalidarProyecto()
  return useMutation({
    mutationFn: ({ id_proyecto, id_leccion }: { id_proyecto: number; id_leccion: number }) => http.delete<void>(`/proyectos/${id_proyecto}/lecciones/${id_leccion}`),
    onSuccess: invalidar,
  })
}

// ---------- Portafolio ----------
/** Catálogo de tipos de proyecto (Configuración); cada uno trae cuántas solicitudes lo usan. */
export function useTiposProyecto() {
  return useQuery({ queryKey: ['tipos-proyecto'], queryFn: () => http.get<TipoProyecto[]>('/tipos-proyecto'), staleTime: 5 * 60_000 })
}

export function useGuardarTipoProyecto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, nombre }: { id?: number; nombre: string }) =>
      id ? http.patch<TipoProyecto>(`/tipos-proyecto/${id}`, { nombre }) : http.post<TipoProyecto>('/tipos-proyecto', { nombre }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tipos-proyecto'] }),
  })
}

export function useEliminarTipoProyecto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => http.delete(`/tipos-proyecto/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tipos-proyecto'] }),
  })
}

export function useDemanda() {
  return useQuery({ queryKey: keysControl.demanda, queryFn: () => http.get<Solicitud[]>('/demanda') })
}

export function useGuardarSolicitud() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id_solicitud, ...body }: SolicitudUpdate & { id_solicitud?: number }) =>
      id_solicitud ? http.patch<Solicitud>(`/demanda/${id_solicitud}`, body) : http.post<Solicitud>('/demanda', body as SolicitudIn),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['demanda'] }); qc.invalidateQueries({ queryKey: ['portafolio'] })
      qc.invalidateQueries({ queryKey: ['notificaciones'] })
    },
  })
}

/** Gerentes, Director y Administrador: la aprueban con su encargado (pasa a «Por armar», sin crear el proyecto) y le
 * avisan. Ya aprobada, cambia al encargado. */
export function useAprobarSolicitud() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id_solicitud, id_encargado }: { id_solicitud: number; id_encargado: number }) =>
      http.post<Solicitud>(`/demanda/${id_solicitud}/aprobar`, { id_encargado }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['demanda'] }); qc.invalidateQueries({ queryKey: ['portafolio'] })
      qc.invalidateQueries({ queryKey: ['notificaciones'] })
    },
  })
}

/** Solo quien la registró: el borrador llega a los evaluadores y ya no lo edita. */
export function useEnviarSolicitud() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id_solicitud: number) => http.post<Solicitud>(`/demanda/${id_solicitud}/enviar`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['demanda'] }),
  })
}

/** Gerentes, Director y Administrador al abrirla: si nadie la había abierto, pasa a «En Análisis». */
export function useRevisarSolicitud() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id_solicitud: number) => http.post<Solicitud>(`/demanda/${id_solicitud}/revisar`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['demanda'] }); qc.invalidateQueries({ queryKey: ['portafolio'] }) },
  })
}

/** Solo quien la registró y mientras es borrador: se borra con sus adjuntos. */
export function useEliminarBorrador() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id_solicitud: number) => http.delete(`/demanda/${id_solicitud}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['demanda'] }),
  })
}

/** Solo quien la registró y mientras nadie la ha tomado: queda como «Retirada». */
export function useRetirarSolicitud() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id_solicitud: number) => http.post<Solicitud>(`/demanda/${id_solicitud}/retirar`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['demanda'] }); qc.invalidateQueries({ queryKey: ['portafolio'] }) },
  })
}

export function useCapacidadPortafolio(meses = 6, enabled = true) {
  return useQuery({
    queryKey: keysControl.capacidadPortafolio(meses),
    queryFn: () => http.get<CapacidadDepartamento[]>('/portafolio/capacidad', { meses }),
    enabled,
  })
}
