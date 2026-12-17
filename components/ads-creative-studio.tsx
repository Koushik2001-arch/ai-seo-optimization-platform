'use client'

import { useState, type ChangeEvent, type FormEvent } from 'react'
import { upload } from '@vercel/blob/client'
import { ArrowDownToLine, Check, Film, ImagePlus, LoaderCircle, MonitorPlay, Sparkles, Trash2, UploadCloud } from 'lucide-react'
import { createAdsCreativePath, isAdsCreativeContentType, ADS_CREATIVE_MAX_SIZE_BYTES } from '@/lib/ads-creatives'
import type { AdsCreativeView } from '@/lib/db/schema'

const placements = [
  { id: 'feed', label: 'Feed', ratio: '1 / 1', help: 'Square social creative' },
  { id: 'story', label: 'Story', ratio: '4 / 5', help: 'Vertical mobile placement' },
  { id: 'youtube', label: 'YouTube', ratio: '16 / 9', help: 'Landscape thumbnail' },
] as const

type Placement = (typeof placements)[number]['id']

function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function placementLabel(placement: Placement) {
  return placements.find((item) => item.id === placement)?.label ?? 'Feed'
}

export function AdsCreativeStudio({ userId, initialCreatives }: { userId: string; initialCreatives: AdsCreativeView[] }) {
  const [creatives, setCreatives] = useState(initialCreatives)
  const [activeId, setActiveId] = useState(initialCreatives[0]?.id ?? null)
  const [placement, setPlacement] = useState<Placement>('feed')
  const [brief, setBrief] = useState('')
  const [headline, setHeadline] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [generating, setGenerating] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  const activeCreative = creatives.find((creative) => creative.id === activeId) ?? null
  const activePlacement = placements.find((item) => item.id === placement) ?? placements[0]

  async function uploadCreative(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setError('')
    setStatus('')
    if (!isAdsCreativeContentType(file.type)) {
      setError('Choose a JPG, PNG, GIF, AVIF, WebP, MP4, WebM, or MOV file.')
      return
    }
    if (file.size <= 0 || file.size > ADS_CREATIVE_MAX_SIZE_BYTES) {
      setError('Creative files must be smaller than 50 MB.')
      return
    }

    let uploadedPathname = ''
    setUploading(true)
    setUploadProgress(0)
    try {
      const pathname = createAdsCreativePath(userId, file.name)
      const blob = await upload(pathname, file, {
        access: 'private',
        handleUploadUrl: '/api/ads/creatives/upload',
        contentType: file.type,
        multipart: file.size > 5 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => setUploadProgress(Math.round(percentage)),
      })
      uploadedPathname = blob.pathname
      const response = await fetch('/api/ads/creatives', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pathname: blob.pathname, filename: file.name, contentType: file.type, sizeBytes: file.size }),
      })
      const result = await response.json().catch(() => null) as { creative?: AdsCreativeView; error?: string } | null
      if (!response.ok || !result?.creative) throw new Error(result?.error ?? 'The uploaded file could not be saved to your library.')
      setCreatives((current) => [result.creative!, ...current])
      setActiveId(result.creative.id)
      setStatus(`${result.creative.filename} added to your private library.`)
    } catch (uploadError) {
      if (uploadedPathname) {
        await fetch('/api/ads/creatives', {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ pathname: uploadedPathname }),
        }).catch(() => undefined)
      }
      setError(uploadError instanceof Error ? uploadError.message : 'The creative could not be uploaded. Try again.')
    } finally {
      setUploading(false)
    }
  }

  async function generateCreative(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setStatus('')
    setGenerating(true)
    try {
      const response = await fetch('/api/ads/creatives/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ brief: brief.trim(), placement }),
      })
      const result = await response.json().catch(() => null) as { creative?: AdsCreativeView; error?: string } | null
      if (!response.ok || !result?.creative) throw new Error(result?.error ?? 'The image draft could not be generated.')
      setCreatives((current) => [result.creative!, ...current])
      setActiveId(result.creative.id)
      setBrief('')
      setStatus(`Original ${placementLabel(placement).toLowerCase()} image draft saved to your private library.`)
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : 'Image generation is temporarily unavailable.')
    } finally {
      setGenerating(false)
    }
  }

  async function deleteCreative(creative: AdsCreativeView) {
    setDeletingId(creative.id)
    setError('')
    setStatus('')
    try {
      const response = await fetch('/api/ads/creatives', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: creative.id }),
      })
      const result = await response.json().catch(() => null) as { error?: string } | null
      if (!response.ok) throw new Error(result?.error ?? 'The creative could not be removed.')
      const remaining = creatives.filter((item) => item.id !== creative.id)
      setCreatives(remaining)
      if (activeId === creative.id) setActiveId(remaining[0]?.id ?? null)
      setStatus(`${creative.filename} removed from your private library.`)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'The creative could not be removed.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section className="ads-creative-studio" id="ads-creatives" aria-labelledby="ads-creative-title">
      <header className="ads-creative-header">
        <div>
          <span className="panel-kicker">CREATIVE LAB</span>
          <h2 id="ads-creative-title">Creative studio</h2>
          <p>Upload campaign artwork or generate an original static image draft. Assets stay private to your account.</p>
        </div>
        <span className="ads-creative-private"><Check size={13} aria-hidden="true" /> PRIVATE LIBRARY</span>
      </header>

      <div className="ads-creative-tools">
        <div className="ads-creative-tool-card">
          <div className="ads-creative-tool-heading"><span className="ads-creative-tool-icon"><UploadCloud size={17} /></span><div><h3>Upload a creative</h3><p>Images and short video files</p></div></div>
          <label className="ads-creative-upload-zone">
            <input className="sr-only" type="file" accept={['image/avif', 'image/gif', 'image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'].join(',')} onChange={(event) => void uploadCreative(event)} disabled={uploading || generating} aria-describedby="ads-upload-help" />
            <ImagePlus size={20} aria-hidden="true" />
            <span>{uploading ? 'Uploading your file…' : 'Choose an image or video'}</span>
            <small id="ads-upload-help">JPG, PNG, GIF, AVIF, WebP, MP4, WebM, or MOV · up to 50 MB</small>
          </label>
          {uploading && <div className="ads-upload-progress"><progress value={uploadProgress} max={100} aria-label={`Upload progress ${uploadProgress}%`} /><span>{uploadProgress}%</span></div>}
        </div>

        <form className="ads-creative-tool-card ads-creative-generate" onSubmit={generateCreative}>
          <div className="ads-creative-tool-heading"><span className="ads-creative-tool-icon"><Sparkles size={17} /></span><div><h3>Generate an image draft</h3><p>AI-made artwork · static image only</p></div></div>
          <label className="ads-creative-brief-label" htmlFor="ads-creative-brief">Creative brief</label>
          <textarea id="ads-creative-brief" value={brief} onChange={(event) => setBrief(event.target.value)} maxLength={500} placeholder="A sunlit, modern coffee shop introducing a seasonal oat latte…" rows={3} required disabled={generating || uploading} />
          <div className="ads-creative-placements" role="group" aria-label="Image placement format">
            {placements.map((item) => <button key={item.id} type="button" className={placement === item.id ? 'ads-placement-active' : ''} onClick={() => setPlacement(item.id)} aria-pressed={placement === item.id} disabled={generating || uploading}>{item.label}</button>)}
          </div>
          <button className="button button-lime ads-generate-button" disabled={generating || uploading || brief.trim().length < 5}>
            {generating ? <><LoaderCircle className="spin" size={15} /> Creating draft</> : <><Sparkles size={15} /> Generate image</>}
          </button>
        </form>
      </div>

      {error && <p className="workspace-error" role="alert">{error}</p>}
      {status && <p className="ads-status-message" role="status"><Check size={14} /> {status}</p>}

      <div className="ads-creative-library-layout">
        <section className="ads-creative-library" aria-labelledby="ads-library-title">
          <div className="ads-creative-section-heading"><div><span className="panel-kicker">ASSET LIBRARY</span><h3 id="ads-library-title">Your creatives</h3></div><span className="workspace-count">{creatives.length} / 100</span></div>
          {creatives.length ? <div className="ads-creative-grid" role="list">
            {creatives.map((creative) => <button key={creative.id} type="button" role="listitem" className={`ads-creative-item ${activeId === creative.id ? 'ads-creative-item-active' : ''}`} onClick={() => setActiveId(creative.id)} aria-pressed={activeId === creative.id}>
              <span className="ads-creative-thumb">
                {creative.contentType.startsWith('image/') ? <img src={`/api/ads/creatives/${creative.id}/file`} alt="" loading="lazy" /> : <Film size={22} aria-hidden="true" />}
              </span>
              <span className="ads-creative-item-copy"><b>{creative.filename}</b><small>{creative.source === 'generated' ? 'AI image draft' : 'Uploaded'} · {formatBytes(creative.sizeBytes)}</small></span>
            </button>)}
          </div> : <div className="ads-creative-empty"><ImagePlus size={21} /><p>Your private asset library is empty.</p><small>Upload a file or generate your first image draft above.</small></div>}
        </section>

        <section className="ads-creative-preview" aria-labelledby="ads-preview-title">
          <div className="ads-creative-section-heading"><div><span className="panel-kicker">PLACEMENT MOCKUP</span><h3 id="ads-preview-title">Preview</h3></div>
            {activeCreative && <div className="ads-creative-actions"><a href={`/api/ads/creatives/${activeCreative.id}/file?download=1`} aria-label={`Download ${activeCreative.filename}`}><ArrowDownToLine size={15} /></a><button type="button" aria-label={`Delete ${activeCreative.filename}`} onClick={() => void deleteCreative(activeCreative)} disabled={deletingId !== null}>{deletingId === activeCreative.id ? <LoaderCircle className="spin" size={15} /> : <Trash2 size={15} />}</button></div>}
          </div>
          <div className={`ads-preview-frame ads-preview-${placement}`} style={{ aspectRatio: activePlacement.ratio }}>
            {activeCreative ? <>
              {activeCreative.contentType.startsWith('video/') ? <video src={`/api/ads/creatives/${activeCreative.id}/file`} controls muted playsInline preload="metadata" aria-label={`Preview of ${activeCreative.filename}`} /> : <img src={`/api/ads/creatives/${activeCreative.id}/file`} alt={`Creative preview: ${activeCreative.filename}`} />}
              <div className="ads-preview-overlay"><span>SPONSORED</span><strong>{headline.trim() || 'Your campaign headline'}</strong><span className="ads-preview-cta">Learn more</span></div>
            </> : <div className="ads-preview-placeholder"><MonitorPlay size={26} /><b>Choose a creative to preview</b><small>Preview is a layout mockup, not an ad-platform approval.</small></div>}
          </div>
          <div className="ads-preview-caption"><span>{activeCreative ? activeCreative.filename : 'No asset selected'}</span><span>{placementLabel(placement)} · {activeCreative ? formatBytes(activeCreative.sizeBytes) : '—'}</span></div>
          <label className="ads-preview-headline" htmlFor="ads-preview-headline">Preview headline<input id="ads-preview-headline" value={headline} maxLength={80} onChange={(event) => setHeadline(event.target.value)} placeholder="Add a headline for the mockup" /></label>
          <p className="ads-preview-disclaimer">Static concept preview only. Add final copy, destination, disclosures, and platform-specific specs before publishing.</p>
        </section>
      </div>
    </section>
  )
}
