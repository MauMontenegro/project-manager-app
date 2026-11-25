import { useEffect, useState } from 'react'
import { useGuardarPromptIA, usePromptsIA, useRestaurarPromptIA } from '@/api/ia'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState, ErrorState, FormError, Skeleton } from '@/components/ui/Feedback'
import { BuscarTexto } from '@/components/ui/Filtros'
import { Card } from '@/components/ui/Layout'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'
import type { PromptIA } from '@/types/api'

/** Instrucciones de cada uso de la IA asistida: a la izquierda la lista agrupada por módulo de la plataforma, a la
 * derecha el editor del elegido. Solo el Administrador las cambia; el original queda en el código y se puede
 * restaurar. Los datos del formulario y el formato de la respuesta los arma la plataforma. */
export function PromptsIA() {
  const q = usePromptsIA()
  const [elegido, setElegido] = useState<string | null>(null)
  const [buscar, setBuscar] = useState('')
  if (q.isPending) return <Skeleton className="h-96" />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />

  const texto = buscar.trim().toLowerCase()
  const visibles = q.data.filter((p) => !texto || [p.nombre, p.modulo, p.uso].some((x) => x.toLowerCase().includes(texto)))
  const modulos = [...new Set(visibles.map((p) => p.modulo))].sort((a, b) => a.localeCompare(b))
  const actual = q.data.find((p) => p.clave === elegido) ?? visibles[0] ?? q.data[0]

  return (
    <Card className="grid overflow-hidden md:grid-cols-[18rem_minmax(0,1fr)]">
      <nav aria-label="Prompts de la IA" className="border-b border-border md:border-r md:border-b-0">
        {q.data.length > 6 && (
          <div className="border-b border-border p-3">
            <BuscarTexto value={buscar} onChange={setBuscar} label="Buscar prompts" placeholder="Buscar prompt…" className="w-full" />
          </div>
        )}
        <div className="max-h-64 overflow-y-auto py-2 md:max-h-[36rem]">
          {modulos.length === 0 && <p className="px-4 py-3 text-sm text-muted">Ningún prompt coincide.</p>}
          {modulos.map((m) => (
            <div key={m} role="group" aria-labelledby={`modulo-${m}`} className="pb-2">
              <h3 id={`modulo-${m}`} className="px-4 pt-2 pb-1 text-xs font-medium text-muted">{m}</h3>
              <ul>
                {visibles.filter((p) => p.modulo === m).map((p) => (
                  <li key={p.clave}>
                    <button type="button" aria-current={p.clave === actual?.clave ? 'true' : undefined} onClick={() => setElegido(p.clave)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-sm transition-colors',
                        p.clave === actual?.clave ? 'bg-brand-soft/60 font-medium text-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
                      )}>
                      <span className="min-w-0 truncate">{p.nombre}</span>
                      {p.personalizado && <span className="size-1.5 shrink-0 rounded-full bg-brand" title="Personalizado" aria-label="Personalizado" />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>
      {actual
        ? <EditorPrompt key={actual.clave} prompt={actual} />
        : <EmptyState title="Sin prompts" description="Aún no hay usos de la IA en la plataforma." />}
    </Card>
  )
}

function EditorPrompt({ prompt }: { prompt: PromptIA }) {
  const toast = useToast()
  const guardar = useGuardarPromptIA()
  const restaurar = useRestaurarPromptIA()
  const [texto, setTexto] = useState(prompt.instrucciones)
  const [confirmando, setConfirmando] = useState(false)
  useEffect(() => setTexto(prompt.instrucciones), [prompt.instrucciones])
  const cambio = texto.trim() !== prompt.instrucciones.trim()
  const id = `prompt-${prompt.clave}`

  return (
    <section aria-labelledby={`${id}-titulo`} className="min-w-0 space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <p className="text-xs text-muted">{prompt.modulo}</p>
          <h2 id={`${id}-titulo`} className="text-base font-semibold tracking-tight text-fg">{prompt.nombre}</h2>
        </div>
        <Badge tone={prompt.personalizado ? 'info' : 'neutral'} dot>{prompt.personalizado ? 'Personalizado' : 'Original'}</Badge>
      </div>
      <p className="max-w-[70ch] text-sm text-muted">{prompt.uso}</p>
      <div className="space-y-1.5 pt-1">
        <label htmlFor={id} className="text-[13px] font-medium text-fg">Instrucciones para el modelo</label>
        <textarea id={id} rows={16} value={texto} onChange={(e) => setTexto(e.target.value)} spellCheck={false}
          aria-describedby={`${id}-ayuda`}
          className="block w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2.5 font-mono text-[13px] leading-relaxed text-fg focus:border-brand focus:outline-none focus:ring-4 focus:ring-[var(--ring)]" />
        <p id={`${id}-ayuda`} className="text-xs text-muted">
          Los datos del formulario y el formato de la respuesta los agrega la plataforma: aquí solo cambias cómo debe
          comportarse el modelo. Aplica desde la siguiente petición.
          {prompt.personalizado && prompt.fecha_actualizacion && (
            <> Lo modificó {prompt.actualizado_por ?? '—'} el {formatDateTime(prompt.fecha_actualizacion)}.</>
          )}
        </p>
      </div>
      <FormError error={guardar.error} />
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        {prompt.personalizado && (
          <Button className="sm:mr-auto" disabled={guardar.isPending} onClick={() => setConfirmando(true)}>Restaurar original</Button>
        )}
        <Button disabled={!cambio || guardar.isPending} onClick={() => setTexto(prompt.instrucciones)}>Descartar cambios</Button>
        <Button variant="primary" disabled={!cambio || texto.trim().length < 20} loading={guardar.isPending}
          onClick={() => guardar.mutate({ clave: prompt.clave, instrucciones: texto }, { onSuccess: () => toast.success('Prompt guardado') })}>
          Guardar
        </Button>
      </div>
      <ConfirmDialog open={confirmando} title="Restaurar el prompt original" confirmLabel="Restaurar" loading={restaurar.isPending}
        error={restaurar.error} onClose={() => setConfirmando(false)}
        onConfirm={() => restaurar.mutate(prompt.clave, { onSuccess: () => { toast.success('Se restauró el prompt original'); setConfirmando(false) } })}>
        <p>Se pierden las instrucciones personalizadas de «{prompt.nombre}» y vuelve a usarse el texto original.</p>
      </ConfirmDialog>
    </section>
  )
}
