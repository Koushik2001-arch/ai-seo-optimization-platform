import { NextResponse } from 'next/server'
import { getLocalOtpPreview, hasExternalMailConfigured } from '@/lib/mailer'

export async function GET(request: Request) {
  if (process.env.NODE_ENV === 'production' || hasExternalMailConfigured()) {
    return NextResponse.json({ available: false }, { status: 404 })
  }

  const email = new URL(request.url).searchParams.get('email')?.trim() ?? ''
  if (!email) {
    return NextResponse.json({ available: true, otp: null })
  }

  const record = getLocalOtpPreview(email)
  return NextResponse.json({
    available: true,
    otp: record?.otp ?? null,
    expiresAt: record?.expiresAt ?? null,
  })
}
