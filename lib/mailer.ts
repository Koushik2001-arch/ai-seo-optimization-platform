type LocalOtpRecord = {
  otp: string
  type: string
  expiresAt: number
}

const globalStore = globalThis as typeof globalThis & {
  __rankRiotLocalOtps?: Map<string, LocalOtpRecord>
}

const localOtpStore = globalStore.__rankRiotLocalOtps ?? new Map<string, LocalOtpRecord>()
globalStore.__rankRiotLocalOtps = localOtpStore

export function hasExternalMailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim())
}

export function getLocalOtpPreview(email: string): { otp: string; type: string; expiresAt: number } | null {
  if (process.env.NODE_ENV === 'production' || hasExternalMailConfigured()) {
    return null
  }
  const key = email.trim().toLowerCase()
  const entry = localOtpStore.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    localOtpStore.delete(key)
    return null
  }
  return entry
}

export async function sendOtpEmail(params: {
  email: string
  otp: string
  type: 'sign-in' | 'email-verification' | 'forget-password' | 'change-email'
}) {
  const email = params.email.trim().toLowerCase()
  const subject =
    params.type === 'email-verification'
      ? 'Verify your Rank Riot email'
      : params.type === 'forget-password'
        ? 'Your Rank Riot password reset code'
        : 'Your Rank Riot sign-in OTP code'

  const text = `Your Rank Riot verification code is ${params.otp}. It expires in 5 minutes.`

  const resendKey = process.env.RESEND_API_KEY?.trim()
  if (resendKey) {
    const from = process.env.MAIL_FROM?.trim() || 'Rank Riot <onboarding@resend.dev>'
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${resendKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject,
        text,
        html: `<div style="font-family:sans-serif;padding:24px;max-width:480px"><h2>${subject}</h2><p>Enter this 6-digit code to continue:</p><p style="font-size:28px;font-weight:800;letter-spacing:6px;background:#f4fae6;padding:14px 18px;border-radius:8px;display:inline-block">${params.otp}</p><p style="color:#666;font-size:12px">This code expires in 5 minutes.</p></div>`,
      }),
    })
    if (!res.ok) {
      const errText = await res.text().catch(() => 'Email delivery failed')
      throw new Error(`Failed to send OTP email: ${errText}`)
    }
    return
  }

  // Local development mail fallback
  localOtpStore.set(email, {
    otp: params.otp,
    type: params.type,
    expiresAt: Date.now() + 5 * 60 * 1000,
  })
  console.log(`\n[Rank Riot Local Mail] ${subject}\n  To: ${email}\n  OTP: ${params.otp}\n`)
}
