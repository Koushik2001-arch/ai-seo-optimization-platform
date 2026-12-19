'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Activity, ArrowDownToLine, ArrowRight, ArrowUpRight, BarChart3, Bot, ChevronDown, ChevronLeft, ChevronRight, Clock3, CircleAlert, CircleCheck, Cpu, Crown, Globe2, ImagePlus, LoaderCircle, LogOut, Megaphone, Search, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { AccountDeletionPanel } from '@/components/account-deletion-panel'
import { consumeScanResponse } from '@/lib/seo/consume-scan-stream'
import { MAX_SCAN_PAGES } from '@/lib/seo/constants'
import { getProjectScanFreshness } from '@/lib/seo/schedules'
import type { ScanProgress } from '@/lib/seo/types'
import { GoogleSearchConsoleCard } from '@/components/google-search-console-card'
import { GoogleAnalyticsCard } from '@/components/google-analytics-card'
import { KeywordIntelligencePanel } from '@/components/keyword-intelligence-panel'
import { ScanScoreBreakdown } from '@/components/scan-score-breakdown'
import { SeoReviewPanel } from '@/components/seo-review-panel'
import { AgentPipelineView } from '@/components/agent-pipeline-view'
import { AdsCampaignPlanner } from '@/components/ads-campaign-planner'
import { AdsCreativeStudio } from '@/components/ads-creative-studio'
import { CompetitorInsights } from '@/components/competitor-insights'
import { AiVisibilityTracker } from '@/components/ai-visibility-tracker'
import { DomainSslMonitor } from '@/components/domain-ssl-monitor'
import { PlanBillingPanel } from '@/components/plan-billing-panel'
import { hasPlanAccess, TAB_REQUIRED_PLAN, USER_PLANS, type PlanTier } from '@/lib/plans'
import { ShareReportControl } from '@/components/share-report-control'
import { ScanSchedulePanel } from '@/components/scan-schedule-panel'
import { WorkspaceSettings } from '@/components/workspace-settings'
import type { AdsCampaignDraftView, AdsCreativeView, SeoAiReview, SeoContentDraftView, SeoFinding, SeoScanAlertType, SeoScanFrequency, SeoScanScheduleStatus } from '@/lib/db/schema'

type WorkspaceTab =
  | 'overview'
  | 'websites'
  | 'reports'
  | 'agent'
  | 'ai-visibility'
  | 'monitoring'
  | 'keywords'
  | 'competitors'
  | 'analytics'
  | 'ads'
  | 'creatives'
  | 'team'
  | 'billing'
  | 'profile'

const TAB_LABELS: Record<WorkspaceTab, string> = {
  overview: 'Overview',
  websites: 'Websites',
  reports: 'Scan reports',
  agent: 'AI Growth Agent',
  'ai-visibility': 'AI Visibility & Training',
  monitoring: 'Monitoring & Expiry Alarms',
  keywords: 'Keyword rankings',
  competitors: 'Competitor insights',
  analytics: 'Analytics',
  ads: 'Ads planner',
  creatives: 'Creative studio',
  team: 'Workspace members',
  billing: 'Profile & Plans',
  profile: 'Account & privacy',
}

type Project = { id: string; websiteUrl: string; lastScannedAt: string | null; latestScore: number | null }
type Scan = { id: string; projectId: string; websiteUrl: string; score: number; pagesScanned: number; findings: SeoFinding[]; createdAt: string; review: SeoAiReview | null; contentDrafts: SeoContentDraftView[]; shareExpiresAt?: string | null; partial?: boolean; maxPages?: number }
type Schedule = { id: string; projectId: string; frequency: SeoScanFrequency; nextRunAt: string; lastRunAt: string | null; lastStatus: SeoScanScheduleStatus; consecutiveFailures: number; lastError: string | null }
type Alert = { id: string; projectId: string; alertType: SeoScanAlertType; message: string; isRead: boolean; createdAt: string }
type Props = { name: string; email: string; userId: string; emailVerified: boolean; initialPlanTier: PlanTier; initialProjects: Project[]; initialScans: Scan[]; initialDrafts: AdsCampaignDraftView[]; initialCreatives: AdsCreativeView[]; initialSchedules: Schedule[]; initialAlerts: Alert[]; initialNow: string; initialUrl?: string; invitationToken?: string; authorizationReturned?: boolean; analyticsAuthorizationReturned?: boolean }
type DestinationScanResult = { id: string; projectId: string; scannedUrl: string; score: number; pagesScanned: number; findings: SeoFinding[]; createdAt: string }

function prettyDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(value))
}

function hostLabel(value: string) {
  try { return new URL(value).hostname.replace(/^www\./, '') } catch { return value }
}

export function DashboardWorkspace({ name, email, userId, emailVerified, initialPlanTier, initialProjects, initialScans, initialDrafts, initialCreatives, initialSchedules, initialAlerts, initialNow, initialUrl = '', invitationToken, authorizationReturned = false, analyticsAuthorizationReturned = false }: Props) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview')
  const [planTier, setPlanTier] = useState<PlanTier>(initialPlanTier)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [openGroups, setOpenGroups] = useState<Record<'menus' | 'ai' | 'growth' | 'workspace', boolean>>({
    menus: true,
    ai: false,
    growth: false,
    workspace: false,
  })
  const [url, setUrl] = useState(initialUrl)

  function toggleMenuGroup(group: 'menus' | 'ai' | 'growth' | 'workspace') {
    setOpenGroups((prev) => ({ ...prev, [group]: !prev[group] }))
  }
  const [projects, setProjects] = useState(initialProjects)
  const [scans, setScans] = useState(initialScans)
  const [activeScan, setActiveScan] = useState<Scan | null>(null)
  const [selectedAgentScanId, setSelectedAgentScanId] = useState<string>(initialScans[0]?.id ?? '')
  const [pending, setPending] = useState(false)
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const tabParam = params.get('tab') as WorkspaceTab | null
    if (tabParam && tabParam in TAB_LABELS) {
      setActiveTab(tabParam)
      return
    }
    if (authorizationReturned) setActiveTab('keywords')
    else if (analyticsAuthorizationReturned) setActiveTab('analytics')
    else if (invitationToken) setActiveTab('team')
  }, [authorizationReturned, analyticsAuthorizationReturned, invitationToken])

  const isPro = hasPlanAccess(planTier, 'pro')
  const isProMax = hasPlanAccess(planTier, 'pro_max')
  const requiredTierForActiveTab = TAB_REQUIRED_PLAN[activeTab]
  const activeTabAllowed = hasPlanAccess(planTier, requiredTierForActiveTab)

  function navigateTab(tab: WorkspaceTab) {
    setActiveTab(tab)
    const nextUrl = new URL(window.location.href)
    nextUrl.searchParams.set('tab', tab)
    window.history.replaceState({}, '', nextUrl.toString())
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function runScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setActiveScan(null)
    setScanProgress({ phase: 'robots', pagesScanned: 0, maxPages: MAX_SCAN_PAGES, findingsCount: 0 })
    setPending(true)
    try {
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      })
      const result = await consumeScanResponse(response, setScanProgress)
      const scan: Scan = {
        id: result.id,
        projectId: result.projectId,
        websiteUrl: result.scannedUrl,
        score: result.score,
        pagesScanned: result.pagesScanned,
        findings: result.findings,
        createdAt: result.createdAt,
        review: null,
        contentDrafts: [],
        partial: result.partial,
        maxPages: result.maxPages,
      }
      setActiveScan(scan)
      // Remove any existing copy of this scan first so the list can never hold duplicate ids.
      setScans((current) => [scan, ...current.filter((entry) => entry.id !== scan.id)].slice(0, 20))
      setProjects((current) => {
        const existing = current.find((project) => project.id === scan.projectId)
        if (existing) return current.map((project) => project.id === scan.projectId ? { ...project, lastScannedAt: scan.createdAt, latestScore: scan.score } : project)
        return [{ id: scan.projectId, websiteUrl: scan.websiteUrl, lastScannedAt: scan.createdAt, latestScore: scan.score }, ...current]
      })
      setUrl(scan.websiteUrl)
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'The live scan could not be completed.')
    } finally {
      setPending(false)
      setScanProgress(null)
    }
  }

  function syncReview(scanId: string, review: SeoAiReview) {
    setActiveScan((current) => current?.id === scanId ? { ...current, review } : current)
    setScans((current) => current.map((scan) => scan.id === scanId ? { ...scan, review } : scan))
  }

  function syncContentDrafts(scanId: string, contentDrafts: SeoContentDraftView[]) {
    setActiveScan((current) => current?.id === scanId ? { ...current, contentDrafts } : current)
    setScans((current) => current.map((scan) => scan.id === scanId ? { ...scan, contentDrafts } : scan))
  }

  function syncShareExpiry(scanId: string, shareExpiresAt: string | null) {
    setActiveScan((current) => current?.id === scanId ? { ...current, shareExpiresAt } : current)
    setScans((current) => current.map((scan) => scan.id === scanId ? { ...scan, shareExpiresAt } : scan))
  }

  function syncDestinationScan(result: DestinationScanResult) {
    const scan: Scan = { ...result, websiteUrl: result.scannedUrl, review: null, contentDrafts: [] }
    setScans((current) => [scan, ...current.filter((entry) => entry.id !== scan.id)].slice(0, 20))
    setProjects((current) => {
      if (current.some((project) => project.id === scan.projectId)) {
        return current.map((project) => project.id === scan.projectId
          ? { ...project, lastScannedAt: scan.createdAt, latestScore: scan.score }
          : project)
      }
      return [{ id: scan.projectId, websiteUrl: scan.websiteUrl, lastScannedAt: scan.createdAt, latestScore: scan.score }, ...current]
    })
  }

  async function signOut() {
    await authClient.signOut()
    router.replace('/')
    router.refresh()
  }

  const freshnessNow = new Date(initialNow)
  const scheduleByProject = new Map(initialSchedules.map((schedule) => [schedule.projectId, schedule]))
  const criticalCount = activeScan?.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high').length ?? 0
  const findingGroups = activeScan ? [
    { title: 'Fix first', detail: 'Critical and high-impact issues that can block visibility.', findings: activeScan.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high') },
    { title: 'Fix next', detail: 'Improvements with a meaningful but less urgent impact.', findings: activeScan.findings.filter((finding) => finding.severity === 'medium') },
    { title: 'Nice to have', detail: 'Lower-priority opportunities and cleanup.', findings: activeScan.findings.filter((finding) => finding.severity === 'low') },
    { title: 'Already passing', detail: 'Positive checks observed in the fetched HTML.', findings: activeScan.findings.filter((finding) => finding.severity === 'good') },
  ].filter((group) => group.findings.length > 0) : []

  return (
    <main className={`workspace-shell${sidebarCollapsed ? ' workspace-shell-collapsed' : ''}`}>
      <header className="workspace-topbar">
        <div className="flex items-center gap-3 min-w-0">
          <a className="wordmark workspace-brand" href="/" aria-label="Rank Riot home" title="Rank Riot">
            <span className="mark-icon">R</span> RANK<span className="wordmark-light">RIOT</span><span className="wordmark-period">.</span>
          </a>
          <span className="workspace-separator" aria-hidden="true">/</span>
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span className="hidden sm:inline text-[#73746d]">{name}&apos;s workspace</span>
            <span className="hidden sm:inline workspace-separator">/</span>
            <span className="workspace-breadcrumb">{TAB_LABELS[activeTab]}</span>
          </div>
        </div>

        <div className="workspace-topbar-actions">
          <div className="workspace-topbar-user" title={`Signed in as ${email}`}>
            <span className="workspace-avatar !w-[22px] !h-[22px] !text-[9px]">{name.slice(0, 1).toUpperCase()}</span>
            <span className="hidden sm:inline font-bold text-[#34352f] text-[11px] max-w-[170px] truncate">{email}</span>
            <button
              type="button"
              onClick={() => navigateTab('billing')}
              className="workspace-badge-tag cursor-pointer"
              title="Manage Free, Pro (₹259/mo), and Pro Max (₹499/mo) profile"
            >
              {USER_PLANS[planTier].badge}
            </button>
          </div>

          <button
            type="button"
            className="workspace-topbar-logout"
            onClick={signOut}
            title={`Sign out of ${email}`}
          >
            <LogOut size={13} />
            <span>Sign out</span>
          </button>

          <button type="button" className="workspace-profile" onClick={() => navigateTab('profile')} title="Account settings">
            {name.slice(0, 1).toUpperCase()}
          </button>
        </div>
      </header>

      <div className="workspace-body-frame">
        <aside className={`workspace-sidebar${sidebarCollapsed ? ' workspace-sidebar-collapsed' : ''}`}>
          <button
            type="button"
            className="workspace-collapse-btn"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>

          <div className="workspace-sidebar-scroll">
            <nav className="workspace-nav" aria-label="Workspace navigation">
              {!sidebarCollapsed && (
                <button
                  type="button"
                  className="workspace-nav-group-btn"
                  onClick={() => toggleMenuGroup('menus')}
                  aria-expanded={openGroups.menus}
                >
                  <span>Menus</span>
                  {openGroups.menus ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
              )}
              {(sidebarCollapsed || openGroups.menus) && (
                <>
                  <button type="button" title="Overview" className={activeTab === 'overview' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('overview')}><Activity size={17} /> {!sidebarCollapsed && <>Overview</>}</button>
                  <button type="button" title="Websites" className={activeTab === 'websites' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('websites')}><Globe2 size={17} /> {!sidebarCollapsed && <>Websites <span>{projects.length}</span></>}</button>
                  <button type="button" title="Scan reports" className={activeTab === 'reports' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('reports')}><Search size={17} /> {!sidebarCollapsed && <>Scan reports <span>{scans.length}</span></>}</button>
                </>
              )}

              {isPro && (
                <>
                  {!sidebarCollapsed && (
                    <button
                      type="button"
                      className="workspace-nav-group-btn"
                      onClick={() => toggleMenuGroup('ai')}
                      aria-expanded={openGroups.ai}
                    >
                      <span>AI &amp; Monitoring</span>
                      {openGroups.ai ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>
                  )}
                  {(sidebarCollapsed || openGroups.ai) && (
                    <>
                      {isProMax && (
                        <button type="button" title="AI Growth Agent" className={activeTab === 'agent' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('agent')}><Cpu size={17} /> {!sidebarCollapsed && <>AI Growth Agent</>}</button>
                      )}
                      <button type="button" title="AI Visibility & Training" className={activeTab === 'ai-visibility' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('ai-visibility')}><Bot size={17} /> {!sidebarCollapsed && <>AI Visibility &amp; Training</>}</button>
                      <button type="button" title="Monitoring & Alarms" className={activeTab === 'monitoring' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('monitoring')}><Clock3 size={17} /> {!sidebarCollapsed && <>Monitoring &amp; Alarms</>}</button>
                    </>
                  )}
                </>
              )}

              {isProMax && (
                <>
                  {!sidebarCollapsed && (
                    <button
                      type="button"
                      className="workspace-nav-group-btn"
                      onClick={() => toggleMenuGroup('growth')}
                      aria-expanded={openGroups.growth}
                    >
                      <span>Growth &amp; Ads</span>
                      {openGroups.growth ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>
                  )}
                  {(sidebarCollapsed || openGroups.growth) && (
                    <>
                      <button type="button" title="Keyword rankings" className={activeTab === 'keywords' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('keywords')}><BarChart3 size={17} /> {!sidebarCollapsed && <>Keyword rankings</>}</button>
                      <button type="button" title="Competitor insights" className={activeTab === 'competitors' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('competitors')}><Globe2 size={17} /> {!sidebarCollapsed && <>Competitor insights</>}</button>
                      <button type="button" title="Analytics" className={activeTab === 'analytics' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('analytics')}><BarChart3 size={17} /> {!sidebarCollapsed && <>Analytics</>}</button>
                      <button type="button" title="Ads planner" className={activeTab === 'ads' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('ads')}><Megaphone size={17} /> {!sidebarCollapsed && <>Ads planner <span>{initialDrafts.length}</span></>}</button>
                      <button type="button" title="Creative studio" className={activeTab === 'creatives' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('creatives')}><ImagePlus size={17} /> {!sidebarCollapsed && <>Creative studio <span>{initialCreatives.length}</span></>}</button>
                    </>
                  )}
                </>
              )}

              {!sidebarCollapsed && (
                <button
                  type="button"
                  className="workspace-nav-group-btn"
                  onClick={() => toggleMenuGroup('workspace')}
                  aria-expanded={openGroups.workspace}
                >
                  <span>Workspace</span>
                  {openGroups.workspace ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
              )}
              {(sidebarCollapsed || openGroups.workspace) && (
                <>
                  <button type="button" title="Profile & Plans" className={activeTab === 'billing' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('billing')}><Crown size={17} /> {!sidebarCollapsed && <>Profile &amp; Plans <span>{USER_PLANS[planTier].badge}</span></>}</button>
                  {isProMax && (
                    <>
                      <button type="button" title="Workspace members" className={activeTab === 'team' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('team')}><Users size={17} /> {!sidebarCollapsed && <>Workspace members</>}</button>
                      <a href="/admin" title="Agency view"><Sparkles size={17} /> {!sidebarCollapsed && <>Agency view <ArrowUpRight size={13} /></>}</a>
                    </>
                  )}
                  <button type="button" title="Account & privacy" className={activeTab === 'profile' ? 'workspace-nav-active' : ''} onClick={() => navigateTab('profile')}><ShieldCheck size={17} /> {!sidebarCollapsed && <>Account &amp; privacy</>}</button>
                </>
              )}
            </nav>
          </div>

          <div className="workspace-sidebar-bottom">
            <div className="workspace-owner" title={`${name} · ${USER_PLANS[planTier].name}`}>
              <div className="workspace-avatar">{name.slice(0, 1).toUpperCase()}</div>
              {!sidebarCollapsed && <div><small>{USER_PLANS[planTier].name}</small><b>{name}</b></div>}
            </div>
            <button className="workspace-logout" onClick={signOut} title="Sign out"><LogOut size={16} /> {!sidebarCollapsed && 'Sign out'}</button>
          </div>
        </aside>

        <section className="workspace-main" id="overview">
          <div className="workspace-content">
          {!activeTabAllowed ? (
            <section className="workspace-section space-y-4">
              <div className="workspace-section-heading">
                <div>
                  <span className="panel-kicker">UPGRADE REQUIRED</span>
                  <h2>{TAB_LABELS[activeTab]} is available on {USER_PLANS[requiredTierForActiveTab].name}</h2>
                  <p className="text-[13px] text-[#76786f] mt-1">
                    Your workspace is currently on <strong>{USER_PLANS[planTier].name}</strong> ({USER_PLANS[planTier].priceLabel}). Upgrade to {USER_PLANS[requiredTierForActiveTab].name} ({USER_PLANS[requiredTierForActiveTab].priceLabel}) to unlock this feature.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateTab('billing')}
                className="px-4 py-2 bg-[#171816] text-[#c8ff36] rounded-lg text-[12px] font-black inline-flex items-center gap-2 cursor-pointer"
              >
                <Crown size={14} />
                <span>View Profile Plans &amp; Upgrade</span>
              </button>
            </section>
          ) : null}

          {activeTabAllowed && activeTab === 'overview' && (
            <>
              <div className="workspace-welcome"><div><span className="panel-kicker">LIVE WEBSITE INTELLIGENCE</span><h1>Let&apos;s make your site easier to find.</h1><p>Run a robots-aware crawl of up to 50 public pages, keep every report, and work through evidence-backed fixes.</p></div><span className="workspace-live"><i /> PRIVATE WORKSPACE</span></div>

              <section className="workspace-scan-card" aria-labelledby="scan-heading">
                <div className="workspace-scan-copy"><span className="workspace-step">START WITH A LIVE CRAWL</span><h2 id="scan-heading">What should we scan?</h2><p>Rank Riot respects robots.txt, follows same-site links and sitemaps, and checks up to 50 public HTML pages. Your report is saved to this account.</p></div>
                <form className="workspace-scan-form" onSubmit={runScan}>
                  <label className="sr-only" htmlFor="workspace-url">Website address</label>
                  <Globe2 size={18} aria-hidden="true" />
                  <input id="workspace-url" type="url" inputMode="url" autoComplete="url" placeholder="https://yourwebsite.com" value={url} onChange={(event) => setUrl(event.target.value)} required maxLength={2048} disabled={pending} />
                  <button className="button button-lime" disabled={pending}>{pending ? <><LoaderCircle className="spin" size={16} /> Scanning</> : <>Run live scan <ArrowRight size={16} /></>}</button>
                </form>
                {pending && <div className="scan-progress" role="status"><span className="scan-progress-bar" /><span>{scanProgress?.phase === 'crawl' ? `Checking page ${scanProgress.pagesScanned} of ${scanProgress.maxPages} · ${scanProgress.findingsCount} findings so far${scanProgress.currentUrl ? ` · ${hostLabel(scanProgress.currentUrl)}` : ''}…` : 'Checking robots.txt and sitemap before the crawl…'}</span></div>}
                {error && <p className="workspace-error" role="alert"><CircleAlert size={16} /> {error}</p>}
              </section>

              {activeScan && <section className="live-report" aria-live="polite" aria-labelledby="live-report-title">
                <div className="live-report-head"><div><span className="panel-kicker">COMPLETED {prettyDate(activeScan.createdAt).toUpperCase()}</span><h2 id="live-report-title">Live scan · {hostLabel(activeScan.websiteUrl)}</h2></div><div className="report-header-actions"><a className="report-print-button" href={`/api/seo-fix-pack?scanId=${encodeURIComponent(activeScan.id)}`}><ArrowDownToLine size={15} /> Download fix pack</a><button className="report-print-button" type="button" onClick={() => window.print()}><ArrowDownToLine size={15} /> Print / save PDF</button><div className="live-score"><span>SEO score</span><strong>{activeScan.score}</strong><span>/100</span></div></div></div>
                <ShareReportControl key={`share-${activeScan.id}`} scanId={activeScan.id} initialExpiresAt={activeScan.shareExpiresAt ?? null} onShareChange={(expiresAt) => syncShareExpiry(activeScan.id, expiresAt)} />
                <ScanScoreBreakdown findings={activeScan.findings} />
                <div className="live-report-summary"><span><CircleCheck size={15} /> {activeScan.partial ? `Partial crawl · ${activeScan.pagesScanned} of ${activeScan.maxPages ?? MAX_SCAN_PAGES} pages checked` : `${activeScan.pagesScanned} ${activeScan.pagesScanned === 1 ? 'page' : 'pages'} checked`}</span><span><CircleAlert size={15} /> {criticalCount} high-priority {criticalCount === 1 ? 'issue' : 'issues'}</span></div>
                <div className="finding-groups">{findingGroups.map((group) => <section className="finding-group" key={group.title} aria-label={group.title}><header><div><h3>{group.title}</h3><p>{group.detail}</p></div><span>{group.findings.length}</span></header><div className="finding-list">{group.findings.map((finding) => <article className={`finding-card finding-${finding.severity}`} key={finding.id}><div className="finding-title-row"><span className="finding-indicator" /><h4>{finding.title}</h4><span className="finding-severity">{finding.severity}</span></div><small className="finding-category">{finding.category ?? 'on-page'}{finding.element ? ` · ${finding.element}` : ''}</small><p>{finding.evidence}</p><div className="finding-recommendation"><b>Next step</b><span>{finding.recommendation}</span></div></article>)}</div></section>)}</div>
                <SeoReviewPanel key={`review-${activeScan.id}`} scanId={activeScan.id} findings={activeScan.findings} initialReview={activeScan.review} initialContentDrafts={activeScan.contentDrafts} onReviewChange={(review) => syncReview(activeScan.id, review)} onContentDraftsChange={(drafts) => syncContentDrafts(activeScan.id, drafts)} />
              </section>}
            </>
          )}

          {activeTabAllowed && activeTab === 'reports' && (
            <section className="workspace-section" id="reports"><div className="workspace-section-heading"><div><span className="panel-kicker">REAL CRAWL HISTORY</span><h2>Recent reports</h2></div><span className="workspace-count">{scans.length} saved</span></div>
              <nav className="report-export-actions" aria-label="Download scan summaries"><a className="report-print-button" href="/api/seo-reports?period=weekly"><ArrowDownToLine size={14} /> Weekly · 7 days CSV</a><a className="report-print-button" href="/api/seo-reports?period=monthly"><ArrowDownToLine size={14} /> Monthly · 30 days CSV</a></nav>
              {scans.length ? <div className="workspace-report-list">{scans.map((scan) => <button className="workspace-report-row" key={scan.id} onClick={() => { setActiveScan(scan); navigateTab('overview') }}><span className="report-score">{scan.score}</span><span className="report-summary"><b>{hostLabel(scan.websiteUrl)}</b><small>{scan.pagesScanned} pages · {scan.findings.length} findings</small></span><time>{prettyDate(scan.createdAt)}</time><ArrowRight size={15} /></button>)}</div> : <div className="workspace-empty"><Search size={22} /><p>Your live scan reports will be saved here. Nothing here is sample data.</p></div>}
            </section>
          )}

          {activeTabAllowed && activeTab === 'agent' && (() => {
            const agentScan = activeScan ?? scans.find((s) => s.id === selectedAgentScanId) ?? scans[0] ?? null
            return (
              <section className="workspace-section" id="ai-growth-agent">
                <div className="workspace-section-heading">
                  <div>
                    <span className="panel-kicker">AUTONOMOUS CODE &amp; GITHUB PUSH</span>
                    <h2>AI Growth Agent</h2>
                  </div>
                  {scans.length > 0 && (
                    <select
                      aria-label="Select scan for AI Growth Agent"
                      value={agentScan?.id ?? ''}
                      onChange={(e) => setSelectedAgentScanId(e.target.value)}
                      className="h-[36px] px-3 rounded border border-[#deddd5] bg-white text-[12px] font-bold"
                    >
                      {scans.map((s) => (
                        <option key={s.id} value={s.id}>
                          {hostLabel(s.websiteUrl)} · Score {s.score}/100 ({prettyDate(s.createdAt)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {agentScan ? (
                  <AgentPipelineView
                    key={`agent-tab-${agentScan.id}`}
                    scanId={agentScan.id}
                    baselineScore={agentScan.score}
                    findings={agentScan.findings}
                    websiteUrl={agentScan.websiteUrl}
                  />
                ) : (
                  <div className="workspace-empty">
                    <Cpu size={22} />
                    <p>Run a live scan in Overview first so the AI Growth Agent can generate verified code fixes and push to your GitHub branch.</p>
                  </div>
                )}
              </section>
            )
          })()}

          {activeTabAllowed && activeTab === 'ai-visibility' && (
            <AiVisibilityTracker websiteUrl={url || activeScan?.websiteUrl || projects[0]?.websiteUrl || 'https://yourwebsite.com'} />
          )}

          {activeTabAllowed && activeTab === 'competitors' && (
            <CompetitorInsights siteUrl={url} onSiteUrlChange={setUrl} />
          )}

          {activeTabAllowed && activeTab === 'keywords' && (
            <>
              <GoogleSearchConsoleCard authorizationReturned={authorizationReturned} />
              <KeywordIntelligencePanel defaultDomain={activeScan ? hostLabel(activeScan.websiteUrl) : 'example.com'} />
            </>
          )}

          {activeTabAllowed && activeTab === 'analytics' && (
            <GoogleAnalyticsCard authorizationReturned={analyticsAuthorizationReturned} />
          )}

          {activeTabAllowed && activeTab === 'ads' && (
            <AdsCampaignPlanner initialDrafts={initialDrafts} onDestinationChecked={syncDestinationScan} />
          )}

          {activeTabAllowed && activeTab === 'creatives' && (
            <AdsCreativeStudio userId={userId} initialCreatives={initialCreatives} />
          )}

          {activeTabAllowed && activeTab === 'websites' && (
            <section className="workspace-section" id="websites"><div className="workspace-section-heading"><div><span className="panel-kicker">YOUR SITES</span><h2>Websites</h2></div><span className="workspace-count">{projects.length} saved</span></div>
              {projects.length ? <div className="workspace-project-list">{projects.map((project) => {
                const freshness = getProjectScanFreshness(project.lastScannedAt, scheduleByProject.get(project.id), freshnessNow)
                return <article className="workspace-project-row" key={project.id}><div className="project-favicon"><Globe2 size={17} /></div><div className="project-info"><a href={project.websiteUrl} target="_blank" rel="noreferrer">{hostLabel(project.websiteUrl)} <ArrowUpRight size={12} /></a><small>Last scan {project.lastScannedAt ? prettyDate(project.lastScannedAt) : 'Not scanned yet'}</small><span className={`schedule-status schedule-status-${freshness.tone}`} aria-label={`Scan freshness: ${freshness.label}`}>{freshness.label}</span></div><div className="project-score"><b>{project.latestScore ?? '—'}</b>{project.latestScore !== null && <span>/100</span>}</div><button className="project-rescan" onClick={() => { setUrl(project.websiteUrl); navigateTab('overview') }}>Scan again</button></article>
              })}</div> : <div className="workspace-empty"><Globe2 size={22} /><p>Your saved sites will appear here after the first scan.</p></div>}
            </section>
          )}

          {activeTabAllowed && activeTab === 'monitoring' && (
            <>
              <DomainSslMonitor userId={userId} projects={projects} initialUrl={url || activeScan?.websiteUrl || projects[0]?.websiteUrl || ''} />
              <ScanSchedulePanel projects={projects} schedules={initialSchedules} alerts={initialAlerts} />
            </>
          )}

          {activeTabAllowed && activeTab === 'team' && (
            <WorkspaceSettings inviteToken={invitationToken} />
          )}

          {activeTabAllowed && activeTab === 'billing' && (
            <PlanBillingPanel
              email={email}
              emailVerified={emailVerified}
              currentPlan={planTier}
              onPlanChanged={setPlanTier}
            />
          )}

          {activeTabAllowed && activeTab === 'profile' && (
            <section className="workspace-section" id="profile" aria-labelledby="account-settings-title">
              <div className="workspace-section-heading"><div><span className="panel-kicker">ACCOUNT AND PRIVACY</span><h2 id="account-settings-title">Account settings</h2></div></div>
              <div className="p-4 bg-white border border-[#deddd5] rounded-lg mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#83ab21] block">Customer Workspace Session</span>
                  <p className="text-[13px] text-[#171816] mt-0.5">Signed in as <strong>{email}</strong> ({name})</p>
                  <small className="text-[11px] text-[#76786f]">Every customer operates in their own isolated workspace with private scans, reports, and API keys.</small>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="px-4 py-2 border border-[#deddd5] rounded text-[11px] font-bold text-[#171816] hover:bg-[#f4f2ec] inline-flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>Sign out of workspace</span>
                </button>
              </div>
              <AccountDeletionPanel email={email} />
            </section>
          )}

          </div>
          <footer className="workspace-footer"><span><ShieldCheck size={14} /> Scan results are technical checks of public pages, not a promise of search ranking.</span><a href="/">Back to Rank Riot <ArrowUpRight size={12} /></a></footer>
        </section>
      </div>
    </main>
  )
}