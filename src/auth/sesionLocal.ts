/** Sesión iniciada con correo y contraseña: el token que emite la API, guardado en este navegador hasta que expira. */
const CLAVE = 'pm.sesion'

export function leerSesion(): string | null {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as { token: string; expira: string } | null
    if (s && new Date(s.expira).getTime() > Date.now()) return s.token
    localStorage.removeItem(CLAVE)
  } catch { /* almacenamiento bloqueado: la sesión dura lo que la pestaña */ }
  return null
}

/** «Ver como» del Administrador: por pestaña, para que recargar no lo saque de la vista. */
const CLAVE_VER_COMO = 'pm.verComo'

export function leerVerComo(): number | null {
  try { return Number(sessionStorage.getItem(CLAVE_VER_COMO)) || null } catch { return null }
}

export function guardarVerComo(id: number | null) {
  try {
    if (id) sessionStorage.setItem(CLAVE_VER_COMO, String(id))
    else sessionStorage.removeItem(CLAVE_VER_COMO)
  } catch { /* almacenamiento bloqueado: la vista dura lo que la página */ }
}

export function guardarSesion(token: string | null, expira?: string) {
  try {
    if (token && expira) localStorage.setItem(CLAVE, JSON.stringify({ token, expira }))
    else localStorage.removeItem(CLAVE)
  } catch { /* idem */ }
}
