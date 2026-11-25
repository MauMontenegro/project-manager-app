import { useRef, useState, type DragEvent } from 'react'
import {
  Download, Eye, File, FileArchive, FileImage, FileSpreadsheet, FileText, FolderOpen, History, Presentation, Trash2, Upload,
} from 'lucide-react'
import {
  abrirDocumento, useDocumentos, useDocumentosConfig, useDocumentosSolicitud, useEliminarDocumento, useSubirDocumento, useVersiones,
} from '@/api/documentos'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback'
import { Card, CardHeader } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'
import type { Documento, DocumentoConfig } from '@/types/api'
import { tipoVistaPrevia, VistaPrevia } from './VistaPrevia'

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function Icono({ d, className }: { d: Pick<Documento, 'content_type' | 'nombre'>; className?: string }) {
  const t = d.content_type
  const I = t.startsWith('image/') ? FileImage
    : t.includes('spreadsheet') || t.includes('excel') || t === 'text/csv' ? FileSpreadsheet
      : t.includes('presentation') || t.includes('powerpoint') ? Presentation
        : t.includes('zip') || t.includes('7z') ? FileArchive
          : t === 'application/pdf' || t.includes('word') || t.startsWith('text/') ? FileText : File
  return <I className={className} aria-hidden />
}

interface Subida { clave: string; nombre: string; progreso: number }

/** Documentos de un proyecto (con los de sus tareas y entregables) o, con `idTarea`, solo los de esa tarea. Suben
 * quien gestiona el proyecto y la persona asignada a la tarea; en un proyecto cerrado son de solo lectura. */
export function Documentos({ idProyecto, idSolicitud, idTarea, puedeSubir, cerrado, compacto }: {
  idProyecto?: number
  /** Adjuntos de una solicitud de proyecto en lugar de los de un proyecto. */
  idSolicitud?: number
  idTarea?: number
  puedeSubir: boolean
  cerrado: boolean
  /** Dentro del detalle de una tarea: sin tarjeta y con la zona de carga más discreta. */
  compacto?: boolean
}) {
  const config = useDocumentosConfig()
  const deProyecto = useDocumentos(idProyecto ?? 0, idTarea, !!config.data?.habilitado && idProyecto != null)
  const deSolicitud = useDocumentosSolicitud(idSolicitud ?? 0, !!config.data?.habilitado && idSolicitud != null)
  const q = idSolicitud != null ? deSolicitud : deProyecto
  const subir = useSubirDocumento()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const inputVersion = useRef<HTMLInputElement>(null)
  const [nuevaVersionDe, setNuevaVersionDe] = useState<Documento | null>(null)
  const [subidas, setSubidas] = useState<Subida[]>([])
  const [arrastrando, setArrastrando] = useState(false)
  const [viendo, setViendo] = useState<Documento | null>(null)

  if (!config.data?.habilitado) return null
  const cfg = config.data
  const editable = puedeSubir && !cerrado

  const cargar = (archivos: FileList | File[], anterior?: Documento) => {
    for (const archivo of Array.from(archivos)) {
      const problema = validar(archivo, cfg)
      if (problema) { toast.error(problema); continue }
      const clave = `${archivo.name}-${Date.now()}-${Math.random()}`
      setSubidas((s) => [...s, { clave, nombre: archivo.name, progreso: 0 }])
      subir.mutate(
        {
          archivo, ...(anterior ? { id_documento_anterior: anterior.id_documento }
            : idSolicitud != null ? { id_solicitud: idSolicitud } : { id_proyecto: idProyecto, id_tarea: idTarea }),
          onProgreso: (f) => setSubidas((s) => s.map((x) => (x.clave === clave ? { ...x, progreso: f } : x))),
        },
        {
          onSuccess: (d) => toast.success(anterior ? `Versión ${d.version} de «${d.nombre}» subida` : `«${d.nombre}» subido`),
          onError: (e) => toast.error(`«${archivo.name}»: ${e.message}`),
          onSettled: () => setSubidas((s) => s.filter((x) => x.clave !== clave)),
        },
      )
    }
  }

  const soltar = (e: DragEvent) => {
    e.preventDefault()
    setArrastrando(false)
    if (editable && e.dataTransfer.files.length) cargar(e.dataTransfer.files)
  }

  const abrir = (d: Documento, enLinea: boolean) => abrirDocumento(d, enLinea).catch((e: Error) => toast.error(e.message))
  const accept = cfg.extensiones.map((x) => `.${x}`).join(',')
  const lista = (
    <>
      <input ref={input} type="file" multiple hidden accept={accept}
        onChange={(e) => { if (e.target.files) cargar(e.target.files); e.target.value = '' }} />
      <input ref={inputVersion} type="file" hidden accept={accept}
        onChange={(e) => { if (e.target.files?.[0] && nuevaVersionDe) cargar([e.target.files[0]], nuevaVersionDe); e.target.value = '' }} />

      {editable && (
        <div
          onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }} onDragLeave={() => setArrastrando(false)} onDrop={soltar}
          className={cn(
            'flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border border-dashed text-center text-sm text-muted transition-colors',
            compacto ? 'px-3 py-3' : 'px-4 py-6',
            arrastrando ? 'border-brand bg-brand-soft/30 text-fg' : 'border-border',
          )}>
          <Upload className="size-4" aria-hidden />
          <span>Arrastra archivos aquí o</span>
          <Button size="sm" onClick={() => input.current?.click()}>Elegir archivos</Button>
          <span className="w-full text-xs">Hasta {formatBytes(cfg.max_bytes)} por archivo: PDF, Office, imágenes, texto y comprimidos.</span>
        </div>
      )}

      {subidas.length > 0 && (
        <ul className="space-y-2">
          {subidas.map((s) => (
            <li key={s.clave} className="rounded-lg border border-border px-3 py-2 text-sm">
              <div className="flex justify-between gap-3"><span className="truncate">{s.nombre}</span><span className="text-xs text-muted tabular-nums">{Math.round(s.progreso * 100)}%</span></div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(s.progreso * 100)} aria-label={`Subiendo ${s.nombre}`}>
                <div className="h-full bg-brand transition-[width]" style={{ width: `${s.progreso * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {q.isPending ? <Skeleton className="h-16" />
        : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} />
          : q.data.length === 0 ? (
            compacto ? <p className="text-sm text-muted">{idSolicitud != null ? 'Sin archivos adjuntos.' : 'Sin documentos.'}</p>
              : <EmptyState icon={<FolderOpen className="size-6" />} title="Sin documentos"
                description={editable ? 'Sube contratos, actas, especificaciones o evidencias del proyecto y sus tareas.' : 'Aún no hay documentos en este proyecto.'} />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {q.data.map((d) => (
                <Fila key={d.id_grupo} d={d} mostrarTarea={!idTarea} editable={editable || (!cerrado && d.puede_eliminar)}
                  nuevaVersion={() => { setNuevaVersionDe(d); inputVersion.current?.click() }} ver={setViendo} />
              ))}
            </ul>
          )}
      <VistaPrevia d={viendo} onClose={() => setViendo(null)} onAbrir={abrir} />
    </>
  )

  if (compacto) {
    return (
      <section aria-labelledby="documentos-titulo" className="space-y-3">
        <h3 id="documentos-titulo" className="text-sm font-medium">{idSolicitud != null ? 'Archivos adjuntos' : 'Documentos'}</h3>
        {lista}
      </section>
    )
  }
  return (
    <Card>
      <CardHeader title="Documentos" subtitle="Del proyecto, sus tareas y entregables. Cada subida y baja queda en la bitácora." />
      <div className="space-y-4 p-5">{lista}</div>
    </Card>
  )
}

export function validar(archivo: File, cfg: DocumentoConfig): string | null {
  const ext = archivo.name.includes('.') ? archivo.name.split('.').pop()!.toLowerCase() : ''
  if (!cfg.extensiones.includes(ext)) return `«${archivo.name}»: tipo de archivo no permitido`
  if (archivo.size === 0) return `«${archivo.name}» está vacío`
  if (archivo.size > cfg.max_bytes) return `«${archivo.name}» pesa más de ${formatBytes(cfg.max_bytes)}`
  return null
}

function Fila({ d, mostrarTarea, editable, nuevaVersion, ver }: {
  d: Documento; mostrarTarea: boolean; editable: boolean; nuevaVersion: () => void; ver: (d: Documento) => void
}) {
  const toast = useToast()
  const eliminar = useEliminarDocumento()
  const [verVersiones, setVerVersiones] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const abrir = (doc: Documento, enLinea: boolean) => abrirDocumento(doc, enLinea).catch((e: Error) => toast.error(e.message))
  const previsualiza = tipoVistaPrevia(d.content_type) != null

  return (
    <li className="px-3 py-2.5">
      <div className="flex items-center gap-3">
        <Icono d={d} className="size-5 shrink-0 text-muted" />
        <div className="min-w-0 flex-1">
          <button type="button" className="block max-w-full truncate text-left text-sm font-medium hover:text-brand hover:underline"
            title={previsualiza ? 'Vista previa' : 'Descargar'} onClick={() => (previsualiza ? ver(d) : abrir(d, false))}>
            {d.nombre}
          </button>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
            <span className="tabular-nums">{formatBytes(d.tamano_bytes)}</span>·<span>{d.subido_por_nombre}</span>·<span>{formatDateTime(d.fecha_subida)}</span>
            {d.versiones > 1 && (
              <button type="button" className="inline-flex items-center gap-0.5 font-medium text-brand hover:underline" aria-expanded={verVersiones}
                onClick={() => setVerVersiones((v) => !v)}>
                <History className="size-3" aria-hidden />v{d.version} · {d.versiones} versiones
              </button>
            )}
          </p>
          {d.descripcion && <p className="mt-0.5 text-xs">{d.descripcion}</p>}
          {(mostrarTarea && d.titulo_tarea) || d.nombre_hito ? (
            <div className="mt-1 flex flex-wrap gap-1">
              {mostrarTarea && d.titulo_tarea && <Badge tone="neutral">Tarea: {d.titulo_tarea}</Badge>}
              {d.nombre_hito && <Badge tone="info">Entregable: {d.nombre_hito}</Badge>}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center">
          {previsualiza && <IconButton label="Vista previa" className="size-8" onClick={() => ver(d)}><Eye className="size-4" /></IconButton>}
          <IconButton label="Descargar" className="size-8" onClick={() => abrir(d, false)}><Download className="size-4" /></IconButton>
          {editable && <IconButton label="Subir nueva versión" className="size-8" onClick={nuevaVersion}><Upload className="size-4" /></IconButton>}
          {d.puede_eliminar && <IconButton label="Eliminar documento" className="size-8" onClick={() => setBorrando(true)}><Trash2 className="size-4" /></IconButton>}
        </div>
      </div>
      {verVersiones && <Versiones d={d} abrir={abrir} ver={ver} />}
      <ConfirmDialog open={borrando} title="Eliminar documento" danger confirmLabel="Eliminar" loading={eliminar.isPending} error={eliminar.error}
        onClose={() => setBorrando(false)}
        onConfirm={() => eliminar.mutate(d.id_documento, { onSuccess: () => { setBorrando(false); toast.success('Documento eliminado') } })}>
        <p>
          «{d.nombre}»{d.versiones > 1 ? ` y sus ${d.versiones} versiones` : ''} dejará de estar disponible. La baja queda en la bitácora
          del proyecto; el archivo se puede recuperar durante 30 días pidiéndolo al equipo de infraestructura.
        </p>
      </ConfirmDialog>
    </li>
  )
}

function Versiones({ d, abrir, ver }: { d: Documento; abrir: (d: Documento, enLinea: boolean) => void; ver: (d: Documento) => void }) {
  const q = useVersiones(d.id_documento, true)
  if (q.isPending) return <Skeleton className="mt-2 ml-8 h-8" />
  if (q.isError) return <div className="mt-2 ml-8"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
  return (
    <ol className="mt-2 ml-8 space-y-1 border-l border-border pl-3">
      {q.data.map((v) => (
        <li key={v.id_documento} className="flex items-center justify-between gap-3 text-xs">
          <span className="min-w-0 truncate">
            <span className="font-medium">v{v.version}</span> · {v.nombre} · {formatBytes(v.tamano_bytes)} · {v.subido_por_nombre} · {formatDateTime(v.fecha_subida)}
          </span>
          <span className="flex shrink-0">
            {tipoVistaPrevia(v.content_type) && (
              <IconButton label={`Vista previa de la versión ${v.version}`} className="size-7" onClick={() => ver(v)}><Eye className="size-3.5" /></IconButton>
            )}
            <IconButton label={`Descargar versión ${v.version}`} className="size-7" onClick={() => abrir(v, false)}><Download className="size-3.5" /></IconButton>
          </span>
        </li>
      ))}
    </ol>
  )
}
