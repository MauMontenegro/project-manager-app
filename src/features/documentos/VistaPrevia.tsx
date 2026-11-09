import { useQuery } from '@tanstack/react-query'
import { Download, ExternalLink, FileQuestion } from 'lucide-react'
import { useEnlaceVistaPrevia } from '@/api/documentos'
import { Button } from '@/components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import type { Documento } from '@/types/api'
import { formatBytes } from './Documentos'

type Tipo = 'pdf' | 'imagen' | 'texto' | 'csv'

const MAX_TEXTO = 2 * 1024 * 1024
const MAX_FILAS = 500

export function tipoVistaPrevia(contentType: string): Tipo | null {
  if (contentType === 'application/pdf') return 'pdf'
  if (['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(contentType)) return 'imagen'
  if (contentType === 'text/csv') return 'csv'
  if (contentType === 'text/plain' || contentType === 'text/markdown') return 'texto'
  return null
}

/** Vista previa dentro de la app. Office y comprimidos no: verlos exigiría mandar el archivo a un visor externo. */
export function VistaPrevia({ d, onClose, onAbrir }: {
  d: Documento | null
  onClose: () => void
  /** Pestaña nueva (`true`) o descarga (`false`). */
  onAbrir: (d: Documento, enLinea: boolean) => void
}) {
  const tipo = d ? tipoVistaPrevia(d.content_type) : null
  const muyGrande = !!d && (tipo === 'texto' || tipo === 'csv') && d.tamano_bytes > MAX_TEXTO
  const enlace = useEnlaceVistaPrevia(d && tipo && !muyGrande ? d.id_documento : null)

  return (
    <Modal open={!!d} onClose={onClose} size="xl" title={d?.nombre ?? ''}
      description={d ? `v${d.version} · ${formatBytes(d.tamano_bytes)} · ${d.subido_por_nombre}` : undefined}
      footer={d && (
        <>
          {tipo && !muyGrande && (
            <Button icon={<ExternalLink className="size-4" />} onClick={() => onAbrir(d, true)}>Abrir en otra pestaña</Button>
          )}
          <Button variant="primary" icon={<Download className="size-4" />} onClick={() => onAbrir(d, false)}>Descargar</Button>
        </>
      )}>
      {d && (
        !tipo || muyGrande ? (
          <EmptyState icon={<FileQuestion className="size-6" />} title="Sin vista previa"
            description={muyGrande ? `El archivo pesa más de ${formatBytes(MAX_TEXTO)}; descárgalo para verlo completo.`
              : 'Este tipo de archivo no se puede ver en la app. Descárgalo para abrirlo.'} />
        ) : enlace.isPending ? <Skeleton className="h-[70dvh]" />
          : enlace.isError ? <ErrorState error={enlace.error} onRetry={() => enlace.refetch()} />
            : <Contenido tipo={tipo} d={d} url={enlace.data.url} />
      )}
    </Modal>
  )
}

function Contenido({ tipo, d, url }: { tipo: Tipo; d: Documento; url: string }) {
  if (tipo === 'pdf') {
    return <iframe src={url} title={d.nombre} className="h-[70dvh] w-full rounded-lg border border-border bg-surface-2" />
  }
  if (tipo === 'imagen') {
    return (
      <div className="flex max-h-[70dvh] justify-center overflow-auto rounded-lg bg-surface-2 p-2">
        <img src={url} alt={d.nombre} className="max-w-full object-contain" />
      </div>
    )
  }
  return <Texto d={d} url={url} csv={tipo === 'csv'} />
}

function Texto({ d, url, csv }: { d: Documento; url: string; csv: boolean }) {
  const q = useQuery({
    queryKey: ['proyectos', 'documentos', 'texto', d.id_documento],
    queryFn: async () => {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`No se pudo leer el archivo (${r.status})`)
      return new TextDecoder('utf-8').decode(await r.arrayBuffer())
    },
    staleTime: Infinity,
    retry: false,
  })
  if (q.isPending) return <Skeleton className="h-[70dvh]" />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />
  if (!csv) {
    return <pre className="max-h-[70dvh] overflow-auto rounded-lg bg-surface-2 p-4 font-mono text-xs whitespace-pre-wrap break-words">{q.data}</pre>
  }

  const filas = leerCsv(q.data)
  const [encabezado, ...resto] = filas
  return (
    <div className="space-y-2">
      <div className="max-h-[70dvh] overflow-auto rounded-lg border border-border">
        <table className="w-full text-xs">
          {encabezado && (
            <thead className="sticky top-0 bg-surface-2">
              <tr>{encabezado.map((c, i) => <th key={i} className="px-2 py-1.5 text-left font-medium whitespace-nowrap">{c}</th>)}</tr>
            </thead>
          )}
          <tbody className="divide-y divide-border">
            {resto.slice(0, MAX_FILAS).map((f, i) => (
              <tr key={i}>{f.map((c, j) => <td key={j} className="px-2 py-1 align-top whitespace-nowrap">{c}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {resto.length > MAX_FILAS && (
        <p className="text-xs text-muted">Se muestran las primeras {MAX_FILAS} de {resto.length} filas; descarga el archivo para verlo completo.</p>
      )}
    </div>
  )
}

/** CSV con comillas (RFC 4180). El separador es coma o, si la primera línea trae más punto y coma, punto y coma (Excel en español). */
function leerCsv(texto: string): string[][] {
  const primera = texto.split('\n', 1)[0]
  const sep = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ';' : ','
  const filas: string[][] = []
  let fila: string[] = []
  let celda = ''
  let comillas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++ }
      else if (c === '"') comillas = false
      else celda += c
    } else if (c === '"') comillas = true
    else if (c === sep) { fila.push(celda); celda = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      fila.push(celda); filas.push(fila); fila = []; celda = ''
    } else celda += c
  }
  if (celda || fila.length) { fila.push(celda); filas.push(fila) }
  return filas
}
