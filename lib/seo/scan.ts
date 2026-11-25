import { lookup } from 'node:dns/promises'
import { request as httpRequest } from 'node:http'
import type { IncomingMessage, RequestOptions } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP } from 'node:net'
import type { LookupFunction } from 'node:net'
import type { SeoFinding } from '@/lib/db/schema'

type PageResponse = {
  url: string
  status: number
  durationMs: number
  html: string
}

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

function validateTarget(input: URL) {
  if (!['http:', 'https:'].includes(input.protocol)) throw new Error('Only public HTTP and HTTPS websites can be scanned.')
  if (input.username || input.password) throw new Error('URLs containing credentials cannot be scanned.')
  if (input.port && input.port !== '80' && input.port !== '443') throw new Error('Only standard website ports can be scanned.')
  const hostname = input.hostname.toLowerCase()
  if (hostname === 'localhost' || !hostname.includes('.') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Enter a public website address.')
  }
}

async function assertPublicHost(hostname: string) {
  const literal = isIP(hostname)
  const addresses = literal
    ? [{ address: hostname, family: literal }]
    : await lookup(hostname, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('This host does not resolve exclusively to public IP addresses.')
  }
  return addresses[0]
}

async function requestPublicPage(url: URL, pinnedAddress: { address: string; family: number }) {
  return new Promise<{ status: number; contentType: string; location: string | null; html: string }>((resolve, reject) => {
    const limit = 1_500_000
    const chunks: Buffer[] = []
    let total = 0
    let settled = false
    let timeout: ReturnType<typeof setTimeout> | undefined

    const finish = (result: { status: number; contentType: string; location: string | null; html: string }) => {
      if (settled) return
      settled = true
      if (timeout) clearTimeout(timeout)
      resolve(result)
    }
    const fail = (error: Error) => {
      if (settled) return
      settled = true
      if (timeout) clearTimeout(timeout)
      reject(error)
    }
    const handleResponse = (response: IncomingMessage) => {
      const status = response.statusCode ?? 0
      const contentType = response.headers['content-type']?.toLowerCase() ?? ''
      const location = typeof response.headers.location === 'string' ? response.headers.location : null
      if ((status >= 300 && status < 400) || !contentType.includes('text/html')) {
        finish({ status, contentType, location, html: '' })
        response.destroy()
        return
      }

      response.on('data', (chunk: Buffer | string) => {
        if (settled) return
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        const remaining = limit - total
        chunks.push(buffer.subarray(0, remaining))
        total += Math.min(buffer.byteLength, remaining)
        if (buffer.byteLength > remaining) {
          finish({ status, contentType, location, html: Buffer.concat(chunks).toString('utf8') })
          response.destroy()
        }
      })
      response.on('end', () => finish({ status, contentType, location, html: Buffer.concat(chunks).toString('utf8') }))
      response.on('error', fail)
      response.on('aborted', () => fail(new Error('The website response was interrupted.')))
    }

    const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
      if (typeof options === 'object' && options.all) callback(null, [pinnedAddress])
      else callback(null, pinnedAddress.address, pinnedAddress.family)
    }
    const options: RequestOptions = {
      method: 'GET',
      headers: {
        'user-agent': 'RankRiot-SEO-Audit/1.0 (+https://rankriot.example)',
        'accept-encoding': 'identity',
      },
      lookup: pinnedLookup,
    }
    const request = url.protocol === 'https:'
      ? httpsRequest(url, { ...options, servername: url.hostname }, handleResponse)
      : httpRequest(url, options, handleResponse)
    timeout = setTimeout(() => request.destroy(new Error('The website took too long to respond.')), 10_000)
    request.on('error', fail)
    request.end()
  })
}

async function fetchPage(input: URL, redirectCount = 0): Promise<PageResponse> {
  const url = new URL(input)
  validateTarget(url)
  const pinnedAddress = await assertPublicHost(url.hostname)
  const startedAt = Date.now()
  const response = await requestPublicPage(url, pinnedAddress)
  if (response.status >= 300 && response.status < 400 && response.location) {
    const destination = new URL(response.location, url)
    validateTarget(destination)
    if (destination.hostname !== url.hostname) throw new Error('The website redirects to a different host. Scan the final destination URL directly.')
    if (redirectCount >= 5) throw new Error('The website redirected too many times. Scan the final destination URL directly.')
    return fetchPage(destination, redirectCount + 1)
  }
  if (!response.contentType.includes('text/html')) throw new Error('The address did not return an HTML page that can be checked.')
  return { url: url.toString(), status: response.status, durationMs: Date.now() - startedAt, html: response.html }
}

function getAttribute(tag: string, attribute: string) {
  const escaped = attribute.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const value = tag.match(new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return (value?.[1] ?? value?.[2] ?? value?.[3] ?? '').trim()
}

function decodeText(value: string) {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function analyzePage(page: PageResponse, pageIndex: number): SeoFinding[] {
  const { html, url, status, durationMs } = page
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? html.slice(0, 40_000)
  const metas = [...head.matchAll(/<meta\b[^>]*>/gi)].map(([tag]) => tag)
  const links = [...html.matchAll(/<a\b[^>]*>/gi)].map(([tag]) => tag)
  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map(([tag]) => tag)
  const title = decodeText(head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')
  const description = metas.find((tag) => getAttribute(tag, 'name').toLowerCase() === 'description')
  const descriptionText = getAttribute(description ?? '', 'content')
  const robots = metas.find((tag) => getAttribute(tag, 'name').toLowerCase() === 'robots')
  const h1Count = [...html.matchAll(/<h1\b[^>]*>/gi)].length
  const missingAlt = images.filter((tag) => !getAttribute(tag, 'alt')).length
  const hasViewport = metas.some((tag) => getAttribute(tag, 'name').toLowerCase() === 'viewport')
  const hasCanonical = /<link\b[^>]*\brel\s*=\s*(["'])canonical\1/i.test(head)
  const hasOpenGraph = metas.some((tag) => getAttribute(tag, 'property').toLowerCase().startsWith('og:'))
  const hasStructuredData = /<script\b[^>]*type\s*=\s*(["'])application\/ld\+json\1/i.test(html)
  const words = decodeText(html).split(/\s+/).filter(Boolean).length
  const findings: SeoFinding[] = []
  const add = (id: string, title: string, severity: SeoFinding['severity'], evidence: string, recommendation: string) => {
    findings.push({ id: `${pageIndex}-${id}`, url, title, severity, evidence, recommendation })
  }

  if (status < 200 || status >= 300) add('http-status', 'Page returned a non-success HTTP status', 'high', `HTTP ${status}`, 'Fix the server response so search crawlers receive a successful page.')
  if (!url.startsWith('https://')) add('https', 'Page is not using HTTPS', 'high', 'The scanned URL uses plain HTTP.', 'Serve this page over HTTPS and redirect HTTP traffic to the secure URL.')
  if (!title) add('title-missing', 'Title tag is missing', 'high', 'No HTML title was found in the document head.', 'Add a unique, descriptive title that explains this page to searchers.')
  else if (title.length < 25 || title.length > 65) add('title-length', 'Title length could be improved', 'medium', `${title.length} characters detected.`, 'Aim for a concise title, typically around 25–65 characters, that clearly describes the page.')
  else add('title-ok', 'Title tag is present', 'good', `${title.length} characters: “${title.slice(0, 90)}”`, 'Keep the title specific to this page and aligned with its content.')
  if (!descriptionText) add('description-missing', 'Meta description is missing', 'high', 'No description meta tag was found.', 'Write a unique summary of the page to help searchers understand why to click.')
  else if (descriptionText.length < 70 || descriptionText.length > 170) add('description-length', 'Meta description length could improve', 'low', `${descriptionText.length} characters detected.`, 'Review the summary for clarity and keep it focused; roughly 70–170 characters is a useful range.')
  else add('description-ok', 'Meta description is present', 'good', `${descriptionText.length} characters detected.`, 'Keep the description unique and accurate to the page content.')
  if (h1Count === 0) add('h1-missing', 'Main heading is missing', 'high', 'No H1 heading was found.', 'Add one clear H1 that states the main topic of this page.')
  else if (h1Count > 1) add('h1-multiple', 'Multiple H1 headings found', 'medium', `${h1Count} H1 headings detected.`, 'Use one primary H1 and organize supporting sections with H2 and H3 headings.')
  else add('h1-ok', 'One primary heading is present', 'good', 'Exactly one H1 was found.', 'Make sure the heading accurately reflects the page content.')
  if (!hasViewport) add('viewport-missing', 'Mobile viewport is not declared', 'medium', 'No viewport meta tag was found.', 'Add a responsive viewport meta tag so mobile browsers render the page at device width.')
  if (!hasCanonical) add('canonical-missing', 'Canonical URL is not declared', 'low', 'No canonical link was found in the document head.', 'Add a canonical URL when this page can be reached through multiple URLs.')
  if (robots && /noindex/i.test(getAttribute(robots, 'content'))) add('noindex', 'Page asks search engines not to index it', 'critical', `Robots directive: ${getAttribute(robots, 'content')}`, 'Remove noindex if this page should appear in search results.')
  if (images.length && missingAlt) add('image-alt', 'Images are missing alternative text', 'medium', `${missingAlt} of ${images.length} images have no non-empty alt attribute.`, 'Add concise alt text to informative images and empty alt text to decorative images.')
  else if (images.length) add('image-alt-ok', 'Image alternatives are present', 'good', `${images.length} image tags were checked.`, 'Keep alternative text meaningful and avoid repeating nearby captions.')
  if (!hasStructuredData) add('schema-missing', 'Structured data was not detected', 'low', 'No JSON-LD script was found in the scanned HTML.', 'Add only schema.org markup that accurately describes visible page content.')
  if (!hasOpenGraph) add('og-missing', 'Open Graph sharing metadata is missing', 'low', 'No Open Graph property was detected.', 'Add an accurate title, description and image for social link previews.')
  if (words < 120) add('thin-content', 'Page has relatively little readable text', 'medium', `${words} words detected in the HTML response.`, 'Confirm the page answers its intended query with useful, original content; do not add text just to reach a quota.')
  if (durationMs > 1800) add('slow-response', 'The page response was slow', 'medium', `${durationMs} ms to receive the response.`, 'Review server response time, caching and large render-blocking resources.')
  if (links.length === 0) add('no-links', 'No crawlable links were found', 'low', 'The page contains no anchor elements.', 'Add descriptive internal links so visitors and crawlers can reach related pages.')

  return findings
}

function getInternalLinks(html: string, baseUrl: string, originalHost: string) {
  const links = [...html.matchAll(/<a\b[^>]*>/gi)]
  const urls = new Set<string>()
  for (const [tag] of links) {
    const href = getAttribute(tag, 'href')
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue
    try {
      const target = new URL(href, baseUrl)
      if (!['http:', 'https:'].includes(target.protocol) || target.hostname !== originalHost) continue
      target.hash = ''
      target.search = ''
      if (target.pathname === '/') continue
      urls.add(target.toString())
      if (urls.size >= 7) break
    } catch {
      continue
    }
  }
  return [...urls]
}

export async function scanWebsite(input: string) {
  let startUrl: URL
  try {
    startUrl = new URL(input.startsWith('http://') || input.startsWith('https://') ? input : `https://${input}`)
  } catch {
    throw new Error('Enter a valid website address, such as https://example.com.')
  }
  validateTarget(startUrl)

  const queue = [startUrl.toString()]
  const visited = new Set<string>()
  const findings: SeoFinding[] = []
  let pagesScanned = 0

  while (queue.length && pagesScanned < 6) {
    const nextUrl = queue.shift()!
    if (visited.has(nextUrl)) continue
    visited.add(nextUrl)
    const page = await fetchPage(new URL(nextUrl))
    findings.push(...analyzePage(page, pagesScanned))
    pagesScanned += 1
    if (pagesScanned === 1) {
      queue.push(...getInternalLinks(page.html, page.url, startUrl.hostname))
    }
  }

  const deductions: Record<SeoFinding['severity'], number> = { critical: 25, high: 12, medium: 6, low: 2, good: 0 }
  const score = Math.max(0, Math.min(100, 100 - findings.reduce((total, finding) => total + deductions[finding.severity], 0)))
  return { score, pagesScanned, findings, scannedUrl: startUrl.toString() }
}
