import 'server-only'

import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { isAllowedAdminEmail } from '@/lib/admin-access-policy'

export async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })

  if (!session?.user) redirect('/sign-in')

  const configured = process.env.ADMIN_EMAILS ?? ''
  const isAllowed =
    isAllowedAdminEmail(session.user.email, session.user.emailVerified, configured) ||
    (process.env.NODE_ENV !== 'production' &&
      isAllowedAdminEmail(session.user.email, true, configured))

  if (!isAllowed) notFound()

  return session.user
}
