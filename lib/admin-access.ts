import 'server-only'

import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@/lib/auth'

export async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })

  if (!session?.user) redirect('/sign-in')

  const allowedEmails = new Set(
    (process.env.ADMIN_EMAILS ?? '')
      .split(/[\n,]/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  )

  if (!allowedEmails.has(session.user.email.trim().toLowerCase())) notFound()

  return session.user
}
