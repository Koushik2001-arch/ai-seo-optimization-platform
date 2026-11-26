import 'server-only'

import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { isAllowedAdminEmail } from '@/lib/admin-access-policy'

export async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })

  if (!session?.user) redirect('/sign-in')

  if (!isAllowedAdminEmail(session.user.email, session.user.emailVerified, process.env.ADMIN_EMAILS ?? '')) notFound()

  return session.user
}
