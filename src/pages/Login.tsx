import { useState, type ReactNode } from 'react'
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/Button'
import { FormError } from '@/components/ui/Feedback'
import { TextField } from '@/components/ui/Field'
import { PasswordField } from '@/components/ui/PasswordField'
import { CambiarPasswordForm } from '@/features/usuarios/CambiarPasswordForm'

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
  const [correo, setCorreo] = useState('')
  const [password, setPassword] = useState('')
  const [intentado, setIntentado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [errorForm, setErrorForm] = useState<unknown>(null)

  const errores = {
    correo: intentado && !/^\S+@\S+\.\S+$/.test(correo.trim()) ? 'Escribe tu correo corporativo' : undefined,
    password: intentado && !password ? 'Escribe tu contraseña' : undefined,
  }

  const enviar = async () => {
    setIntentado(true)
    if (!/^\S+@\S+\.\S+$/.test(correo.trim()) || !password) return
    setEnviando(true)
    setErrorForm(null)
    try {
      await entrar(correo.trim().toLowerCase(), password)
    } catch (e) {
      setErrorForm(e)
      setPassword('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Marco titulo="Gestión de proyectos DTI" subtitulo="Inicia sesión con tu cuenta corporativa.">
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
        <TextField label="Correo" type="email" name="username" autoComplete="username" inputMode="email" autoCapitalize="none"
          autoFocus placeholder="nombre@petroil.com.mx" value={correo} onChange={(e) => setCorreo(e.target.value)} error={errores.correo} />
        <PasswordField label="Contraseña" name="password" autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} error={errores.password} />
        <FormError error={errorForm ?? error} />
        <Button type="submit" variant="primary" className="h-11 w-full" loading={enviando}>Iniciar sesión</Button>
      </form>
      <p className="mt-3 text-center text-xs text-muted">
        ¿Olvidaste tu contraseña o aún no tienes una? Pide a tu gerente o al administrador una contraseña temporal.
      </p>
      <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-muted">
        <ShieldCheck className="size-3.5" aria-hidden /> El acceso depende de tu rol en el Equipo.
      </p>
    </Marco>
  )
}

/** Tras entrar con una contraseña temporal: hay que elegir una propia antes de usar la app (la API también lo exige). */
export function CambiarPasswordTemporal() {
  const { sesion, salir } = useAuth()
  const [pendiente, setPendiente] = useState(false)
  return (
    <Marco titulo="Crea tu contraseña" subtitulo={`Hola, ${sesion?.nombre.split(' ')[0] ?? ''}. Entraste con una contraseña temporal; elige una propia para continuar.`}>
      <CambiarPasswordForm id="cambiar-temporal" onListo={() => {}} onPendiente={setPendiente} />
      <Button type="submit" form="cambiar-temporal" variant="primary" className="mt-5 h-11 w-full" loading={pendiente}
        icon={<KeyRound className="size-4" />}>Guardar y continuar</Button>
      <Button variant="ghost" className="mt-2 w-full" icon={<LogOut className="size-4" />} onClick={() => void salir()}>Salir</Button>
    </Marco>
  )
}
