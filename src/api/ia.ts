/** Hooks de la IA asistida en formularios (llamadas de una sola vuelta a Gemini desde la API) y de sus prompts. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/http'
import type { DefinicionProyecto, EstadoIA, PromptIA, RedaccionSolicitud, RedactarSolicitudIn } from '@/types/api'

export const keysIA = {
  estado: ['ia', 'estado'] as const,
  prompts: ['ia', 'prompts'] as const,
}

/** Sin IA configurada en la API, los botones de IA no aparecen. */
export function useEstadoIA() {
  return useQuery({ queryKey: keysIA.estado, queryFn: () => http.get<EstadoIA>('/ia/estado'), staleTime: Infinity })
}

export function useRedactarSolicitud() {
  return useMutation({ mutationFn: (body: RedactarSolicitudIn) => http.post<RedaccionSolicitud>('/ia/redactar-solicitud', body) })
}

/** Objetivo, alcance y fuera de alcance propuestos a partir de la solicitud que se aprueba. */
export function useDefinirProyecto() {
  return useMutation({ mutationFn: (idSolicitud: number) => http.post<DefinicionProyecto>(`/ia/definir-proyecto/${idSolicitud}`) })
}

/** Solo Administrador. */
export function usePromptsIA() {
  return useQuery({ queryKey: keysIA.prompts, queryFn: () => http.get<PromptIA[]>('/ia/prompts') })
}

export function useGuardarPromptIA() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ clave, instrucciones }: { clave: string; instrucciones: string }) =>
      http.put<PromptIA>(`/ia/prompts/${clave}`, { instrucciones }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keysIA.prompts }),
  })
}

export function useRestaurarPromptIA() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (clave: string) => http.delete<PromptIA>(`/ia/prompts/${clave}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keysIA.prompts }),
  })
}
