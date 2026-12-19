'use client'

import { useState } from 'react'
import { AlertTriangle, BarChart3, Loader2, Sparkles, TrendingUp } from 'lucide-react'
import type { CannibalizationIssue, ShareOfVoiceReport } from '@/lib/seo/keyword-intelligence'
import type { LlmKeywordInsight, OpenPageRankResult } from '@/lib/seo/backlinks'

type IntelligenceResponse = {
  cannibalization: CannibalizationIssue[]
  shareOfVoice: ShareOfVoiceReport | null
  backlinkAuthority: OpenPageRankResult | null
  llmKeywordInsights: { provider: string; model: string; insights: LlmKeywordInsight[] } | null
  quota: { keywordsAnalyzed: number; dailyLimit: number }
}

type Props = {
  defaultDomain?: string
}

export function KeywordIntelligencePanel({ defaultDomain = 'example.com' }: Props) {
  const [domain, setDomain] = useState(defaultDomain)
  const [competitorDomain, setCompetitorDomain] = useState('competitor.com')
  const [provider, setProvider] = useState<'auto' | 'groq' | 'nvidia' | 'gemini'>('auto')
  const [apiKey, setApiKey] = useState('')
  const [rowsText, setRowsText] = useState(
    [
      `seo audit tool, https://${defaultDomain}/seo-audit, 42, 620, 4.8`,
      `seo audit tool, https://${defaultDomain}/blog/free-audit, 19, 380, 7.2`,
      `ai visibility checker, https://${defaultDomain}/ai-visibility, 31, 490, 5.1`,
    ].join('\n'),
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState<IntelligenceResponse | null>(null)

  async function runAnalysis(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const queryPageRows = rowsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .flatMap((line) => {
        const [query, page, clicksStr, imprStr, posStr] = line.split(',').map((s) => s.trim())
        const clicks = Number(clicksStr ?? 0)
        const impressions = Number(imprStr ?? 0)
        const position = Number(posStr ?? 10)
        if (!query || !page) return []
        return [{
          query,
          page,
          clicks: Number.isFinite(clicks) ? clicks : 0,
          impressions: Number.isFinite(impressions) ? impressions : 0,
          position: Number.isFinite(position) ? position : 10,
        }]
      })

    const totalClicks = queryPageRows.reduce((sum, r) => sum + r.clicks, 0)
    const totalImpressions = queryPageRows.reduce((sum, r) => sum + r.impressions, 0)
    const avgPos = queryPageRows.length
      ? queryPageRows.reduce((sum, r) => sum + r.position, 0) / queryPageRows.length
      : 8

    const shareOfVoiceEntries = [
      {
        domain: domain.trim(),
        impressions: totalImpressions || 1200,
        clicks: totalClicks || 95,
        avgPosition: avgPos,
        trackedKeywords: queryPageRows.length || 10,
      },
      ...(competitorDomain.trim()
        ? [{
            domain: competitorDomain.trim(),
            impressions: Math.round((totalImpressions || 1200) * 1.4),
            clicks: Math.round((totalClicks || 95) * 1.3),
            avgPosition: Math.max(1, avgPos - 1),
            trackedKeywords: Math.max(10, queryPageRows.length * 2),
          }]
        : []),
    ]

    try {
      const res = await fetch('/api/seo/intelligence', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          targetDomain: domain.trim(),
          queryPageRows,
          shareOfVoiceEntries,
          provider: provider === 'auto' ? undefined : provider,
          apiKey: apiKey.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Could not run keyword intelligence.')
      setData(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="workspace-section mt-6" aria-labelledby="kw-intel-heading">
      <div className="workspace-section-heading">
        <div>
          <span className="panel-kicker">PRO MAX · KEYWORD INTELLIGENCE</span>
          <h2 id="kw-intel-heading">Cannibalization, Share of Voice &amp; Free LLM Insights</h2>
          <p className="text-[12px] text-[#76786f] mt-1">
            Detect competing URLs for the same query, estimate organic Share of Voice, and enrich keywords using free Groq, NVIDIA NIM, or Gemini APIs.
          </p>
        </div>
      </div>

      <form onSubmit={runAnalysis} className="mt-4 p-5 rounded-xl bg-white border border-[#e5e5dd] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#51534c] mb-1">Your Domain</label>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="w-full h-9 px-3 rounded border border-[#deddd5] text-[12px]"
              placeholder="example.com"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#51534c] mb-1">Competitor Domain</label>
            <input
              type="text"
              value={competitorDomain}
              onChange={(e) => setCompetitorDomain(e.target.value)}
              className="w-full h-9 px-3 rounded border border-[#deddd5] text-[12px]"
              placeholder="competitor.com"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#51534c] mb-1">Free LLM Provider</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as 'auto' | 'groq' | 'nvidia' | 'gemini')}
              className="w-full h-9 px-3 rounded border border-[#deddd5] text-[12px] bg-white"
            >
              <option value="auto">Auto (Env Key)</option>
              <option value="groq">Groq (Llama 3.3 70B)</option>
              <option value="nvidia">NVIDIA NIM (Llama 3.1 70B)</option>
              <option value="gemini">Google Gemini 2.5 Flash</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#51534c] mb-1">Optional API Key</label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full h-9 px-3 rounded border border-[#deddd5] text-[12px]"
              placeholder="Groq / NVIDIA / Gemini key"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[#51534c] mb-1">
            Query-Page Rows (query, url, clicks, impressions, position)
          </label>
          <textarea
            rows={3}
            value={rowsText}
            onChange={(e) => setRowsText(e.target.value)}
            className="w-full p-3 rounded border border-[#deddd5] text-[12px] font-mono"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="h-9 px-4 rounded-lg bg-[#171816] text-[#c8ff36] text-[12px] font-black inline-flex items-center gap-2 hover:bg-[#34352f] disabled:opacity-60 cursor-pointer"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <BarChart3 size={14} />}
          {loading ? 'Analyzing...' : 'Run Keyword Intelligence'}
        </button>
      </form>

      {error && (
        <div className="mt-3 p-3 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-[12px]">
          {error}
        </div>
      )}

      {data && (
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-white border border-[#e5e5dd] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-black flex items-center gap-1.5">
                <AlertTriangle size={14} className="text-[#d97706]" />
                Keyword Cannibalization ({data.cannibalization.length})
              </h3>
              <span className="text-[11px] text-[#76786f]">
                {data.quota.keywordsAnalyzed}/{data.quota.dailyLimit} daily keywords
              </span>
            </div>
            {data.cannibalization.length === 0 ? (
              <p className="text-[12px] text-[#16a34a]">No competing URLs detected for the submitted queries.</p>
            ) : (
              data.cannibalization.map((issue) => (
                <div key={issue.query} className="p-3 rounded-lg bg-[#fafaf7] border border-[#e5e5dd] space-y-1 text-[12px]">
                  <div className="flex items-center justify-between font-bold">
                    <span>&ldquo;{issue.query}&rdquo;</span>
                    <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-[#fef3c7] text-[#92400e]">
                      {issue.severity}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#51534c]">{issue.recommendation}</p>
                </div>
              ))
            )}
          </div>

          <div className="p-4 rounded-xl bg-white border border-[#e5e5dd] space-y-3">
            <h3 className="text-[13px] font-black flex items-center gap-1.5">
              <TrendingUp size={14} className="text-[#83ab21]" />
              SEO Share of Voice &amp; Authority
            </h3>
            {data.shareOfVoice && (
              <div className="space-y-2">
                {data.shareOfVoice.entries.map((entry) => (
                  <div key={entry.domain} className="flex items-center justify-between text-[12px] p-2 rounded bg-[#fafaf7]">
                    <span className="font-bold">
                      {entry.domain} {entry.isTarget && <span className="text-[10px] text-[#66831b]">(You)</span>}
                    </span>
                    <span className="font-black">{entry.sharePct}% share</span>
                  </div>
                ))}
              </div>
            )}
            {data.backlinkAuthority && data.backlinkAuthority.source === 'openpagerank' && (
              <div className="text-[11.5px] text-[#51534c] pt-2 border-t border-[#efede5]">
                OpenPageRank Authority: <strong>{data.backlinkAuthority.pageRankDecimal ?? 'N/A'}</strong> (Rank: {data.backlinkAuthority.rank ?? 'N/A'})
              </div>
            )}
            {data.llmKeywordInsights && data.llmKeywordInsights.insights.length > 0 && (
              <div className="pt-2 border-t border-[#efede5] space-y-1.5">
                <div className="text-[11px] font-black flex items-center gap-1 text-[#7c3aed]">
                  <Sparkles size={12} /> {data.llmKeywordInsights.provider.toUpperCase()} Insights
                </div>
                {data.llmKeywordInsights.insights.map((ins) => (
                  <div key={ins.keyword} className="text-[11px] text-[#34352f]">
                    <strong>{ins.keyword}</strong> ({ins.intent} · {ins.difficulty}): {ins.actionHint}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
