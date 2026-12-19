import { lookup } from 'node:dns/promises'
import { request as httpRequest } from 'node:http'
import type { IncomingMessage, RequestOptions } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { isIP } from 'node:net'
import type { LookupFunction } from 'node:net'
import type { SeoFinding, SeoFindingCategory } from '@/lib/db/schema'
import { MAX_SCAN_PAGES } from '@/lib/seo/constants'
import { fetchPageSpeedInsights, pageSpeedFindings } from '@/lib/seo/pagespeed'
import { calculateSeoScoreBreakdown } from '@/lib/seo/scoring'
import { detectSpaShell } from '@/lib/seo/spa'
import { testEnquiryPaths } from '@/lib/seo/phase2'
import type { ScanProgress } from '@/lib/seo/types'

type PageResponse = {
  url: string
  status: number
  durationMs: number
  contentType: string
  html: string
}

type SiteSignals = {
  robotsText: string
  robotsStatus: number
  sitemapStatus: number
  llmsStatus: number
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
      if (status >= 300 && status < 400) {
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
  return { url: url.toString(), status: response.status, durationMs: Date.now() - startedAt, contentType: response.contentType, html: response.html }
}

export async function fetchTextResource(input: URL, trustedHost: string, redirectCount = 0): Promise<{ status: number; text: string }> {
  const url = new URL(input)
  validateTarget(url)
  const pinnedAddress = await assertPublicHost(url.hostname)
  const response = await requestPublicPage(url, pinnedAddress)
  if (response.status >= 300 && response.status < 400 && response.location) {
    const destination = new URL(response.location, url)
    validateTarget(destination)
    if (destination.hostname !== trustedHost || redirectCount >= 5) return { status: response.status, text: '' }
    return fetchTextResource(destination, trustedHost, redirectCount + 1)
  }
  return { status: response.status, text: response.html }
}

function parseRobotsGroups(robotsText: string) {
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; path: string }> }> = []
  let current: { agents: string[]; rules: Array<{ allow: boolean; path: string }> } | null = null
  for (const line of robotsText.split(/\r?\n/)) {
    const cleanLine = line.split('#', 1)[0]?.trim() ?? ''
    const separator = cleanLine.indexOf(':')
    if (separator < 0) continue
    const directive = cleanLine.slice(0, separator).trim().toLowerCase()
    const value = cleanLine.slice(separator + 1).trim()
    if (directive === 'user-agent' && value) {
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] }
        groups.push(current)
      }
      current.agents.push(value.toLowerCase())
    } else if ((directive === 'allow' || directive === 'disallow') && value && current) {
      current.rules.push({ allow: directive === 'allow', path: value })
    }
  }
  return groups
}

function isAllowedByRobots(robotsText: string, pathname: string, agent = 'rankriot-seo-audit') {
  const groups = parseRobotsGroups(robotsText)
  const matches = groups.flatMap((group) => {
    const specificity = Math.max(0, ...group.agents.filter((name) => name === '*' || agent.includes(name)).map((name) => name === '*' ? 0 : name.length))
    return specificity ? [{ group, specificity }] : group.agents.includes('*') ? [{ group, specificity: 0 }] : []
  })
  if (!matches.length) return true
  const bestSpecificity = Math.max(...matches.map((match) => match.specificity))
  const rules = matches.filter((match) => match.specificity === bestSpecificity).flatMap((match) => match.group.rules)
  const matchingRules = rules.flatMap((rule) => {
    const anchored = rule.path.endsWith('$')
    const pattern = rule.path.replace(/\$$/, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
    return new RegExp(`^${pattern}${anchored ? '$' : ''}`).test(pathname) ? [rule] : []
  }).sort((left, right) => right.path.length - left.path.length)
  if (!matchingRules.length) return true
  const longest = matchingRules[0].path.length
  return matchingRules.filter((rule) => rule.path.length === longest).some((rule) => rule.allow)
}

function sitemapLocations(xml: string, baseUrl: URL, hostname: string) {
  const locations = [...xml.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi)].flatMap((match) => {
    const raw = decodeText(match[1]).replace(/&amp;/g, '&')
    try {
      const url = new URL(raw, baseUrl)
      if (url.hostname !== hostname || !['http:', 'https:'].includes(url.protocol)) return []
      url.hash = ''
      return [url.toString()]
    } catch {
      return []
    }
  })
  return [...new Set(locations)]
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

const localBusinessTypeNames = new Set([
  'localbusiness', 'animalshelter', 'automotivebusiness', 'childcare', 'dentist', 'drycleaningorlaundry',
  'emergencyservice', 'employmentagency', 'entertainmentbusiness', 'financialservice', 'foodestablishment',
  'governmentoffice', 'healthandbeautybusiness', 'homeandconstructionbusiness', 'internetcafe', 'legalservice',
  'library', 'lodgingbusiness', 'medicalbusiness', 'professionalservice', 'radiostation', 'realestateagent',
  'recyclingcenter', 'selfstorage', 'shoppingcenter', 'sportsactivitylocation', 'store', 'televisionstation',
  'touristinformationcenter', 'travelagency', 'restaurant', 'cafeorcoffeeshop', 'bakery', 'barorpub',
  'fastfoodrestaurant', 'medicalclinic', 'pharmacy', 'physician', 'hairsalon', 'beautysalon', 'accountingservice',
  'attorney', 'autorepair', 'autodealer', 'insuranceagency', 'barbershop', 'nailsalon', 'movingcompany',
  'plumber', 'electrician', 'gym',
])

type LocalBusinessSignals = {
  types: string[]
  hasName: boolean
  hasAddress: boolean
  hasPhone: boolean
  hasCoordinates: boolean
  hasOpeningHours: boolean
}

function schemaTypeName(value: string) {
  return value.trim().toLowerCase().split(/[\\/#]/).filter(Boolean).at(-1)?.replace(/[^a-z0-9]/g, '') ?? ''
}

function hasSchemaValue(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.some(hasSchemaValue)
  return false
}

function getJsonLdSignals(html: string) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter((match) => getAttribute(match[1], 'type').toLowerCase() === 'application/ld+json')
  const types = new Set<string>()
  const localBusinesses: LocalBusinessSignals[] = []
  let hasSameAs = false
  let invalid = false

  function visit(value: unknown) {
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (!value || typeof value !== 'object') return
    const record = value as Record<string, unknown>
    const typeValue = record['@type']
    const entityTypes = (Array.isArray(typeValue) ? typeValue : [typeValue])
      .filter((type): type is string => typeof type === 'string')
      .map(schemaTypeName)
      .filter(Boolean)
    entityTypes.forEach((type) => types.add(type))
    if (hasSchemaValue(record.sameAs)) hasSameAs = true

    const businessTypes = entityTypes.filter((type) => localBusinessTypeNames.has(type))
    if (businessTypes.length) {
      const addressValue = record.address
      const address = addressValue && typeof addressValue === 'object' && !Array.isArray(addressValue)
        ? addressValue as Record<string, unknown>
        : {}
      const addressFields = ['streetAddress', 'addressLocality', 'addressRegion', 'postalCode', 'addressCountry']
      const geoValue = record.geo
      const geo = geoValue && typeof geoValue === 'object' && !Array.isArray(geoValue)
        ? geoValue as Record<string, unknown>
        : {}
      localBusinesses.push({
        types: businessTypes,
        hasName: hasSchemaValue(record.name),
        hasAddress: hasSchemaValue(addressValue) || addressFields.some((field) => hasSchemaValue(address[field])),
        hasPhone: hasSchemaValue(record.telephone),
        hasCoordinates: hasSchemaValue(geo.latitude) && hasSchemaValue(geo.longitude),
        hasOpeningHours: hasSchemaValue(record.openingHours) || hasSchemaValue(record.openingHoursSpecification),
      })
    }
    Object.values(record).forEach(visit)
  }

  for (const script of scripts) {
    try {
      visit(JSON.parse(script[2]))
    } catch {
      invalid = true
    }
  }
  return { found: scripts.length > 0, invalid, types, hasSameAs, localBusinesses }
}

function categoryForFinding(id: string): SeoFindingCategory {
  if (id.startsWith('geo-')) return 'geo'
  if (id.startsWith('local-')) return 'local'
  if (id.startsWith('schema-')) return 'structured-data'
  if (id === 'viewport-missing' || id.startsWith('response-speed') || id === 'slow-response') return 'performance'
  if (/^(http-status|https|canonical|noindex|robots|sitemap)/.test(id)) return 'technical'
  return 'on-page'
}

function selectorForFinding(id: string) {
  if (id.includes('title')) return 'head > title'
  if (id.includes('description')) return 'meta[name="description"]'
  if (id.includes('h1')) return 'h1'
  if (id.includes('image-alt')) return 'img[alt]'
  if (id.includes('canonical')) return 'link[rel="canonical"]'
  if (id.includes('schema')) return 'script[type="application/ld+json"]'
  if (id.includes('noindex')) return 'meta[name="robots"]'
  if (id.startsWith('geo-')) return 'robots.txt, llms.txt, headings and structured data'
  if (id.startsWith('local-')) return 'script[type="application/ld+json"], address, a[href^="tel:"]'
  return 'document'
}

function analyzePage(page: PageResponse, pageIndex: number, siteSignals: SiteSignals): SeoFinding[] {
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
  const words = decodeText(html).split(/\s+/).filter(Boolean).length
  const jsonLd = getJsonLdSignals(html)
  const types = jsonLd.types
  const hasOrganizationEntity = ['organization', 'person'].some((type) => types.has(type)) || jsonLd.localBusinesses.length > 0
  const hasQuestionHeading = [...html.matchAll(/<h[2-6]\b[^>]*>([\s\S]*?)<\/h[2-6]>/gi)].some((match) => decodeText(match[1]).includes('?'))
  const hasAnswerStructure = hasQuestionHeading || /<(ul|ol)\b/i.test(html) || types.has('faqpage')
  const findings: SeoFinding[] = []
  const add = (id: string, title: string, severity: SeoFinding['severity'], evidence: string, recommendation: string) => {
    findings.push({ id: `${pageIndex}-${id}`, url, title, severity, evidence, recommendation, category: categoryForFinding(id), element: selectorForFinding(id) })
  }

  if (status < 200 || status >= 300) add('http-status', 'Page returned a non-success HTTP status', 'high', `HTTP ${status}`, 'Fix the server response so search crawlers receive a successful page.')
  else add('http-status-ok', 'Page responds successfully', 'good', `HTTP ${status}`, 'Keep this page available to visitors and search crawlers.')
  if (!url.startsWith('https://')) add('https', 'Page is not using HTTPS', 'high', 'The scanned URL uses plain HTTP.', 'Serve this page over HTTPS and redirect HTTP traffic to the secure URL.')
  else add('https-ok', 'Secure transport is enabled', 'good', 'The scanned page uses HTTPS.', 'Keep HTTPS enabled across the site.')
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
  else add('canonical-ok', 'Canonical URL is declared', 'good', 'A canonical link was found in the document head.', 'Confirm it points to the preferred public URL for this page.')
  if (robots && /noindex/i.test(getAttribute(robots, 'content'))) add('noindex', 'Page asks search engines not to index it', 'critical', `Robots directive: ${getAttribute(robots, 'content')}`, 'Remove noindex if this page should appear in search results.')
  if (images.length && missingAlt) add('image-alt', 'Images are missing alternative text', 'medium', `${missingAlt} of ${images.length} images have no non-empty alt attribute.`, 'Add concise alt text to informative images and empty alt text to decorative images.')
  else if (images.length) add('image-alt-ok', 'Image alternatives are present', 'good', `${images.length} image tags were checked.`, 'Keep alternative text meaningful and avoid repeating nearby captions.')
  if (!jsonLd.found) add('schema-missing', 'Structured data was not detected', 'low', 'No JSON-LD script was found in the scanned HTML.', 'Add only schema.org markup that accurately describes visible page content.')
  else if (jsonLd.invalid) add('schema-invalid', 'Structured data contains invalid JSON', 'high', 'At least one JSON-LD block could not be parsed.', 'Validate JSON-LD syntax and confirm the markup describes visible page content.')
  else add('schema-valid', 'Structured data JSON is valid', 'good', `Valid JSON-LD detected${types.size ? ` with types: ${[...types].slice(0, 5).join(', ')}` : ''}.`, 'Keep structured data accurate and aligned with visible content.')
  if (!hasOpenGraph) add('og-missing', 'Open Graph sharing metadata is missing', 'low', 'No Open Graph property was detected.', 'Add an accurate title, description and image for social link previews.')
  if (words < 120) add('thin-content', 'Page has relatively little readable text', 'medium', `${words} words detected in the HTML response.`, 'Confirm the page answers its intended query with useful, original content; do not add text just to reach a quota.')
  const spaCheck = detectSpaShell(html, words)
  if (spaCheck.isSpaShell) {
    add(
      'spa-js-rendering',
      'Page appears to rely on client-side JavaScript rendering',
      'medium',
      `${spaCheck.frameworkHint} detected with only ${words} words in initial HTML.`,
      'Enable Server-Side Rendering (SSR) or static prerendering so search and AI crawlers see full content without executing JavaScript.',
    )
  }
  if (durationMs > 1800) add('slow-response', 'The page response was slow', 'medium', `${durationMs} ms to receive the response.`, 'Review server response time, caching and large render-blocking resources.')
  else add('response-speed-ok', 'HTML response arrived promptly', 'good', `${durationMs} ms to receive the HTML response. This is not a Core Web Vitals measurement.`, 'Use a field-data or PageSpeed source to assess real-user Core Web Vitals.')
  if (links.length === 0) add('no-links', 'No crawlable links were found', 'low', 'The page contains no anchor elements.', 'Add descriptive internal links so visitors and crawlers can reach related pages.')
  if (hasAnswerStructure) add('geo-answer-structure-ok', 'Content includes answer-friendly structure', 'good', 'Question headings, lists, or FAQ structured data were detected.', 'Keep answers concise, accurate, and supported by the surrounding content.')
  else add('geo-answer-structure', 'Answer-friendly structure was not detected', 'low', 'No question headings, lists, or FAQ structured data were detected.', 'Consider clear question-and-answer sections where they genuinely help visitors.')
  if (hasOrganizationEntity) {
    const entityTypes = [...types].filter((type) => ['organization', 'person'].includes(type) || localBusinessTypeNames.has(type))
    add('geo-entity-ok', 'A clear organization or author entity is marked up', 'good', `Structured data identifies ${entityTypes.slice(0, 5).join(', ')}.`, 'Keep organization and author details consistent across the site.')
    if (!jsonLd.hasSameAs) add('geo-sameas-missing', 'Entity references are incomplete', 'low', 'Organization or author structured data has no sameAs links.', 'Add only official profiles that clearly belong to this organization or author.')
  } else add('geo-entity-missing', 'Organization or author entity was not detected', 'low', 'No Organization, Person, or LocalBusiness JSON-LD type was found.', 'Add accurate organization or author details and link them to the relevant pages.')

  if (pageIndex === 0) {
    if (siteSignals.robotsStatus >= 200 && siteSignals.robotsStatus < 300) add('robots-ok', 'robots.txt is available', 'good', `HTTP ${siteSignals.robotsStatus} at the site root.`, 'Keep crawl directives intentional and review them when site structure changes.')
    else add('robots-missing', 'robots.txt was not found', 'low', `robots.txt returned HTTP ${siteSignals.robotsStatus || 'no response'}.`, 'Publish a robots.txt file if you need to manage crawler access.')
    if (siteSignals.sitemapStatus >= 200 && siteSignals.sitemapStatus < 300) add('sitemap-ok', 'XML sitemap is available', 'good', `A sitemap returned HTTP ${siteSignals.sitemapStatus}.`, 'Keep sitemap URLs canonical and update it when public pages change.')
    else add('sitemap-missing', 'XML sitemap was not found', 'medium', `The site sitemap returned HTTP ${siteSignals.sitemapStatus || 'no response'}.`, 'Publish a current XML sitemap and reference it from robots.txt.')
    if (siteSignals.llmsStatus >= 200 && siteSignals.llmsStatus < 300) add('geo-llms-ok', 'llms.txt is available', 'good', 'A root-level llms.txt file was found.', 'Keep any AI-facing site guide accurate and consistent with published pages.')
    else add('geo-llms-missing', 'llms.txt was not found', 'low', `The root-level llms.txt returned HTTP ${siteSignals.llmsStatus || 'no response'}.`, 'Consider publishing a concise, accurate llms.txt guide; it is an emerging convention, not a ranking requirement.')
    const blockedBots = ['gptbot', 'claudebot', 'perplexitybot', 'google-extended'].filter((agent) => !isAllowedByRobots(siteSignals.robotsText, '/', agent))
    if (blockedBots.length) add('geo-crawlers-blocked', 'Some AI crawlers are blocked by robots.txt', 'medium', `Blocked at the home path: ${blockedBots.join(', ')}.`, 'Confirm these crawler rules match your publishing and privacy preferences.')
    else add('geo-crawlers-allowed', 'AI crawler access is not blocked at the home path', 'good', 'The checked AI user agents are not disallowed at /. This does not guarantee indexing or citation.', 'Review crawler access intentionally; allow only agents you are comfortable serving.')

    const enquiry = testEnquiryPaths(html)
    if (enquiry.passed) {
      add('enquiry-path-ok', 'Customer enquiry path is present', 'good', `Detected ${enquiry.phoneLinks.length} tel:, ${enquiry.whatsappLinks.length} WhatsApp, ${enquiry.emailLinks.length} mailto:, and ${enquiry.submittableFormsCount} submittable form(s).`, 'Keep contact links and forms tested after each update.')
    } else {
      add('enquiry-path-missing', 'Customer enquiry path issue detected', 'high', enquiry.issues.join(' '), 'Add a working tel:, WhatsApp, mailto:, or submittable contact form so visitors can reach the business.')
    }
  }

  if (pageIndex === 0 && jsonLd.localBusinesses.length) {
    const businesses = jsonLd.localBusinesses
    const businessTypes = [...new Set(businesses.flatMap((business) => business.types))].slice(0, 5)
    add('local-entity-ok', 'Local business entity is marked up', 'good', `Detected schema.org business type${businessTypes.length === 1 ? '' : 's'}: ${businessTypes.join(', ')}.`, 'Keep this entity aligned with the business name and details shown to visitors.')

    if (businesses.some((business) => business.hasName)) {
      add('local-name-ok', 'Business name is present in structured data', 'good', 'A non-empty name was found on a recognized local-business entity.', 'Use the exact public business name consistently across your site and listings.')
    } else {
      add('local-name-missing', 'Business name is missing from structured data', 'medium', 'The detected local-business entity has no non-empty name property.', 'Add the accurate public business name to the LocalBusiness structured data.')
    }

    const hasAddress = businesses.some((business) => business.hasAddress) || /<address\b[^>]*>[\s\S]*?<\/address>/i.test(html)
    if (hasAddress) {
      add('local-address-ok', 'Address information was detected', 'good', 'A structured address or visible address block was found on the scanned page.', 'Keep published address details accurate; do not expose a private address for a service-area business.')
    } else {
      add('local-address-missing', 'No public address signal was detected', 'low', 'No structured address or visible address block was found. This scan cannot tell whether the business serves customers at a physical location.', 'For a storefront, add an accurate PostalAddress. For a service-area business, avoid publishing a private address and describe service areas instead.')
    }

    const hasPhone = businesses.some((business) => business.hasPhone) || /href\s*=\s*(["'])tel:/i.test(html)
    if (hasPhone) {
      add('local-phone-ok', 'A public phone signal was detected', 'good', 'A telephone property or tel: link was found.', 'Keep the number current and consistent with the details customers see elsewhere.')
    } else {
      add('local-phone-missing', 'No public phone signal was detected', 'low', 'No telephone property or tel: link was found in the scanned page.', 'If the business offers phone support, publish its current public number in visible content and structured data.')
    }

    if (businesses.some((business) => business.hasCoordinates)) {
      add('local-geo-ok', 'Business coordinates are present', 'good', 'Latitude and longitude were found in GeoCoordinates structured data.', 'Verify coordinates point to the correct public location.')
    } else {
      add('local-geo-missing', 'Business coordinates were not detected', 'low', 'No GeoCoordinates with both latitude and longitude were found.', 'For a public physical location, add accurate coordinates; omit private residential coordinates.')
    }

    if (businesses.some((business) => business.hasOpeningHours)) {
      add('local-hours-ok', 'Opening hours are marked up', 'good', 'Opening hours or an OpeningHoursSpecification was detected.', 'Keep hours current, including holiday exceptions where relevant.')
    } else {
      add('local-hours-missing', 'Opening hours were not detected', 'low', 'No openingHours or openingHoursSpecification property was found.', 'Add accurate hours for locations that receive customers; omit this for businesses without public operating hours.')
    }
  }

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
      if (/\.(?:7z|avi|css|csv|docx?|gif|gz|ico|jpe?g|js|mp[34]|pdf|png|pptx?|svg|webp|xlsx?|zip)$/i.test(target.pathname)) continue
      urls.add(target.toString())
      if (urls.size >= 20) break
    } catch {
      continue
    }
  }
  return [...urls]
}

const SCAN_TIME_BUDGET_MS = 45_000

export async function scanWebsite(
  input: string,
  options: { onProgress?: (progress: ScanProgress) => void; maxPages?: number; timeBudgetMs?: number } = {},
) {
  const maxPages = Math.min(MAX_SCAN_PAGES, Math.max(1, Math.floor(options.maxPages ?? MAX_SCAN_PAGES)))
  const timeBudgetMs = Math.min(SCAN_TIME_BUDGET_MS, Math.max(1_000, options.timeBudgetMs ?? SCAN_TIME_BUDGET_MS))
  let startUrl: URL
  try {
    startUrl = new URL(input.startsWith('http://') || input.startsWith('https://') ? input : `https://${input}`)
  } catch {
    throw new Error('Enter a valid website address, such as https://example.com.')
  }
  validateTarget(startUrl)
  const scanStartedAt = Date.now()
  const rootUrl = new URL('/', startUrl.origin)
  const robotsResource = await fetchTextResource(new URL('/robots.txt', startUrl.origin), startUrl.hostname)
    .catch(() => ({ status: 0, text: '' }))
  const robotsText = robotsResource.text
  if (robotsResource.status === 0 || robotsResource.status === 429 || robotsResource.status >= 500) {
    throw new Error('The site’s robots.txt could not be checked safely. Please try again later.')
  }
  if (!isAllowedByRobots(robotsText, startUrl.pathname + startUrl.search)) {
    throw new Error('The requested page is disallowed by the site’s robots.txt rules.')
  }
  options.onProgress?.({ phase: 'robots', pagesScanned: 0, maxPages, findingsCount: 0 })

  const llmsPromise = fetchTextResource(new URL('/llms.txt', startUrl.origin), startUrl.hostname)
    .catch(() => ({ status: 0, text: '' }))
  const pageSpeedPromise = fetchPageSpeedInsights(startUrl.toString(), { timeoutMs: 5_000 }).catch(() => null)
  const sitemapCandidates = [...robotsText.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((match) => match[1])
  sitemapCandidates.push(new URL('/sitemap.xml', startUrl.origin).toString())
  let sitemapStatus = 0
  let sitemapPages: string[] = []
  for (const candidate of [...new Set(sitemapCandidates)].slice(0, 2)) {
    try {
      const sitemapUrl = new URL(candidate, rootUrl)
      if (sitemapUrl.hostname !== startUrl.hostname || !['http:', 'https:'].includes(sitemapUrl.protocol)) continue
      if (!isAllowedByRobots(robotsText, sitemapUrl.pathname)) continue
      const sitemap = await fetchTextResource(sitemapUrl, startUrl.hostname)
      sitemapStatus = sitemap.status
      if (sitemap.status >= 200 && sitemap.status < 300) {
        sitemapPages = sitemapLocations(sitemap.text, rootUrl, startUrl.hostname)
        break
      }
    } catch {
      continue
    }
  }
  const llmsResource = await llmsPromise
  const siteSignals: SiteSignals = {
    robotsText,
    robotsStatus: robotsResource.status,
    sitemapStatus,
    llmsStatus: llmsResource.status,
  }

  const queue = [...new Set([startUrl.toString(), ...sitemapPages])]
  const queued = new Set(queue)
  const visited = new Set<string>()
  const findings: SeoFinding[] = []
  let pagesScanned = 0
  let blockedPages = 0
  let timedOut = false

  while (queue.length && pagesScanned < maxPages) {
    if (pagesScanned > 0 && Date.now() - scanStartedAt >= timeBudgetMs) {
      timedOut = true
      break
    }
    const nextUrl = queue.shift()!
    if (visited.has(nextUrl)) continue
    visited.add(nextUrl)
    const target = new URL(nextUrl)
    if (!isAllowedByRobots(robotsText, target.pathname + target.search)) {
      blockedPages += 1
      continue
    }

    try {
      const page = await fetchPage(target)
      findings.push(...analyzePage(page, pagesScanned, siteSignals))
      for (const internalLink of getInternalLinks(page.html, page.url, startUrl.hostname)) {
        if (visited.has(internalLink) || queued.has(internalLink)) continue
        queue.push(internalLink)
        queued.add(internalLink)
      }
    } catch {
      findings.push({
        id: `${pagesScanned}-fetch-failed`,
        url: target.toString(),
        title: 'Page could not be fetched safely',
        severity: 'high',
        evidence: 'The request failed a timeout, response-type, or redirect safety check.',
        recommendation: 'Check that this public page returns HTML and does not redirect to a different host.',
        category: 'technical',
        element: 'document response',
      })
    }
    pagesScanned += 1
    options.onProgress?.({
      phase: 'crawl',
      pagesScanned,
      maxPages,
      findingsCount: findings.length,
      currentUrl: target.toString(),
    })
  }

  if (blockedPages > 0) {
    findings.push({
      id: 'site-robots-respected',
      url: rootUrl.toString(),
      title: 'Robots.txt rules were respected',
      severity: 'good',
      evidence: `${blockedPages} internal URL${blockedPages === 1 ? ' was' : 's were'} skipped because the site disallowed crawling.`,
      recommendation: 'Review the site’s crawl rules if important pages should be included in future audits.',
      category: 'technical',
      element: 'robots.txt',
    })
  }

  const psiMetrics = await pageSpeedPromise
  if (psiMetrics && pagesScanned > 0) {
    findings.push(...pageSpeedFindings(startUrl.toString(), psiMetrics))
  }

  const scoreBreakdown = calculateSeoScoreBreakdown(findings)
  const partial = timedOut || (queue.some((queuedUrl) => !visited.has(queuedUrl)) && pagesScanned < maxPages)
  return {
    score: scoreBreakdown.seoScore,
    geoScore: scoreBreakdown.geoScore,
    scoreBreakdown,
    pagesScanned,
    maxPages,
    partial,
    findings,
    scannedUrl: startUrl.toString(),
  }
}
