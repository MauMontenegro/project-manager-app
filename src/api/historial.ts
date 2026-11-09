/** Hooks del historial del proyecto: bitácora auditable y notas de la PMO. */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { http } from '@/lib/http'
import type { BitacoraFiltro, BitacoraProyecto, NotaIn, NotaProyecto, Paginado } from '@/types/api'

export const keysHistorial = {
  // Bajo 'proyectos': cualquier cambio del proyecto la refresca.
  bitacora: (id: number, f: BitacoraFiltro) => ['proyectos', 'bitacora', id, f] as const,
  notas: (id: number) => ['proyectos', 'notas', id] as const,
}

export function useBitacoraProyecto(id: number, f: BitacoraFiltro) {
  return useQuery({
    queryKey: keysHistorial.bitacora(id, f),
    queryFn: () => http.get<Paginado<BitacoraProyecto>>(`/proyectos/${id}/bitacora`, { ...f }),
    placeholderData: keepPreviousData,
  })
}

export function exportarBitacora(id: number, f: BitacoraFiltro) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== '' && k !== 'limit' && k !== 'offset') q.set(k, String(v))
  const qs = q.toString()
  return http.descargar(`/proyectos/${id}/bitacora/exportar${qs ? `?${qs}` : ''}`, `bitacora-proyecto-${id}.csv`)
}

export function useNotas(id: number) {
  return useQuery({ queryKey: keysHistorial.notas(id), queryFn: () => http.get<NotaProyecto[]>(`/proyectos/${id}/notas`) })
}

/** Toda nota pasa por la bitácora: se refrescan ambas. */
function useInvalidar(id: number) {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: keysHistorial.notas(id) })
    qc.invalidateQueries({ queryKey: ['proyectos', 'bitacora', id] })
  }
}

export function useGuardarNota(id: number) {
  const invalidar = useInvalidar(id)
  return useMutation({
    mutationFn: ({ id_nota, ...body }: NotaIn & { id_nota?: number }) =>
      id_nota ? http.patch<NotaProyecto>(`/proyectos/${id}/notas/${id_nota}`, body) : http.post<NotaProyecto>(`/proyectos/${id}/notas`, body),
    onSuccess: invalidar,
  })
}

export function useEliminarNota(id: number) {
  const invalidar = useInvalidar(id)
  return useMutation({ mutationFn: (id_nota: number) => http.delete(`/proyectos/${id}/notas/${id_nota}`), onSuccess: invalidar })
}
