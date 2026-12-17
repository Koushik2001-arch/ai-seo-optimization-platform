import { lookup } from 'node:dns/promises'
import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP } from 'node:net'
import type { LookupFunction } from 'node:net'
import { NextResponse } from 'next/server'

function isPublicAddress(address: string): boolean {
  const version = isIP(address)
  if (version === 4) {
    const [a, b] = address.split('.').map(Number)
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false
    if (a === 100 && b >= 64 && b <= 127) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && (b === 0 || b === 168)) return false
    if (a === 198 && (b === 18 || b === 19 || b === 51)) return false
    if (a === 203 && b === 0) return false
    return true
  }
  if (version === 6) {
    const normalized = address.toLowerCase()
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7)
      return isIP(mapped) === 4 && isPublicAddress(mapped)
    }
    return !(
      normalized === '::' || normalized === '::1' ||
      normalized.startsWith('fc') || normalized.startsWith('fd') ||
      normalized.startsWith('fe8') || normalized.startsWith('fe9') ||
      normalized.startsWith('fea') || normalized.startsWith('feb') ||
      normalized.startsWith('ff') || normalized.startsWith('2001:db8:')
    )
  }
  return false
}

async function validateAndResolvePublicHost(url: URL) {
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only HTTP and HTTPS URLs are supported.')
  }
  if (url.username || url.password) {
    throw new Error('URLs with embedded credentials are not allowed.')
  }
  if (url.port && url.port !== '80' && url.port !== '443') {
    throw new Error('Only standard web ports (80, 443) can be checked.')
  }
  const hostname = url.hostname.toLowerCase()
  if (hostname === 'localhost' || !hostname.includes('.') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Please enter a public website address.')
  }
  const literal = isIP(hostname)
  const addresses = literal
    ? [{ address: hostname, family: literal }]
    : await lookup(hostname, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('This host does not resolve exclusively to public IP addresses.')
  }
  return addresses[0]
}

async function fetchPublicResource(url: URL, pinnedAddress: { address: string; family: number }, maxBytes = 1_000_000) {
  return new Promise<{ status: number; contentType: string; text: string }>((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    let settled = false

    const timeout = setTimeout(() => {
      if (settled) return
      settled = true
      reject(new Error('Request timed out.'))
    }, 10_000)

    const finish = (result: { status: number; contentType: string; text: string }) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      resolve(result)
    }

    const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
      if (typeof options === 'object' && options.all) callback(null, [pinnedAddress])
      else callback(null, pinnedAddress.address, pinnedAddress.family)
    }

    const options = {
      method: 'GET',
      headers: {
        'user-agent': 'RankRiot-Bot-Inspector/1.0 (+https://rankriot.example)',
        'accept-encoding': 'identity',
      },
      lookup: pinnedLookup,
    }

    const handle = (res: any) => {
      const status = res.statusCode ?? 0
      const contentType = (res.headers['content-type'] ?? '').toLowerCase()
      res.on('data', (chunk: Buffer) => {
        if (settled) return
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        const remaining = maxBytes - total
        chunks.push(buf.subarray(0, remaining))
        total += Math.min(buf.byteLength, remaining)
        if (buf.byteLength > remaining) {
          finish({ status, contentType, text: Buffer.concat(chunks).toString('utf8') })
          res.destroy()
        }
      })
      res.on('end', () => finish({ status, contentType, text: Buffer.concat(chunks).toString('utf8') }))
      res.on('error', (err: any) => {
        if (!settled) {
          settled = true
          clearTimeout(timeout)
          reject(err)
        }
      })
    }

    const req = url.protocol === 'https:'
      ? httpsRequest(url, { ...options, servername: url.hostname }, handle)
      : httpRequest(url, options, handle)

    req.on('error', (err) => {
      if (!settled) {
        settled = true
        clearTimeout(timeout)
        reject(err)
      }
    })
    req.end()
  })
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const rawUrl = String(body.url || '').trim()
    const tool = String(body.tool || 'meta').toLowerCase()

    if (!rawUrl) {
      return NextResponse.json({ error: 'Please provide a valid website URL.' }, { status: 400 })
    }

    const normalizedUrlString = rawUrl.startsWith('http://') || rawUrl.startsWith('https://')
      ? rawUrl
      : `https://${rawUrl}`
    const targetUrl = new URL(normalizedUrlString)
    const pinnedAddress = await validateAndResolvePublicHost(targetUrl)

    if (tool === 'meta') {
      const { status, contentType, text } = await fetchPublicResource(targetUrl, pinnedAddress, 1_500_000)
      if (status >= 400) {
        return NextResponse.json({ error: `Received HTTP status ${status} while fetching the page.` }, { status: 400 })
      }

      // Extract title
      const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : ''

      // Extract meta tags helper
      const extractMeta = (nameOrProperty: string) => {
        const regex = new RegExp(`<meta\\s+[^>]*(?:name|property)=["']${nameOrProperty}["'][^>]*content=["']([^"']*)["']`, 'i')
        const match = text.match(regex)
        if (match) return match[1].trim()
        const reverseRegex = new RegExp(`<meta\\s+[^>]*content=["']([^"']*)["'][^>]*(?:name|property)=["']${nameOrProperty}["']`, 'i')
        const reverseMatch = text.match(reverseRegex)
        return reverseMatch ? reverseMatch[1].trim() : ''
      }

      const description = extractMeta('description')
      const robots = extractMeta('robots')
      const viewport = extractMeta('viewport')
      const canonicalMatch = text.match(/<link\s+[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["']/i)
      const canonical = canonicalMatch ? canonicalMatch[1].trim() : ''

      const ogTitle = extractMeta('og:title')
      const ogDescription = extractMeta('og:description')
      const ogImage = extractMeta('og:image')
      const ogType = extractMeta('og:type')
      const ogUrl = extractMeta('og:url')
      const ogSiteName = extractMeta('og:site_name')

      const twitterCard = extractMeta('twitter:card')
      const twitterTitle = extractMeta('twitter:title')
      const twitterDescription = extractMeta('twitter:description')
      const twitterImage = extractMeta('twitter:image')

      // Extract JSON-LD count and schemas
      const jsonLdMatches = [...text.matchAll(/<script\s+[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
      const jsonLdSchemas: string[] = []
      for (const match of jsonLdMatches) {
        try {
          const parsed = JSON.parse(match[1])
          const type = parsed['@type'] || (Array.isArray(parsed['@graph']) ? parsed['@graph'].map((g: any) => g['@type']).join(', ') : 'Unknown')
          if (type) jsonLdSchemas.push(String(type))
        } catch {
          jsonLdSchemas.push('Invalid JSON')
        }
      }

      // Quality evaluation
      const issues: { type: 'error' | 'warning' | 'good'; message: string }[] = []
      if (!title) issues.push({ type: 'error', message: 'Missing <title> tag.' })
      else if (title.length < 30) issues.push({ type: 'warning', message: `Title is very short (${title.length} chars). Aim for 50-60 chars.` })
      else if (title.length > 60) issues.push({ type: 'warning', message: `Title is slightly long (${title.length} chars). Search engines may truncate it.` })
      else issues.push({ type: 'good', message: `Optimal title length (${title.length} chars).` })

      if (!description) issues.push({ type: 'error', message: 'Missing meta description.' })
      else if (description.length < 70) issues.push({ type: 'warning', message: `Meta description is short (${description.length} chars). Aim for 120-160 chars.` })
      else if (description.length > 160) issues.push({ type: 'warning', message: `Meta description is long (${description.length} chars). It will likely be truncated.` })
      else issues.push({ type: 'good', message: `Optimal meta description length (${description.length} chars).` })

      if (!canonical) issues.push({ type: 'warning', message: 'No canonical URL link found.' })
      else issues.push({ type: 'good', message: `Canonical URL declared: ${canonical}` })

      if (!viewport) issues.push({ type: 'error', message: 'No responsive mobile viewport tag detected.' })
      else issues.push({ type: 'good', message: 'Mobile viewport tag is configured.' })

      if (!ogImage) issues.push({ type: 'warning', message: 'Missing OpenGraph image (og:image). Social shares will look plain.' })
      else issues.push({ type: 'good', message: 'OpenGraph image is present.' })

      if (!twitterCard) issues.push({ type: 'warning', message: 'Missing twitter:card tag for rich Twitter/X embeds.' })
      else issues.push({ type: 'good', message: `Twitter card type: ${twitterCard}` })

      if (jsonLdSchemas.length === 0) issues.push({ type: 'warning', message: 'No JSON-LD structured data detected on this page.' })
      else issues.push({ type: 'good', message: `Detected structured data schemas: ${jsonLdSchemas.join(', ')}` })

      return NextResponse.json({
        url: targetUrl.toString(),
        title,
        description,
        canonical,
        robots,
        viewport,
        openGraph: {
          title: ogTitle || title,
          description: ogDescription || description,
          image: ogImage,
          type: ogType || 'website',
          url: ogUrl || targetUrl.toString(),
          siteName: ogSiteName,
        },
        twitter: {
          card: twitterCard || 'summary_large_image',
          title: twitterTitle || ogTitle || title,
          description: twitterDescription || ogDescription || description,
          image: twitterImage || ogImage,
        },
        jsonLdSchemas,
        issues,
      })
    }

    if (tool === 'robots') {
      const robotsUrl = new URL('/robots.txt', targetUrl.origin)
      const { status, text } = await fetchPublicResource(robotsUrl, pinnedAddress, 250_000)

      if (status === 404) {
        return NextResponse.json({
          url: robotsUrl.toString(),
          status,
          found: false,
          content: '',
          sitemaps: [],
          aiBotsStatus: {
            GPTBot: 'allowed (no robots.txt)',
            ClaudeBot: 'allowed (no robots.txt)',
            PerplexityBot: 'allowed (no robots.txt)',
            'Google-Extended': 'allowed (no robots.txt)',
          },
          summary: 'No robots.txt found (404). All crawlers including AI bots are allowed by default.',
        })
      }

      // Parse lines
      const lines = text.split('\n').map((l) => l.trim())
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

      // Check specific AI crawlers
      const checkBotStatus = (botName: string) => {
        const lower = botName.toLowerCase()
        const botRules = rulesByUserAgent[lower]
        if (botRules) {
          if (botRules.disallows.includes('/') || botRules.disallows.includes('/*')) {
            return 'blocked (explicit rule)'
          }
          if (botRules.allows.includes('/') || botRules.allows.includes('/*')) {
            return 'allowed (explicit rule)'
          }
          return 'partially restricted'
        }
        // Fallback to *
        const globalRules = rulesByUserAgent['*']
        if (globalRules) {
          if (globalRules.disallows.includes('/') || globalRules.disallows.includes('/*')) {
            return 'blocked (by global * rule)'
          }
        }
        return 'allowed (default)'
      }

      const aiBotsStatus = {
        GPTBot: checkBotStatus('GPTBot'),
        ClaudeBot: checkBotStatus('ClaudeBot'),
        PerplexityBot: checkBotStatus('PerplexityBot'),
        'Google-Extended': checkBotStatus('Google-Extended'),
        CCBot: checkBotStatus('CCBot'),
        Bytespider: checkBotStatus('Bytespider'),
      }

      return NextResponse.json({
        url: robotsUrl.toString(),
        status,
        found: true,
        content: text,
        sitemaps,
        rulesCount: Object.keys(rulesByUserAgent).length,
        aiBotsStatus,
      })
    }

    if (tool === 'llms') {
      const llmsUrl = new URL('/llms.txt', targetUrl.origin)
      const wellKnownUrl = new URL('/.well-known/llms.txt', targetUrl.origin)

      let res = await fetchPublicResource(llmsUrl, pinnedAddress, 250_000)
      let foundUrl = llmsUrl.toString()
      if (res.status !== 200) {
        const secondRes = await fetchPublicResource(wellKnownUrl, pinnedAddress, 250_000)
        if (secondRes.status === 200) {
          res = secondRes
          foundUrl = wellKnownUrl.toString()
        }
      }

      const found = res.status === 200 && res.text.trim().length > 0
      const hasMarkdownHeading = /^#\s+.+/m.test(res.text)
      const hasSummary = />\s+.+/m.test(res.text) || /##\s+Overview/i.test(res.text)
      const hasLinks = /\[.+\]\(.+\)/.test(res.text)

      return NextResponse.json({
        found,
        url: found ? foundUrl : llmsUrl.toString(),
        status: res.status,
        content: found ? res.text : '',
        syntaxValid: found ? (hasMarkdownHeading && (hasSummary || hasLinks)) : false,
        checks: {
          filePresent: found,
          hasH1Title: hasMarkdownHeading,
          hasSummaryBlock: hasSummary,
          hasCuratedLinks: hasLinks,
        },
      })
    }

    return NextResponse.json({ error: 'Unknown tool parameter.' }, { status: 400 })
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to inspect target website.' },
      { status: 400 }
    )
  }
}
