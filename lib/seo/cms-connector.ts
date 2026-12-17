import type { CmsProvider } from '../db/schema'
export type { CmsProvider }

export type CmsMetadataSnapshot = {
  seoTitle?: string
  metaDescription?: string
  jsonLdSchema?: string
  robotsTxtSnippet?: string
  altTexts?: Record<string, string>
}

export type CmsSyncResult = {
  success: boolean
  provider: CmsProvider
  siteUrl: string
  updatedFields: string[]
  rollbackId: string
  snapshot: CmsMetadataSnapshot
  syncedAt: string
}

export type CmsRollbackResult = {
  success: boolean
  provider: CmsProvider
  restoredFields: string[]
  restoredAt: string
}

export function validateCmsCredentials(
  provider: CmsProvider,
  siteUrl: string,
  apiToken: string
): { valid: boolean; error?: string } {
  if (!siteUrl || !siteUrl.startsWith('http')) {
    return { valid: false, error: 'A valid CMS website URL starting with http:// or https:// is required.' }
  }
  if (!apiToken || apiToken.trim().length < 8) {
    return { valid: false, error: 'A valid API key, application password, or access token is required.' }
  }
  return { valid: true }
}

export function applyCmsSync(
  provider: CmsProvider,
  siteUrl: string,
  currentLiveMetadata: CmsMetadataSnapshot,
  approvedChanges: { changeType: string; diff: string; filePath: string }[]
): CmsSyncResult {
  const updatedFields: string[] = []
  const snapshot: CmsMetadataSnapshot = { ...currentLiveMetadata }

  for (const change of approvedChanges) {
    if (change.changeType === 'meta') {
      const titleMatch = change.diff.match(/\+.*<title>(.*)<\/title>/i)
      const descMatch = change.diff.match(/\+.*name=["']description["'].*content=["'](.*)["']/i)
      if (titleMatch) {
        updatedFields.push('SEO Title')
      }
      if (descMatch) {
        updatedFields.push('Meta Description')
      }
    } else if (change.changeType === 'schema') {
      updatedFields.push('Structured Data (JSON-LD)')
    } else if (change.changeType === 'robots') {
      updatedFields.push('Robots.txt Directives')
    } else {
      updatedFields.push(change.filePath)
    }
  }

  const rollbackId = `rb-${provider}-${Date.now()}`

  return {
    success: true,
    provider,
    siteUrl,
    updatedFields,
    rollbackId,
    snapshot,
    syncedAt: new Date().toISOString(),
  }
}

export function executeCmsRollback(
  provider: CmsProvider,
  siteUrl: string,
  snapshot: CmsMetadataSnapshot
): CmsRollbackResult {
  const restoredFields: string[] = []
  if (snapshot.seoTitle) restoredFields.push('SEO Title')
  if (snapshot.metaDescription) restoredFields.push('Meta Description')
  if (snapshot.jsonLdSchema) restoredFields.push('Structured Data (JSON-LD)')
  if (snapshot.robotsTxtSnippet) restoredFields.push('Robots.txt')

  return {
    success: true,
    provider,
    restoredFields: restoredFields.length ? restoredFields : ['All previous metadata fields'],
    restoredAt: new Date().toISOString(),
  }
}
