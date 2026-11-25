import { useState, type ReactNode } from 'react'
import { LogIn, LogOut, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { FormError } from '@/components/ui/Feedback'

/** Marco común de las pantallas sin sesión. */
function Marco({ titulo, subtitulo, children }: { titulo: string; subtitulo: string; children: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-bg px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />
      <div className="animate-pop-in relative w-full max-w-sm rounded-2xl border border-border bg-surface p-8 shadow-xl">
        <div className="mb-7 flex flex-col items-center text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-brand text-lg font-bold text-brand-fg">P</span>
          <h1 className="text-xl font-semibold tracking-tight text-fg">{titulo}</h1>
          <p className="mt-1 text-sm text-muted">{subtitulo}</p>
        </div>
        {children}
      </div>
    </main>
  )
}

export default function Login() {
  const { entrar, error } = useAuth()
  const [enviando, setEnviando] = useState(false)

  const ir = async () => {
    setEnviando(true)
    try {
      await entrar()
    } finally {
      // Si Auth0 redirige, la página se va; si no (bloqueado, sin red), el botón vuelve a quedar disponible.
      setEnviando(false)
    }
  }

  return (
    <Marco titulo="Gestión de proyectos DTI" subtitulo="Inicia sesión con tu cuenta corporativa de Petroil.">
      <FormError error={error} />
      <Button variant="primary" className="h-11 w-full" loading={enviando} icon={<LogIn className="size-4" />} onClick={() => void ir()}>
        Entrar con tu cuenta de Petroil
      </Button>
      <p className="mt-3 text-center text-xs text-muted">Usa tu correo o tu número de empleado.</p>
      <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-muted">
        <ShieldCheck className="size-3.5" aria-hidden /> El acceso depende de tu rol en el Equipo.
      </p>
    </Marco>
  )
}

/** La cuenta corporativa es válida pero no corresponde a nadie activo del Equipo. */
export function SinAcceso() {
  const { error, salir } = useAuth()
  const mensaje = error instanceof Error ? error.message : 'No tienes acceso a este sistema.'
  return (
    <Marco titulo="Sin acceso" subtitulo="Tu cuenta de Petroil no está registrada en el Equipo de la DTI.">
      <p className="rounded-lg border border-border bg-surface-2/40 p-3 text-sm text-fg">{mensaje}</p>
      <Button variant="ghost" className="mt-5 w-full" icon={<LogOut className="size-4" />} onClick={() => void salir()}>
        Salir y entrar con otra cuenta
      </Button>
    </Marco>
  )
}
