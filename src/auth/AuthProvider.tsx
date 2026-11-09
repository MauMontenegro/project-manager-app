import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { keys, useSesion } from '@/api/hooks'
import { ApiError, configureAuth, http } from '@/lib/http'
import type { Departamento, ProyectoBase, Sesion, SesionToken } from '@/types/api'
import { guardarSesion, leerSesion } from './sesionLocal'

const AUTH_ENABLED = import.meta.env.VITE_AUTH_ENABLED === 'true'

type Estado = 'cargando' | 'anonimo' | 'autenticado'

interface AuthValue {
  estado: Estado
  sesion?: Sesion
  error: unknown
  /** Correo y contraseña. Lanza el error de la API (credenciales, demasiados intentos) para mostrarlo en el formulario. */
  entrar: (correo: string, password: string) => Promise<void>
  cambiarPassword: (actual: string, nueva: string) => Promise<void>
  salir: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

/**
 * Con `VITE_AUTH_ENABLED=true` se entra con correo y contraseña (la API emite la sesión); el token viaja en cada
 * petición y la API resuelve el rol. Sin ella, la API responde como la persona local y la app entra directo (solo
 * desarrollo).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const tokenRef = useRef<string | null>(null)
  const [token, setTokenState] = useState<string | null>(() => (tokenRef.current = AUTH_ENABLED ? leerSesion() : null))
  const [loginError, setLoginError] = useState<unknown>(null)

  const setToken = useCallback((t: string | null, expira?: string) => {
    tokenRef.current = t
    guardarSesion(t, expira)
    setTokenState(t)
  }, [])

  // Se registra antes de la primera petición (en el render inicial), no en un efecto.
  useState(() => configureAuth({
    getToken: async () => tokenRef.current,
    onUnauthorized: () => {
      if (tokenRef.current) {
        setToken(null)
        setLoginError(new ApiError(401, null, 'Tu sesión expiró o se cerró. Vuelve a iniciar sesión.'))
        qc.clear()
      }
    },
  }))

  const sesion = useSesion(!AUTH_ENABLED || !!token)

  const entrar = useCallback(async (correo: string, password: string) => {
    setLoginError(null)
    const s = await http.post<SesionToken>('/auth/login', { correo, password })
    qc.removeQueries({ queryKey: keys.sesion })
    setToken(s.access_token, s.expira)
  }, [qc, setToken])

  const cambiarPassword = useCallback(async (actual: string, nueva: string) => {
    const s = await http.post<SesionToken>('/auth/password', { actual, nueva })
    setToken(s.access_token, s.expira)
    await Promise.all([qc.invalidateQueries({ queryKey: keys.sesion }), qc.invalidateQueries({ queryKey: ['usuarios'] })])
  }, [qc, setToken])

  const salir = useCallback(async () => {
    setLoginError(null)
    setToken(null)
    qc.clear()
  }, [qc, setToken])

  const habilitada = !AUTH_ENABLED || !!token
  const estado: Estado =
    habilitada && sesion.isPending
      ? 'cargando'
      : habilitada && sesion.data ? 'autenticado' : 'anonimo'

  const value = useMemo(
    () => ({
      estado, sesion: habilitada ? sesion.data : undefined,
      error: loginError ?? (AUTH_ENABLED ? null : sesion.error), entrar, cambiarPassword, salir,
    }),
    [estado, habilitada, sesion.data, sesion.error, loginError, entrar, cambiarPassword, salir],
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
    const esAdmin = rol === 'Administrador'
    const gestionaEquipo = esAdmin || rol === 'Gerente'
    return {
      esAdmin,
      gestionaEquipo,
      veCostos: gestionaEquipo,
      gestionaDepartamento: (d: Departamento | null | undefined) =>
        esAdmin || (rol === 'Gerente' && (d == null || d === sesion?.departamento)),
      esYo: (id: number) => sesion?.id_usuario === id,
      puedeAsignar: (liderId: number) => gestionaEquipo || sesion?.id_usuario === liderId,
      /** Administrador o Gerente de ese departamento (mover proyectos ahí, editar su configuración). */
      gestionaDepartamentoProyecto: (d: string | null | undefined) =>
        esAdmin || (rol === 'Gerente' && !!d && d === sesion?.departamento),
      /** Administrador y líder: siempre. Un conjunto, solo ellos; los demás, también el Gerente de su
       * departamento (o cualquier Gerente si aún no tiene). */
      gestionaProyecto: (p: Pick<ProyectoBase, 'lider_id' | 'es_conjunto' | 'departamento'>) =>
        esAdmin || sesion?.id_usuario === p.lider_id
        || (!p.es_conjunto && rol === 'Gerente' && (p.departamento == null || p.departamento === sesion?.departamento)),
      /** Editar el proyecto, moverlo en su ciclo e iniciarlo: quien lo gestiona y, en un conjunto, también los Gerentes
       * de los departamentos que participan. */
      editaProyecto: (p: Pick<ProyectoBase, 'lider_id' | 'es_conjunto' | 'departamento'> & { subproyectos: Pick<ProyectoBase, 'departamento'>[] }) =>
        esAdmin || sesion?.id_usuario === p.lider_id
        || (rol === 'Gerente' && (p.es_conjunto
          ? p.subproyectos.some((s) => s.departamento === sesion?.departamento)
          : p.departamento == null || p.departamento === sesion?.departamento)),
    }
  }, [sesion])
}
