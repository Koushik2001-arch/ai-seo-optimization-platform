'use client'

import { useState } from 'react'

type FreeAuditResult = {
  scannedUrl: string
  score: number
  geoScore: number | null
  scoreBreakdown?: {
    seoScore: number
    geoScore: number | null
    localScore: number | null
    dimensions: Array<{
      id: string
      label: string
      score: number | null
      findings: number
    }>
  }
  pagesScanned: number
  maxPages?: number
  partial?: boolean
  totalIssues: number
  businessTypeHint: string
  topThreeProblems: Array<{
    findingId: string
    url: string
    title: string
    severity: string
    effort: string
    howToVerify: string
    recommendation: string
  }>
}

export default function FreeAuditPage() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<FreeAuditResult | null>(null)

  async function runAudit(e: React.FormEvent) {
    e.preventDefault()
    if (!url.trim()) return
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const res = await fetch('/api/tools/free-audit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not audit website.')
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Audit failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="max-w-3xl mx-auto px-6 py-12 space-y-6">
      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-lime-700">No Signup Required</span>
        <h1 className="text-3xl font-black tracking-tight">Free Website SEO &amp; Protection Audit</h1>
        <p className="text-sm text-neutral-600">
          Scan any public website to see its real SEO score and the top three problems to fix first.
        </p>
      </div>

      <form onSubmit={runAudit} className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://yourbusiness.com"
          className="flex-1 h-11 px-4 rounded-lg border border-neutral-300 bg-white text-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-11 px-6 rounded-lg bg-neutral-900 text-lime-300 font-bold text-sm hover:bg-neutral-800 disabled:opacity-60"
        >
          {loading ? 'Scanning...' : 'Run Free Audit'}
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-5 p-6 rounded-xl border border-neutral-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
            <div>
              <div className="text-xs text-neutral-500">Audited Website</div>
              <div className="font-bold text-neutral-900">{result.scannedUrl}</div>
              <div className="text-xs text-neutral-500 mt-0.5">
                Detected type: {result.businessTypeHint} · {result.pagesScanned} page(s) checked · {result.totalIssues} total issues
              </div>
            </div>
            <div className="flex items-center gap-6 text-right">
              <div>
                <div className="text-xs text-neutral-500">SEO Score</div>
                <div className="text-3xl font-black text-neutral-900">{result.score}/100</div>
              </div>
              {result.geoScore !== null && (
                <div>
                  <div className="text-xs text-neutral-500">AI Readiness</div>
                  <div className="text-3xl font-black text-lime-700">{result.geoScore}/100</div>
                </div>
              )}
            </div>
          </div>

          {result.scoreBreakdown && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {result.scoreBreakdown.dimensions.map((dim) => (
                <div key={dim.id} className="p-3 rounded-lg bg-neutral-50 border border-neutral-200">
                  <div className="text-[11px] font-bold text-neutral-500">{dim.label}</div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-lg font-black text-neutral-900">
                      {dim.score === null ? 'N/A' : `${dim.score}/100`}
                    </span>
                    <span className="text-[11px] text-neutral-500">{dim.findings} issue(s)</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            <strong>How this score is calculated:</strong> Rank Riot computes a deterministic weighted average of Technical (30%), On-page (35%), Performance (20%), and Structured Data (15%) across the {result.pagesScanned} crawled page(s) (AI Visibility &amp; Local are scored separately). Free Audit checks up to 3 pages, while your Workspace scan crawls up to 50 pages — so scores can differ from a full Workspace crawl or external tools like Semrush that use different page limits and check weights.
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-neutral-700">Top 3 Problems</h2>
            {result.topThreeProblems.length === 0 ? (
              <p className="text-sm text-green-700">No major issues found on the checked pages.</p>
            ) : (
              result.topThreeProblems.map((problem, idx) => (
                <div key={`${problem.findingId}-${idx}`} className="p-4 rounded-lg bg-neutral-50 border border-neutral-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-neutral-900">
                      {idx + 1}. {problem.title}
                    </span>
                    <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-neutral-200 text-neutral-800">
                      {problem.severity} · {problem.effort} effort
                    </span>
                  </div>
                  <p className="text-xs text-neutral-700">{problem.recommendation}</p>
                  <p className="text-xs text-neutral-500">Verify: {problem.howToVerify}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </main>
  )
}
