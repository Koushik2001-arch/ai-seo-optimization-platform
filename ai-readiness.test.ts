import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildAiReadinessReport, evaluateRobotsForAiBots } from './lib/seo/ai-readiness.ts'

describe('AI website readiness and training suggestions', () => {
  it('detects blocked AI bots in robots.txt', () => {
    const robots = [
      'User-agent: GPTBot',
      'Disallow: /',
      'User-agent: Google-Extended',
      'Allow: /',
    ].join('\n')

    const statuses = evaluateRobotsForAiBots(robots)
    const gpt = statuses.find((s) => s.bot === 'GPTBot')
    const gemini = statuses.find((s) => s.bot === 'Google-Extended')
    assert.equal(gpt?.allowed, false)
    assert.equal(gemini?.allowed, true)
  })

  it('generates code suggestions for missing llms.txt, robots.txt, and JSON-LD', () => {
    const report = buildAiReadinessReport({
      websiteUrl: 'https://example.com',
      hostname: 'example.com',
      robotsText: null,
      llmsText: null,
      sitemapText: null,
      html: '<html><head><title>Example App</title><meta name="description" content="AI tools"></head><body><h1>Hello</h1></body></html>',
    })

    assert.equal(report.signals.hasLlmsTxt, false)
    assert.equal(report.signals.hasJsonLd, false)
    const paths = report.codeSuggestions.map((s) => s.filePath)
    assert.ok(paths.includes('public/llms.txt'))
    assert.ok(paths.includes('public/robots.txt'))
    assert.ok(paths.includes('public/ai-schema.json'))
  })

  it('scores high and omits redundant suggestions when all AI signals exist', () => {
    const report = buildAiReadinessReport({
      websiteUrl: 'https://example.com',
      hostname: 'example.com',
      robotsText: 'User-agent: *\nAllow: /\n',
      llmsText: '# Example App\n\n> Detailed overview of Example App capabilities and APIs.\n',
      sitemapText: '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.com/</loc></url></urlset>',
      html: '<html><head><title>Example</title><script type="application/ld+json">{"@type":"Organization","sameAs":["https://github.com/example"]}</script></head><body><h2>What is Example?</h2></body></html>',
    })

    assert.equal(report.overallScore, 100)
    assert.equal(report.knowsWebsiteVerdict, 'likely_known')
    assert.equal(report.codeSuggestions.length, 0)
  })
})
