export function isAllowedAdminEmail(email: string, emailVerified: boolean, configuredEmails: string) {
  if (!emailVerified) return false

  const allowedEmails = new Set(
    configuredEmails
      .split(/[\n,]/)
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  )

  return allowedEmails.has(email.trim().toLowerCase())
}
