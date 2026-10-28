import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { ModeloGrafica } from '@/features/reportes/graficas'
import type { UnidadMedida } from '@/types/api'

/** Modelo para las gráficas de reportes a partir de series propias (colores por token de la casa). */
export function serie(
  etiquetas: string[], series: Array<{ etiqueta: string; color: string; valores: Array<number | null> }>,
  unidad: UnidadMedida, etiquetaMedida: string, aditiva = false,
): ModeloGrafica {
  return {
    grupos: etiquetas, etiquetas,
    medida: { id: etiquetaMedida, etiqueta: etiquetaMedida, unidad, descripcion: '', aditiva },
    series: series.map((s) => ({ clave: s.etiqueta, ...s })),
  }
}

export function Kpi({ label, valor, nota, tono }: { label: string; valor: ReactNode; nota?: ReactNode; tono?: 'ok' | 'warn' | 'danger' | 'brand' }) {
  return (
    <div className="bg-surface px-5 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cn('mt-0.5 text-lg font-semibold tabular-nums', tono && { ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', brand: 'text-brand' }[tono])}>{valor}</dd>
      {nota && <dd className="text-xs text-muted">{nota}</dd>}
    </div>
  )
}

/** Tono de un índice de desempeño (CPI, SPI): ≥ 0.95 bien, ≥ 0.85 en vigilancia, menor, mal. */
export const tonoIndice = (v: number | null): 'ok' | 'warn' | 'danger' | undefined =>
  v === null ? undefined : v >= 0.95 ? 'ok' : v >= 0.85 ? 'warn' : 'danger'

const mesFmt = new Intl.DateTimeFormat('es-MX', { month: 'short', year: '2-digit' })
const diaFmt = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' })
export const etiquetaMes = (mes: string) => { const [a, m] = mes.split('-').map(Number); return mesFmt.format(new Date(a, m - 1, 1)).replace('.', '') }
export const etiquetaDia = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return diaFmt.format(new Date(a, m - 1, d)).replace('.', '') }

/** Lunes de la semana de una fecha ISO. */
export function lunesDe(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number)
  const f = new Date(a, m - 1, d)
  f.setDate(f.getDate() - ((f.getDay() + 6) % 7))
  return isoLocal(f)
}

export function sumarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  const f = new Date(a, m - 1, d + dias)
  return isoLocal(f)
}

const isoLocal = (f: Date) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
