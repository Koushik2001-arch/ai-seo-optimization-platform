import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { buildAiReadinessReport, isPublicHttpHostname } from '@/lib/seo/ai-readiness'

async function safeFetchText(url: string, timeoutMs = 8000): Promise<string | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'user-agent': 'RankRiot-AI-Readiness-Checker/1.0 (+https://rankriot.app)',
        accept: 'text/html,text/plain,application/xml,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
      cache: 'no-store',
    })
    if (!res.ok) return null
    const text = await res.text()
    return text.slice(0, 250_000)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to check AI visibility.' }, { status: 401 })
  }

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
    safeFetchText(parsed.toString()),
    safeFetchText(`${origin}/robots.txt`),
    safeFetchText(`${origin}/llms.txt`),
    safeFetchText(`${origin}/sitemap.xml`),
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
