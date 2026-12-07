import Link from 'next/link'

export default function NotFound() {
  return (
    <div>
      <h1 className="font-display text-3xl font-semibold tracking-tight">No encontramos esta página</h1>
      <p className="mt-2 text-ink-soft">
        Puede que la oportunidad no exista o que el enlace esté mal escrito.{' '}
        <Link href="/pipeline" className="text-accent underline underline-offset-2">Ir al Pipeline</Link>
      </p>
    </div>
  )
}
