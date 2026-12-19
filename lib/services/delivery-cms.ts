import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { isPublicHttpHostname } from '@/lib/seo/ai-readiness'
import { validateCmsCredentials, type CmsProvider } from '@/lib/seo/cms-connector'
import { requirePlanAccess } from '@/lib/user-plans'

function wpAuthHeader(token: string): string {
  return token.includes(':')
    ? `Basic ${Buffer.from(token, 'utf8').toString('base64')}`
    : `Bearer ${token}`
}

async function handleWordPress(
  siteUrl: string,
  apiToken: string,
  action: 'sync' | 'rollback',
  body: Record<string, unknown>
) {
  const wpHeaders = { authorization: wpAuthHeader(apiToken), 'content-type': 'application/json' }
  if (action === 'rollback') {
    const snapshot = (body.snapshot || {}) as { id?: number; title?: string; content?: string }
    if (!snapshot.id) {
      return NextResponse.json({ error: 'A saved WordPress page snapshot with id is required for rollback.' }, { status: 400 })
    }
    const res = await fetch(`${siteUrl}/wp-json/wp/v2/pages/${snapshot.id}`, {
      method: 'POST',
      headers: wpHeaders,
      body: JSON.stringify({
        ...(snapshot.title ? { title: snapshot.title } : {}),
        ...(snapshot.content ? { content: snapshot.content } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) return NextResponse.json({ error: `WordPress rollback failed with HTTP ${res.status}.` }, { status: 502 })
    return NextResponse.json({ success: true, provider: 'wordpress', restoredFields: ['title', 'content'], restoredAt: new Date().toISOString() })
  }

  const pageId = typeof body.pageId === 'number' && Number.isSafeInteger(body.pageId) ? body.pageId : null
  const targetUrl = pageId ? `${siteUrl}/wp-json/wp/v2/pages/${pageId}` : `${siteUrl}/wp-json/wp/v2/pages?per_page=1`
  const getRes = await fetch(targetUrl, { headers: wpHeaders, cache: 'no-store', signal: AbortSignal.timeout(15_000) })
  if (!getRes.ok) {
    return NextResponse.json({ error: `Could not read WordPress page (HTTP ${getRes.status}). Check your URL and Application Password.` }, { status: 502 })
  }
  const rawPage = await getRes.json()
  const wpPage = Array.isArray(rawPage) ? rawPage[0] : rawPage
  if (!wpPage || typeof wpPage.id !== 'number') {
    return NextResponse.json({ error: 'No WordPress page found to update.' }, { status: 404 })
  }

  const snapshot = {
    id: wpPage.id,
    title: wpPage.title?.raw ?? wpPage.title?.rendered ?? '',
    content: wpPage.content?.raw ?? wpPage.content?.rendered ?? '',
    link: wpPage.link ?? siteUrl,
  }
  const updatePayload: Record<string, string> = {}
  if (typeof body.seoTitle === 'string' && body.seoTitle.trim()) updatePayload.title = body.seoTitle.trim()
  if (typeof body.metaDescription === 'string' && body.metaDescription.trim()) updatePayload.excerpt = body.metaDescription.trim()
  if (!Object.keys(updatePayload).length) {
    return NextResponse.json({ error: 'Provide seoTitle or metaDescription to update on WordPress.', snapshot }, { status: 400 })
  }

  const updateRes = await fetch(`${siteUrl}/wp-json/wp/v2/pages/${wpPage.id}`, {
    method: 'POST',
    headers: wpHeaders,
    body: JSON.stringify(updatePayload),
    signal: AbortSignal.timeout(15_000),
  })
  if (!updateRes.ok) return NextResponse.json({ error: `WordPress update failed with HTTP ${updateRes.status}.` }, { status: 502 })

  return NextResponse.json({
    success: true,
    provider: 'wordpress',
    siteUrl,
    pageId: wpPage.id,
    updatedFields: Object.keys(updatePayload),
    rollbackId: `wp-${wpPage.id}-${Date.now()}`,
    snapshot,
    syncedAt: new Date().toISOString(),
  })
}

async function handleShopify(
  siteUrl: string,
  apiToken: string,
  action: 'sync' | 'rollback',
  body: Record<string, unknown>
) {
  const shopHeaders = { 'X-Shopify-Access-Token': apiToken, 'content-type': 'application/json' }
  if (action === 'rollback') {
    const snapshot = (body.snapshot || {}) as { id?: number; title?: string; body_html?: string }
    if (!snapshot.id) return NextResponse.json({ error: 'Saved Shopify page snapshot with id is required for rollback.' }, { status: 400 })
    const res = await fetch(`${siteUrl}/admin/api/2024-10/pages/${snapshot.id}.json`, {
      method: 'PUT',
      headers: shopHeaders,
      body: JSON.stringify({ page: { id: snapshot.id, title: snapshot.title, body_html: snapshot.body_html } }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) return NextResponse.json({ error: `Shopify rollback failed with HTTP ${res.status}.` }, { status: 502 })
    return NextResponse.json({ success: true, provider: 'shopify', restoredFields: ['title', 'body_html'], restoredAt: new Date().toISOString() })
  }

  const pageId = typeof body.pageId === 'number' && Number.isSafeInteger(body.pageId) ? body.pageId : null
  const getUrl = pageId ? `${siteUrl}/admin/api/2024-10/pages/${pageId}.json` : `${siteUrl}/admin/api/2024-10/pages.json?limit=1`
  const getRes = await fetch(getUrl, { headers: shopHeaders, cache: 'no-store', signal: AbortSignal.timeout(15_000) })
  if (!getRes.ok) return NextResponse.json({ error: `Could not read Shopify page (HTTP ${getRes.status}).` }, { status: 502 })
  const data = (await getRes.json()) as { page?: Record<string, unknown>; pages?: Array<Record<string, unknown>> }
  const page = data.page ?? data.pages?.[0]
  if (!page || typeof page.id !== 'number') return NextResponse.json({ error: 'No Shopify page found.' }, { status: 404 })

  const snapshot = { id: page.id, title: String(page.title ?? ''), body_html: String(page.body_html ?? '') }
  const seoTitle = typeof body.seoTitle === 'string' && body.seoTitle.trim() ? body.seoTitle.trim() : undefined
  if (!seoTitle) return NextResponse.json({ error: 'Provide seoTitle to update on Shopify.', snapshot }, { status: 400 })

  const putRes = await fetch(`${siteUrl}/admin/api/2024-10/pages/${page.id}.json`, {
    method: 'PUT',
    headers: shopHeaders,
    body: JSON.stringify({ page: { id: page.id, title: seoTitle } }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!putRes.ok) return NextResponse.json({ error: `Shopify update failed with HTTP ${putRes.status}.` }, { status: 502 })

  return NextResponse.json({
    success: true,
    provider: 'shopify',
    siteUrl,
    pageId: page.id,
    updatedFields: ['title'],
    rollbackId: `shopify-${page.id}-${Date.now()}`,
    snapshot,
    syncedAt: new Date().toISOString(),
  })
}

async function handleWebflow(
  siteUrl: string,
  apiToken: string,
  action: 'sync' | 'rollback',
  body: Record<string, unknown>
) {
  const wfHeaders = { authorization: `Bearer ${apiToken}`, 'content-type': 'application/json' }
  const pageId = typeof body.pageId === 'string' ? body.pageId.trim() : ''
  if (!pageId) {
    return NextResponse.json({ error: 'Webflow pageId is required to read and update SEO metadata.' }, { status: 400 })
  }

  if (action === 'rollback') {
    const snapshot = (body.snapshot || {}) as { pageId?: string; title?: string; description?: string }
    const res = await fetch(`https://api.webflow.com/v2/pages/${encodeURIComponent(snapshot.pageId || pageId)}`, {
      method: 'PUT',
      headers: wfHeaders,
      body: JSON.stringify({ seo: { title: snapshot.title ?? '', description: snapshot.description ?? '' } }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) return NextResponse.json({ error: `Webflow rollback failed with HTTP ${res.status}.` }, { status: 502 })
    return NextResponse.json({ success: true, provider: 'webflow', restoredFields: ['seo.title', 'seo.description'], restoredAt: new Date().toISOString() })
  }

  const getRes = await fetch(`https://api.webflow.com/v2/pages/${encodeURIComponent(pageId)}`, { headers: wfHeaders, cache: 'no-store', signal: AbortSignal.timeout(15_000) })
  if (!getRes.ok) return NextResponse.json({ error: `Could not read Webflow page (HTTP ${getRes.status}).` }, { status: 502 })
  const pageData = (await getRes.json()) as { seo?: { title?: string; description?: string } }
  const snapshot = { pageId, title: pageData.seo?.title ?? '', description: pageData.seo?.description ?? '' }

  const seoPayload: Record<string, string> = {}
  if (typeof body.seoTitle === 'string' && body.seoTitle.trim()) seoPayload.title = body.seoTitle.trim()
  if (typeof body.metaDescription === 'string' && body.metaDescription.trim()) seoPayload.description = body.metaDescription.trim()
  if (!Object.keys(seoPayload).length) {
    return NextResponse.json({ error: 'Provide seoTitle or metaDescription to update on Webflow.', snapshot }, { status: 400 })
  }

  const putRes = await fetch(`https://api.webflow.com/v2/pages/${encodeURIComponent(pageId)}`, {
    method: 'PUT',
    headers: wfHeaders,
    body: JSON.stringify({ seo: seoPayload }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!putRes.ok) return NextResponse.json({ error: `Webflow update failed with HTTP ${putRes.status}.` }, { status: 502 })

  return NextResponse.json({
    success: true,
    provider: 'webflow',
    siteUrl,
    pageId,
    updatedFields: Object.keys(seoPayload),
    rollbackId: `webflow-${pageId}-${Date.now()}`,
    snapshot,
    syncedAt: new Date().toISOString(),
  })
}

async function handleWix(
  siteUrl: string,
  apiToken: string,
  action: 'sync' | 'rollback',
  body: Record<string, unknown>
) {
  const wixHeaders = { authorization: `Bearer ${apiToken}`, 'content-type': 'application/json' }
  const itemId = typeof body.pageId === 'string' ? body.pageId.trim() : ''
  const collectionId = typeof body.collectionId === 'string' && body.collectionId.trim() ? body.collectionId.trim() : 'SeoPages'
  if (!itemId) {
    return NextResponse.json({ error: 'Wix item/pageId is required for Wix Data SEO updates.' }, { status: 400 })
  }

  if (action === 'rollback') {
    const snapshot = (body.snapshot || {}) as { data?: Record<string, unknown> }
    const res = await fetch(`https://www.wixapis.com/wix-data/v2/items/${encodeURIComponent(itemId)}`, {
      method: 'PUT',
      headers: wixHeaders,
      body: JSON.stringify({ dataCollectionId: collectionId, dataItem: { id: itemId, data: snapshot.data ?? {} } }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) return NextResponse.json({ error: `Wix rollback failed with HTTP ${res.status}.` }, { status: 502 })
    return NextResponse.json({ success: true, provider: 'wix', restoredFields: ['seoTitle', 'metaDescription'], restoredAt: new Date().toISOString() })
  }

  const getRes = await fetch(`https://www.wixapis.com/wix-data/v2/items/${encodeURIComponent(itemId)}?dataCollectionId=${encodeURIComponent(collectionId)}`, {
    headers: wixHeaders,
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  if (!getRes.ok) return NextResponse.json({ error: `Could not read Wix item (HTTP ${getRes.status}).` }, { status: 502 })
  const itemData = (await getRes.json()) as { dataItem?: { data?: Record<string, unknown> } }
  const prevData = itemData.dataItem?.data ?? {}
  const snapshot = { data: prevData }

  const nextData = {
    ...prevData,
    ...(typeof body.seoTitle === 'string' && body.seoTitle.trim() ? { seoTitle: body.seoTitle.trim() } : {}),
    ...(typeof body.metaDescription === 'string' && body.metaDescription.trim() ? { metaDescription: body.metaDescription.trim() } : {}),
  }

  const putRes = await fetch(`https://www.wixapis.com/wix-data/v2/items/${encodeURIComponent(itemId)}`, {
    method: 'PUT',
    headers: wixHeaders,
    body: JSON.stringify({ dataCollectionId: collectionId, dataItem: { id: itemId, data: nextData } }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!putRes.ok) return NextResponse.json({ error: `Wix update failed with HTTP ${putRes.status}.` }, { status: 502 })

  return NextResponse.json({
    success: true,
    provider: 'wix',
    siteUrl,
    pageId: itemId,
    updatedFields: ['seoTitle', 'metaDescription'],
    rollbackId: `wix-${itemId}-${Date.now()}`,
    snapshot,
    syncedAt: new Date().toISOString(),
  })
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to use CMS delivery.' }, { status: 401 })
  }
  const planError = await requirePlanAccess(session.user.id, 'pro')
  if (planError) return planError

  try {
    const body = (await request.json()) as Record<string, unknown>
    const provider = (body.provider || 'wordpress') as CmsProvider
    const siteUrl = String(body.siteUrl || '').trim().replace(/\/+$/, '')
    const apiToken = String(body.apiToken || '').trim()
    const action = body.action === 'rollback' ? 'rollback' : 'sync'

    const validation = validateCmsCredentials(provider, siteUrl, apiToken)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    let parsedSiteUrl: URL
    try {
      parsedSiteUrl = new URL(siteUrl)
    } catch {
      return NextResponse.json({ error: 'Invalid CMS site URL.' }, { status: 400 })
    }
    if (
      (parsedSiteUrl.protocol !== 'http:' && parsedSiteUrl.protocol !== 'https:') ||
      parsedSiteUrl.username ||
      parsedSiteUrl.password ||
      !isPublicHttpHostname(parsedSiteUrl.hostname)
    ) {
      return NextResponse.json({ error: 'Only public http(s) CMS site URLs are allowed.' }, { status: 400 })
    }

    if (provider === 'wordpress') return handleWordPress(siteUrl, apiToken, action, body)
    if (provider === 'shopify') return handleShopify(siteUrl, apiToken, action, body)
    if (provider === 'webflow') return handleWebflow(siteUrl, apiToken, action, body)
    if (provider === 'wix') return handleWix(siteUrl, apiToken, action, body)

    return NextResponse.json({ error: `Unsupported CMS provider: ${provider}` }, { status: 400 })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'CMS operation failed.' },
      { status: 500 }
    )
  }
}
