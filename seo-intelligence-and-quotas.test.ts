import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkKeywordQuota, checkPromptQuota, checkWebsiteQuota } from './lib/plans.ts'
import { resolveFreeLlmProvider } from './lib/ai/free-llm.ts'
import { pageSpeedFindings, parsePageSpeedResponse } from './lib/seo/pagespeed.ts'
import { detectSpaShell } from './lib/seo/spa.ts'
import { parseGitHubRepoUrl, summarizeRepositoryContext } from './lib/seo/repo-understanding.ts'
import { analyzeKeywordCannibalization, calculateSeoShareOfVoice } from './lib/seo/keyword-intelligence.ts'

describe('plan quota enforcement helpers', () => {
  it('enforces website count limits per plan while allowing re-scans of existing sites', () => {
    const freeNew = checkWebsiteQuota('free', 1, false)
    assert.equal(freeNew.allowed, false)
    assert.equal(freeNew.limit, 1)

    const freeExisting = checkWebsiteQuota('free', 1, true)
    assert.equal(freeExisting.allowed, true)

    const proNew = checkWebsiteQuota('pro', 4, false)
    assert.equal(proNew.allowed, true)
    assert.equal(proNew.limit, 5)

    const proMaxFull = checkWebsiteQuota('pro_max', 15, false)
    assert.equal(proMaxFull.allowed, false)
    assert.equal(proMaxFull.limit, 15)
  })

  it('enforces daily keyword and AI prompt quotas across Free, Pro, and Pro Max', () => {
    assert.equal(checkKeywordQuota('free', 25).allowed, true)
    assert.equal(checkKeywordQuota('free', 26).allowed, false)
    assert.equal(checkKeywordQuota('pro', 500).allowed, true)
    assert.equal(checkKeywordQuota('pro_max', 1500).allowed, true)

    assert.equal(checkPromptQuota('free', 0).allowed, false)
    assert.equal(checkPromptQuota('pro', 49).allowed, true)
    assert.equal(checkPromptQuota('pro', 50).allowed, false)
    assert.equal(checkPromptQuota('pro_max', 99).allowed, true)
  })
})

describe('PageSpeed Insights parser and Core Web Vitals findings', () => {
  it('extracts mobile performance score and Core Web Vitals from PSI JSON', () => {
    const parsed = parsePageSpeedResponse({
      lighthouseResult: {
        categories: { performance: { score: 0.68 } },
        audits: {
          'largest-contentful-paint': { numericValue: 3200 },
          'cumulative-layout-shift': { numericValue: 0.145 },
          'interaction-to-next-paint': { numericValue: 180 },
          'first-contentful-paint': { numericValue: 1500 },
        },
      },
    })

    assert.ok(parsed)
    assert.equal(parsed.performanceScore, 68)
    assert.equal(parsed.lcpMs, 3200)
    assert.equal(parsed.cls, 0.145)
    assert.equal(parsed.inpMs, 180)

    const findings = pageSpeedFindings('https://example.com/', parsed)
    assert.equal(findings.some((f) => f.id === 'psi-performance-fair' && f.severity === 'medium'), true)
    assert.equal(findings.some((f) => f.id === 'psi-lcp-slow' && f.severity === 'medium'), true)
    assert.equal(findings.some((f) => f.id === 'psi-cls-high' && f.severity === 'medium'), true)
  })
})

describe('keyword cannibalization and SEO share of voice', () => {
  it('detects competing URLs for the same query and ranks by impressions', () => {
    const issues = analyzeKeywordCannibalization([
      { query: 'seo audit tool', page: 'https://example.com/seo-audit', clicks: 40, impressions: 600, position: 5 },
      { query: 'seo audit tool', page: 'https://example.com/blog/free-audit', clicks: 25, impressions: 400, position: 7 },
      { query: 'unique query', page: 'https://example.com/unique', clicks: 10, impressions: 200, position: 3 },
    ])

    assert.equal(issues.length, 1)
    assert.equal(issues[0].query, 'seo audit tool')
    assert.equal(issues[0].severity, 'high')
    assert.equal(issues[0].primaryUrl, 'https://example.com/seo-audit')
    assert.equal(issues[0].competingUrls.length, 2)
  })

  it('computes normalized SEO share of voice percentages', () => {
    const report = calculateSeoShareOfVoice(
      [
        { domain: 'www.example.com', impressions: 1000, clicks: 120, avgPosition: 4, trackedKeywords: 50 },
        { domain: 'competitor.com', impressions: 2000, clicks: 300, avgPosition: 3, trackedKeywords: 80 },
      ],
      'example.com',
    )

    assert.equal(report.targetDomain, 'example.com')
    assert.equal(report.entries.length, 2)
    const sum = Number((report.entries[0].sharePct + report.entries[1].sharePct).toFixed(1))
    assert.ok(Math.abs(sum - 100) <= 0.2)
    assert.ok(report.targetSharePct > 0 && report.targetSharePct < 50)
  })
})

describe('SPA shell detection and free LLM provider resolution', () => {
  it('flags empty client-side SPA shells with low word count', () => {
    const spa = detectSpaShell('<html><body><div id="root"></div><script src="/app.js"></script></body></html>', 12)
    assert.equal(spa.isSpaShell, true)
    assert.equal(spa.frameworkHint, 'Client-rendered SPA shell')

    const ssr = detectSpaShell('<html><body><main><h1>Full SSR Content</h1></main></body></html>', 250)
    assert.equal(ssr.isSpaShell, false)
  })

  it('resolves preferred free LLM provider when key is supplied', () => {
    const groq = resolveFreeLlmProvider({ preferredProvider: 'groq', apiKey: 'gsk_test' })
    assert.deepEqual(groq, { provider: 'groq', apiKey: 'gsk_test' })

    const nvidia = resolveFreeLlmProvider({ preferredProvider: 'nvidia', apiKey: 'nvapi_test' })
    assert.deepEqual(nvidia, { provider: 'nvidia', apiKey: 'nvapi_test' })
  })
})

describe('repository understanding with and without README.md', () => {
  it('parses GitHub repository URLs and reads README.md when present', () => {
    const parsed = parseGitHubRepoUrl('https://github.com/acme/my-shop.git')
    assert.deepEqual(parsed, { owner: 'acme', repo: 'my-shop' })

    const summary = summarizeRepositoryContext(
      {
        'README.md': '# Acme Shop\n\nHandcrafted leather goods shipped worldwide.',
        'package.json': JSON.stringify({ name: 'acme-shop', dependencies: { next: '16.0.0' } }),
      },
      ['README.md', 'package.json', 'app/layout.tsx'],
      'https://acmeshop.com',
    )

    assert.equal(summary.source, 'readme')
    assert.equal(summary.projectName, 'Acme Shop')
    assert.equal(summary.framework, 'Next.js')
    assert.ok(summary.missingSeoGeoFiles.includes('public/llms.txt'))
    assert.ok(summary.missingSeoGeoFiles.includes('public/robots.txt'))
  })

  it('infers project purpose from codebase tree and package.json when README.md is missing', () => {
    const summary = summarizeRepositoryContext(
      {
        'package.json': JSON.stringify({ name: 'dental-clinic-web', description: 'Modern dental care booking site', dependencies: { vite: '5.0.0', react: '19.0.0' } }),
      },
      ['package.json', 'index.html', 'src/App.tsx'],
      'https://dentalcare.in',
    )

    assert.equal(summary.source, 'codebase-inferred')
    assert.equal(summary.projectName, 'dental-clinic-web')
    assert.equal(summary.framework, 'React / Vite')
    assert.equal(summary.description, 'Modern dental care booking site')
    assert.ok(summary.missingSeoGeoFiles.includes('public/llms.txt'))
  })
})
