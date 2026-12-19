import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { buildAiReadinessReport, isPublicHttpHostname } from '@/lib/seo/ai-readiness'
import { fetchTextResource } from '@/lib/seo/scan'
import { requirePlanAccess } from '@/lib/user-plans'

async function safeFetchText(url: string, trustedHost: string): Promise<string | null> {
  try {
    const res = await fetchTextResource(new URL(url), trustedHost)
    if (res.status < 200 || res.status >= 300) return null
    return res.text.slice(0, 250_000)
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to check AI visibility.' }, { status: 401 })
  }
  const planError = await requirePlanAccess(session.user.id, 'pro')
  if (planError) return planError

  let body: { websiteUrl?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const rawUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl.trim() : ''
  if (!rawUrl) {
    return NextResponse.json({ error: 'Enter a website URL to check.' }, { status: 400 })
  }

  let parsed: URL
  try {
    parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`)
  } catch {
    return NextResponse.json({ error: 'Enter a valid http(s) website URL.' }, { status: 400 })
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !isPublicHttpHostname(parsed.hostname)) {
    return NextResponse.json({ error: 'Only public http(s) domains can be checked.' }, { status: 400 })
  }

  const origin = parsed.origin
  const [html, robotsText, llmsText, sitemapText] = await Promise.all([
    safeFetchText(parsed.toString(), parsed.hostname),
    safeFetchText(`${origin}/robots.txt`, parsed.hostname),
    safeFetchText(`${origin}/llms.txt`, parsed.hostname),
    safeFetchText(`${origin}/sitemap.xml`, parsed.hostname),
  ])

  if (html === null) {
    return NextResponse.json(
      { error: `Could not reach ${parsed.hostname}. Verify the website is online and publicly accessible.` },
      { status: 502 }
    )
  }

  const report = buildAiReadinessReport({
    websiteUrl: origin,
    hostname: parsed.hostname,
    robotsText,
    llmsText,
    sitemapText,
    html,
  })

  return NextResponse.json({ report })
}
