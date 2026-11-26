import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoAiReviews, seoContentDrafts, seoProjects, seoScans, type SeoFinding } from '@/lib/db/schema'

function escapeHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!)
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(value)
}

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to download this fix pack.' }, { status: 401 })

  const scanId = new URL(request.url).searchParams.get('scanId')?.trim() ?? ''
  if (!scanId || scanId.length > 100) return NextResponse.json({ error: 'A valid scan ID is required.' }, { status: 400 })

  const [scan] = await db.select().from(seoScans)
    .where(and(eq(seoScans.id, scanId), eq(seoScans.userId, session.user.id)))
    .limit(1)
  if (!scan) return NextResponse.json({ error: 'That scan could not be found in your workspace.' }, { status: 404 })

  const [project] = await db.select({ websiteUrl: seoProjects.websiteUrl }).from(seoProjects)
    .where(and(eq(seoProjects.id, scan.projectId), eq(seoProjects.userId, session.user.id)))
    .limit(1)
  const [review] = await db.select().from(seoAiReviews)
    .where(and(eq(seoAiReviews.scanId, scan.id), eq(seoAiReviews.userId, session.user.id)))
    .limit(1)
  const drafts = await db.select().from(seoContentDrafts)
    .where(and(eq(seoContentDrafts.scanId, scan.id), eq(seoContentDrafts.userId, session.user.id)))

  const findings = (scan.findings as SeoFinding[]).map((finding) => `
    <article class="finding">
      <p class="eyebrow">${escapeHtml(finding.severity)} · ${escapeHtml(finding.category ?? 'on-page')}</p>
      <h3>${escapeHtml(finding.title)}</h3>
      <p class="url">${escapeHtml(finding.url)}${finding.element ? ` · ${escapeHtml(finding.element)}` : ''}</p>
      <h4>Observed evidence</h4><p>${escapeHtml(finding.evidence)}</p>
      <h4>Recommended next step</h4><p>${escapeHtml(finding.recommendation)}</p>
    </article>`).join('')

  const actionStages = review?.status === 'completed' ? review.stages.map((stage) => `
    <section class="stage"><h3>${escapeHtml(stage.title)}</h3><p>${escapeHtml(stage.summary)}</p><ul>${stage.actions.map((action) => `
      <li><strong>${escapeHtml(action.title)}</strong> <span class="status">${action.completed ? 'Marked complete in workspace' : 'Not yet marked complete'}</span><p>${escapeHtml(action.detail)}</p><p><strong>Expected outcome:</strong> ${escapeHtml(action.expectedOutcome)}</p></li>`).join('')}
    </ul></section>`).join('') : '<p class="empty">No completed AI action plan is saved for this scan yet.</p>'

  const contentDrafts = drafts.length ? drafts.map((draft) => `
    <article class="draft"><p class="eyebrow">${escapeHtml(draft.status)} · ${escapeHtml(draft.url)}</p>
      <h3>${escapeHtml(draft.seoTitle)}</h3>
      <h4>Meta description</h4><p>${escapeHtml(draft.metaDescription)}</p>
      <h4>Page heading (H1)</h4><p>${escapeHtml(draft.h1)}</p>
      <h4>Introduction</h4><p>${escapeHtml(draft.intro)}</p>
    </article>`).join('') : '<p class="empty">No content drafts are saved for this scan yet.</p>'

  const website = project?.websiteUrl ?? 'Saved website'
  const document = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>SEO Fix Pack · ${escapeHtml(website)}</title>
  <style>
    :root{color-scheme:light;--ink:#18201b;--muted:#647067;--line:#dfe5df;--accent:#b8f34b;--surface:#f7f9f6}
    *{box-sizing:border-box}body{margin:0;background:var(--surface);color:var(--ink);font:16px/1.6 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    main{max-width:900px;margin:0 auto;padding:48px 24px 80px}header{padding:32px;border:1px solid var(--line);border-radius:20px;background:#fff}
    h1{margin:8px 0;font-size:clamp(2rem,5vw,3.5rem);line-height:1.05;letter-spacing:-.05em}h2{margin:48px 0 14px;font-size:1.5rem;letter-spacing:-.03em}h3{margin:0 0 8px;font-size:1.15rem}h4{margin:18px 0 4px;font-size:.9rem}p{margin:8px 0}.eyebrow{text-transform:uppercase;font-size:.72rem;letter-spacing:.12em;font-weight:750;color:var(--muted)}
    .summary{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}.pill{padding:7px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:.9rem}.notice{margin:20px 0 0;padding:14px 16px;border-left:4px solid #88bd30;background:#f1f8e6;color:#344323}
    .finding,.draft,.stage{margin:12px 0;padding:22px;border:1px solid var(--line);border-radius:16px;background:#fff;break-inside:avoid}.url,.status,.empty{color:var(--muted)}.stage ul{padding-left:22px}.stage li{padding:12px 0;border-top:1px solid var(--line)}.status{display:inline-block;margin-left:8px;font-size:.82rem}
    @media print{body{background:#fff}main{max-width:none;padding:0}header,.finding,.draft,.stage{border-color:#bbb;box-shadow:none}.notice{background:#f3f3f3}}
  </style>
</head>
<body><main>
  <header><p class="eyebrow">Rank Riot · reviewed remediation pack</p><h1>${escapeHtml(website)}</h1>
    <p>Prepared from your saved scan on ${escapeHtml(formatDate(scan.createdAt))}. These are recommendations and workspace drafts for a human to review and apply; nothing has been published to your website.</p>
    <div class="summary"><span class="pill">SEO score: ${scan.score}/100</span><span class="pill">Pages checked: ${scan.pagesScanned}</span><span class="pill">Findings: ${(scan.findings as SeoFinding[]).length}</span></div>
    <p class="notice">Review every change against your site and business context before applying. A recommendation is not a guarantee of ranking or traffic results.</p>
  </header>
  <section><h2>AI action plan</h2>${actionStages}</section>
  <section><h2>Page content drafts</h2>${contentDrafts}</section>
  <section><h2>Scan findings and evidence</h2>${findings || '<p class="empty">No findings were recorded for this scan.</p>'}</section>
</main></body></html>`

  const filenameHost = (() => {
    try { return new URL(website).hostname.toLowerCase().replace(/[^a-z0-9.-]/g, '-').replace(/\.+/g, '-') }
    catch { return 'website' }
  })()
  const filename = `rank-riot-fix-pack-${filenameHost}-${scan.id.slice(0, 8)}.html`

  return new Response(document, {
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
