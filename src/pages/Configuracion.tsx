import { useSearchParams } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { useAuth, usePermisos } from '@/auth/AuthProvider'
import { EmptyState } from '@/components/ui/Feedback'
import { Card, PageHeader } from '@/components/ui/Layout'
import { Tabs } from '@/components/ui/Tabs'
import { cn } from '@/lib/cn'
import { CalendarioLaboral } from '@/features/configuracion/CalendarioLaboral'
import { CatalogoOrganizacion } from '@/features/configuracion/CatalogoOrganizacion'
import { CatalogoProveedores } from '@/features/configuracion/CatalogoProveedores'
import { CatalogoPuestosSkills } from '@/features/configuracion/CatalogoPuestosSkills'
import { CatalogoEtiquetas } from '@/features/configuracion/CatalogoEtiquetas'
import { CatalogoTiposProyecto } from '@/features/configuracion/CatalogoTiposProyecto'
import { ConfiguracionPlantillas } from '@/features/configuracion/Plantillas'
import { PromptsIA } from '@/features/configuracion/PromptsIA'
import { DEPARTAMENTOS_PROYECTO, type AmbitoPlantilla } from '@/types/api'

type Seccion = { id: string; label: string; descripcion: string; departamento?: AmbitoPlantilla }

/** Las secciones se agrupan por tarea: el calendario, las plantillas con las que nacen los proyectos y los catálogos.
 * `?seccion=` conserva los ids anteriores (infraestructura, conjuntos, puestos…) para no romper enlaces guardados. */
const GRUPOS: Array<{ id: string; label: string; secciones: Seccion[] }> = [
  {
    id: 'general', label: 'Calendario laboral', secciones: [
      { id: 'calendario', label: 'Calendario laboral', descripcion: 'Con estos valores se calculan automáticamente las horas presupuestadas de los proyectos.' },
    ],
  },
  {
    id: 'plantillas', label: 'Plantillas de proyecto', secciones: [
      ...DEPARTAMENTOS_PROYECTO.map((d) => ({
        id: d === 'Desarrollo de Software' ? 'desarrollo' : d.toLowerCase(), label: d, departamento: d,
        descripcion: `Etapas con las que nacen los proyectos de ${d}. Al crear uno se elige la plantilla; la base viene preseleccionada.`,
      })),
      { id: 'conjuntos', label: 'Proyectos conjuntos', departamento: 'General', descripcion: 'Etapas del proyecto general que agrupa a varios departamentos; su estatus se consolida de los subproyectos.' },
    ],
  },
  {
    id: 'catalogos', label: 'Catálogos', secciones: [
      { id: 'tipos', label: 'Tipos de proyecto', descripcion: 'Con qué tipo se clasifica cada solicitud al analizarla: sistema nuevo, mejora, integración...' },
      { id: 'etiquetas', label: 'Etiquetas', descripcion: 'Etiquetas de cada departamento, para clasificar y filtrar sus proyectos.' },
      { id: 'organizacion', label: 'Organización', descripcion: 'Empresas y áreas: la base para registrar proyectos, su impacto y sus Product Owners externos.' },
      { id: 'proveedores', label: 'Proveedores', descripcion: 'Empresas externas que participan en proyectos con un contrato y a las que pertenecen los recursos externos del Equipo.' },
      { id: 'puestos', label: 'Puestos y skills', descripcion: 'Catálogos del Equipo: el puesto de cada persona y sus skills.' },
    ],
  },
  {
    id: 'ia', label: 'Inteligencia artificial', secciones: [
      { id: 'prompts', label: 'Prompts', descripcion: 'Instrucciones que recibe el modelo en cada uso de la IA asistida de la plataforma. Solo el Administrador las cambia.' },
    ],
  },
]

/** Configuración y catálogos: calendario laboral (solo Administrador); prompts de la IA (solo Administrador); plantillas de fases por departamento y de
 * conjuntos (las de un departamento las edita su Gerente o el Administrador; los demás Gerentes las consultan); y los
 * catálogos de tipos de proyecto, etiquetas, organización, proveedores, puestos y skills. */
export default function Configuracion() {
  const { esAdmin, alcanceTotal, gestionaEquipo, gestionaDepartamentoProyecto } = usePermisos()
  const { sesion } = useAuth()
  const [params, setParams] = useSearchParams()
  if (!gestionaEquipo) {
    return (
      <>
        <PageHeader title="Configuración" />
        <Card><EmptyState icon={<Lock className="size-6" />} title="Sin acceso" description="Solo el Administrador, el Director y los Gerentes pueden ver la configuración." /></Card>
      </>
    )
  }
  const grupos = GRUPOS.filter((g) => (g.id !== 'general' || alcanceTotal) && (g.id !== 'ia' || esAdmin))
  const todas = grupos.flatMap((g) => g.secciones)
  const propia = todas.find((s) => s.departamento === sesion?.departamento)
  const seccion = todas.find((s) => s.id === params.get('seccion')) ?? propia ?? todas[0]
  const grupo = grupos.find((g) => g.secciones.includes(seccion))!
  const irA = (id: string) => setParams({ seccion: id }, { replace: true })
  // Al cambiar a Plantillas se abre la del propio departamento.
  const entrada = (g: (typeof grupos)[number]) => (g.secciones.find((s) => s === propia) ?? g.secciones[0]).id

  return (
    <>
      <PageHeader title="Configuración" description={seccion.descripcion} />
      <Tabs label="Grupos de configuración" value={grupo.id}
        onChange={(id) => irA(entrada(grupos.find((g) => g.id === id)!))}
        tabs={grupos.map(({ id, label }) => ({ id, label }))} />
      {grupo.secciones.length > 1 && (
        <div role="group" aria-label={`Secciones de ${grupo.label}`} className="mt-4 flex flex-wrap gap-1">
          {grupo.secciones.map((s) => (
            <button key={s.id} type="button" aria-pressed={seccion.id === s.id} onClick={() => irA(s.id)}
              className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                seccion.id === s.id ? 'bg-surface text-fg shadow-sm ring-1 ring-border' : 'text-muted hover:bg-surface-2 hover:text-fg')}>
              {s.label}
              {s === propia && <span className="text-xs text-muted">· tuyo</span>}
            </button>
          ))}
        </div>
      )}
      <div role="tabpanel" id={`panel-${grupo.id}`} aria-labelledby={`tab-${grupo.id}`} className={grupo.secciones.length > 1 ? 'pt-4' : 'pt-6'}>
        {seccion.departamento
          ? <ConfiguracionPlantillas key={seccion.id} departamento={seccion.departamento}
              editable={seccion.departamento === 'General' ? gestionaEquipo : gestionaDepartamentoProyecto(seccion.departamento)} />
          : seccion.id === 'etiquetas' ? <CatalogoEtiquetas propio={sesion?.departamento} editable={gestionaDepartamentoProyecto} />
          : seccion.id === 'tipos' ? <CatalogoTiposProyecto />
          : seccion.id === 'organizacion' ? <CatalogoOrganizacion />
          : seccion.id === 'proveedores' ? <CatalogoProveedores />
          : seccion.id === 'puestos' ? <CatalogoPuestosSkills />
          : seccion.id === 'prompts' ? <PromptsIA />
          : <CalendarioLaboral />}
      </div>
    </>
  )
}
