'use client'

import { useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  FileCode,
  GitPullRequest,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react'
import type { AgentPipelineResult } from '@/lib/seo/agent-pipeline'
import { parseGitHubRepoUrl } from '@/lib/seo/repo-understanding'
import type { SeoFinding } from '@/lib/db/schema'

type Props = {
  scanId: string
  baselineScore: number
  findings: SeoFinding[]
  websiteUrl: string
}

export function AgentPipelineView({ scanId, baselineScore, findings, websiteUrl }: Props) {
  const [running, setRunning] = useState(false)
  const [pipelineData, setPipelineData] = useState<AgentPipelineResult | null>(null)
  const [selectedRound, setSelectedRound] = useState<number>(1)
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({
    fixer: true,
    strategist: true,
    judge: true,
  })
  const [approvedChanges, setApprovedChanges] = useState<Record<string, 'approved' | 'rejected'>>({})
  const [repoUrl, setRepoUrl] = useState(() => {
    try {
      const host = new URL(websiteUrl).hostname.replace('www.', '').replace(/\..*$/, '')
      return `https://github.com/my-workspace/${host || 'web-app'}`
    } catch {
      return 'https://github.com/my-workspace/seo-platform'
    }
  })
  const [githubToken, setGithubToken] = useState('')
  const [llmProvider, setLlmProvider] = useState<'auto' | 'groq' | 'nvidia' | 'gemini'>('auto')
  const [llmApiKey, setLlmApiKey] = useState('')
  const [baseBranch, setBaseBranch] = useState('main')
  const [branches, setBranches] = useState<{ name: string; protected: boolean; sha: string }[]>([])
  const [totalBranches, setTotalBranches] = useState<number | null>(null)
  const [branchesLoading, setBranchesLoading] = useState(false)
  const [pushMode, setPushMode] = useState<'direct' | 'pr'>('direct')
  const [prLoading, setPrLoading] = useState(false)
  const [prError, setPrError] = useState<string | null>(null)
  const [createdPr, setCreatedPr] = useState<{ url: string; number: number; branch: string; title: string } | null>(null)
  const [pushedBranchResult, setPushedBranchResult] = useState<{ branch: string; branchUrl: string; committedFiles: string[]; commitUrls: string[] } | null>(null)
  const [prCreated, setPrCreated] = useState(false)
  const [deployStep, setDeployStep] = useState<'idle' | 'merging' | 'building' | 'deployed'>('idle')

  async function handleLoadBranches() {
    setBranchesLoading(true)
    setPrError(null)
    try {
      const res = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'list-branches',
          repositoryUrl: repoUrl,
          githubToken: githubToken.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not load repository branches.')
      setBranches(data.branches || [])
      setTotalBranches(typeof data.totalBranches === 'number' ? data.totalBranches : (data.branches?.length ?? 0))
      if (data.defaultBranch) {
        setBaseBranch(data.defaultBranch)
      } else if (data.branches?.length) {
        setBaseBranch(data.branches[0].name)
      }
    } catch (err: any) {
      setPrError(err.message || 'Failed to load repository branches.')
    } finally {
      setBranchesLoading(false)
    }
  }

  async function triggerPipelineRun() {
    setRunning(true)
    setPrCreated(false)
    const parsedRepo = parseGitHubRepoUrl(repoUrl)
    try {
      const res = await fetch('/api/agent-pipeline/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          scanId,
          baselineScore,
          findings,
          websiteUrl,
          repositoryOwner: parsedRepo?.owner || undefined,
          repositoryName: parsedRepo?.repo || undefined,
          baseBranch: baseBranch.trim() || 'main',
          githubToken: githubToken.trim() || undefined,
          provider: llmProvider === 'auto' ? undefined : llmProvider,
          apiKey: llmApiKey.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setPipelineData(data)
        setSelectedRound(data.rounds.length)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setRunning(false)
    }
  }

  function toggleLog(section: string) {
    setExpandedLogs((prev) => ({ ...prev, [section]: !prev[section] }))
  }

  function handleApproveChange(id: string, decision: 'approved' | 'rejected') {
    setApprovedChanges((prev) => ({ ...prev, [id]: decision }))
  }

  function handleApproveAll() {
    if (!pipelineData) return
    const all: Record<string, 'approved'> = {}
    for (const chg of pipelineData.changes) all[chg.id] = 'approved'
    setApprovedChanges(all)
  }

  async function handleCreatePullRequest() {
    if (!pipelineData) return
    setPrLoading(true)
    setPrError(null)
    setPushedBranchResult(null)

    const approvedList = pipelineData.changes.filter((c) => approvedChanges[c.id] === 'approved')
    const changesToPush = approvedList.length ? approvedList : pipelineData.changes

    try {
      if (pushMode === 'direct') {
        const res = await fetch('/api/github/pull-requests', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action: 'push-to-branch',
            repositoryUrl: repoUrl,
            githubToken: githubToken.trim() || undefined,
            targetBranch: baseBranch,
            changes: changesToPush,
            websiteUrl,
            scanId,
            baselineScore,
            projectedScore: pipelineData.run.projectedScore,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to push changes to the selected branch.')
        setPushedBranchResult({
          branch: data.branch,
          branchUrl: data.branchUrl,
          committedFiles: data.committedFiles || [],
          commitUrls: data.commitUrls || [],
        })
        setPrCreated(true)
        return
      }

      const res = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'create-code-pr',
          repositoryUrl: repoUrl,
          githubToken: githubToken.trim() || undefined,
          baseBranch,
          branchName: 'fix/seo-agent-optimizations-2026',
          changes: changesToPush,
          websiteUrl,
          scanId,
          baselineScore,
          projectedScore: pipelineData.run.projectedScore,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create pull request.')
      }

      setCreatedPr(data.pullRequest)
      setPrCreated(true)
    } catch (err: any) {
      setPrError(err.message || 'An error occurred while pushing to GitHub.')
    } finally {
      setPrLoading(false)
    }
  }

  const currentRoundData = pipelineData?.rounds.find((r) => r.roundNumber === selectedRound)
  const allApproved =
    pipelineData &&
    pipelineData.changes.length > 0 &&
    pipelineData.changes.every((c) => approvedChanges[c.id] === 'approved')

  return (
    <section className="mt-3 p-4 bg-[#fffefa] border border-[#deddd5] rounded-xl shadow-sm space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#deddd5]">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#83ab21]">
            <Cpu size={14} /> Core Engine · PDF Section 4.7
          </div>
          <h3 className="text-[20px] font-black tracking-tight text-[#171816] mt-0.5">
            Autonomous AI Agent Pipeline & Judge Loop
          </h3>
          <p className="text-[12px] text-[#76786f]">
            Fixer edits code &rarr; Senior Strategist optimizes GEO &rarr; Judge enforces deterministic gates + LLM rubric (max 5 rounds).
          </p>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={triggerPipelineRun}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#171816] text-[#c8ff36] rounded font-black text-[12px] hover:bg-[#34352f] transition-all whitespace-nowrap disabled:opacity-50"
        >
          {running ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              <span>Agents Running...</span>
            </>
          ) : (
            <>
              <Play size={14} />
              <span>Run Growth Crew</span>
            </>
          )}
        </button>
      </div>

      {/* CI-Pipeline Stage Stepper */}
      <div className="bg-[#171816] text-white p-4 rounded-lg overflow-x-auto">
        <div className="flex items-center min-w-[620px] justify-between text-[11px] font-bold">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#c8ff36] text-[#171816] grid place-items-center font-black text-[10px]">
              01
            </span>
            <div>
              <div className="text-[12px] font-black text-[#c8ff36]">Agent 1: Fixer</div>
              <div className="text-[9px] text-[#a4a69b]">Meta, schema & code edits</div>
            </div>
          </div>
          <ArrowRight size={14} className="text-[#55574f]" />

          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#a98aff] text-[#171816] grid place-items-center font-black text-[10px]">
              02
            </span>
            <div>
              <div className="text-[12px] font-black text-[#a98aff]">Agent 2: Strategist</div>
              <div className="text-[9px] text-[#a4a69b]">GEO formatting & intent</div>
            </div>
          </div>
          <ArrowRight size={14} className="text-[#55574f]" />

          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#ffb87c] text-[#171816] grid place-items-center font-black text-[10px]">
              03
            </span>
            <div>
              <div className="text-[12px] font-black text-[#ffb87c]">Agent 3: Judge</div>
              <div className="text-[9px] text-[#a4a69b]">Deterministic + Rubric</div>
            </div>
          </div>
          <ArrowRight size={14} className="text-[#55574f]" />

          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#8dcae9] text-[#171816] grid place-items-center font-black text-[10px]">
              04
            </span>
            <div>
              <div className="text-[12px] font-black text-[#8dcae9]">Human Review</div>
              <div className="text-[9px] text-[#a4a69b]">PR / Diff approval</div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-[#f8f7f1] border border-[#deddd5] rounded-lg">
        <div>
          <label className="block text-[10px] font-black uppercase text-[#76786f] mb-1">
            Free LLM Model (for Repo Understanding &amp; SEO/GEO Fixes)
          </label>
          <select
            value={llmProvider}
            onChange={(e) => setLlmProvider(e.target.value as 'auto' | 'groq' | 'nvidia' | 'gemini')}
            className="w-full h-8 px-2.5 rounded border border-[#deddd5] bg-white text-[12px]"
          >
            <option value="auto">Auto (GROQ / NVIDIA / GEMINI env key)</option>
            <option value="groq">Groq (Llama 3.3 70B)</option>
            <option value="nvidia">NVIDIA NIM (Llama 3.1 70B)</option>
            <option value="gemini">Google Gemini 2.5 Flash</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-black uppercase text-[#76786f] mb-1">
            Optional LLM API Key (Groq / NVIDIA / Gemini)
          </label>
          <input
            type="password"
            value={llmApiKey}
            onChange={(e) => setLlmApiKey(e.target.value)}
            placeholder="Uses server env key if left blank"
            className="w-full h-8 px-2.5 rounded border border-[#deddd5] bg-white text-[12px]"
          />
        </div>
      </div>

      {!pipelineData && !running && (
        <div className="p-8 text-center bg-[#f8f7f1] border border-[#deddd5] rounded-lg space-y-3">
          <Bot size={32} className="mx-auto text-[#83ab21]" />
          <h4 className="text-[16px] font-black text-[#171816]">Growth Crew Ready on Standby</h4>
          <p className="text-[12px] text-[#76786f] max-w-[480px] mx-auto leading-relaxed">
            Click &ldquo;Run Growth Crew&rdquo; to launch the sandboxed AI agents. The Fixer and Strategist will draft code patches, and the Judge will enforce build safety and score gain rules.
          </p>
        </div>
      )}

      {pipelineData && (
        <div className="space-y-6">
          {pipelineData.repoSummary && (
            <div className="p-3.5 bg-[#fbfdf5] border border-[#c6da96] rounded-lg text-[12px] space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-[#2f4210]">
                  Repo Understanding: {pipelineData.repoSummary.projectName} ({pipelineData.repoSummary.framework})
                </span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#edf5d8] text-[#2f4210]">
                  {pipelineData.repoSummary.source === 'readme'
                    ? 'From README.md'
                    : pipelineData.repoSummary.source === 'codebase-inferred'
                      ? 'Inferred from Repo Codebase (No README)'
                      : 'Website Scan Only'}
                  {pipelineData.llmProvider ? ` · ${pipelineData.llmProvider}` : ''}
                </span>
              </div>
              <p className="text-[#51534c]">{pipelineData.repoSummary.description}</p>
            </div>
          )}
          {/* Round Selector & Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[#f4f2ec] border border-[#deddd5] rounded-lg">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-extrabold text-[#76786f] uppercase">Execution Rounds:</span>
              <div className="flex gap-1.5">
                {pipelineData.rounds.map((r) => {
                  const isSelected = r.roundNumber === selectedRound
                  const passed = r.deterministicGatePassed && r.rubricReviewPassed
                  return (
                    <button
                      key={r.roundNumber}
                      type="button"
                      onClick={() => setSelectedRound(r.roundNumber)}
                      className={`px-3 py-1 rounded text-[11px] font-black transition-all flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-[#171816] text-[#c8ff36]'
                          : 'bg-white border border-[#deddd5] text-[#55574f] hover:bg-[#eae8df]'
                      }`}
                    >
                      <span>Round {r.roundNumber}</span>
                      {passed ? (
                        <CheckCircle2 size={12} className="text-[#83ab21]" />
                      ) : (
                        <XCircle size={12} className="text-[#991b1b]" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center gap-4 text-[11px]">
              <div>
                <span className="text-[#76786f]">Est. Token Cost: </span>
                <strong className="text-[#171816]">${(pipelineData.run.totalCostCents / 100).toFixed(2)}</strong>
              </div>
              <div className="flex items-center gap-1.5 font-bold">
                <span className="text-[#76786f]">Score Projection: </span>
                <span className="text-[#991b1b]">{pipelineData.run.baselineScore}</span>
                <ArrowRight size={11} className="text-[#76786f]" />
                <span className="text-[#83ab21] font-black text-[13px]">{pipelineData.run.projectedScore} / 100</span>
              </div>
            </div>
          </div>

          {/* Current Round Expandable Logs */}
          {currentRoundData && (
            <div className="space-y-3">
              {/* Fixer Log */}
              <div className="border border-[#deddd5] rounded-lg overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => toggleLog('fixer')}
                  className="w-full px-4 py-2.5 bg-[#f8f7f1] flex items-center justify-between text-left text-[12px] font-black"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#83ab21]" />
                    <span>Agent 1 (Fixer) Activity Log</span>
                  </div>
                  {expandedLogs.fixer ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {expandedLogs.fixer && (
                  <pre className="p-4 font-mono text-[11px] text-[#171816] bg-[#fffefa] leading-relaxed whitespace-pre-wrap">
                    {currentRoundData.fixerLog}
                  </pre>
                )}
              </div>

              {/* Strategist Log */}
              <div className="border border-[#deddd5] rounded-lg overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => toggleLog('strategist')}
                  className="w-full px-4 py-2.5 bg-[#f8f7f1] flex items-center justify-between text-left text-[12px] font-black"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#a98aff]" />
                    <span>Agent 2 (Senior Strategist) Enrichment Log</span>
                  </div>
                  {expandedLogs.strategist ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {expandedLogs.strategist && (
                  <pre className="p-4 font-mono text-[11px] text-[#171816] bg-[#fffefa] leading-relaxed whitespace-pre-wrap">
                    {currentRoundData.strategistLog}
                  </pre>
                )}
              </div>

              {/* Judge Decision & Rubric Gate */}
              <div className="border border-[#deddd5] rounded-lg overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => toggleLog('judge')}
                  className="w-full px-4 py-2.5 bg-[#f8f7f1] flex items-center justify-between text-left text-[12px] font-black"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#ffb87c]" />
                    <span>Agent 3 (Judge) Two-Layer Gate Verdict</span>
                  </div>
                  {expandedLogs.judge ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                {expandedLogs.judge && (
                  <div className="p-4 space-y-3 text-[12px]">
                    <div
                      className={`p-3 rounded border flex items-start gap-2.5 ${
                        currentRoundData.deterministicGatePassed
                          ? 'bg-[#f4fae6] border-[#d8ebaa] text-[#425816]'
                          : 'bg-[#fdf2f2] border-[#f5c2c2] text-[#991b1b]'
                      }`}
                    >
                      {currentRoundData.deterministicGatePassed ? (
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#83ab21]" />
                      ) : (
                        <XCircle size={16} className="mt-0.5 shrink-0" />
                      )}
                      <div>
                        <strong>Layer 1 (Deterministic Gate): </strong>
                        <span>{currentRoundData.deterministicNotes}</span>
                      </div>
                    </div>

                    <div
                      className={`p-3 rounded border flex items-start gap-2.5 ${
                        currentRoundData.rubricReviewPassed
                          ? 'bg-[#f4fae6] border-[#d8ebaa] text-[#425816]'
                          : 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]'
                      }`}
                    >
                      {currentRoundData.rubricReviewPassed ? (
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#83ab21]" />
                      ) : (
                        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      )}
                      <div>
                        <strong>Layer 2 (LLM Rubric Review): </strong>
                        <span>{currentRoundData.rubricVerdict}</span>
                      </div>
                    </div>

                    {currentRoundData.rejectionReason && (
                      <div className="p-3 bg-[#fff8e8] border border-[#ead39b] rounded text-[#543d13] text-[11px] leading-relaxed">
                        <strong>Judge Feedback Passed Back to Agents: </strong>
                        <span>{currentRoundData.rejectionReason}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Change-by-Change Diff Review (PDF Section 6 & 8) */}
          <div className="pt-4 border-t border-[#deddd5] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-[16px] font-black text-[#171816]">Change-by-Change Diff Review</h4>
                <p className="text-[11px] text-[#76786f]">
                  Review proposed code changes before pull request creation. Guardrail: No changes auto-merge.
                </p>
              </div>

              <button
                type="button"
                onClick={handleApproveAll}
                className="px-3 py-1.5 bg-[#f4f2ec] rounded text-[11px] font-black text-[#171816] hover:bg-[#e8e6dc] border border-[#deddd5]"
              >
                Approve All Changes
              </button>
            </div>

            <div className="space-y-4">
              {pipelineData.changes.map((change) => {
                const decision = approvedChanges[change.id] || 'pending'
                return (
                  <div
                    key={change.id}
                    className="border border-[#deddd5] rounded-lg overflow-hidden bg-white shadow-sm"
                  >
                    <div className="p-3.5 bg-[#f8f7f1] border-b border-[#deddd5] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileCode size={16} className="text-[#83ab21]" />
                        <span className="font-mono text-[12px] font-bold text-[#171816]">{change.filePath}</span>
                        <span className="text-[9px] uppercase font-black px-2 py-0.5 rounded bg-[#e9e7df] text-[#55574f]">
                          {change.changeType}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-[#83ab21] bg-[#f4fae6] px-2 py-0.5 rounded border border-[#d8ebaa]">
                          {change.expectedEffect}
                        </span>

                        <div className="flex items-center gap-1.5 ml-2">
                          <button
                            type="button"
                            onClick={() => handleApproveChange(change.id, 'approved')}
                            className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all flex items-center gap-1 ${
                              decision === 'approved'
                                ? 'bg-[#83ab21] text-white shadow-sm'
                                : 'bg-white border border-[#deddd5] text-[#55574f] hover:bg-[#f4f2ec]'
                            }`}
                          >
                            <Check size={12} /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApproveChange(change.id, 'rejected')}
                            className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all flex items-center gap-1 ${
                              decision === 'rejected'
                                ? 'bg-[#991b1b] text-white shadow-sm'
                                : 'bg-white border border-[#deddd5] text-[#55574f] hover:bg-[#f4f2ec]'
                            }`}
                          >
                            <X size={12} /> Reject
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-[#fffefa] text-[11px] text-[#55574f] border-b border-[#f0eee6]">
                      <strong>Reason: </strong> {change.reason}
                    </div>

                    <pre className="p-3.5 bg-[#171816] text-[#c8ff36] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[180px]">
                      {change.diff}
                    </pre>
                  </div>
                )
              })}
            </div>

            {/* GitHub Repository Integration & PR Delivery */}
            <div className="p-5 rounded-xl bg-[#171816] text-white flex flex-col gap-4 mt-6 border border-[#33352f]">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#33352f]">
                <div>
                  <div className="text-[13px] font-black flex items-center gap-2">
                    <GitPullRequest size={15} className="text-[#c8ff36]" />
                    <span>Automated Code Delivery &amp; Deployment</span>
                  </div>
                  <div className="text-[11px] text-[#a4a69b]">
                    Least-privilege PR pipeline with code diff checks, AST safety, and automated build triggering.
                  </div>
                </div>
                <div className="text-[12px] font-bold px-2.5 py-1 rounded bg-[#2e302b] text-[#c8ff36]">
                  {allApproved
                    ? '✓ All Changes Approved'
                    : `${Object.values(approvedChanges).filter((v) => v === 'approved').length} of ${pipelineData.changes.length} changes approved`}
                </div>
              </div>

              {/* GitHub Repo, Branch & Token Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-[#a4a69b] block">
                    Target GitHub Repository:
                  </label>
                  <input
                    type="text"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/your-org/your-repo or your-org/your-repo"
                    className="w-full px-3 py-1.5 rounded bg-[#171816] border border-[#3f413a] text-white font-mono text-[11px] focus:outline-none focus:border-[#c8ff36]"
                    disabled={prCreated || prLoading}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-[#a4a69b] block">
                      Target Branch {totalBranches !== null ? `(${totalBranches} ${totalBranches === 1 ? 'branch' : 'branches'} found)` : ''}:
                    </label>
                    <button
                      type="button"
                      onClick={handleLoadBranches}
                      disabled={branchesLoading || prLoading}
                      className="text-[10px] font-bold text-[#c8ff36] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {branchesLoading ? 'Loading branches...' : 'Load branches'}
                    </button>
                  </div>
                  {branches.length > 0 ? (
                    <select
                      value={baseBranch}
                      onChange={(e) => setBaseBranch(e.target.value)}
                      className="w-full px-3 py-1.5 rounded bg-[#171816] border border-[#3f413a] text-white font-mono text-[11px] focus:outline-none focus:border-[#c8ff36]"
                      disabled={prCreated || prLoading}
                    >
                      {branches.map((b) => (
                        <option key={b.name} value={b.name}>
                          {b.name} ({b.sha}){b.protected ? ' · protected' : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={baseBranch}
                      onChange={(e) => setBaseBranch(e.target.value)}
                      placeholder="main"
                      className="w-full px-3 py-1.5 rounded bg-[#171816] border border-[#3f413a] text-white font-mono text-[11px] focus:outline-none focus:border-[#c8ff36]"
                      disabled={prCreated || prLoading}
                    />
                  )}
                </div>
              </div>

              {branches.length > 0 && (
                <div className="p-2.5 rounded bg-[#171816] border border-[#3f413a] text-[11px] text-[#deddd5] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Found <strong className="text-[#c8ff36]">{totalBranches}</strong> branches in repo: which branch should we push to? Currently selected: <code className="text-white font-bold">{baseBranch}</code>
                  </span>
                  <div className="inline-flex items-center gap-2 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setPushMode('direct')}
                      className={`px-2 py-0.5 rounded font-bold cursor-pointer ${pushMode === 'direct' ? 'bg-[#c8ff36] text-[#171816]' : 'bg-[#2e302b] text-[#a4a69b]'}`}
                    >
                      Direct push (no new branch)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPushMode('pr')}
                      className={`px-2 py-0.5 rounded font-bold cursor-pointer ${pushMode === 'pr' ? 'bg-[#c8ff36] text-[#171816]' : 'bg-[#2e302b] text-[#a4a69b]'}`}
                    >
                      Create PR branch
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#a4a69b] block">
                  GitHub Personal Access Token (requires &apos;repo&apos; scope):
                </label>
                <input
                  type="password"
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder="ghp_... (or configure GITHUB_TOKEN environment variable)"
                  className="w-full px-3 py-1.5 rounded bg-[#171816] border border-[#3f413a] text-white font-mono text-[11px] focus:outline-none focus:border-[#c8ff36]"
                  disabled={prCreated || prLoading}
                />
              </div>

              {prError && (
                <div className="p-3 bg-[#3a1b1b] border border-[#991b1b] rounded text-[#fca5a5] text-[11px] flex items-start gap-2">
                  <AlertCircle size={15} className="mt-0.5 shrink-0 text-[#f87171]" />
                  <span>{prError}</span>
                </div>
              )}

              {/* Action Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <div className="text-[11px] text-[#a4a69b]">
                  {prCreated && pushedBranchResult ? (
                    <span className="text-[#86efac] font-medium flex items-center gap-1.5">
                      <CheckCircle2 size={13} />
                      Pushed {pushedBranchResult.committedFiles.length} file(s) directly to branch <code className="text-white bg-[#171816] px-1.5 py-0.5 rounded">{pushedBranchResult.branch}</code> (no new branch created)
                    </span>
                  ) : prCreated && createdPr ? (
                    <span className="text-[#86efac] font-medium flex items-center gap-1.5">
                      <CheckCircle2 size={13} />
                      Branch created: <code className="text-white bg-[#171816] px-1.5 py-0.5 rounded">{createdPr.branch}</code> &rarr; PR #{createdPr.number} open
                    </span>
                  ) : pushMode === 'direct' ? (
                    <span>Changes will be pushed directly to existing branch <code className="text-white bg-[#171816] px-1.5 py-0.5 rounded">{baseBranch}</code> without creating a new branch.</span>
                  ) : (
                    <span>Clicking below packages the verified AST diffs into a Pull Request targeting <code className="text-white bg-[#171816] px-1.5 py-0.5 rounded">{baseBranch}</code>.</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!prCreated ? (
                    <button
                      type="button"
                      disabled={!allApproved || prLoading}
                      onClick={handleCreatePullRequest}
                      className="px-4 py-2 bg-[#c8ff36] text-[#171816] rounded-md font-black text-[12px] hover:bg-[#d4ff69] transition-all disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {prLoading ? <Loader2 size={14} className="animate-spin" /> : <GitPullRequest size={14} />}
                      <span>
                        {prLoading
                          ? pushMode === 'direct'
                            ? `Pushing to ${baseBranch}...`
                            : 'Creating GitHub PR...'
                          : pushMode === 'direct'
                            ? `Push directly to "${baseBranch}"`
                            : `Open PR into "${baseBranch}"`}
                      </span>
                    </button>
                  ) : pushedBranchResult ? (
                    <a
                      href={pushedBranchResult.branchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 bg-[#2e302b] text-[#c8ff36] rounded text-[11px] font-bold hover:bg-[#3f413a] inline-flex items-center gap-1 underline"
                    >
                      View &quot;{pushedBranchResult.branch}&quot; on GitHub &rarr;
                    </a>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap">
                      {createdPr?.url ? (
                        <a
                          href={createdPr.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 bg-[#2e302b] text-[#c8ff36] rounded text-[11px] font-bold hover:bg-[#3f413a] inline-flex items-center gap-1 underline"
                        >
                          Review &amp; Merge PR #{createdPr.number} on GitHub &rarr;
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#b8b9b0]">
                          Open a PR above, then review and merge it on GitHub.
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          setDeployStep('building')
                          try {
                            const res = await fetch('/api/github/watchdog', {
                              method: 'POST',
                              headers: { 'content-type': 'application/json' },
                              body: JSON.stringify({ url: websiteUrl }),
                            })
                            if (res.ok) {
                              setDeployStep('deployed')
                            } else {
                              setDeployStep('idle')
                            }
                          } catch {
                            setDeployStep('idle')
                          }
                        }}
                        className="px-4 py-2 bg-[#22c55e] text-white rounded font-black text-[12px] hover:bg-[#16a34a] transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <Sparkles size={14} />
                        <span>Run Live Deploy Watchdog</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {deployStep === 'deployed' && (
                <div className="p-3 bg-[#172e18] border border-[#22c55e] rounded text-[11px] text-[#bbf7d0] flex items-center justify-between">
                  <span>
                    <strong>Watchdog Complete:</strong> Live site checked for noindex, robots.txt blocks, and missing title tags.
                  </span>
                  <a
                    href={websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold underline text-white hover:text-[#c8ff36]"
                  >
                    Visit Live Site &rarr;
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
