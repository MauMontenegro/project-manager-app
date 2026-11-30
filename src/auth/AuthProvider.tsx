import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Auth0Provider, useAuth0 } from '@auth0/auth0-react'
import { useQueryClient } from '@tanstack/react-query'
import { useSesion } from '@/api/hooks'
import { ApiError, configureAuth } from '@/lib/http'
import type { Departamento, ProyectoBase, Sesion } from '@/types/api'
import { guardarVerComo, leerVerComo } from './sesionLocal'

const AUTH_ENABLED = import.meta.env.VITE_AUTH_ENABLED === 'true'
/** Errores de Auth0 al renovar el token que significan «hay que volver a entrar». */
const SESION_PERDIDA = new Set(['login_required', 'missing_refresh_token', 'invalid_grant', 'consent_required'])

type Estado = 'cargando' | 'anonimo' | 'sin_acceso' | 'autenticado'

interface AuthValue {
  estado: Estado
  sesion?: Sesion
  /** Por qué no hay sesión: la cuenta no tiene acceso, la sesión venció o Auth0 respondió con un error. */
  error: unknown
  /** Va a la pantalla de Auth0 y regresa a donde estaba. */
  entrar: () => Promise<void>
  salir: () => Promise<void>
  /** «Ver como» (solo Administrador): la persona cuya vista se está usando; `null` = la propia. */
  verComo: number | null
  cambiarVista: (id: number | null) => void
}

const AuthContext = createContext<AuthValue | null>(null)

/** Login corporativo (Auth0 de Petroil). Debe ir dentro del router: al volver de Auth0 navega a donde estaba la persona. */
export function Auth0ConRuta({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  if (!AUTH_ENABLED) return children
  return (
    <Auth0Provider
      domain={import.meta.env.VITE_AUTH0_DOMAIN}
      clientId={import.meta.env.VITE_AUTH0_CLIENT_ID}
      // Tokens de refresco, no el iframe oculto: en el móvil (Safari, Chrome de Android) las cookies de terceros
      // están bloqueadas y la renovación silenciosa se quedaría girando. El iframe queda como último recurso.
      useRefreshTokens
      useRefreshTokensFallback
      cacheLocation="localstorage"
      authorizationParams={{
        redirect_uri: `${window.location.origin}/auth/callback`,
        audience: import.meta.env.VITE_AUTH0_AUDIENCE,
        // `offline_access` es lo que hace que Auth0 entregue el token de refresco.
        scope: 'openid profile email offline_access',
      }}
      onRedirectCallback={(appState) => navigate(appState?.returnTo ?? '/', { replace: true })}
    >
      {children}
    </Auth0Provider>
  )
}

/**
 * Con `VITE_AUTH_ENABLED=true` se entra con la cuenta corporativa (Auth0): su access token viaja en cada petición y
 * la API reconoce a la persona y su rol. Sin ella, la API responde como la persona local y la app entra directo
 * (solo desarrollo).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  // Fuera de <Auth0Provider> (AUTH_ENABLED=false) devuelve un contexto vacío que no se usa.
  const auth0 = useAuth0()
  const auth0Ref = useRef(auth0)
  auth0Ref.current = auth0
  // La API rechazó el token (venció o se revocó): se pide entrar de nuevo, sin redirigir solo (evita ciclos).
  const [rechazada, setRechazada] = useState(false)
  const verComoRef = useRef<number | null>(null)
  const [verComo, setVerComoState] = useState<number | null>(() => (verComoRef.current = leerVerComo()))

  const perderSesion = useCallback(() => {
    setRechazada(true)
    qc.clear()
  }, [qc])

  // Se registra antes de la primera petición (en el render inicial), no en un efecto.
  useState(() => configureAuth({
    getToken: async () => {
      if (!AUTH_ENABLED || !auth0Ref.current.isAuthenticated) return null
      try {
        return (await auth0Ref.current.getAccessTokenSilently()) ?? null
      } catch (e) {
        // Auth0 ya no puede renovar el token (se revocó o venció el de refresco): es una sesión perdida, no un error
        // de cada pantalla.
        if (SESION_PERDIDA.has((e as { error?: string }).error ?? '')) perderSesion()
        throw e
      }
    },
    getVerComo: () => verComoRef.current,
    onUnauthorized: () => {
      if (AUTH_ENABLED && auth0Ref.current.isAuthenticated) perderSesion()
    },
  }))

  const conCuenta = !AUTH_ENABLED || (auth0.isAuthenticated && !rechazada)
  const sesion = useSesion(conCuenta)

  // Todo lo cargado es de la vista anterior: se descarta y se vuelve a pedir con la nueva.
  const cambiarVista = useCallback((id: number | null) => {
    verComoRef.current = id
    guardarVerComo(id)
    setVerComoState(id)
    void qc.resetQueries()
  }, [qc])

  // La API ya no acepta la vista (dejó de ser Administrador, la persona se dio de baja): vuelve a la propia.
  useEffect(() => {
    if (verComo && sesion.error instanceof ApiError && sesion.error.status === 403) cambiarVista(null)
  }, [verComo, sesion.error, cambiarVista])

  const entrar = useCallback(async () => {
    setRechazada(false)
    // Desde /auth/login o /auth/callback no hay a dónde volver: al inicio.
    const { pathname, search } = window.location
    await auth0Ref.current.loginWithRedirect({ appState: { returnTo: pathname.startsWith('/auth/') ? '/' : pathname + search } })
  }, [])

  const salir = useCallback(async () => {
    verComoRef.current = null
    guardarVerComo(null)
    setVerComoState(null)
    qc.clear()
    // Auth0 solo regresa a las URLs de su lista «Allowed Logout URLs»; la registrada es /auth/login (como ControlVehicular).
    if (AUTH_ENABLED) await auth0Ref.current.logout({ logoutParams: { returnTo: `${window.location.origin}/auth/login` } })
  }, [qc])

  // 403 de /sesion con la vista propia: la cuenta de Auth0 no corresponde a nadie activo del Equipo.
  const sinAcceso = !verComo && sesion.error instanceof ApiError && sesion.error.status === 403
  const estado: Estado =
    AUTH_ENABLED && auth0.isLoading ? 'cargando'
      : !conCuenta ? 'anonimo'
        : sesion.isPending ? 'cargando'
          : sinAcceso ? 'sin_acceso'
            : sesion.data ? 'autenticado' : 'anonimo'

  const error = rechazada
    ? new ApiError(401, null, 'Tu sesión expiró o se cerró. Vuelve a iniciar sesión.')
    : (AUTH_ENABLED ? auth0.error : null) ?? sesion.error

  const value = useMemo(
    () => ({ estado, sesion: conCuenta ? sesion.data : undefined, error, entrar, salir, verComo, cambiarVista }),
    [estado, conCuenta, sesion.data, error, entrar, salir, verComo, cambiarVista],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}

/** Reglas de la interfaz; reflejan las de la API (que es la que realmente las impone). */
export function usePermisos() {
  const { sesion } = useAuth()
  return useMemo(() => {
    const rol = sesion?.rol
    /** Accesos: otorgar roles y administrar cuentas. */
    const esAdmin = rol === 'Administrador'
    /** Toda la DTI y su configuración. */
    const alcanceTotal = esAdmin || rol === 'Director'
    const gestionaEquipo = alcanceTotal || rol === 'Gerente'
    return {
      esAdmin,
      alcanceTotal,
      gestionaEquipo,
      veCostos: gestionaEquipo,
      gestionaDepartamento: (d: Departamento | null | undefined) =>
        alcanceTotal || (rol === 'Gerente' && (d == null || d === sesion?.departamento)),
      esYo: (id: number) => sesion?.id_usuario === id,
      puedeAsignar: (liderId: number) => gestionaEquipo || sesion?.id_usuario === liderId,
      /** Administrador, Director o Gerente de ese departamento (mover proyectos ahí, editar su configuración). */
      gestionaDepartamentoProyecto: (d: string | null | undefined) =>
        alcanceTotal || (rol === 'Gerente' && !!d && d === sesion?.departamento),
      /** Administrador, Director y líder: siempre. Un conjunto, solo ellos; los demás, también el Gerente de su
       * departamento (o cualquier Gerente si aún no tiene). */
      gestionaProyecto: (p: Pick<ProyectoBase, 'lider_id' | 'es_conjunto' | 'departamento'>) =>
        alcanceTotal || sesion?.id_usuario === p.lider_id
        || (!p.es_conjunto && rol === 'Gerente' && (p.departamento == null || p.departamento === sesion?.departamento)),
      /** Nombrar o cambiar al líder: Administrador, Director o el Gerente del departamento (en un conjunto, el de un
       * departamento que participa). */
      /** Líder de un subproyecto: también lo nombra el coordinador de su conjunto (igual que la API). */
      asignaLiderSubproyecto: (sub: Pick<ProyectoBase, 'departamento'>, coordinador: number) =>
        alcanceTotal || sesion?.id_usuario === coordinador || (rol === 'Gerente' && sub.departamento === sesion?.departamento),
      asignaLider: (p: Pick<ProyectoBase, 'es_conjunto' | 'departamento'> & { subproyectos: Pick<ProyectoBase, 'departamento'>[] }) =>
        alcanceTotal || (rol === 'Gerente' && (p.es_conjunto
          ? p.subproyectos.some((s) => s.departamento === sesion?.departamento)
          : p.departamento == null || p.departamento === sesion?.departamento)),
      /** Editar el proyecto, moverlo en su ciclo e iniciarlo: quien lo gestiona y, en un conjunto, también los Gerentes
       * de los departamentos que participan. */
      editaProyecto: (p: Pick<ProyectoBase, 'lider_id' | 'es_conjunto' | 'departamento'> & { subproyectos: Pick<ProyectoBase, 'departamento'>[] }) =>
        alcanceTotal || sesion?.id_usuario === p.lider_id
        || (rol === 'Gerente' && (p.es_conjunto
          ? p.subproyectos.some((s) => s.departamento === sesion?.departamento)
          : p.departamento == null || p.departamento === sesion?.departamento)),
    }
  }, [sesion])
}
