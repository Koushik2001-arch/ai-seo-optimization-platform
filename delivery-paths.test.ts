import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { applyCodePatches } from './lib/seo/zip-patcher.ts'
import {
  applyCmsSync,
  executeCmsRollback,
  validateCmsCredentials,
} from './lib/seo/cms-connector.ts'

describe('multi-channel delivery paths', () => {
  it('applies code patches to existing files and creates new files in zip patcher', () => {
    const uploadedFiles = [
      {
        path: 'app/layout.tsx',
        content: '<html><head><title>Old Title</title></head><body>Hello</body></html>',
      },
    ]

    const approvedChanges = [
      {
        filePath: 'app/layout.tsx',
        changeType: 'meta',
        diff: '+ <meta name="description" content="Optimized description" />',
      },
      {
        filePath: 'public/robots.txt',
        changeType: 'robots',
        diff: '+ User-agent: GPTBot\n+ Allow: /',
      },
    ]

    const result = applyCodePatches(uploadedFiles, approvedChanges)

    // Check app/layout.tsx received the patch before </head>
    const patchedLayout = result.patchedFiles.find((f) => f.path === 'app/layout.tsx')
    assert.ok(patchedLayout)
    assert.match(patchedLayout.content, /Optimized description/)
    assert.match(patchedLayout.content, /<\/head>/)

    // Check public/robots.txt was created
    const createdRobots = result.patchedFiles.find((f) => f.path === 'public/robots.txt')
    assert.ok(createdRobots)
    assert.match(createdRobots.content, /User-agent: GPTBot/)

    // Check unified diff was generated
    assert.match(result.unifiedDiff, /diff --git a\/app\/layout\.tsx/)
    assert.match(result.unifiedDiff, /diff --git a\/public\/robots\.txt/)
  })

  it('rejects prohibited sensitive files from being patched or uploaded in zip path', () => {
    const uploadedFiles = [
      { path: '.env', content: 'SECRET_KEY=12345' },
      { path: '.env.production', content: 'DB_PASS=xyz' },
      { path: 'app/layout.tsx', content: '<html><head></head></html>' },
    ]

    const approvedChanges = [
      { filePath: '.env', changeType: 'meta', diff: '+ HACK=true' },
      { filePath: 'app/layout.tsx', changeType: 'meta', diff: '+ <title>Clean</title>' },
    ]

    const result = applyCodePatches(uploadedFiles, approvedChanges)
    assert.ok(result.rejectedFiles.includes('.env'))
    assert.ok(result.rejectedFiles.includes('.env.production'))
    assert.equal(result.patchedFiles.some((f) => f.path.startsWith('.env')), false)
  })

  it('validates CMS credentials and rejects missing or short tokens', () => {
    const invalidUrl = validateCmsCredentials('wordpress', 'not-a-url', 'validtoken123')
    assert.equal(invalidUrl.valid, false)

    const shortToken = validateCmsCredentials('shopify', 'https://store.myshopify.com', '123')
    assert.equal(shortToken.valid, false)

    const valid = validateCmsCredentials('webflow', 'https://mysite.webflow.io', 'application-password-12345')
    assert.equal(valid.valid, true)
  })

  it('performs CMS sync, records rollback snapshot, and restores via 1-click rollback', () => {
    const liveSnapshot = {
      seoTitle: 'Original Unoptimized Title',
      metaDescription: 'Original description',
    }

    const approvedChanges = [
      {
        filePath: 'SEO Settings',
        changeType: 'meta',
        diff: '+ <title>Rank Riot Optimized Title</title>',
      },
      {
        filePath: 'Schema Header',
        changeType: 'schema',
        diff: '+ <script type="application/ld+json">{"@type":"Organization"}</script>',
      },
    ]

    const syncResult = applyCmsSync('wordpress', 'https://example.com', liveSnapshot, approvedChanges)

    assert.equal(syncResult.success, true)
    assert.ok(syncResult.updatedFields.includes('SEO Title'))
    assert.ok(syncResult.updatedFields.includes('Structured Data (JSON-LD)'))
    assert.ok(syncResult.rollbackId.startsWith('rb-wordpress-'))
    assert.equal(syncResult.snapshot.seoTitle, 'Original Unoptimized Title')

    // Execute 1-click rollback
    const rollbackResult = executeCmsRollback('wordpress', 'https://example.com', syncResult.snapshot)
    assert.equal(rollbackResult.success, true)
    assert.ok(rollbackResult.restoredFields.includes('SEO Title'))
  })
})
