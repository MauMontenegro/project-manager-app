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
