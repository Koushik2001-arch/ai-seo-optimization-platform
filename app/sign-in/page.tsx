import Link from 'next/link'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { AuthForm } from '@/components/auth-form'
import { auth } from '@/lib/auth'
import '../auth.css'

export default async function SignInPage() {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null)
  if (session?.user) redirect('/dashboard')

  return (
    <main className="auth-page">
      <a className="wordmark auth-brand" href="/" aria-label="Rank Riot home"><span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span></a>
      <section className="auth-card">
        <span className="panel-kicker">WELCOME BACK</span>
        <h1>Back to the work.</h1>
        <p>Sign in to review your real site scans and next steps.</p>
        <AuthForm mode="sign-in" googleEnabled={Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)} />
        <p className="auth-switch">New to Rank Riot? <Link href="/sign-up">Create an account</Link></p>
      </section>
    </main>
  )
}
