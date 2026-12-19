import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { generateWithFreeLlm, resolveFreeLlmProvider, type FreeLlmProvider } from '@/lib/ai/free-llm'
import { getConfirmedBusinessFacts } from '@/lib/business-facts'
import { runDeterministicGate, validateSecurityGuardrail } from '@/lib/seo/agent-pipeline'
import { classifyFixRisk } from '@/lib/seo/phase2'
import { summarizeRepositoryContext } from '@/lib/seo/repo-understanding'
import { requirePlanAccess } from '@/lib/user-plans'
import type { AgentChangeType, SeoFinding } from '@/lib/db/schema'

const GITHUB_API = 'https://api.github.com'

async function readGitHubFile(
  token: string,
  owner: string,
  repo: string,
  filePath: string,
  branch: string
): Promise<string | null> {
  const encoded = filePath.split('/').map(encodeURIComponent).join('/')
  const res = await fetch(
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encoded}?ref=${encodeURIComponent(branch)}`,
    {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
      },
      cache: 'no-store',
    }
  )
  if (!res.ok) return null
  const data = (await res.json()) as { content?: string }
  if (typeof data.content !== 'string') return null
  return Buffer.from(data.content.replace(/\s/g, ''), 'base64').toString('utf8')
}

async function readGitHubTree(
  token: string,
  owner: string,
  repo: string,
  branch: string,
): Promise<string[]> {
  try {
    const res = await fetch(
      `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      {
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${token}`,
          'x-github-api-version': '2022-11-28',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(8_000),
      },
    )
    if (!res.ok) return []
    const data = (await res.json()) as { tree?: Array<{ path?: string; type?: string }> }
    if (!Array.isArray(data.tree)) return []
    return data.tree
      .filter((item) => item.type === 'blob' && typeof item.path === 'string')
      .map((item) => item.path!)
      .slice(0, 200)
  } catch {
    return []
  }
}

async function callFreeAgentLlm(
  prompt: string,
  preferredProvider?: FreeLlmProvider,
  userApiKey?: string,
): Promise<{ provider: FreeLlmProvider; model: string; text: string } | null> {
  const resolved = resolveFreeLlmProvider({ preferredProvider, apiKey: userApiKey })
  if (!resolved) return null
  try {
    return await generateWithFreeLlm(prompt, {
      preferredProvider,
      apiKey: userApiKey,
      timeoutMs: 25_000,
    })
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to run the AI agent pipeline.' }, { status: 401 })
  }
  const planError = await requirePlanAccess(session.user.id, 'pro_max')
  if (planError) return planError

  try {
    const body = (await request.json()) as Record<string, unknown>
    const scanId = String(body.scanId || `scan-${Date.now()}`)
    const baselineScore = Number(body.baselineScore ?? 45)
    const findings = Array.isArray(body.findings) ? (body.findings as SeoFinding[]) : []
    const websiteUrl = String(body.websiteUrl || '').trim()
    if (!websiteUrl) {
      return NextResponse.json({ error: 'websiteUrl is required.' }, { status: 400 })
    }

    const owner = typeof body.repositoryOwner === 'string' ? body.repositoryOwner.trim() : ''
    const repo = typeof body.repositoryName === 'string' ? body.repositoryName.trim() : ''
    const baseBranch = typeof body.baseBranch === 'string' && body.baseBranch.trim() ? body.baseBranch.trim() : 'main'
    const githubToken = typeof body.githubToken === 'string' ? body.githubToken.trim() : ''
    const apiKey =
      typeof body.apiKey === 'string'
        ? body.apiKey.trim()
        : typeof body.geminiApiKey === 'string'
          ? body.geminiApiKey.trim()
          : ''
    const preferredProvider =
      body.provider === 'groq' || body.provider === 'nvidia' || body.provider === 'gemini'
        ? (body.provider as FreeLlmProvider)
        : undefined

    const confirmedFacts = await getConfirmedBusinessFacts(session.user.id)
    const openIssues = findings.filter((f) => f.severity !== 'good')
    const cleanOrigin = websiteUrl.replace(/\/+$/, '')

    const repoFiles: Record<string, string> = {}
    let treePaths: string[] = []
    if (owner && repo && githubToken) {
      const candidateFiles = [
        'README.md',
        'readme.md',
        'package.json',
        'index.html',
        'public/robots.txt',
        'public/llms.txt',
        'public/sitemap.xml',
        'public/ai-schema.json',
        'app/layout.tsx',
        'src/app/layout.tsx',
        'app/page.tsx',
      ]
      const [fetchedFiles, fetchedTree] = await Promise.all([
        Promise.all(
          candidateFiles.map(async (candidate) => ({
            candidate,
            content: await readGitHubFile(githubToken, owner, repo, candidate, baseBranch),
          })),
        ),
        readGitHubTree(githubToken, owner, repo, baseBranch),
      ])
      for (const { candidate, content } of fetchedFiles) {
        if (content !== null) repoFiles[candidate] = content
      }
      treePaths = fetchedTree
    }

    const repoSummary = summarizeRepositoryContext(repoFiles, treePaths, cleanOrigin)

    const changes: Array<{
      id: string
      filePath: string
      changeType: AgentChangeType
      diff: string
      content: string
      reason: string
      expectedEffect: string
      risk: 'low risk' | 'needs developer review'
      riskReason: string
      status: 'pending'
    }> = []

    // 1. Try free-tier LLM (Groq, NVIDIA NIM, or Gemini) with README / codebase understanding & confirmed business facts
    const aiRes = await callFreeAgentLlm(
      [
        'You are an AI SEO & GEO Fixer Agent.',
        'Generate full-file SEO & GEO fixes grounded ONLY in repoSummary, openIssues, repoFiles, and confirmedBusinessFacts.',
        'If README.md was missing, use repoSummary (inferred from codebase) to understand what the project does and generate accurate SEO (robots.txt, sitemap.xml, metadata) and GEO (llms.txt, JSON-LD schema) files.',
        'Never invent social links, phone numbers, or addresses. Return ONLY a valid JSON array.',
        JSON.stringify({
          websiteUrl: cleanOrigin,
          repoSummary,
          openIssues: openIssues.slice(0, 10),
          confirmedBusinessFacts: confirmedFacts,
          repoFiles: Object.fromEntries(Object.entries(repoFiles).map(([k, v]) => [k, v.slice(0, 3000)])),
          outputFormat: 'JSON array of { filePath, changeType ("meta"|"robots"|"schema"|"content"), content, reason, expectedEffect }',
        }),
      ].join('\n'),
      preferredProvider,
      apiKey,
    )

    if (aiRes?.text) {
      try {
        const jsonMatch = aiRes.text.match(/\[[\s\S]*\]/)
        const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : aiRes.text) as Array<Record<string, unknown>>
        if (Array.isArray(parsed)) {
          parsed.forEach((item, idx) => {
            const filePath = typeof item.filePath === 'string' ? item.filePath.replace(/^\/+/, '').trim() : ''
            const content = typeof item.content === 'string' ? item.content : ''
            if (!filePath || !content.trim() || !validateSecurityGuardrail(filePath)) return
            const changeType = (['meta', 'robots', 'schema', 'content'].includes(String(item.changeType))
              ? item.changeType
              : 'content') as AgentChangeType
            const riskInfo = classifyFixRisk(filePath, changeType)
            changes.push({
              id: `chg-real-${idx + 1}`,
              filePath,
              changeType,
              diff: content,
              content,
              reason: typeof item.reason === 'string' ? item.reason : 'Evidence-based SEO update',
              expectedEffect: typeof item.expectedEffect === 'string' ? item.expectedEffect : 'Addresses open scan issue',
              risk: riskInfo.risk,
              riskReason: riskInfo.reason,
              status: 'pending',
            })
          })
        }
      } catch {
        // Fall through to deterministic real generator
      }
    }

    // 2. Deterministic SEO & GEO fallback grounded in repoSummary (README or inferred codebase) + confirmed facts
    if (!changes.length) {
      const publicPrefix = repoSummary.missingSeoGeoFiles.some((f) => f.startsWith('public/')) ? 'public/' : ''
      const existingRobots = repoFiles[`${publicPrefix}robots.txt`] ?? repoFiles['public/robots.txt'] ?? ''
      const needsRobots = openIssues.some((f) => /robots|crawlers/i.test(f.id)) || !existingRobots
      if (needsRobots) {
        const robotsPath = `${publicPrefix}robots.txt`
        const robotsContent = [
          existingRobots ? existingRobots.trim() : 'User-agent: *\nAllow: /\nDisallow: /admin/',
          '',
          '# AI Search Crawlers (GEO)',
          'User-agent: OAI-SearchBot',
          'Allow: /',
          '',
          'User-agent: GPTBot',
          'Allow: /',
          '',
          'User-agent: PerplexityBot',
          'Allow: /',
          '',
          'User-agent: Google-Extended',
          'Allow: /',
          '',
          `Sitemap: ${cleanOrigin}/sitemap.xml`,
          '',
        ].join('\n')
        const riskInfo = classifyFixRisk(robotsPath, 'robots')
        changes.push({
          id: 'chg-real-robots',
          filePath: robotsPath,
          changeType: 'robots',
          diff: robotsContent,
          content: robotsContent,
          reason: 'Permit search & AI crawlers and declare sitemap.xml based on repository & scan findings.',
          expectedEffect: 'Enables Google & AI search discovery in robots.txt',
          risk: riskInfo.risk,
          riskReason: riskInfo.reason,
          status: 'pending',
        })
      }

      if (!repoFiles[`${publicPrefix}llms.txt`] && !repoFiles['public/llms.txt']) {
        const llmsPath = `${publicPrefix}llms.txt`
        const llmsContent = [
          `# ${confirmedFacts?.businessName || repoSummary.projectName}`,
          '',
          `> ${repoSummary.description}`,
          '',
          `## Website`,
          `- Primary URL: ${cleanOrigin}`,
          `- Detected Stack: ${repoSummary.framework}`,
          `- Sitemap: ${cleanOrigin}/sitemap.xml`,
          '',
        ].join('\n')
        const riskInfo = classifyFixRisk(llmsPath, 'content')
        changes.push({
          id: 'chg-real-llms',
          filePath: llmsPath,
          changeType: 'content',
          diff: llmsContent,
          content: llmsContent,
          reason: `Auto-generated llms.txt from ${repoSummary.source === 'readme' ? 'README.md' : 'codebase inspection'} for AI answer engines (GEO).`,
          expectedEffect: 'Provides structured plain-text context to ChatGPT, Perplexity, Claude, and Gemini',
          risk: riskInfo.risk,
          riskReason: riskInfo.reason,
          status: 'pending',
        })
      }

      if (!repoFiles[`${publicPrefix}sitemap.xml`] && !repoFiles['public/sitemap.xml']) {
        const sitemapPath = `${publicPrefix}sitemap.xml`
        const today = new Date().toISOString().slice(0, 10)
        const sitemapContent = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          '  <url>',
          `    <loc>${cleanOrigin}/</loc>`,
          `    <lastmod>${today}</lastmod>`,
          '    <changefreq>weekly</changefreq>',
          '    <priority>1.0</priority>',
          '  </url>',
          '</urlset>',
          '',
        ].join('\n')
        const riskInfo = classifyFixRisk(sitemapPath, 'content')
        changes.push({
          id: 'chg-real-sitemap',
          filePath: sitemapPath,
          changeType: 'content',
          diff: sitemapContent,
          content: sitemapContent,
          reason: 'Create XML sitemap so search crawlers index the primary public pages.',
          expectedEffect: 'Improves crawlability and indexation coverage',
          risk: riskInfo.risk,
          riskReason: riskInfo.reason,
          status: 'pending',
        })
      }

      const entityName = confirmedFacts?.businessName || repoSummary.projectName
      if (entityName) {
        const schemaPath = `${publicPrefix}ai-schema.json`
        const schemaObj: Record<string, unknown> = {
          '@context': 'https://schema.org',
          '@type': confirmedFacts?.businessName ? 'Organization' : 'WebSite',
          name: entityName,
          url: cleanOrigin,
          description: repoSummary.description,
          ...(confirmedFacts?.phone ? { telephone: confirmedFacts.phone } : {}),
          ...(confirmedFacts?.email ? { email: confirmedFacts.email } : {}),
          ...(confirmedFacts?.address ? { address: confirmedFacts.address } : {}),
          ...(confirmedFacts?.socialLinks?.length ? { sameAs: confirmedFacts.socialLinks } : {}),
        }
        const schemaContent = `${JSON.stringify(schemaObj, null, 2)}\n`
        const riskInfo = classifyFixRisk(schemaPath, 'schema')
        changes.push({
          id: 'chg-real-schema',
          filePath: schemaPath,
          changeType: 'schema',
          diff: schemaContent,
          content: schemaContent,
          reason: `JSON-LD structured data grounded in ${confirmedFacts?.businessName ? 'owner-confirmed business facts' : 'repository summary'}.`,
          expectedEffect: 'Adds verified entity structured data for Google & AI engines',
          risk: riskInfo.risk,
          riskReason: riskInfo.reason,
          status: 'pending',
        })
      }
    }

    const projectedScore = Math.min(100, baselineScore + (changes.length ? 8 : 0))
    const gate = runDeterministicGate(changes, baselineScore, projectedScore)

    return NextResponse.json({
      mode: aiRes ? `real-${aiRes.provider}-free-tier` : 'real-deterministic',
      llmProvider: aiRes ? `${aiRes.provider} (${aiRes.model})` : null,
      repoSummary,
      repoFilesRead: Object.keys(repoFiles),
      run: {
        id: `run-${Date.now()}`,
        scanId,
        status: gate.passed ? 'completed' : 'rejected',
        totalRounds: 1,
        totalCostCents: 0,
        baselineScore,
        projectedScore: gate.passed ? projectedScore : baselineScore,
        createdAt: new Date().toISOString(),
      },
      rounds: [
        {
          roundNumber: 1,
          fixerLog: `Understood project via ${repoSummary.source} (${repoSummary.framework}). Generated ${changes.length} SEO & GEO change(s) from ${openIssues.length} open finding(s) and ${Object.keys(repoFiles).length} repository file(s).`,
          strategistLog: confirmedFacts?.businessName
            ? `Grounded in confirmed business facts for "${confirmedFacts.businessName}".`
            : `Grounded in repository summary for "${repoSummary.projectName}".`,
          deterministicGatePassed: gate.passed,
          deterministicNotes: `${gate.notes} (Note: no repository build ran in this environment; run your own build before merging.)`,
          rubricReviewPassed: gate.passed,
          rubricVerdict: gate.passed ? 'Ready for owner diff review.' : (gate.rejectionReason || 'Rejected by deterministic gate.'),
          rejectionReason: gate.rejectionReason,
        },
      ],
      changes,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to execute agent pipeline.' },
      { status: 500 }
    )
  }
}
