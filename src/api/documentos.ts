/** Hooks de documentos. El archivo se sube y se descarga con URLs de vida corta que la API entrega tras revisar
 * permisos: firmadas directo a Cloud Storage o, en local, hacia la propia API (ver almacenamiento en la API). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, http } from '@/lib/http'
import type { Documento, DocumentoConfig, SubidaDocumento } from '@/types/api'

export const keysDocumentos = {
  config: ['documentos', 'config'] as const,
  // Bajo 'proyectos': la bitácora y el proyecto se refrescan con ellos.
  lista: (idProyecto: number, idTarea?: number) => ['proyectos', 'documentos', idProyecto, idTarea ?? null] as const,
  solicitud: (idSolicitud: number) => ['proyectos', 'documentos', 'solicitud', idSolicitud] as const,
  versiones: (idGrupo: number) => ['proyectos', 'documentos', 'versiones', idGrupo] as const,
}

export function useDocumentosConfig() {
  return useQuery({
    queryKey: keysDocumentos.config,
    queryFn: () => http.get<DocumentoConfig>('/documentos/configuracion'),
    staleTime: Infinity,
  })
}

export function useDocumentos(idProyecto: number, idTarea?: number, enabled = true) {
  return useQuery({
    queryKey: keysDocumentos.lista(idProyecto, idTarea),
    queryFn: () => http.get<Documento[]>(`/proyectos/${idProyecto}/documentos`, { id_tarea: idTarea }),
    enabled,
  })
}

/** Adjuntos de una solicitud de proyecto (también después de aprobarla). */
export function useDocumentosSolicitud(idSolicitud: number, enabled = true) {
  return useQuery({
    queryKey: keysDocumentos.solicitud(idSolicitud),
    queryFn: () => http.get<Documento[]>(`/demanda/${idSolicitud}/documentos`),
    enabled,
  })
}

export function useVersiones(idDocumento: number, enabled: boolean) {
  return useQuery({
    queryKey: keysDocumentos.versiones(idDocumento),
    queryFn: () => http.get<Documento[]>(`/documentos/${idDocumento}/versiones`),
    enabled,
  })
}

function invalidar(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['proyectos', 'documentos'] })
  qc.invalidateQueries({ queryKey: ['proyectos', 'bitacora'] })
}

/** PUT directo al bucket con los encabezados firmados; `fetch` no informa el avance de una subida, XHR sí. */
function subirAlBucket(s: SubidaDocumento, archivo: File, onProgreso: (fraccion: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(s.metodo, s.url)
    for (const [k, v] of Object.entries(s.encabezados)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgreso(e.loaded / e.total) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300
      ? resolve()
      : reject(new ApiError(xhr.status, null, `El almacenamiento rechazó el archivo (${xhr.status})`)))
    xhr.onerror = () => reject(new ApiError(0, null, 'No se pudo subir el archivo al almacenamiento. Revisa tu conexión.'))
    xhr.send(archivo)
  })
}

export interface SubidaIn {
  archivo: File
  id_proyecto?: number
  id_solicitud?: number
  id_tarea?: number
  id_hito?: number
  /** Sube una nueva versión de ese documento. */
  id_documento_anterior?: number
  onProgreso?: (fraccion: number) => void
}

export function useSubirDocumento() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ archivo, onProgreso, ...destino }: SubidaIn) => {
      const s = await http.post<SubidaDocumento>('/documentos/subidas', { ...destino, nombre: archivo.name, tamano_bytes: archivo.size })
      await subirAlBucket(s, archivo, onProgreso ?? (() => {}))
      return http.post<Documento>(`/documentos/${s.documento.id_documento}/confirmar`)
    },
    onSuccess: () => invalidar(qc),
  })
}

export function useEliminarDocumento() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: number) => http.delete(`/documentos/${id}`), onSuccess: () => invalidar(qc) })
}

const pedirEnlace = (id: number, enLinea: boolean) =>
  http.post<{ url: string }>(`/documentos/${id}/enlace${enLinea ? '?en_linea=true' : ''}`)

/** Enlace para la vista previa. Vale 5 minutos: se reutiliza 4 y luego se pide otro. */
export function useEnlaceVistaPrevia(idDocumento: number | null) {
  return useQuery({
    queryKey: ['proyectos', 'documentos', 'enlace', idDocumento],
    queryFn: () => pedirEnlace(idDocumento!, true),
    enabled: idDocumento != null,
    staleTime: 4 * 60_000,
    gcTime: 4 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
}

/** Abre (PDF e imágenes) o descarga el archivo. La pestaña se abre antes de pedir el enlace para que el navegador
 * no la bloquee como ventana emergente. */
export async function abrirDocumento(d: Documento, enLinea: boolean) {
  const pestana = enLinea ? window.open('', '_blank') : null
  try {
    const { url } = await pedirEnlace(d.id_documento, enLinea)
    if (pestana) pestana.location.href = url
    else window.location.assign(url) // `attachment`: descarga sin salir de la página
  } catch (e) {
    pestana?.close()
    throw e
  }
}
