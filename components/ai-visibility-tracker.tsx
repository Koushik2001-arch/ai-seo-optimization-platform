'use client'

import { useState } from 'react'
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Code2,
  ExternalLink,
  GitBranch,
  Globe,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react'
import {
  calculateAiVisibility,
  type AiSurface,
  type PromptObservation,
} from '@/lib/seo/ai-visibility'
import type { AiReadinessReport } from '@/lib/seo/ai-readiness'

type Props = {
  websiteUrl: string
}

const surfaceLabels: Record<AiSurface, { name: string; color: string }> = {
  chatgpt: { name: 'ChatGPT Search (OpenAI)', color: '#10a37f' },
  perplexity: { name: 'Perplexity AI', color: '#20808d' },
  gemini: { name: 'Google Gemini', color: '#1a73e8' },
  ai_overviews: { name: 'Google AI Overviews', color: '#ea4335' },
}

export function AiVisibilityTracker({ websiteUrl }: Props) {
  const [checkUrl, setCheckUrl] = useState(() =>
    websiteUrl && websiteUrl !== 'https://yourwebsite.com' ? websiteUrl : ''
  )
  const [readinessLoading, setReadinessLoading] = useState(false)
  const [readinessError, setReadinessError] = useState('')
  const [readinessReport, setReadinessReport] = useState<AiReadinessReport | null>(null)
  const [selectedSuggestions, setSelectedSuggestions] = useState<Record<string, boolean>>({})

  const [repoUrl, setRepoUrl] = useState('')
  const [githubToken, setGithubToken] = useState('')
  const [branches, setBranches] = useState<{ name: string; protected: boolean; sha: string }[]>([])
  const [totalBranches, setTotalBranches] = useState<number | null>(null)
  const [targetBranch, setTargetBranch] = useState('main')
  const [branchesLoading, setBranchesLoading] = useState(false)
  const [pushLoading, setPushLoading] = useState(false)
  const [pushError, setPushError] = useState('')
  const [pushResult, setPushResult] = useState<{ branch: string; branchUrl: string; committedFiles: string[] } | null>(null)

  const domain = (() => {
    try {
      const target = checkUrl || websiteUrl
      return new URL(target.startsWith('http') ? target : `https://${target}`).hostname
    } catch {
      return 'yourwebsite.com'
    }
  })()

  const [observations, setObservations] = useState<PromptObservation[]>([])
  const [newPrompt, setNewPrompt] = useState('')
  const [newSurface, setNewSurface] = useState<AiSurface>('gemini')
  const [geminiApiKey, setGeminiApiKey] = useState('')
  const [promptError, setPromptError] = useState('')
  const [testing, setTesting] = useState(false)

  const metrics = calculateAiVisibility(observations, domain)

  async function handleCheckAiKnowledge(e: React.FormEvent) {
    e.preventDefault()
    if (!checkUrl.trim()) return
    setReadinessLoading(true)
    setReadinessError('')
    setPushResult(null)
    try {
      const res = await fetch('/api/ai-visibility/check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ websiteUrl: checkUrl.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not check AI readiness for this website.')
      setReadinessReport(data.report)
      const defaults: Record<string, boolean> = {}
      for (const s of data.report.codeSuggestions || []) defaults[s.id] = true
      setSelectedSuggestions(defaults)
    } catch (err) {
      setReadinessError(err instanceof Error ? err.message : 'Failed to inspect AI readiness.')
    } finally {
      setReadinessLoading(false)
    }
  }

  async function handleLoadBranches() {
    if (!repoUrl.trim()) {
      setPushError('Enter your GitHub repository URL or owner/repo first.')
      return
    }
    setBranchesLoading(true)
    setPushError('')
    try {
      const res = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-branches',
          repositoryUrl: repoUrl.trim(),
          githubToken: githubToken.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not load GitHub branches.')
      setBranches(data.branches || [])
      setTotalBranches(typeof data.totalBranches === 'number' ? data.totalBranches : (data.branches?.length ?? 0))
      if (data.defaultBranch) setTargetBranch(data.defaultBranch)
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Failed to load branches.')
    } finally {
      setBranchesLoading(false)
    }
  }

  async function handlePushCodeSuggestions() {
    if (!readinessReport) return
    const chosen = readinessReport.codeSuggestions.filter((s) => selectedSuggestions[s.id])
    if (!chosen.length) {
      setPushError('Select at least one code suggestion to push.')
      return
    }
    setPushLoading(true)
    setPushError('')
    setPushResult(null)
    try {
      const res = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'push-to-branch',
          repositoryUrl: repoUrl.trim(),
          githubToken: githubToken.trim() || undefined,
          targetBranch,
          websiteUrl: readinessReport.websiteUrl,
          changes: chosen.map((s) => ({
            filePath: s.filePath,
            reason: s.title,
            content: s.content,
            diff: s.content,
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to push code suggestions to GitHub.')
      setPushResult({
        branch: data.pullRequest?.branch || data.branch || targetBranch,
        branchUrl: data.pullRequest?.url || data.branchUrl || '',
        committedFiles: data.committedFiles || (data.pullRequest ? [`PR #${data.pullRequest.number}`] : []),
      })
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Failed to push code suggestions.')
    } finally {
      setPushLoading(false)
    }
  }

  async function handleAddPrompt(e: React.FormEvent) {
    e.preventDefault()
    if (!newPrompt.trim()) return
    setTesting(true)
    setPromptError('')

    try {
      const res = await fetch('/api/ai-visibility/observe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: newPrompt.trim(),
          websiteUrl: checkUrl.trim() || websiteUrl,
          apiKey: geminiApiKey.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Live AI visibility check failed.')
      }
      if (data.observation) {
        setObservations((prev) => [data.observation, ...prev])
      }
      setNewPrompt('')
    } catch (err) {
      setPromptError(err instanceof Error ? err.message : 'Live AI visibility check failed.')
    } finally {
      setTesting(false)
    }
  }

  return (
    <section className="workspace-section" id="ai-visibility">
      <div className="workspace-section-heading">
        <div>
          <span className="panel-kicker">AI DISCOVERY &amp; TRAINING</span>
          <h2>Does AI Know Your Website?</h2>
          <p className="text-[12px] text-[#76786f] mt-1">
            Check if ChatGPT, Google Gemini, Perplexity, and Claude can discover your site, see how to train them, and push ready-to-merge code fixes directly to your GitHub branch.
          </p>
        </div>
        <span className="text-[11px] font-bold text-[#83ab21] bg-[#f4fae6] px-3 py-1 rounded border border-[#d8ebaa]">
          {metrics.totalPrompts} Niche Prompts Monitored
        </span>
      </div>

      {/* Live "Does AI Know Your Website?" Audit */}
      <div className="mt-4 p-4 rounded-lg bg-[#fffefa] border border-[#deddd5] shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-black text-[#171816] flex items-center gap-2">
              <Bot size={16} className="text-[#83ab21]" /> Live AI Knowledge &amp; Crawler Check
            </h3>
            <p className="text-[11px] text-[#76786f] mt-0.5">
              Inspects your live <code>robots.txt</code>, <code>/llms.txt</code>, <code>/sitemap.xml</code>, and Schema.org JSON-LD to see whether AI tools can learn from your website.
            </p>
          </div>
          {readinessReport && (
            <span className={`px-3 py-1 rounded text-[11px] font-black border ${
              readinessReport.knowsWebsiteVerdict === 'likely_known'
                ? 'bg-[#f4fae6] text-[#425816] border-[#d8ebaa]'
                : readinessReport.knowsWebsiteVerdict === 'partially_discoverable'
                  ? 'bg-[#fefce8] text-[#854d0e] border-[#fde047]'
                  : 'bg-[#fef2f2] text-[#991b1b] border-[#fecaca]'
            }`}>
              AI Discovery Score: {readinessReport.overallScore}/100
            </span>
          )}
        </div>

        <form onSubmit={handleCheckAiKnowledge} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Globe className="absolute left-3 top-1/2 -translate-y-1/2 text-[#76786f]" size={15} />
            <input
              type="text"
              value={checkUrl}
              onChange={(e) => setCheckUrl(e.target.value)}
              placeholder="https://yourwebsite.com"
              className="w-full h-[38px] pl-9 pr-3 rounded border border-[#deddd5] bg-white text-[12px] outline-none"
              required
            />
          </div>
          <button
            type="submit"
            disabled={readinessLoading}
            className="h-[38px] px-4 bg-[#171816] text-[#c8ff36] rounded text-[12px] font-black hover:bg-[#34352f] transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {readinessLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            <span>{readinessLoading ? 'Checking AI Readiness...' : 'Check if AI Knows Site'}</span>
          </button>
        </form>

        {readinessError && (
          <div className="p-3 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-[12px] flex items-center gap-2">
            <AlertCircle size={15} />
            <span>{readinessError}</span>
          </div>
        )}

        {readinessReport && (
          <div className="space-y-5 pt-2">
            <div className="p-3.5 rounded-lg bg-[#f8f7f1] border border-[#deddd5] text-[12px] text-[#171816]">
              <strong>Verdict:</strong> {readinessReport.summary}
            </div>

            {/* AI Crawler Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {readinessReport.crawlers.map((crawler) => (
                <div key={crawler.bot} className={`p-3 rounded border text-[11px] ${
                  crawler.allowed ? 'bg-[#f4fae6] border-[#d8ebaa]' : 'bg-[#fef2f2] border-[#fecaca]'
                }`}>
                  <div className="flex items-center justify-between font-black">
                    <span>{crawler.engineName}</span>
                    {crawler.allowed ? <CheckCircle2 size={14} className="text-[#425816]" /> : <XCircle size={14} className="text-[#991b1b]" />}
                  </div>
                  <div className="font-mono text-[10px] text-[#55574f] mt-1">{crawler.bot}</div>
                  <div className="text-[10px] text-[#55574f] mt-1">{crawler.allowed ? 'Allowed' : 'Blocked'}</div>
                </div>
              ))}
            </div>

            {/* How to Train AI Tools */}
            <div className="space-y-2.5">
              <h4 className="text-[13px] font-black text-[#171816]">How to Train ChatGPT, Gemini &amp; Perplexity on Your Website</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {readinessReport.trainingSteps.map((step) => (
                  <div key={step.step} className="p-3 rounded border border-[#deddd5] bg-white flex items-start gap-2.5 text-[11px]">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 font-black text-[10px] ${
                      step.status === 'done' ? 'bg-[#83ab21] text-white' : 'bg-[#f4f2ec] text-[#171816] border border-[#deddd5]'
                    }`}>
                      {step.status === 'done' ? <Check size={12} /> : step.step}
                    </span>
                    <div>
                      <div className="font-bold text-[#171816]">{step.title}</div>
                      <p className="text-[#76786f] mt-0.5">{step.detail}</p>
                      <div className="text-[10px] font-bold text-[#83ab21] mt-1">Targets: {step.targetEngines.join(' · ')}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Suggested Code Changes & GitHub Branch Merge */}
            {readinessReport.codeSuggestions.length > 0 ? (
              <div className="p-4 rounded-lg bg-[#171816] text-white border border-[#353630] space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-[12px] font-black text-[#c8ff36]">
                    <Code2 size={15} /> Recommended Code Changes to Train AI ({readinessReport.codeSuggestions.length} files)
                  </div>
                  <span className="text-[10px] text-[#b8b9b0]">Select files below and push directly to your GitHub branch</span>
                </div>

                <div className="space-y-3">
                  {readinessReport.codeSuggestions.map((sug) => (
                    <div key={sug.id} className="p-3 rounded bg-[#282924] border border-[#43453e] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-[12px] font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedSuggestions[sug.id])}
                            onChange={(e) => setSelectedSuggestions((prev) => ({ ...prev, [sug.id]: e.target.checked }))}
                          />
                          <code className="text-[#c8ff36]">{sug.filePath}</code>
                          <span>— {sug.title}</span>
                        </label>
                        <span className="text-[10px] font-bold text-[#a98aff]">{sug.impact}</span>
                      </div>
                      <p className="text-[11px] text-[#b8b9b0]">{sug.reason}</p>
                      <pre className="p-2.5 rounded bg-[#171816] border border-[#353630] text-[10px] font-mono text-[#deddd5] overflow-x-auto max-h-40">{sug.content}</pre>
                    </div>
                  ))}
                </div>

                {/* GitHub Branch Picker & Direct Push */}
                <div className="pt-3 border-t border-[#353630] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-[#a4a69b] block mb-1">GitHub Repository (owner/repo or URL)</label>
                      <input
                        type="text"
                        value={repoUrl}
                        onChange={(e) => setRepoUrl(e.target.value)}
                        placeholder="https://github.com/org/repo"
                        className="w-full px-3 py-1.5 rounded bg-[#171816] border border-[#3f413a] text-white font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-[#a4a69b] block mb-1">GitHub Token (repo scope)</label>
                      <input
                        type="password"
                        value={githubToken}
                        onChange={(e) => setGithubToken(e.target.value)}
                        placeholder="ghp_... (or GITHUB_TOKEN env)"
                        className="w-full px-3 py-1.5 rounded bg-[#171816] border border-[#3f413a] text-white font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold text-[#a4a69b]">
                          Branch {totalBranches !== null ? `(${totalBranches} found)` : ''}
                        </label>
                        <button
                          type="button"
                          onClick={handleLoadBranches}
                          disabled={branchesLoading}
                          className="text-[10px] font-bold text-[#c8ff36] hover:underline cursor-pointer"
                        >
                          {branchesLoading ? 'Loading...' : 'Load branches'}
                        </button>
                      </div>
                      {branches.length > 0 ? (
                        <select
                          value={targetBranch}
                          onChange={(e) => setTargetBranch(e.target.value)}
                          className="w-full px-3 py-1.5 rounded bg-[#171816] border border-[#3f413a] text-white font-mono text-[11px]"
                        >
                          {branches.map((b) => (
                            <option key={b.name} value={b.name}>{b.name} ({b.sha})</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={targetBranch}
                          onChange={(e) => setTargetBranch(e.target.value)}
                          placeholder="main"
                          className="w-full px-3 py-1.5 rounded bg-[#171816] border border-[#3f413a] text-white font-mono text-[11px]"
                        />
                      )}
                    </div>
                  </div>

                  {pushError && (
                    <div className="p-2.5 rounded bg-[#3a1b1b] border border-[#991b1b] text-[#fca5a5] text-[11px]">
                      {pushError}
                    </div>
                  )}

                  {pushResult && (
                    <div className="p-2.5 rounded bg-[#172e18] border border-[#22c55e] text-[#bbf7d0] text-[11px] flex items-center justify-between flex-wrap gap-2">
                      <span>
                        Pushed {pushResult.committedFiles.join(', ')} directly to branch <code>{pushResult.branch}</code>!
                      </span>
                      <a href={pushResult.branchUrl} target="_blank" rel="noreferrer" className="underline font-bold text-[#c8ff36]">
                        View on GitHub &rarr;
                      </a>
                    </div>
                  )}

                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-[10px] text-[#a4a69b] flex items-center gap-1">
                      <GitBranch size={12} /> Pushes directly to existing branch <code className="text-white">{targetBranch}</code> (no new branch created).
                    </span>
                    <button
                      type="button"
                      disabled={pushLoading}
                      onClick={handlePushCodeSuggestions}
                      className="px-4 py-2 bg-[#c8ff36] text-[#171816] rounded font-black text-[11px] hover:bg-[#d4ff69] cursor-pointer disabled:opacity-50"
                    >
                      {pushLoading ? `Pushing to ${targetBranch}...` : `Push AI Training Files to "${targetBranch}"`}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded bg-[#f4fae6] border border-[#d8ebaa] text-[#425816] text-[12px] font-bold">
                All core AI discovery files (<code>robots.txt</code>, <code>llms.txt</code>, JSON-LD) are already present on {readinessReport.hostname}!
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top 4 KPI Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
        <div className="p-4 rounded-lg bg-[#fffefa] border border-[#deddd5] shadow-sm">
          <div className="text-[10px] font-bold text-[#76786f] uppercase">Citation Rate</div>
          <div className="text-[26px] font-black text-[#171816] mt-1 flex items-baseline gap-1">
            <span>{metrics.citationRate}%</span>
          </div>
          <div className="text-[10px] text-[#76786f] mt-0.5">Direct source links in AI answers</div>
        </div>

        <div className="p-4 rounded-lg bg-[#fffefa] border border-[#deddd5] shadow-sm">
          <div className="text-[10px] font-bold text-[#76786f] uppercase">Mention Rate</div>
          <div className="text-[26px] font-black text-[#171816] mt-1 flex items-baseline gap-1">
            <span>{metrics.mentionRate}%</span>
          </div>
          <div className="text-[10px] text-[#76786f] mt-0.5">Brand named in generated response</div>
        </div>

        <div className="p-4 rounded-lg bg-[#fffefa] border border-[#deddd5] shadow-sm">
          <div className="text-[10px] font-bold text-[#76786f] uppercase">Avg. Answer Position</div>
          <div className="text-[26px] font-black text-[#171816] mt-1">
            <span>#{metrics.averagePosition}</span>
          </div>
          <div className="text-[10px] text-[#76786f] mt-0.5">Top-3 placement in list answers</div>
        </div>

        <div className="p-4 rounded-lg bg-[#fffefa] border border-[#deddd5] shadow-sm">
          <div className="text-[10px] font-bold text-[#76786f] uppercase">Positive Sentiment</div>
          <div className="text-[26px] font-black text-[#171816] mt-1">
            <span>{metrics.sentimentBreakdown.positive}%</span>
          </div>
          <div className="text-[10px] text-[#76786f] mt-0.5">Recommended vs neutral framing</div>
        </div>
      </div>

      {/* Surface Performance Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
        <div className="p-5 rounded-lg bg-[#fffefa] border border-[#deddd5] shadow-sm space-y-4">
          <h3 className="text-[14px] font-black text-[#171816]">Visibility by AI Engine Surface</h3>
          <div className="space-y-3">
            {(Object.keys(surfaceLabels) as AiSurface[]).map((surface) => {
              const info = surfaceLabels[surface]
              const data = metrics.surfaceScores[surface]
              return (
                <div key={surface} className="p-3 bg-[#f8f7f1] rounded border border-[#deddd5] text-[12px]">
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: info.color }} />
                      <span>{info.name}</span>
                    </span>
                    <span className="text-[#83ab21] font-black">{data.citationRate}% cited</span>
                  </div>
                  <div className="mt-2 flex items-center gap-4 text-[11px] text-[#76786f]">
                    <span>Mention Rate: <strong className="text-[#171816]">{data.mentionRate}%</strong></span>
                    <span>Direct Link Citations: <strong className="text-[#171816]">{data.citationRate}%</strong></span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Competitor Share of AI Citations */}
        <div className="p-5 rounded-lg bg-[#fffefa] border border-[#deddd5] shadow-sm space-y-4">
          <h3 className="text-[14px] font-black text-[#171816]">Competitor Share of Citations</h3>
          <p className="text-[11px] text-[#76786f]">
            How often your domain is recommended compared to top industry competitors for tracked niche queries.
          </p>

          <div className="space-y-2.5">
            {metrics.competitorShare.map((item, i) => {
              const isMine = item.domain === domain
              return (
                <div
                  key={item.domain}
                  className={`p-2.5 rounded border flex items-center justify-between text-[12px] ${
                    isMine
                      ? 'bg-[#f4fae6] border-[#d8ebaa] font-bold text-[#425816]'
                      : 'bg-[#fffefa] border-[#deddd5] text-[#55574f]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-black text-[#76786f]">#{i + 1}</span>
                    <span>{item.domain} {isMine && <span className="text-[#83ab21] font-black">(You)</span>}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-[80px] h-2 bg-[#e9e7df] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${item.citationShare}%`,
                          background: isMine ? '#83ab21' : '#a4a69b',
                        }}
                      />
                    </div>
                    <span className="font-black text-[12px] min-w-[35px] text-right">
                      {item.citationShare}%
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Recommendations to Lift AI Citations */}
      <div className="mt-6 p-5 rounded-lg bg-[#171816] text-white border border-[#353630] space-y-4">
        <div className="flex items-center gap-2 text-[11px] font-black text-[#c8ff36] uppercase tracking-wider">
          <Lightbulb size={15} /> Actionable GEO Recommendations
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {metrics.recommendations.map((rec) => (
            <div key={rec.title} className="p-4 bg-[#282924] rounded-lg border border-[#43453e] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-[#c8ff36] bg-[#c8ff36]/10 px-2 py-0.5 rounded">
                  {rec.targetSurface}
                </span>
                <span className="text-[10px] font-black text-[#a98aff]">{rec.impact}</span>
              </div>
              <h4 className="text-[13px] font-bold text-white leading-tight">{rec.title}</h4>
              <p className="text-[11px] text-[#b8b9b0] leading-relaxed">{rec.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Monitored Query List (Live Gemini Free Tier) */}
      <div className="mt-6 p-5 rounded-lg bg-[#fffefa] border border-[#deddd5] shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-[14px] font-black text-[#171816]">Live AI Prompt Observations (Free Gemini API)</h3>
          <span className="text-[11px] text-[#76786f]">API answers may differ from consumer web apps</span>
        </div>

        <form onSubmit={handleAddPrompt} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#76786f]" size={16} />
            <input
              type="text"
              value={newPrompt}
              onChange={(e) => setNewPrompt(e.target.value)}
              placeholder="Test a real query: 'best dental clinic in Hyderabad'..."
              className="w-full h-[38px] pl-9 pr-3 rounded border border-[#deddd5] bg-white text-[12px] outline-none"
            />
          </div>
          <input
            type="password"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="Free Gemini API key (optional if set on server)"
            className="h-[38px] px-3 rounded border border-[#deddd5] bg-white text-[12px] outline-none sm:w-64"
          />
          <button
            type="submit"
            disabled={testing}
            className="h-[38px] px-4 bg-[#171816] text-[#c8ff36] rounded text-[12px] font-black hover:bg-[#34352f] transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {testing ? <RefreshCw size={13} className="animate-spin" /> : <Plus size={14} />}
            <span>{testing ? 'Querying Gemini...' : 'Run Live Query'}</span>
          </button>
        </form>
        {promptError && (
          <div className="text-[12px] text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
            {promptError}
          </div>
        )}

        <div className="space-y-2 text-[12px] divide-y divide-[#f0eee6]">
          {observations.map((obs) => (
            <div key={obs.id} className="pt-3 pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-bold text-[#171816] flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: surfaceLabels[obs.surface].color }}
                  />
                  <span>&ldquo;{obs.prompt}&rdquo;</span>
                </div>
                <div className="text-[11px] text-[#76786f] flex items-center gap-3">
                  <span>Engine: {surfaceLabels[obs.surface].name}</span>
                  <span>Position: #{obs.positionInAnswer}</span>
                  {obs.citationUrl && (
                    <a
                      href={obs.citationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#83ab21] font-bold hover:underline inline-flex items-center gap-1"
                    >
                      <span>Cited Link</span>
                      <ExternalLink size={10} />
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-black bg-[#f4fae6] text-[#425816] border border-[#d8ebaa]">
                  BRAND CITED
                </span>
                <span className="text-[10px] font-bold text-[#76786f]" suppressHydrationWarning>
                  {new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(obs.testedAt))}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
