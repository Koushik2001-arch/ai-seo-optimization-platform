'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowRight, CheckCircle2, Copy, ExternalLink, Globe, Loader2, Sparkles } from 'lucide-react'

export default function MetaCheckerPage() {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<any>(null)
  const [tab, setTab] = useState<'google' | 'twitter' | 'og'>('google')
  const [copied, setCopied] = useState(false)

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault()
    if (!url.trim()) return
    setLoading(true)
    setError(null)
    setData(null)

    try {
      const res = await fetch('/api/tools/inspect', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), tool: 'meta' }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to inspect URL.')
      setData(json)
    } catch (err: any) {
      setError(err?.message || 'Failed to fetch meta tags.')
    } finally {
      setLoading(false)
    }
  }

  function copyTags() {
    if (!data) return
    const snippet = `<!-- Primary Meta Tags -->
<title>${data.title}</title>
<meta name="title" content="${data.title}" />
<meta name="description" content="${data.description}" />
${data.canonical ? `<link rel="canonical" href="${data.canonical}" />` : ''}

<!-- Open Graph / Facebook -->
<meta property="og:type" content="${data.openGraph?.type || 'website'}" />
<meta property="og:url" content="${data.openGraph?.url || data.url}" />
<meta property="og:title" content="${data.openGraph?.title || data.title}" />
<meta property="og:description" content="${data.openGraph?.description || data.description}" />
${data.openGraph?.image ? `<meta property="og:image" content="${data.openGraph.image}" />` : ''}

<!-- Twitter / X -->
<meta property="twitter:card" content="${data.twitter?.card || 'summary_large_image'}" />
<meta property="twitter:url" content="${data.openGraph?.url || data.url}" />
<meta property="twitter:title" content="${data.twitter?.title || data.title}" />
<meta property="twitter:description" content="${data.twitter?.description || data.description}" />
${data.twitter?.image ? `<meta property="twitter:image" content="${data.twitter.image}" />` : ''}`
    navigator.clipboard.writeText(snippet)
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
          Meta Tag Checker & Social Previewer
        </h1>
        <p className="text-[14px] text-[#55574f] mt-3 max-w-[700px] leading-relaxed">
          Inspect any website&apos;s title, meta description, OpenGraph tags, and Twitter Cards. Preview how your link appears in Google search and social feeds.
        </p>
      </div>

      <form onSubmit={handleCheck} className="flex flex-col sm:flex-row gap-3">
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
          <span>{loading ? 'Inspecting...' : 'Analyze Meta Tags'}</span>
        </button>
      </form>

      {error && (
        <div className="p-4 rounded bg-[#fdf2f2] border border-[#f5c2c2] text-[#991b1b] text-[13px] flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Audit Breakdown & Issues */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[16px] font-black tracking-tight">Audit Findings & Checklist</h2>
                <button
                  type="button"
                  onClick={copyTags}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#f4f2ec] rounded text-[11px] font-bold hover:bg-[#e8e6dc] transition-all text-[#55574f]"
                >
                  <Copy size={13} />
                  <span>{copied ? 'Copied HTML!' : 'Copy Clean Tags'}</span>
                </button>
              </div>

              <div className="space-y-3">
                {data.issues?.map((issue: any, index: number) => (
                  <div
                    key={index}
                    className={`flex items-start gap-2.5 p-3 rounded text-[12px] ${
                      issue.type === 'good'
                        ? 'bg-[#f4fae6] border border-[#d8ebaa] text-[#425816]'
                        : issue.type === 'error'
                        ? 'bg-[#fdf2f2] border border-[#f5c2c2] text-[#991b1b]'
                        : 'bg-[#fffbeb] border border-[#fde68a] text-[#92400e]'
                    }`}
                  >
                    {issue.type === 'good' ? (
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#83ab21]" />
                    ) : (
                      <AlertCircle size={16} className="mt-0.5 shrink-0" />
                    )}
                    <span>{issue.message}</span>
                  </div>
                ))}
              </div>

              <div className="mt-6 pt-6 border-t border-[#deddd5] space-y-3 text-[12px]">
                <div className="flex justify-between py-1 border-b border-[#f0eee6]">
                  <span className="text-[#76786f] font-semibold">Title Length:</span>
                  <span className="font-bold">{data.title ? `${data.title.length} chars` : 'Missing'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#f0eee6]">
                  <span className="text-[#76786f] font-semibold">Description Length:</span>
                  <span className="font-bold">{data.description ? `${data.description.length} chars` : 'Missing'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#f0eee6]">
                  <span className="text-[#76786f] font-semibold">Canonical URL:</span>
                  <span className="font-bold truncate max-w-[240px]">{data.canonical || 'Not declared'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-[#f0eee6]">
                  <span className="text-[#76786f] font-semibold">JSON-LD Schemas:</span>
                  <span className="font-bold">{data.jsonLdSchemas?.length ? data.jsonLdSchemas.join(', ') : 'None'}</span>
                </div>
              </div>

              <div className="mt-6 p-4 rounded bg-[#f4f2ec] border border-[#deddd5] flex items-center justify-between">
                <div>
                  <div className="text-[12px] font-black">Need autonomous agent fixes?</div>
                  <div className="text-[11px] text-[#76786f]">Generate an automated PR to rewrite title & meta tags.</div>
                </div>
                <Link
                  href={`/sign-up?url=${encodeURIComponent(data.url)}`}
                  className="px-3.5 py-2 bg-[#171816] text-[#c8ff36] rounded text-[11px] font-bold inline-flex items-center gap-1.5"
                >
                  Fix in Workspace <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </div>

          {/* Right: Live Interactive Card Previews */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#fffefa] border border-[#deddd5] rounded-lg p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => setTab('google')}
                  className={`px-3 py-1.5 rounded text-[11px] font-bold transition-all ${
                    tab === 'google' ? 'bg-[#171816] text-[#c8ff36]' : 'text-[#76786f] hover:bg-[#f4f2ec]'
                  }`}
                >
                  Google SERP
                </button>
                <button
                  type="button"
                  onClick={() => setTab('og')}
                  className={`px-3 py-1.5 rounded text-[11px] font-bold transition-all ${
                    tab === 'og' ? 'bg-[#171816] text-[#c8ff36]' : 'text-[#76786f] hover:bg-[#f4f2ec]'
                  }`}
                >
                  Facebook / LinkedIn
                </button>
                <button
                  type="button"
                  onClick={() => setTab('twitter')}
                  className={`px-3 py-1.5 rounded text-[11px] font-bold transition-all ${
                    tab === 'twitter' ? 'bg-[#171816] text-[#c8ff36]' : 'text-[#76786f] hover:bg-[#f4f2ec]'
                  }`}
                >
                  Twitter / X Card
                </button>
              </div>

              {tab === 'google' && (
                <div className="p-4 bg-white rounded border border-[#e5e7eb] font-sans">
                  <div className="flex items-center gap-2 text-[12px] text-[#4d5156] truncate">
                    <span className="w-4 h-4 rounded-full bg-[#f1f3f4] grid place-items-center text-[10px] text-[#202124]">
                      G
                    </span>
                    <span className="truncate">{data.url}</span>
                  </div>
                  <h3 className="text-[18px] text-[#1a0dab] hover:underline cursor-pointer font-medium leading-snug mt-1">
                    {data.title || 'Untitled Document'}
                  </h3>
                  <p className="text-[13px] text-[#4d5156] mt-1 line-clamp-2 leading-relaxed">
                    {data.description || 'No meta description provided. Google will show an excerpt from page body text instead.'}
                  </p>
                </div>
              )}

              {tab === 'og' && (
                <div className="border border-[#e5e7eb] rounded overflow-hidden bg-white">
                  {data.openGraph?.image ? (
                    <div className="h-[180px] bg-[#f3f4f6] relative overflow-hidden flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={data.openGraph.image}
                        alt="OG Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    </div>
                  ) : (
                    <div className="h-[140px] bg-[#f8f9fa] grid place-items-center text-[12px] text-[#9ca3af]">
                      No og:image specified
                    </div>
                  )}
                  <div className="p-3 bg-[#f9fafb] border-t border-[#e5e7eb]">
                    <div className="text-[10px] text-[#6b7280] uppercase tracking-wider truncate">
                      {new URL(data.url).hostname}
                    </div>
                    <div className="text-[14px] font-bold text-[#111827] mt-0.5 line-clamp-1">
                      {data.openGraph?.title || data.title}
                    </div>
                    <div className="text-[12px] text-[#4b5563] mt-0.5 line-clamp-2">
                      {data.openGraph?.description || data.description}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'twitter' && (
                <div className="border border-[#e5e7eb] rounded-2xl overflow-hidden bg-white">
                  {data.twitter?.image ? (
                    <div className="h-[180px] bg-[#f3f4f6] relative overflow-hidden flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={data.twitter.image}
                        alt="Twitter Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    </div>
                  ) : (
                    <div className="h-[140px] bg-[#f8f9fa] grid place-items-center text-[12px] text-[#9ca3af]">
                      No twitter:image specified
                    </div>
                  )}
                  <div className="p-3.5 bg-white">
                    <div className="text-[11px] text-[#536471] truncate">
                      {new URL(data.url).hostname}
                    </div>
                    <div className="text-[14px] font-bold text-[#0f1419] mt-0.5 line-clamp-1">
                      {data.twitter?.title || data.title}
                    </div>
                    <div className="text-[12px] text-[#536471] mt-0.5 line-clamp-2">
                      {data.twitter?.description || data.description}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
