import { NextResponse } from 'next/server'
import {
  applyCmsSync,
  executeCmsRollback,
  validateCmsCredentials,
  type CmsProvider,
} from '@/lib/seo/cms-connector'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const provider: CmsProvider = body.provider || 'wordpress'
    const siteUrl: string = String(body.siteUrl || '').trim()
    const apiToken: string = String(body.apiToken || '').trim()
    const action: 'sync' | 'rollback' = body.action || 'sync'

    const validation = validateCmsCredentials(provider, siteUrl, apiToken)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    if (action === 'rollback') {
      const snapshot = body.snapshot || {}
      const result = executeCmsRollback(provider, siteUrl, snapshot)
      return NextResponse.json(result)
    }

    const changes = Array.isArray(body.changes) ? body.changes : []
    const currentSnapshot = body.currentSnapshot || {
      seoTitle: 'Old Page Title',
      metaDescription: 'Old meta description on CMS',
    }

    const result = applyCmsSync(provider, siteUrl, currentSnapshot, changes)

    return NextResponse.json(result)
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'CMS operation failed.' },
      { status: 500 }
    )
  }
}
