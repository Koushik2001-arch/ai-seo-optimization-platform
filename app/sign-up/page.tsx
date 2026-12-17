import Link from 'next/link'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { AuthForm } from '@/components/auth-form'
import { auth } from '@/lib/auth'
import '../auth.css'

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ url?: string; next?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null)
  if (session?.user) redirect('/dashboard')
  const params = await searchParams
  const scanUrl = typeof params.url === 'string' ? params.url.slice(0, 2048) : ''
  const safeNext = typeof params.next === 'string' && params.next.startsWith('/dashboard') && !params.next.startsWith('//')
    ? params.next
    : '/dashboard'
  const callbackURL = scanUrl ? `/dashboard?url=${encodeURIComponent(scanUrl)}` : safeNext

  return (
    <main className="auth-page">
      <a className="wordmark auth-brand" href="/" aria-label="Rank Riot home"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></a>
      <section className="auth-card">
        <span className="panel-kicker">YOUR WORKSPACE STARTS HERE</span>
        <h1>Make it real.</h1>
        <p>Create your account to run live website checks and keep your reports in one place.</p>
        <AuthForm mode="sign-up" callbackURL={callbackURL} googleEnabled={Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)} />
        <p className="auth-switch">Already have an account? <Link href="/sign-in">Sign in</Link></p>
      </section>
    </main>
  )
}
