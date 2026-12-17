'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowRight, Bot, CheckCircle2, Copy, FileText, Globe, Loader2, Sparkles } from 'lucide-react'

export default function RobotsTesterPage() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<any>(null)
  const [customRobots, setCustomRobots] = useState('')
  const [testPath, setTestPath] = useState('/')
  const [testBot, setTestBot] = useState('GPTBot')
  const [copied, setCopied] = useState(false)

  async function handleFetch(e: React.FormEvent) {
    e.preventDefault()
    if (!url.trim()) return
    setLoading(true)
    setError(null)
    setData(null)

    try {
      const res = await fetch('/api/tools/inspect', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), tool: 'robots' }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to fetch robots.txt')
      setData(json)
      setCustomRobots(json.content || '')
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch robots.txt')
    } finally {
      setLoading(false)
    }
  }

  // Client-side rule tester for interactive simulation
  function testPathAccess(bot: string, path: string, robotsText: string): { allowed: boolean; matchingRule?: string } {
    const lines = robotsText.split('\n').map((l) => l.trim())
    let activeAgents: string[] = []
    const rules: { agent: string; type: 'allow' | 'disallow'; pattern: string }[] = []

    for (const line of lines) {
      if (!line || line.startsWith('#')) continue
      const uaMatch = line.match(/^user-agent:\s*(.+)$/i)
      if (uaMatch) {
        activeAgents.push(uaMatch[1].trim().toLowerCase())
        continue
      }
      const disallow = line.match(/^disallow:\s*(.*)$/i)
      if (disallow && activeAgents.length) {
        const pattern = disallow[1].trim()
        for (const a of activeAgents) rules.push({ agent: a, type: 'disallow', pattern })
        continue
      }
      const allow = line.match(/^allow:\s*(.*)$/i)
      if (allow && activeAgents.length) {
        const pattern = allow[1].trim()
        for (const a of activeAgents) rules.push({ agent: a, type: 'allow', pattern })
      }
    }

    const targetBot = bot.toLowerCase()
    const botRules = rules.filter((r) => r.agent === targetBot || r.agent === '*')

    for (const rule of botRules) {
      if (rule.agent === targetBot) {
        if (!rule.pattern && rule.type === 'disallow') return { allowed: true, matchingRule: 'Disallow: (empty allow all)' }
        if (rule.pattern && path.startsWith(rule.pattern)) {
          return { allowed: rule.type === 'allow', matchingRule: `${rule.type === 'allow' ? 'Allow' : 'Disallow'}: ${rule.pattern} (for ${bot})` }
        }
      }
    }

    // Check wildcard *
    for (const rule of botRules) {
      if (rule.agent === '*') {
        if (!rule.pattern && rule.type === 'disallow') return { allowed: true, matchingRule: 'Disallow: (empty allow all)' }
        if (rule.pattern && path.startsWith(rule.pattern)) {
          return { allowed: rule.type === 'allow', matchingRule: `${rule.type === 'allow' ? 'Allow' : 'Disallow'}: ${rule.pattern} (global *)` }
        }
      }
    }

    return { allowed: true, matchingRule: 'No matching disallow rule found (allowed by default)' }
  }

  const accessResult = testPathAccess(testBot, testPath.startsWith('/') ? testPath : `/${testPath}`, customRobots)

  function copyRobots() {
    navigator.clipboard.writeText(customRobots)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-widest text-[#76786f] uppercase">
          Free Utility · PDF Phase 1
        </div>
        <h1 className="text-[34px] sm:text-[44px] font-black tracking-tight leading-none mt-2">
          Robots.txt Tester & AI Crawler Validator
        </h1>
        <p className="text-[14px] text-[#55574f] mt-3 max-w-[700px] leading-relaxed">
          Verify your robots.txt syntax, test whether search engines and AI agents (ChatGPT, Claude, Perplexity) can crawl your pages, and identify missing XML sitemaps.
        </p>
      </div>

      <form onSubmit={handleFetch} className="flex flex-col sm:flex-row gap-3">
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
          <span>{loading ? 'Fetching...' : 'Fetch Robots.txt'}</span>
        </button>
      </form>

      {error && (
        <div className="p-4 rounded bg-[#fdf2f2] border border-[#f5c2c2] text-[#991b1b] text-[13px] flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Interactive Editor & AI Bots Table */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText size={16} className="text-[#83ab21]" />
                <h2 className="text-[15px] font-black tracking-tight">Robots.txt Content Editor</h2>
              </div>
              <button
                type="button"
                onClick={copyRobots}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#f4f2ec] rounded text-[11px] font-bold hover:bg-[#e8e6dc] transition-all text-[#55574f]"
              >
                <Copy size={13} />
                <span>{copied ? 'Copied!' : 'Copy Code'}</span>
              </button>
            </div>

            <textarea
              rows={12}
              value={customRobots}
              onChange={(e) => setCustomRobots(e.target.value)}
              placeholder={`User-agent: *\nAllow: /\nDisallow: /admin\n\n# AI Bots\nUser-agent: GPTBot\nAllow: /\n\nSitemap: https://example.com/sitemap.xml`}
              className="w-full font-mono text-[12px] p-4 rounded bg-[#171816] text-[#c8ff36] border border-[#2e2f2a] focus:outline-none focus:ring-2 focus:ring-[#c8ff36]/50"
            />

            {data && data.sitemaps && (
              <div className="pt-4 border-t border-[#deddd5] text-[12px] space-y-1">
                <div className="font-bold text-[#171816]">Detected XML Sitemaps:</div>
                {data.sitemaps.length > 0 ? (
                  data.sitemaps.map((s: string, idx: number) => (
                    <div key={idx} className="flex items-center gap-1.5 text-[#66831b] font-mono text-[11px]">
                      <CheckCircle2 size={13} />
                      <a href={s} target="_blank" rel="noopener noreferrer" className="hover:underline truncate">
                        {s}
                      </a>
                    </div>
                  ))
                ) : (
                  <div className="text-[#991b1b] flex items-center gap-1.5">
                    <AlertCircle size={13} />
                    <span>No Sitemap directive found in robots.txt. Add `Sitemap: https://yourdomain.com/sitemap.xml`</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Path Access Tester & AI Engine Matrix */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm space-y-4">
            <h2 className="text-[15px] font-black tracking-tight">Test Specific URL / Path</h2>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-[#76786f] block mb-1">Target Crawler</label>
                <select
                  value={testBot}
                  onChange={(e) => setTestBot(e.target.value)}
                  className="w-full h-[38px] px-3 rounded bg-white border border-[#deddd5] text-[12px] font-bold text-[#171816] outline-none"
                >
                  <option value="Googlebot">Googlebot (Google Search)</option>
                  <option value="Bingbot">Bingbot (Microsoft Bing)</option>
                  <option value="GPTBot">GPTBot (OpenAI / ChatGPT)</option>
                  <option value="ClaudeBot">ClaudeBot (Anthropic Claude)</option>
                  <option value="PerplexityBot">PerplexityBot (Perplexity AI)</option>
                  <option value="Google-Extended">Google-Extended (Gemini & Vertex AI)</option>
                  <option value="*">* (All User-agents)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[#76786f] block mb-1">Path to Test</label>
                <input
                  type="text"
                  value={testPath}
                  onChange={(e) => setTestPath(e.target.value)}
                  placeholder="/blog/post-1 or /admin"
                  className="w-full h-[38px] px-3 rounded bg-white border border-[#deddd5] text-[12px] font-mono text-[#171816] outline-none"
                />
              </div>

              <div
                className={`p-4 rounded border text-[13px] flex items-start gap-3 ${
                  accessResult.allowed
                    ? 'bg-[#f4fae6] border-[#d8ebaa] text-[#425816]'
                    : 'bg-[#fdf2f2] border-[#f5c2c2] text-[#991b1b]'
                }`}
              >
                {accessResult.allowed ? (
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#83ab21]" />
                ) : (
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                )}
                <div>
                  <div className="font-black text-[14px]">
                    {accessResult.allowed ? 'CRAWL ALLOWED' : 'CRAWL BLOCKED'}
                  </div>
                  <div className="text-[11px] mt-1 font-mono">{accessResult.matchingRule}</div>
                </div>
              </div>
            </div>

            {/* AI Crawlers Quick Matrix */}
            <div className="pt-4 border-t border-[#deddd5] space-y-2">
              <div className="text-[11px] font-bold text-[#76786f] uppercase tracking-wider flex items-center gap-1.5">
                <Bot size={13} /> AI Search Access (Homepage `/`)
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                {['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'].map((botName) => {
                  const check = testPathAccess(botName, '/', customRobots)
                  return (
                    <div
                      key={botName}
                      className="p-2 rounded bg-[#f4f2ec] border border-[#deddd5] flex items-center justify-between"
                    >
                      <span className="font-semibold">{botName}:</span>
                      <span
                        className={`font-black text-[10px] px-1.5 py-0.5 rounded ${
                          check.allowed ? 'bg-[#c8ff36] text-[#171816]' : 'bg-[#f5c2c2] text-[#991b1b]'
                        }`}
                      >
                        {check.allowed ? 'ALLOWED' : 'BLOCKED'}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="pt-2">
              <Link
                href="/tools/ai-crawler-checker"
                className="text-[11px] font-bold text-[#66831b] hover:underline inline-flex items-center gap-1"
              >
                Inspect full GEO & llms.txt readiness <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
