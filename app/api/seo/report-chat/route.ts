import { and, eq } from 'drizzle-orm'
import { generateText } from 'ai'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoScans, type SeoFinding } from '@/lib/db/schema'
import { getConfirmedBusinessFacts } from '@/lib/business-facts'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to chat about your SEO report.' }, { status: 401 })
  }

  let body: { scanId?: unknown; question?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const scanId = typeof body.scanId === 'string' ? body.scanId.trim() : ''
  const question = typeof body.question === 'string' ? body.question.trim() : ''
  if (!scanId || !question || question.length > 500) {
    return NextResponse.json({ error: 'Provide a scanId and a question under 500 characters.' }, { status: 400 })
  }

  const [scan] = await db
    .select()
    .from(seoScans)
    .where(and(eq(seoScans.id, scanId), eq(seoScans.userId, session.user.id)))
    .limit(1)
  if (!scan) {
    return NextResponse.json({ error: 'Scan not found in your workspace.' }, { status: 404 })
  }

  const facts = await getConfirmedBusinessFacts(session.user.id)
  const findings = (scan.findings as SeoFinding[]).filter((f) => f.severity !== 'good').slice(0, 15)

  try {
    const { text } = await generateText({
      model: process.env.AI_TEXT_MODEL?.trim() || 'google/gemini-2.5-flash',
      instructions:
        'You are Rank Riot. Answer the user question in plain, practical language using only the provided scan findings and confirmed business facts. Do not invent facts or promise search rankings.',
      prompt: JSON.stringify({
        score: scan.score,
        pagesScanned: scan.pagesScanned,
        topFindings: findings.map((f) => ({ title: f.title, severity: f.severity, url: f.url, recommendation: f.recommendation })),
        confirmedBusinessFacts: facts,
        question,
      }),
    })
    return NextResponse.json({ answer: text })
  } catch {
    return NextResponse.json({
      answer: `Your scan scored ${scan.score}/100 across ${scan.pagesScanned} page(s) with ${findings.length} open issue(s). Top priority: ${findings[0]?.title ?? 'No critical issues found'}.`,
      fallback: true,
    })
  }
}
