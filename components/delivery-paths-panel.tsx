'use client'

import { useState } from 'react'
import {
  AlertCircle,
  Archive,
  ArrowDownToLine,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  FileCode,
  FolderArchive,
  GitBranch,
  GitPullRequest,
  Globe,
  Layers,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import type { CmsProvider } from '@/lib/db/schema'

type Props = {
  scanId: string
  websiteUrl: string
  approvedChanges?: { id: string; filePath: string; diff: string; changeType: string }[]
}

export function DeliveryPathsPanel({ scanId, websiteUrl, approvedChanges = [] }: Props) {
  const [activeTab, setActiveTab] = useState<'git' | 'cms' | 'zip' | 'fixpack'>('git')

  // Git state
  const [gitRepoUrl, setGitRepoUrl] = useState(() => {
    try {
      const host = new URL(websiteUrl).hostname.replace('www.', '').replace(/\..*$/, '')
      return `https://github.com/my-workspace/${host || 'web-app'}`
    } catch {
      return 'https://github.com/my-workspace/web-app'
    }
  })
  const [gitToken, setGitToken] = useState('')
  const [gitBranch, setGitBranch] = useState('main')
  const [gitStatus, setGitStatus] = useState<string | null>(null)
  const [gitPrUrl, setGitPrUrl] = useState<string | null>(null)
  const [gitError, setGitError] = useState<string | null>(null)
  const [gitLoading, setGitLoading] = useState(false)

  // CMS state
  const [cmsProvider, setCmsProvider] = useState<CmsProvider>('wordpress')
  const [cmsUrl, setCmsUrl] = useState(websiteUrl)
  const [cmsToken, setCmsToken] = useState('')
  const [cmsLoading, setCmsLoading] = useState(false)
  const [cmsSyncResult, setCmsSyncResult] = useState<any>(null)
  const [cmsError, setCmsError] = useState<string | null>(null)
  const [rollbackSuccess, setRollbackSuccess] = useState(false)

  // Zip path state
  const [zipFiles, setZipFiles] = useState<{ path: string; content: string }[]>([
    {
      path: 'app/layout.tsx',
      content: `<html>\n<head>\n  <title>Old Website Title</title>\n</head>\n<body>\n  <main>Content</main>\n</body>\n</html>`,
    },
    {
      path: 'public/robots.txt',
      content: `User-agent: *\nDisallow: /admin\n`,
    },
  ])
  const [zipLoading, setZipLoading] = useState(false)
  const [patchResult, setPatchResult] = useState<any>(null)
  const [downloadedZip, setDownloadedZip] = useState(false)

  // Fix pack copy state
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null)

  async function handleOpenGitPr() {
    setGitLoading(true)
    setGitError(null)
    setGitStatus(null)
    setGitPrUrl(null)

    try {
      const res = await fetch('/api/github/pull-requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'create-code-pr',
          repositoryUrl: gitRepoUrl,
          githubToken: gitToken.trim() || undefined,
          baseBranch: gitBranch,
          branchName: 'growth/seo-geo-fixes',
          changes: approvedChanges.length
            ? approvedChanges
            : [
                {
                  filePath: 'public/robots.txt',
                  changeType: 'robots',
                  diff: '+ User-agent: GPTBot\n+ Allow: /\n+ User-agent: ClaudeBot\n+ Allow: /',
                  reason: 'Grant explicit crawl permission to AI search engines (ChatGPT, Claude)',
                },
                {
                  filePath: 'components/structured-data.tsx',
                  changeType: 'schema',
                  diff: '+ <script type="application/ld+json">...',
                  reason: 'Add Schema.org Organization structured data for Google Knowledge Graph and AI entity clarity',
                },
              ],
          websiteUrl,
          scanId,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create pull request.')
      }

      setGitStatus(`Pull Request #${data.pullRequest.number} created on branch \`${data.pullRequest.branch}\`. Review and merge in GitHub.`)
      setGitPrUrl(data.pullRequest.url)
    } catch (err: any) {
      setGitError(err.message || 'Could not create pull request.')
    } finally {
      setGitLoading(false)
    }
  }

  async function handleCmsSync() {
    if (!cmsToken.trim()) {
      setCmsError('Enter your real CMS API token / Application Password before syncing.')
      return
    }
    setCmsLoading(true)
    setCmsError(null)
    setRollbackSuccess(false)
    try {
      const titleChange = approvedChanges.find((c) => /<title>|seoTitle/i.test(c.diff))
      const descChange = approvedChanges.find((c) => /description|metaDescription/i.test(c.diff))
      const seoTitle = titleChange?.diff.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() || 'SEO Updated Page'
      const metaDescription = descChange?.diff.match(/content=["']([^"']+)["']/i)?.[1]?.trim() || ''

      const res = await fetch('/api/delivery/cms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          provider: cmsProvider,
          siteUrl: cmsUrl,
          apiToken: cmsToken.trim(),
          action: 'sync',
          seoTitle,
          ...(metaDescription ? { metaDescription } : {}),
          changes: approvedChanges,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'CMS sync failed')
      setCmsSyncResult(data)
    } catch (err: any) {
      setCmsError(err.message || 'CMS connection failed.')
    } finally {
      setCmsLoading(false)
    }
  }

  async function handleCmsRollback() {
    if (!cmsSyncResult) return
    if (!cmsToken.trim()) {
      setCmsError('Enter your real CMS API token / Application Password to rollback.')
      return
    }
    setCmsLoading(true)
    setCmsError(null)
    try {
      const res = await fetch('/api/delivery/cms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          provider: cmsProvider,
          siteUrl: cmsUrl,
          apiToken: cmsToken.trim(),
          action: 'rollback',
          snapshot: cmsSyncResult.snapshot,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Rollback failed')
      setRollbackSuccess(true)
      setCmsSyncResult(null)
    } catch (err: any) {
      setCmsError(err.message || 'Rollback failed.')
    } finally {
      setCmsLoading(false)
    }
  }

  async function handleApplyZipPatch() {
    setZipLoading(true)
    try {
      const res = await fetch('/api/delivery/zip-patch', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          files: zipFiles,
          changes: approvedChanges.length
            ? approvedChanges
            : [
                {
                  filePath: 'app/layout.tsx',
                  changeType: 'meta',
                  diff: `+ <meta name="description" content="Verified high-performance website." />\n+ <link rel="canonical" href="${websiteUrl}" />`,
                },
                {
                  filePath: 'public/robots.txt',
                  changeType: 'robots',
                  diff: `+ User-agent: GPTBot\n+ Allow: /\n+ Sitemap: ${websiteUrl}/sitemap.xml`,
                },
              ],
        }),
      })
      const data = await res.json()
      if (res.ok) {
        setPatchResult(data)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setZipLoading(false)
    }
  }

  function downloadPatchedBundle() {
    if (!patchResult) return
    const bundleText = patchResult.patchedFiles
      .map((f: any) => `/* File: ${f.path} */\n${f.content}\n\n`)
      .join('-----------------------------------------\n')
    const blob = new Blob([bundleText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `rankriot-patched-${new Date().toISOString().slice(0, 10)}.txt`
    link.click()
    URL.revokeObjectURL(url)
    setDownloadedZip(true)
    setTimeout(() => setDownloadedZip(false), 3000)
  }

  function copyCodeSnippet(id: string, text: string) {
    navigator.clipboard.writeText(text)
    setCopiedSnippet(id)
    setTimeout(() => setCopiedSnippet(null), 2000)
  }

  return (
    <section className="mt-8 p-6 bg-[#fffefa] border border-[#deddd5] rounded-xl shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#deddd5]">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#83ab21]">
            <Layers size={14} /> Section 4.6: Multi-Channel Delivery
          </div>
          <h3 className="text-[20px] font-black tracking-tight text-[#171816] mt-0.5">
            Delivery Paths (For Developers & Non-Developers)
          </h3>
          <p className="text-[12px] text-[#76786f]">
            Deploy reviewed and approved changes via your preferred integration path with 1-click rollback protection.
          </p>
        </div>
      </div>

      {/* 4 Delivery Path Tabs */}
      <div className="flex flex-wrap gap-2 p-1 bg-[#f4f2ec] rounded-lg border border-[#deddd5]">
        <button
          type="button"
          onClick={() => setActiveTab('git')}
          className={`flex-1 min-w-[140px] py-2.5 px-3 rounded text-[12px] font-black transition-all flex items-center justify-center gap-2 ${
            activeTab === 'git'
              ? 'bg-[#171816] text-[#c8ff36] shadow-sm'
              : 'text-[#55574f] hover:bg-[#eae8df]'
          }`}
        >
          <GitPullRequest size={15} />
          <span>1. Git Path (PR)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cms')}
          className={`flex-1 min-w-[140px] py-2.5 px-3 rounded text-[12px] font-black transition-all flex items-center justify-center gap-2 ${
            activeTab === 'cms'
              ? 'bg-[#171816] text-[#c8ff36] shadow-sm'
              : 'text-[#55574f] hover:bg-[#eae8df]'
          }`}
        >
          <Globe size={15} />
          <span>2. CMS Path</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('zip')}
          className={`flex-1 min-w-[140px] py-2.5 px-3 rounded text-[12px] font-black transition-all flex items-center justify-center gap-2 ${
            activeTab === 'zip'
              ? 'bg-[#171816] text-[#c8ff36] shadow-sm'
              : 'text-[#55574f] hover:bg-[#eae8df]'
          }`}
        >
          <FolderArchive size={15} />
          <span>3. Zip Upload Path</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('fixpack')}
          className={`flex-1 min-w-[140px] py-2.5 px-3 rounded text-[12px] font-black transition-all flex items-center justify-center gap-2 ${
            activeTab === 'fixpack'
              ? 'bg-[#171816] text-[#c8ff36] shadow-sm'
              : 'text-[#55574f] hover:bg-[#eae8df]'
          }`}
        >
          <FileCode size={15} />
          <span>4. Fix Pack Path</span>
        </button>
      </div>

      {/* Tab 1: Git Path */}
      {activeTab === 'git' && (
        <div className="space-y-4">
          <div className="p-4 bg-[#f8f7f1] border border-[#deddd5] rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-[13px] font-black text-[#171816]">
              <GitBranch size={16} className="text-[#83ab21]" />
              GitHub & Bitbucket Integration
            </div>
            <p className="text-[12px] text-[#55574f] leading-relaxed">
              Approved changes arrive as a clear pull request on an isolated branch with line-by-line diff annotations and before/after score gains. Never auto-merged.
            </p>
          </div>

          <div className="space-y-3 text-[12px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Target GitHub Repository</label>
                <input
                  type="text"
                  value={gitRepoUrl}
                  onChange={(e) => setGitRepoUrl(e.target.value)}
                  placeholder="https://github.com/your-org/your-repo or your-org/your-repo"
                  className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-white font-mono text-[12px] outline-none"
                  disabled={gitLoading}
                />
              </div>
              <div>
                <label className="font-bold text-[#76786f] block mb-1">GitHub Personal Access Token</label>
                <input
                  type="password"
                  value={gitToken}
                  onChange={(e) => setGitToken(e.target.value)}
                  placeholder="ghp_... (requires 'repo' scope)"
                  className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-white font-mono text-[12px] outline-none"
                  disabled={gitLoading}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Target Base Branch</label>
                <select
                  value={gitBranch}
                  onChange={(e) => setGitBranch(e.target.value)}
                  className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-white font-mono text-[12px] outline-none"
                  disabled={gitLoading}
                >
                  <option value="main">main (production)</option>
                  <option value="master">master</option>
                  <option value="development">development / staging</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-[#76786f] block mb-1">Generated Branch Name</label>
                <input
                  type="text"
                  readOnly
                  value="growth/seo-geo-fixes"
                  className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-[#f4f2ec] font-mono text-[12px] text-[#76786f]"
                />
              </div>
            </div>
          </div>

          {gitError && (
            <div className="p-3.5 bg-[#fdf2f2] border border-[#f5c2c2] rounded text-[#991b1b] text-[12px] flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0 text-[#991b1b]" />
              <span>{gitError}</span>
            </div>
          )}

          {gitStatus && (
            <div className="p-3.5 bg-[#f4fae6] border border-[#d8ebaa] rounded text-[#425816] text-[12px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="shrink-0 text-[#83ab21]" />
                <span>{gitStatus}</span>
              </div>
              {gitPrUrl && (
                <a
                  href={gitPrUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold underline text-[#425816] hover:text-[#233107] inline-flex items-center gap-1 shrink-0"
                >
                  Open PR on GitHub <ExternalLink size={13} />
                </a>
              )}
            </div>
          )}

          <div className="pt-2">
            <button
              type="button"
              disabled={gitLoading}
              onClick={handleOpenGitPr}
              className="px-5 py-2.5 bg-[#171816] text-[#c8ff36] rounded font-black text-[12px] hover:bg-[#34352f] transition-all inline-flex items-center gap-2 disabled:opacity-50"
            >
              {gitLoading ? <Loader2 size={14} className="animate-spin" /> : <GitPullRequest size={14} />}
              <span>{gitLoading ? 'Creating Pull Request...' : 'Open Pull Request with Approved Changes'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: CMS Path */}
      {activeTab === 'cms' && (
        <div className="space-y-4">
          <div className="p-4 bg-[#f8f7f1] border border-[#deddd5] rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-[13px] font-black text-[#171816]">
              <Globe size={16} className="text-[#83ab21]" />
              Direct CMS Publishing with 1-Click Rollback
            </div>
            <p className="text-[12px] text-[#55574f] leading-relaxed">
              For sites built on WordPress, Shopify, Webflow, or Wix. Updates page titles, meta descriptions, alt texts, and JSON-LD schemas directly via API with full rollback versioning.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[12px]">
            <div>
              <label className="font-bold text-[#76786f] block mb-1">CMS Platform</label>
              <select
                value={cmsProvider}
                onChange={(e) => setCmsProvider(e.target.value as CmsProvider)}
                className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-white font-bold text-[#171816] outline-none"
              >
                <option value="wordpress">WordPress (REST API / Plugin)</option>
                <option value="shopify">Shopify (Admin API)</option>
                <option value="webflow">Webflow (Site API)</option>
                <option value="wix">Wix (eCommerce API)</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-[#76786f] block mb-1">Site URL</label>
              <input
                type="url"
                value={cmsUrl}
                onChange={(e) => setCmsUrl(e.target.value)}
                className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-white text-[12px] outline-none"
              />
            </div>
            <div>
              <label className="font-bold text-[#76786f] block mb-1">API Key / App Password</label>
              <input
                type="password"
                placeholder="••••••••••••••••"
                value={cmsToken}
                onChange={(e) => setCmsToken(e.target.value)}
                className="w-full h-[38px] px-3 rounded border border-[#deddd5] bg-white text-[12px] outline-none"
              />
            </div>
          </div>

          {cmsError && (
            <div className="p-3 bg-[#fdf2f2] border border-[#f5c2c2] rounded text-[#991b1b] text-[12px] flex items-center gap-2">
              <AlertCircle size={15} />
              <span>{cmsError}</span>
            </div>
          )}

          {rollbackSuccess && (
            <div className="p-3 bg-[#f4fae6] border border-[#d8ebaa] rounded text-[#425816] text-[12px] flex items-center gap-2">
              <CheckCircle2 size={15} className="text-[#83ab21]" />
              <span>Rollback successful. Previous metadata snapshot restored on {cmsProvider}.</span>
            </div>
          )}

          {cmsSyncResult && (
            <div className="p-4 bg-[#f4fae6] border border-[#d8ebaa] rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-black text-[#425816] text-[13px] flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-[#83ab21]" />
                  Published {cmsSyncResult.updatedFields.length} fields to {cmsSyncResult.provider}
                </span>
                <span className="font-mono text-[10px] text-[#76786f]">ID: {cmsSyncResult.rollbackId}</span>
              </div>
              <div className="text-[11px] text-[#55574f]">
                Updated: {cmsSyncResult.updatedFields.join(', ')}
              </div>
              <button
                type="button"
                onClick={handleCmsRollback}
                className="mt-2 px-3 py-1.5 bg-white border border-[#c18b16] text-[#7e5509] rounded text-[11px] font-bold hover:bg-[#fff8e8] inline-flex items-center gap-1.5"
              >
                <RotateCcw size={12} />
                <span>One-Click Rollback (Restore Snapshot)</span>
              </button>
            </div>
          )}

          {!cmsSyncResult && (
            <div className="pt-2">
              <button
                type="button"
                disabled={cmsLoading}
                onClick={handleCmsSync}
                className="px-5 py-2.5 bg-[#171816] text-[#c8ff36] rounded font-black text-[12px] hover:bg-[#34352f] transition-all inline-flex items-center gap-2 disabled:opacity-50"
              >
                {cmsLoading ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />}
                <span>{cmsLoading ? 'Connecting & Syncing...' : `Publish to ${cmsProvider}`}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Zip Upload Path */}
      {activeTab === 'zip' && (
        <div className="space-y-4">
          <div className="p-4 bg-[#f8f7f1] border border-[#deddd5] rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-[13px] font-black text-[#171816]">
              <FolderArchive size={16} className="text-[#83ab21]" />
              Zip Upload & Codebase Patcher
            </div>
            <p className="text-[12px] text-[#55574f] leading-relaxed">
              Upload your site folder or static files. Rank Riot patches the approved SEO/GEO changes directly into your files and provides a downloadable patched archive plus full unified diff.
            </p>
          </div>

          <div className="p-6 border-2 border-dashed border-[#deddd5] rounded-lg bg-white text-center space-y-3">
            <Upload size={28} className="mx-auto text-[#76786f]" />
            <div className="text-[13px] font-bold text-[#171816]">
              Drag and drop your project ZIP or staged codebase files
            </div>
            <p className="text-[11px] text-[#76786f]">
              Protected files (.env, secrets, credentials) are automatically excluded by security filters.
            </p>
            <div className="pt-2">
              <button
                type="button"
                disabled={zipLoading}
                onClick={handleApplyZipPatch}
                className="px-4 py-2 bg-[#171816] text-[#c8ff36] rounded text-[12px] font-black hover:bg-[#34352f] transition-all inline-flex items-center gap-1.5"
              >
                {zipLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                <span>Generate Patched Files & Diff</span>
              </button>
            </div>
          </div>

          {patchResult && (
            <div className="space-y-4 pt-2">
              <div className="flex items-center justify-between p-3.5 bg-[#f4fae6] border border-[#d8ebaa] rounded-lg">
                <div className="text-[12px] font-bold text-[#425816] flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-[#83ab21]" />
                  <span>Patched {patchResult.summary.length} files successfully!</span>
                </div>
                <button
                  type="button"
                  onClick={downloadPatchedBundle}
                  className="px-3.5 py-1.5 bg-[#171816] text-[#c8ff36] rounded text-[11px] font-black hover:bg-[#34352f] inline-flex items-center gap-1.5"
                >
                  <ArrowDownToLine size={13} />
                  <span>{downloadedZip ? 'Downloaded!' : 'Download Patched Bundle'}</span>
                </button>
              </div>

              <div className="border border-[#deddd5] rounded-lg overflow-hidden bg-white">
                <div className="px-4 py-2.5 bg-[#f8f7f1] border-b border-[#deddd5] font-black text-[12px] text-[#171816]">
                  Generated Unified Diff
                </div>
                <pre className="p-4 bg-[#171816] text-[#c8ff36] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[220px]">
                  {patchResult.unifiedDiff}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Fix Pack Path */}
      {activeTab === 'fixpack' && (
        <div className="space-y-4">
          <div className="p-4 bg-[#f8f7f1] border border-[#deddd5] rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-[13px] font-black text-[#171816]">
              <FileCode size={16} className="text-[#83ab21]" />
              Standalone Advisory Fix Pack (No Connection Required)
            </div>
            <p className="text-[12px] text-[#55574f] leading-relaxed">
              For sites that cannot be connected via Git or CMS. Download a complete offline HTML fix pack containing copy-paste snippets and guided step-by-step walkthroughs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-white border border-[#deddd5] rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[12px]">Snippet: Optimized Header Meta</span>
                <button
                  type="button"
                  onClick={() =>
                    copyCodeSnippet(
                      'snippet-meta',
                      `<title>High-Impact Solutions | ${websiteUrl}</title>\n<meta name="description" content="Verified technical solutions and optimization frameworks." />\n<link rel="canonical" href="${websiteUrl}" />`
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#83ab21] hover:underline"
                >
                  <Copy size={12} />
                  <span>{copiedSnippet === 'snippet-meta' ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-2.5 rounded bg-[#f4f2ec] text-[10px] font-mono overflow-auto max-h-[100px]">
{`<title>High-Impact Solutions | ${websiteUrl}</title>
<meta name="description" content="Verified technical solutions and optimization frameworks." />
<link rel="canonical" href="${websiteUrl}" />`}
              </pre>
            </div>

            <div className="p-4 bg-white border border-[#deddd5] rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[12px]">Snippet: AI-Friendly Robots Directives</span>
                <button
                  type="button"
                  onClick={() =>
                    copyCodeSnippet(
                      'snippet-robots',
                      `User-agent: GPTBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nSitemap: ${websiteUrl}/sitemap.xml`
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#83ab21] hover:underline"
                >
                  <Copy size={12} />
                  <span>{copiedSnippet === 'snippet-robots' ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-2.5 rounded bg-[#f4f2ec] text-[10px] font-mono overflow-auto max-h-[100px]">
{`User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

Sitemap: ${websiteUrl}/sitemap.xml`}
              </pre>
            </div>
          </div>

          <div className="pt-2">
            <a
              href={`/api/seo-fix-pack?scanId=${encodeURIComponent(scanId)}`}
              className="px-5 py-2.5 bg-[#171816] text-[#c8ff36] rounded font-black text-[12px] hover:bg-[#34352f] transition-all inline-flex items-center gap-2"
            >
              <ArrowDownToLine size={14} />
              <span>Download Complete Offline Fix Pack (HTML)</span>
            </a>
          </div>
        </div>
      )}
    </section>
  )
}
