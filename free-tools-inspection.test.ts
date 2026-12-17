import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

function evaluateMetaLengths(title: string, description: string) {
  const issues: string[] = []
  if (!title) issues.push('missing_title')
  else if (title.length < 30) issues.push('short_title')
  else if (title.length > 60) issues.push('long_title')
  else issues.push('optimal_title')

  if (!description) issues.push('missing_description')
  else if (description.length < 70) issues.push('short_description')
  else if (description.length > 160) issues.push('long_description')
  else issues.push('optimal_description')

  return issues
}

function parseRobotsDirectives(robotsText: string) {
  const lines = robotsText.split('\n').map((l) => l.trim())
  const sitemaps: string[] = []
  const rulesByUserAgent: Record<string, { disallows: string[]; allows: string[] }> = {}
  let currentUserAgent: string[] = []
  let lastWasDirective = false

  for (const line of lines) {
    if (!line || line.startsWith('#')) continue
    const sitemapMatch = line.match(/^sitemap:\s*(.+)$/i)
    if (sitemapMatch) {
      sitemaps.push(sitemapMatch[1].trim())
      continue
    }

    const uaMatch = line.match(/^user-agent:\s*(.+)$/i)
    if (uaMatch) {
      if (lastWasDirective) {
        currentUserAgent = []
        lastWasDirective = false
      }
      const ua = uaMatch[1].trim().toLowerCase()
      currentUserAgent.push(ua)
      if (!rulesByUserAgent[ua]) {
        rulesByUserAgent[ua] = { disallows: [], allows: [] }
      }
      continue
    }

    const disallowMatch = line.match(/^disallow:\s*(.*)$/i)
    if (disallowMatch && currentUserAgent.length) {
      lastWasDirective = true
      const path = disallowMatch[1].trim()
      for (const ua of currentUserAgent) {
        rulesByUserAgent[ua]?.disallows.push(path)
      }
      continue
    }

    const allowMatch = line.match(/^allow:\s*(.*)$/i)
    if (allowMatch && currentUserAgent.length) {
      lastWasDirective = true
      const path = allowMatch[1].trim()
      for (const ua of currentUserAgent) {
        rulesByUserAgent[ua]?.allows.push(path)
      }
    }
  }

  const checkBotAccess = (bot: string) => {
    const rules = rulesByUserAgent[bot.toLowerCase()]
    if (rules) {
      if (rules.disallows.includes('/') || rules.disallows.includes('/*')) return 'blocked'
      if (rules.allows.includes('/') || rules.allows.includes('/*')) return 'allowed'
    }
    const global = rulesByUserAgent['*']
    if (global && (global.disallows.includes('/') || global.disallows.includes('/*'))) {
      return 'blocked'
    }
    return 'allowed'
  }

  return { sitemaps, checkBotAccess }
}

describe('free tools inspection logic', () => {
  it('correctly classifies optimal and non-optimal title and description lengths', () => {
    const optimal = evaluateMetaLengths(
      'Rank Riot — SEO & GEO Platform For Search',
      'Optimize your website for Google Search and AI answer engines like ChatGPT and Perplexity with verified fixes.'
    )
    assert.deepEqual(optimal, ['optimal_title', 'optimal_description'])

    const short = evaluateMetaLengths('Hi', 'Too short description')
    assert.deepEqual(short, ['short_title', 'short_description'])

    const long = evaluateMetaLengths(
      'This is an exceptionally long title that exceeds the recommended sixty character limit for search displays',
      'This is an exceptionally long meta description that goes way beyond the one hundred and sixty character threshold recommended by search engine guidelines and will certainly be truncated.'
    )
    assert.deepEqual(long, ['long_title', 'long_description'])
  })

  it('parses robots.txt sitemaps and evaluates AI bot access accurately', () => {
    const robotsSample = `
User-agent: *
Allow: /
Disallow: /admin/

User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Allow: /

Sitemap: https://example.com/sitemap.xml
Sitemap: https://example.com/sitemap-news.xml
    `
    const { sitemaps, checkBotAccess } = parseRobotsDirectives(robotsSample)
    assert.equal(sitemaps.length, 2)
    assert.equal(sitemaps[0], 'https://example.com/sitemap.xml')
    assert.equal(checkBotAccess('GPTBot'), 'blocked')
    assert.equal(checkBotAccess('ClaudeBot'), 'allowed')
    assert.equal(checkBotAccess('PerplexityBot'), 'allowed') // inherits from *
  })
})
