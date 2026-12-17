'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowRight, Bot, Check, CheckCircle2, Copy, FileCode, Globe, Loader2, Sparkles, XCircle } from 'lucide-react'

export default function AiCrawlerCheckerPage() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [robotsData, setRobotsData] = useState<any>(null)
  const [llmsData, setLlmsData] = useState<any>(null)
  const [copiedRobots, setCopiedRobots] = useState(false)
  const [copiedLlms, setCopiedLlms] = useState(false)

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault()
    if (!url.trim()) return
    setLoading(true)
    setError(null)
    setRobotsData(null)
    setLlmsData(null)

    try {
      const [robotsRes, llmsRes] = await Promise.all([
        fetch('/api/tools/inspect', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: url.trim(), tool: 'robots' }),
        }),
        fetch('/api/tools/inspect', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ url: url.trim(), tool: 'llms' }),
        }),
      ])

      const robotsJson = await robotsRes.json()
      const llmsJson = await llmsRes.json()

      if (!robotsRes.ok) throw new Error(robotsJson.error || 'Failed to inspect robots.txt')
      setRobotsData(robotsJson)
      setLlmsData(llmsJson)
    } catch (err: any) {
      setError(err?.message || 'Failed to analyze AI crawler permissions.')
    } finally {
      setLoading(false)
    }
  }

  const hostname = url ? (() => {
    try {
      return new URL(url.startsWith('http') ? url : `https://${url}`).hostname
    } catch {
      return 'yourdomain.com'
    }
  })() : 'yourdomain.com'

  const recommendedRobotsSnippet = `# Allow AI Search Engines & Citation Crawlers
User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

# Standard crawlers
User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/

Sitemap: https://${hostname}/sitemap.xml`

  const recommendedLlmsSnippet = `# ${hostname}

> High-level summary of ${hostname}'s key services, core value propositions, and documented knowledge base.

## Core Documentation & Pages
- [About Us](https://${hostname}/about): Mission, leadership, and verified credentials.
- [Products & Services](https://${hostname}/services): Detailed overview of offerings and pricing.
- [Documentation & FAQ](https://${hostname}/faq): Frequently asked questions and canonical facts.`

  function copyRobotsSnippet() {
    navigator.clipboard.writeText(recommendedRobotsSnippet)
    setCopiedRobots(true)
    setTimeout(() => setCopiedRobots(false), 2000)
  }

  function copyLlmsSnippet() {
    navigator.clipboard.writeText(recommendedLlmsSnippet)
    setCopiedLlms(true)
    setTimeout(() => setCopiedLlms(false), 2000)
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-widest text-[#76786f] uppercase">
          Free Utility · PDF Phase 1
        </div>
        <h1 className="text-[34px] sm:text-[44px] font-black tracking-tight leading-none mt-2">
          AI Crawler & GEO Readiness Checker
        </h1>
        <p className="text-[14px] text-[#55574f] mt-3 max-w-[700px] leading-relaxed">
          Generative Engine Optimization (GEO) requires AI crawlers to read your content and access a structured <code className="bg-[#e9e7df] px-1 py-0.5 rounded text-[12px]">llms.txt</code> file. Test your site&apos;s AI visibility status.
        </p>
      </div>

      <form onSubmit={handleAnalyze} className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Globe className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#76786f]" size={18} />
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            required
            className="w-full h-[48px] pl-10 pr-4 rounded bg-white border border-[#deddd5] text-[13px] text-[#171816] focus:border-[#83ab21] focus:ring-2 focus:ring-[#c8ff36]/40 outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-[48px] px-6 bg-[#171816] text-white rounded font-bold text-[13px] hover:bg-[#34352f] transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          <span>{loading ? 'Testing...' : 'Check AI Visibility'}</span>
        </button>
      </form>

      {error && (
        <div className="p-4 rounded bg-[#fdf2f2] border border-[#f5c2c2] text-[#991b1b] text-[13px] flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {robotsData && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* AI Crawlers Access Matrix */}
            <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bot size={18} className="text-[#83ab21]" />
                  <h2 className="text-[15px] font-black tracking-tight">AI Search Crawlers Status</h2>
                </div>
                <span className="text-[10px] font-bold text-[#76786f]">robots.txt</span>
              </div>

              <div className="space-y-2.5">
                {Object.entries(robotsData.aiBotsStatus || {}).map(([bot, status]: [string, any]) => {
                  const isBlocked = String(status).includes('blocked')
                  const isAllowed = String(status).includes('allowed')
                  return (
                    <div
                      key={bot}
                      className="p-3 rounded bg-[#f8f7f1] border border-[#deddd5] flex items-center justify-between text-[12px]"
                    >
                      <div>
                        <div className="font-bold text-[#171816]">{bot}</div>
                        <div className="text-[10px] text-[#76786f]">
                          {bot === 'GPTBot' && 'ChatGPT Search & OpenAI Browsing'}
                          {bot === 'ClaudeBot' && 'Anthropic Claude Answers & Search'}
                          {bot === 'PerplexityBot' && 'Perplexity AI Search & Citations'}
                          {bot === 'Google-Extended' && 'Gemini & Google AI Overviews'}
                          {bot === 'CCBot' && 'Common Crawl AI Training Dataset'}
                          {bot === 'Bytespider' && 'TikTok & ByteDance AI Search'}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-extrabold uppercase ${
                          isBlocked
                            ? 'bg-[#fdf2f2] text-[#991b1b] border border-[#f5c2c2]'
                            : isAllowed
                            ? 'bg-[#f4fae6] text-[#425816] border border-[#d8ebaa]'
                            : 'bg-[#fffbeb] text-[#92400e] border border-[#fde68a]'
                        }`}
                      >
                        {isBlocked ? <XCircle size={12} /> : <CheckCircle2 size={12} />}
                        {status}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* llms.txt Standard Assessment */}
            <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCode size={18} className="text-[#83ab21]" />
                  <h2 className="text-[15px] font-black tracking-tight">llms.txt Implementation</h2>
                </div>
                <span className="text-[10px] font-bold text-[#76786f]">llmstxt.org</span>
              </div>

              {llmsData && (
                <div className="space-y-3">
                  <div
                    className={`p-4 rounded border text-[13px] flex items-start gap-3 ${
                      llmsData.found
                        ? 'bg-[#f4fae6] border-[#d8ebaa] text-[#425816]'
                        : 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]'
                    }`}
                  >
                    {llmsData.found ? (
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#83ab21]" />
                    ) : (
                      <AlertCircle size={18} className="mt-0.5 shrink-0" />
                    )}
                    <div>
                      <div className="font-black text-[14px]">
                        {llmsData.found ? 'llms.txt DETECTED' : 'llms.txt NOT FOUND'}
                      </div>
                      <div className="text-[11px] mt-0.5">
                        {llmsData.found
                          ? `Found at ${llmsData.url}`
                          : 'No llms.txt found at /llms.txt or /.well-known/llms.txt. Adding one helps LLMs cite facts accurately.'}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-[12px]">
                    <div className="flex items-center justify-between p-2 rounded bg-[#f8f7f1] border border-[#deddd5]">
                      <span>Markdown Heading Structure</span>
                      <span className="font-bold">{llmsData.checks?.hasH1Title ? 'Yes' : 'No'}</span>
                    </div>
                    <div className="flex items-center justify-between p-2 rounded bg-[#f8f7f1] border border-[#deddd5]">
                      <span>Concise Overview Block</span>
                      <span className="font-bold">{llmsData.checks?.hasSummaryBlock ? 'Yes' : 'No'}</span>
                    </div>
                    <div className="flex items-center justify-between p-2 rounded bg-[#f8f7f1] border border-[#deddd5]">
                      <span>Curated Link References</span>
                      <span className="font-bold">{llmsData.checks?.hasCuratedLinks ? 'Yes' : 'No'}</span>
                    </div>
                  </div>

                  {llmsData.found && llmsData.content && (
                    <div className="mt-4">
                      <div className="text-[11px] font-bold text-[#76786f] mb-1">Preview File:</div>
                      <pre className="p-3 rounded bg-[#171816] text-[#c8ff36] font-mono text-[10px] max-h-[160px] overflow-auto">
                        {llmsData.content}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Recommended Code Generators */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-black tracking-tight">AI-Friendly robots.txt Snippet</h3>
                <button
                  type="button"
                  onClick={copyRobotsSnippet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#f4f2ec] rounded text-[11px] font-bold hover:bg-[#e8e6dc] text-[#55574f]"
                >
                  {copiedRobots ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedRobots ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3.5 bg-[#171816] text-[#c8ff36] font-mono text-[11px] rounded overflow-auto max-h-[220px]">
                {recommendedRobotsSnippet}
              </pre>
            </div>

            <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-black tracking-tight">Starter llms.txt Template</h3>
                <button
                  type="button"
                  onClick={copyLlmsSnippet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#f4f2ec] rounded text-[11px] font-bold hover:bg-[#e8e6dc] text-[#55574f]"
                >
                  {copiedLlms ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedLlms ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3.5 bg-[#171816] text-[#c8ff36] font-mono text-[11px] rounded overflow-auto max-h-[220px]">
                {recommendedLlmsSnippet}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
