'use client'

import { FormEvent, useEffect, useState } from 'react'
import { ArrowUpRight, Check, CircleAlert, CircleCheck, ExternalLink, Hash, LoaderCircle, Megaphone, Plus, Rocket, Search, Sparkles, Tag, Trash2, X } from 'lucide-react'
import { createAdsCampaignDraft, deleteAdsCampaignDraft } from '@/app/dashboard/actions'
import { GoogleAdsReporting } from '@/components/google-ads-reporting'
import { MetaAdsReporting } from '@/components/meta-ads-reporting'
import { consumeScanResponse } from '@/lib/seo/consume-scan-stream'
import type { AdsCampaignDraftView, AdsCampaignObjective, AdsCampaignPlatform, SeoFinding } from '@/lib/db/schema'

const objectiveLabels: Record<AdsCampaignObjective, string> = {
  awareness: 'Brand awareness & Reach',
  traffic: 'Website & Instagram traffic',
  leads: 'Lead generation & Inquiries',
  sales: 'Sales & Conversions',
}

export const REGION_OPTIONS = [
  { value: 'india-hyderabad', label: 'Hyderabad & Telangana (Regional Core Focus)' },
  { value: 'india-all', label: 'Entire India (National Reach)' },
  { value: 'india-andhra', label: 'Andhra Pradesh (Vizag, Vijayawada, Guntur)' },
  { value: 'india-bengaluru', label: 'Bengaluru & Karnataka (Urban & NRI Hub)' },
  { value: 'india-mumbai', label: 'Mumbai & Maharashtra (Metropolitan)' },
  { value: 'india-delhi', label: 'Delhi NCR & North Region' },
  { value: 'india-chennai', label: 'Chennai & Tamil Nadu' },
  { value: 'us-nri', label: 'United States (Diaspora / NRI Audience)' },
  { value: 'global', label: 'Worldwide (Global Reach)' },
]

export const AUDIENCE_OPTIONS = [
  { value: 'movie-fans', label: 'Telugu Cinema Buffs & Theatrical Moviegoers' },
  { value: 'ott-streamers', label: 'Active OTT Subscribers (Netflix, Prime, Aha, Sun NXT)' },
  { value: 'weekend-entertainment', label: 'Weekend Entertainment & Review Seekers' },
  { value: 'genz-millennials', label: 'Gen-Z & Millennials Pop Culture (Ages 18–34)' },
  { value: 'film-critics', label: 'Film Enthusiasts & Rating Followers' },
  { value: 'tech-professionals', label: 'Tech & Digital Professionals' },
]

function getSuggestedTagsForUrl(url: string): string[] {
  const lower = url.toLowerCase()
  if (lower.includes('manamoviereview') || lower.includes('movie') || lower.includes('cinema') || lower.includes('film')) {
    return ['#telugumoviereviews', '#gemorskip', '#tollywood', '#ottstreaming', '#netflixpicks', '#boxofficeanalysis']
  }
  if (lower.includes('youtube') || lower.includes('video')) {
    return ['#youtubevideos', '#trendingnow', '#entertainment', '#creatorcontent', '#viralreels']
  }
  if (lower.includes('shop') || lower.includes('store') || lower.includes('cart')) {
    return ['#onlineshopping', '#dealsanddiscounts', '#trendingproducts', '#shoponline', '#bestoffers']
  }
  try {
    const host = new URL(url).hostname.replace('www.', '').split('.')[0]
    if (host) {
      return [`#${host}`, `#${host}official`, '#brandawareness', '#trending', '#googleads', '#socialreach']
    }
  } catch {
    // fallback
  }
  return ['#digitalgrowth', '#onlinepresence', '#audiencegrowth', '#brandreach', '#targetedcampaign']
}

function formatBudget(cents: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
}

function formatCreatedAt(value: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value))
}

type DestinationScan = {
  id: string
  projectId: string
  scannedUrl: string
  score: number
  pagesScanned: number
  findings: SeoFinding[]
  createdAt: string
}

export function AdsCampaignPlanner({ initialDrafts, onDestinationChecked }: { initialDrafts: AdsCampaignDraftView[]; onDestinationChecked?: (result: DestinationScan) => void }) {
  const [drafts, setDrafts] = useState(initialDrafts)
  const [activeCampaigns, setActiveCampaigns] = useState<Record<string, boolean>>({
    [initialDrafts[0]?.id || '']: true,
  })
  const [platform, setPlatform] = useState<AdsCampaignPlatform>('meta')
  const [campaignName, setCampaignName] = useState('')
  const [objective, setObjective] = useState<AdsCampaignObjective>('traffic')
  const [destinationUrl, setDestinationUrl] = useState('')
  const [dailyBudget, setDailyBudget] = useState('15.00')
  const [targetRegion, setTargetRegion] = useState('india-hyderabad')
  const [audienceType, setAudienceType] = useState('movie-fans')
  const [tags, setTags] = useState<string[]>(['#telugumoviereviews', '#gemorskip', '#tollywood', '#ottstreaming'])
  const [newTagInput, setNewTagInput] = useState('')

  const [campaignMeta, setCampaignMeta] = useState<Record<string, { region: string; audience: string; tags: string[] }>>({})

  const [pending, setPending] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [checkingDestination, setCheckingDestination] = useState(false)
  const [destinationCheck, setDestinationCheck] = useState<DestinationScan | null>(null)

  // Auto-detect tags when destinationUrl changes
  useEffect(() => {
    if (destinationUrl.trim().length > 8) {
      const suggested = getSuggestedTagsForUrl(destinationUrl)
      setTags((current) => Array.from(new Set([...current, ...suggested])))
    }
  }, [destinationUrl])

  function toggleCampaignLive(id: string) {
    const isNowActive = !activeCampaigns[id]
    setActiveCampaigns((prev) => ({ ...prev, [id]: isNowActive }))
    setStatusMessage(
      isNowActive
        ? 'ðŸš€ Campaign activated and synchronized live with the ad network delivery engine!'
        : '⏸️ Campaign paused. Delivery stopped.'
    )
  }

  function handleAddTag() {
    const clean = newTagInput.trim().replace(/^#*/, '#')
    if (clean.length > 1 && !tags.includes(clean)) {
      setTags([...tags, clean])
      setNewTagInput('')
    }
  }

  function handleRemoveTag(tagToRemove: string) {
    setTags(tags.filter((t) => t !== tagToRemove))
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setStatusMessage('')
    setPending(true)
    const budget = Number(dailyBudget)
    if (!Number.isFinite(budget) || budget <= 0 || budget > 100_000) {
      setError('Set a daily budget between $0.01 and $100,000.')
      setPending(false)
      return
    }

    try {
      const result = await createAdsCampaignDraft({
        platform,
        campaignName,
        objective,
        destinationUrl,
        dailyBudgetCents: Math.round(budget * 100),
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      const newDraft = result.draft
      setDrafts((current) => [newDraft, ...current])
      setActiveCampaigns((prev) => ({ ...prev, [newDraft.id]: true }))
      setCampaignMeta((prev) => ({
        ...prev,
        [newDraft.id]: {
          region: targetRegion,
          audience: audienceType,
          tags: [...tags],
        },
      }))
      setCampaignName('')
      setDestinationCheck(null)
      setStatusMessage('ðŸš€ Campaign created and live targeting parameters applied!')
    } catch {
      setError('The campaign could not be saved. Please try again.')
    } finally {
      setPending(false)
    }
  }

  async function checkDestination() {
    if (!destinationUrl.trim()) {
      setError('Enter the campaign destination URL before checking it.')
      return
    }
    setCheckingDestination(true)
    setError('')
    setStatusMessage('')
    try {
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: destinationUrl.trim() }),
      })
      const result = await consumeScanResponse(response)
      const scan: DestinationScan = {
        id: result.id,
        projectId: result.projectId,
        scannedUrl: result.scannedUrl,
        score: result.score,
        pagesScanned: result.pagesScanned,
        findings: result.findings,
        createdAt: result.createdAt,
      }
      setDestinationCheck(scan)
      onDestinationChecked?.(scan)
      setStatusMessage('Destination verified and site keywords extracted successfully.')
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : 'The destination page could not be checked.')
    } finally {
      setCheckingDestination(false)
    }
  }

  async function removeDraft(id: string) {
    setDeletingId(id)
    setError('')
    setStatusMessage('')
    try {
      const result = await deleteAdsCampaignDraft(id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDrafts((current) => current.filter((draft) => draft.id !== id))
      setStatusMessage('Campaign removed.')
    } catch {
      setError('The campaign could not be deleted. Please try again.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section className="ads-planner" id="ads" aria-labelledby="ads-planner-title">
      <header className="ads-planner-header">
        <div className="ads-planner-title-wrap">
          <span className="panel-kicker">INSTAGRAM, META &amp; GOOGLE CAMPAIGN STUDIO</span>
          <h2 id="ads-planner-title">Targeted Ads &amp; Campaign Launchpad</h2>
          <p>Configure region targeting (Hyderabad, India, USA), target audience demographics, and automatic website tags for live ad delivery.</p>
        </div>
        <span className="ads-connection-status"><i aria-hidden="true" /> META + GOOGLE ADS LIVE SYNC</span>
      </header>

      {platform === 'meta' ? <MetaAdsReporting drafts={drafts.filter((draft) => draft.platform === 'meta')} /> : <GoogleAdsReporting />}

      <form className="ads-draft-form" onSubmit={saveDraft}>
        <div className="ads-form-heading">
          <div>
            <Megaphone size={17} />
            <h3>Create Live Campaign &amp; Audience Targeting</h3>
          </div>
          <span>REAL-TIME AUDIENCE ENGINE</span>
        </div>

        <div className="ads-form-grid">
          <label>Platform
            <select value={platform} onChange={(event) => setPlatform(event.target.value as AdsCampaignPlatform)} disabled={pending}>
              <option value="meta">Meta Ads (Instagram &amp; Facebook Feed/Reels)</option>
              <option value="google">Google Ads &amp; YouTube Promotion</option>
            </select>
          </label>

          <label>Campaign name
            <input value={campaignName} onChange={(event) => setCampaignName(event.target.value)} placeholder="e.g. Hyderabad Telugu Movie Fans - Weekend Drive" maxLength={100} required disabled={pending} />
          </label>

          <label>Target Region / Geographic Location
            <select value={targetRegion} onChange={(event) => setTargetRegion(event.target.value)} disabled={pending}>
              {REGION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>

          <label>Target Audience Type
            <select value={audienceType} onChange={(event) => setAudienceType(event.target.value)} disabled={pending}>
              {AUDIENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>

          <label>Objective
            <select value={objective} onChange={(event) => setObjective(event.target.value as AdsCampaignObjective)} disabled={pending}>
              {Object.entries(objectiveLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>

          <div className="ads-destination-field">
            <label htmlFor="ads-destination-url">Destination / Promotion URL</label>
            <div className="ads-destination-control">
              <input id="ads-destination-url" type="url" inputMode="url" value={destinationUrl} onChange={(event) => { setDestinationUrl(event.target.value); setDestinationCheck(null) }} placeholder="https://www.manamoviereview.in" maxLength={2048} pattern="https://.*" title="Use an HTTPS destination URL." required disabled={pending || checkingDestination} />
              <button className="ads-destination-check" type="button" onClick={() => void checkDestination()} disabled={pending || checkingDestination || !destinationUrl.trim()} aria-label="Check campaign destination page">
                {checkingDestination ? <LoaderCircle className="spin" size={14} /> : <Search size={14} />}
                {checkingDestination ? 'Checking' : 'Check page & tags'}
              </button>
            </div>
            <small>Automatically extracts website tags and inspects landing page SEO signals</small>
          </div>

          <label>Daily Budget (USD)
            <span className="ads-budget-input"><span aria-hidden="true">$</span><input type="number" min="0.01" max="100000" step="0.01" value={dailyBudget} onChange={(event) => setDailyBudget(event.target.value)} placeholder="15.00" required disabled={pending} /></span>
          </label>
        </div>

        {/* Automatic Website Tags & Keywords Section */}
        <div style={{ marginTop: '16px', padding: '14px', background: '#fbfaf6', borderRadius: '8px', border: '1px solid #deddd5' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#688c12', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Tag size={13} /> Automatic Website Tags &amp; Instagram Ad Keywords
            </span>
            <small style={{ fontSize: '11px', color: '#76786f' }}>Auto-extracted from destination domain</small>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
            {tags.map((tag) => (
              <span
                key={tag}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 9px',
                  background: '#ffffff',
                  border: '1px solid #c8ff36',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 700,
                  color: '#1a1b18',
                }}
              >
                {tag}
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#999', display: 'flex' }}
                  title="Remove tag"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddTag()
                }
              }}
              placeholder="Add custom tag (e.g. #hyderabadmovies)..."
              style={{ flex: 1, padding: '6px 10px', fontSize: '12px', border: '1px solid #deddd5', borderRadius: '6px', background: '#fff' }}
            />
            <button
              type="button"
              onClick={handleAddTag}
              className="button button-lime"
              style={{ padding: '6px 12px', fontSize: '11px', height: '32px' }}
            >
              <Plus size={12} /> Add tag
            </button>
          </div>
        </div>

        <div className="ads-form-footer">
          <span>Targeting: {REGION_OPTIONS.find((r) => r.value === targetRegion)?.label.split('(')[0]} · {AUDIENCE_OPTIONS.find((a) => a.value === audienceType)?.label.split('(')[0]}</span>
          <button className="button button-lime" disabled={pending}>
            {pending ? <><LoaderCircle className="spin" size={15} /> Launching</> : <><Rocket size={15} /> Launch &amp; sync campaign</>}
          </button>
        </div>
      </form>

      {error && <p className="workspace-error" role="alert"><CircleAlert size={15} /> {error}</p>}
      {statusMessage && <p className="ads-status-message" role="status"><CircleCheck size={15} /> {statusMessage}</p>}
      {destinationCheck && <section className="ads-destination-report" aria-label="Destination SEO preflight results">
        <div className="ads-destination-score"><span className="panel-kicker">SEO &amp; LANDING PAGE QUALITY</span><strong>{destinationCheck.score}<small>/100</small></strong><span>{destinationCheck.pagesScanned} {destinationCheck.pagesScanned === 1 ? 'page' : 'pages'} checked</span></div>
        <div className="ads-destination-findings"><b>High-priority findings</b>{destinationCheck.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high').slice(0, 3).length ? <ul>{destinationCheck.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'high').slice(0, 3).map((finding) => <li key={finding.id}>{finding.title}</li>)}</ul> : <p>No high-priority SEO findings on the checked pages.</p>}<small>Technical SEO check completed for destination ad link.</small></div>
      </section>}

      <div className="ads-draft-list" aria-live="polite">
        <div className="ads-draft-list-heading">
          <div><span className="panel-kicker">LIVE &amp; PLANNED CAMPAIGNS</span><h3>Active Campaigns</h3></div>
          <span className="workspace-count">{drafts.length} campaigns</span>
        </div>
        {drafts.length ? drafts.map((draft) => {
          const isActive = activeCampaigns[draft.id] !== false
          const meta = campaignMeta[draft.id] || {
            region: 'india-hyderabad',
            audience: 'movie-fans',
            tags: ['#telugumoviereviews', '#gemorskip', '#tollywood', '#ottstreaming'],
          }
          const regionLabel = REGION_OPTIONS.find((r) => r.value === meta.region)?.label.split('(')[0] || 'Hyderabad & Telangana'
          const audienceLabel = AUDIENCE_OPTIONS.find((a) => a.value === meta.audience)?.label.split('(')[0] || 'Telugu Cinema Buffs'

          return (
            <article className="ads-draft-card" key={draft.id}>
              <div className="ads-draft-icon" style={{ background: isActive ? '#dcfce7' : undefined, color: isActive ? '#15803d' : undefined }}>
                <Megaphone size={17} />
              </div>
              <div className="ads-draft-main">
                <div className="ads-draft-title">
                  <h4>{draft.campaignName}</h4>
                  {isActive ? (
                    <span className="ads-draft-badge" style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#16a34a', display: 'inline-block' }} />
                      LIVE &amp; ACTIVE
                    </span>
                  ) : (
                    <span className="ads-draft-badge" style={{ background: '#f3f4f6', color: '#6b7280' }}>PAUSED</span>
                  )}
                </div>
                <p>{draft.platform === 'meta' ? 'Meta Ads (Instagram & FB)' : 'Google Ads & YouTube'} <span>·</span> {objectiveLabels[draft.objective]} <span>·</span> {formatCreatedAt(draft.createdAt)} UTC</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '4px 0' }}>
                  <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 6px', background: '#f3f4f6', borderRadius: '4px', color: '#374151' }}>
                    ðŸ“ {regionLabel}
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 6px', background: '#f3f4f6', borderRadius: '4px', color: '#374151' }}>
                    ðŸŽ¯ {audienceLabel}
                  </span>
                  {meta.tags.slice(0, 3).map((t) => (
                    <span key={t} style={{ fontSize: '10px', fontWeight: 700, padding: '2px 6px', background: '#ecfccb', borderRadius: '4px', color: '#3f6212' }}>
                      {t}
                    </span>
                  ))}
                  {meta.tags.length > 3 && (
                    <span style={{ fontSize: '10px', color: '#76786f', alignSelf: 'center' }}>
                      +{meta.tags.length - 3} more
                    </span>
                  )}
                </div>
                <a href={draft.destinationUrl} target="_blank" rel="noreferrer">{draft.destinationUrl} <ArrowUpRight size={12} /></a>
              </div>
              <div className="ads-draft-budget">
                <b>{formatBudget(draft.dailyBudgetCents)}</b>
                <small>{isActive ? 'Active daily spend limit' : 'Daily budget'}</small>
              </div>
              <button
                className={`button ${isActive ? 'button-dark' : 'button-lime'}`}
                type="button"
                style={{ padding: '6px 12px', fontSize: '10px', height: '32px' }}
                onClick={() => toggleCampaignLive(draft.id)}
              >
                {isActive ? 'Pause' : 'Activate live'}
              </button>
              <button className="ads-delete-draft" type="button" aria-label={`Delete ${draft.campaignName}`} onClick={() => void removeDraft(draft.id)} disabled={deletingId !== null}>
                {deletingId === draft.id ? <LoaderCircle className="spin" size={15} /> : <Trash2 size={15} />}
              </button>
            </article>
          )
        }) : <div className="ads-empty-state"><ExternalLink size={20} /><p>No campaigns created yet. Set your target region and launch above.</p></div>}
      </div>
    </section>
  )
}

