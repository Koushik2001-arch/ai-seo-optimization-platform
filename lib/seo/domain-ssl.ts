import net from 'node:net'
import tls from 'node:tls'
import { isPublicHttpHostname } from './ai-readiness.ts'

export type ExpiryStatus = 'healthy' | 'alarm' | 'expired' | 'unavailable'

export type ExpiryEvaluation = {
  expiresAt: string | null
  daysRemaining: number | null
  status: ExpiryStatus
  alarmThresholdDays: number
  alarmTriggered: boolean
}

export type DomainSslReport = {
  hostname: string
  rootDomain: string
  checkedAt: string
  ssl: ExpiryEvaluation & {
    issuer: string | null
    subject: string | null
    validFrom: string | null
    trusted: boolean
    trustError: string | null
  }
  domain: ExpiryEvaluation & {
    registrar: string | null
    rdapSource: string | null
  }
}

const SECOND_LEVEL_CCTLD_LABELS = new Set([
  'co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'mil',
  'me', 'ltd', 'plc', 'sch', 'firm', 'gen', 'ind', 'res',
  'ne', 'or', 'go', 'ed', 'ad', 'gr', 'lg',
])

export function extractRootDomain(hostname: string): string {
  const clean = hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
  const parts = clean.split('.').filter(Boolean)
  if (parts.length <= 2) return clean
  const secondLevel = parts[parts.length - 2]
  const tld = parts[parts.length - 1]
  // Handle 2-level ccTLD suffixes like .co.in, .net.in, .org.in, .co.uk, .com.au, .co.jp
  if (parts.length >= 3 && SECOND_LEVEL_CCTLD_LABELS.has(secondLevel) && tld.length === 2) {
    return parts.slice(-3).join('.')
  }
  return parts.slice(-2).join('.')
}

export function evaluateExpiryAlarm(
  expiresAtIso: string | null,
  alarmThresholdDays: number,
  now: Date = new Date()
): ExpiryEvaluation {
  const safeThreshold = Math.max(1, Math.min(365, Math.floor(alarmThresholdDays)))
  if (!expiresAtIso) {
    return {
      expiresAt: null,
      daysRemaining: null,
      status: 'unavailable',
      alarmThresholdDays: safeThreshold,
      alarmTriggered: false,
    }
  }

  const expiryMs = Date.parse(expiresAtIso)
  if (Number.isNaN(expiryMs)) {
    return {
      expiresAt: null,
      daysRemaining: null,
      status: 'unavailable',
      alarmThresholdDays: safeThreshold,
      alarmTriggered: false,
    }
  }

  const daysRemaining = Math.ceil((expiryMs - now.getTime()) / (1000 * 60 * 60 * 24))
  if (daysRemaining <= 0) {
    return {
      expiresAt: new Date(expiryMs).toISOString(),
      daysRemaining,
      status: 'expired',
      alarmThresholdDays: safeThreshold,
      alarmTriggered: true,
    }
  }

  if (daysRemaining <= safeThreshold) {
    return {
      expiresAt: new Date(expiryMs).toISOString(),
      daysRemaining,
      status: 'alarm',
      alarmThresholdDays: safeThreshold,
      alarmTriggered: true,
    }
  }

  return {
    expiresAt: new Date(expiryMs).toISOString(),
    daysRemaining,
    status: 'healthy',
    alarmThresholdDays: safeThreshold,
    alarmTriggered: false,
  }
}

async function fetchSslCertificate(hostname: string, timeoutMs = 7000): Promise<{
  validFrom: string | null
  validTo: string | null
  issuer: string | null
  subject: string | null
  trusted: boolean
  trustError: string | null
}> {
  return new Promise((resolve) => {
    let settled = false
    const done = (result: { validFrom: string | null; validTo: string | null; issuer: string | null; subject: string | null; trusted: boolean; trustError: string | null }) => {
      if (settled) return
      settled = true
      resolve(result)
    }

    const socket = tls.connect(
      {
        host: hostname,
        port: 443,
        servername: hostname,
        rejectUnauthorized: false,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate(false)
          const chainAuthorized = socket.authorized
          const chainError = socket.authorizationError ? String(socket.authorizationError) : null
          socket.end()
          if (!cert || !cert.valid_to) {
            done({ validFrom: null, validTo: null, issuer: null, subject: null, trusted: false, trustError: 'No SSL certificate presented.' })
            return
          }
          const identityErr = tls.checkServerIdentity(hostname, cert as tls.PeerCertificate)
          const trusted = chainAuthorized && !identityErr
          const trustError = !chainAuthorized
            ? (chainError || 'Untrusted certificate chain')
            : identityErr
              ? identityErr.message
              : null
          const issuer = cert.issuer?.O || cert.issuer?.CN || null
          const subject = cert.subject?.CN || null
          const validFrom = cert.valid_from ? new Date(cert.valid_from).toISOString() : null
          const validTo = cert.valid_to ? new Date(cert.valid_to).toISOString() : null
          done({ validFrom, validTo, issuer, subject, trusted, trustError })
        } catch {
          socket.destroy()
          done({ validFrom: null, validTo: null, issuer: null, subject: null, trusted: false, trustError: 'Failed to inspect SSL certificate.' })
        }
      }
    )

    socket.setTimeout(timeoutMs, () => {
      socket.destroy()
      done({ validFrom: null, validTo: null, issuer: null, subject: null, trusted: false, trustError: 'TLS connection timed out.' })
    })

    socket.on('error', () => {
      socket.destroy()
      done({ validFrom: null, validTo: null, issuer: null, subject: null, trusted: false, trustError: 'TLS connection failed.' })
    })
  })
}

async function fetchRdapDomainInfo(rootDomain: string, timeoutMs = 7000): Promise<{
  expiresAt: string | null
  registrar: string | null
  rdapSource: string | null
}> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const rdapUrl = `https://rdap.org/domain/${encodeURIComponent(rootDomain)}`
  try {
    const res = await fetch(rdapUrl, {
      signal: controller.signal,
      headers: { accept: 'application/rdap+json, application/json' },
      redirect: 'follow',
      cache: 'no-store',
    })
    if (!res.ok) return { expiresAt: null, registrar: null, rdapSource: null }
    const data: unknown = await res.json()
    if (!data || typeof data !== 'object') return { expiresAt: null, registrar: null, rdapSource: null }
    const record = data as Record<string, unknown>

    let expiresAt: string | null = null
    if (Array.isArray(record.events)) {
      const expEvent = record.events.find(
        (ev): ev is Record<string, unknown> =>
          Boolean(ev && typeof ev === 'object' && (ev as Record<string, unknown>).eventAction === 'expiration')
      )
      if (expEvent && typeof expEvent.eventDate === 'string') {
        const parsed = Date.parse(expEvent.eventDate)
        if (!Number.isNaN(parsed)) expiresAt = new Date(parsed).toISOString()
      }
    }

    let registrar: string | null = null
    if (Array.isArray(record.entities)) {
      for (const ent of record.entities) {
        if (!ent || typeof ent !== 'object') continue
        const entObj = ent as Record<string, unknown>
        const roles = Array.isArray(entObj.roles) ? entObj.roles : []
        if (roles.includes('registrar') && Array.isArray(entObj.vcardArray) && Array.isArray(entObj.vcardArray[1])) {
          const fnEntry = entObj.vcardArray[1].find(
            (item: unknown) => Array.isArray(item) && item[0] === 'fn' && typeof item[3] === 'string'
          )
          if (fnEntry) {
            registrar = String(fnEntry[3])
            break
          }
        }
      }
    }

    return { expiresAt, registrar, rdapSource: res.url || rdapUrl }
  } catch {
    return { expiresAt: null, registrar: null, rdapSource: null }
  } finally {
    clearTimeout(timer)
  }
}

function queryWhoisServer(server: string, query: string, timeoutMs = 6000): Promise<string> {
  return new Promise((resolve) => {
    let settled = false
    let data = ''
    const done = (out: string) => {
      if (settled) return
      settled = true
      resolve(out)
    }

    const socket = net.connect({ host: server, port: 43 }, () => {
      socket.write(`${query}\r\n`)
    })
    socket.setTimeout(timeoutMs, () => {
      socket.destroy()
      done(data)
    })
    socket.on('data', (chunk) => {
      if (data.length < 100_000) data += chunk.toString('utf8')
    })
    socket.on('end', () => done(data))
    socket.on('error', () => {
      socket.destroy()
      done('')
    })
  })
}

export function parseWhoisResponse(raw: string): { expiresAt: string | null; registrar: string | null } {
  const expiryMatch = raw.match(
    /^\s*(?:Registry Expiry Date|Registrar Registration Expiration Date|Expiration Date|Expiry Date|Expiry date|Expires On|Expires on|\[Expires on\]|paid-till|Renewal Date|expire|free-date|Valid Until|Record expires on)\s*[:\s]\s*(.+)$/im
  )
  let expiresAt: string | null = null
  if (expiryMatch?.[1]) {
    const cleaned = expiryMatch[1].trim().replace(/\s*\(.*?\)\s*$/, '')
    const parsed = Date.parse(cleaned)
    if (!Number.isNaN(parsed)) expiresAt = new Date(parsed).toISOString()
  }

  const registrarMatch = raw.match(/^\s*(?:Registrar|Sponsoring Registrar|Registration Service Provider|Registrar Name)\s*:\s*(.+)$/im)
  const registrar = registrarMatch?.[1]?.trim() || null

  return { expiresAt, registrar }
}

const TLD_WHOIS_SERVERS: Record<string, string> = {
  in: 'whois.nixiregistry.in',
  com: 'whois.verisign-grs.com',
  net: 'whois.verisign-grs.com',
  edu: 'whois.educause.edu',
  org: 'whois.pir.org',
  info: 'whois.nic.info',
  biz: 'whois.nic.biz',
  io: 'whois.nic.io',
  ai: 'whois.nic.ai',
  co: 'whois.nic.co',
  dev: 'whois.nic.google',
  app: 'whois.nic.google',
  page: 'whois.nic.google',
  me: 'whois.nic.me',
  us: 'whois.nic.us',
  ca: 'whois.cira.ca',
  uk: 'whois.nic.uk',
  de: 'whois.denic.de',
  fr: 'whois.nic.fr',
  au: 'whois.auda.org.au',
  jp: 'whois.jprs.jp',
  sg: 'whois.sgnic.sg',
  nl: 'whois.domain-registry.nl',
  eu: 'whois.eu',
  xyz: 'whois.nic.xyz',
  tech: 'whois.nic.tech',
  online: 'whois.nic.online',
  site: 'whois.nic.site',
  store: 'whois.nic.store',
  cloud: 'whois.nic.cloud',
  pro: 'whois.nic.pro',
  tv: 'whois.nic.tv',
  cc: 'ccwhois.verisign-grs.com',
  gg: 'whois.gg',
}

function formatWhoisQuery(server: string, rootDomain: string): string {
  if (server === 'whois.verisign-grs.com' || server === 'ccwhois.verisign-grs.com') {
    return `domain ${rootDomain}`
  }
  if (server === 'whois.jprs.jp') {
    return `${rootDomain}/e`
  }
  return rootDomain
}

async function fetchWhoisDomainInfo(rootDomain: string): Promise<{
  expiresAt: string | null
  registrar: string | null
  rdapSource: string | null
}> {
  const tld = rootDomain.split('.').pop()?.toLowerCase() ?? ''
  let whoisServer = TLD_WHOIS_SERVERS[tld]
  let raw = whoisServer ? await queryWhoisServer(whoisServer, formatWhoisQuery(whoisServer, rootDomain)) : ''

  if (!raw) {
    const ianaRaw = await queryWhoisServer('whois.iana.org', rootDomain)
    const referMatch = ianaRaw.match(/^(?:refer|whois)\s*:\s*(\S+)/im)
    if (referMatch?.[1] && referMatch[1].trim() !== whoisServer) {
      whoisServer = referMatch[1].trim()
      raw = await queryWhoisServer(whoisServer, formatWhoisQuery(whoisServer, rootDomain))
    }
  }

  if (!raw || !whoisServer) return { expiresAt: null, registrar: null, rdapSource: null }

  let parsed = parseWhoisResponse(raw)
  let sourceServer = whoisServer

  // Follow Registrar WHOIS Server referral if registry output didn't include expiry
  if (!parsed.expiresAt) {
    const registrarWhoisMatch = raw.match(/^\s*Registrar WHOIS Server\s*:\s*(\S+)/im)
    const refServer = registrarWhoisMatch?.[1]?.trim()
    if (refServer && refServer !== whoisServer && /^[\w.-]+$/.test(refServer)) {
      const refRaw = await queryWhoisServer(refServer, rootDomain)
      if (refRaw) {
        const refParsed = parseWhoisResponse(refRaw)
        if (refParsed.expiresAt) {
          parsed = {
            expiresAt: refParsed.expiresAt,
            registrar: refParsed.registrar || parsed.registrar,
          }
          sourceServer = refServer
        }
      }
    }
  }

  return {
    expiresAt: parsed.expiresAt,
    registrar: parsed.registrar,
    rdapSource: `whois://${sourceServer}`,
  }
}

export async function inspectDomainAndSsl(
  rawUrlOrDomain: string,
  domainAlarmDays = 30,
  sslAlarmDays = 14
): Promise<DomainSslReport> {
  const parsed = new URL(rawUrlOrDomain.startsWith('http') ? rawUrlOrDomain : `https://${rawUrlOrDomain}`)
  const hostname = parsed.hostname.toLowerCase()
  if (!isPublicHttpHostname(hostname)) {
    throw new Error('Only public domains can be inspected for SSL and registration expiry.')
  }

  const rootDomain = extractRootDomain(hostname)
  const [sslRaw, rdapRaw] = await Promise.all([
    fetchSslCertificate(hostname),
    fetchRdapDomainInfo(rootDomain),
  ])

  const domainRaw = rdapRaw.expiresAt ? rdapRaw : await fetchWhoisDomainInfo(rootDomain)

  const now = new Date()
  const rawSslEval = evaluateExpiryAlarm(sslRaw.validTo, sslAlarmDays, now)
  const sslEval: ExpiryEvaluation = !sslRaw.trusted && rawSslEval.status === 'healthy'
    ? { ...rawSslEval, status: 'alarm', alarmTriggered: true }
    : rawSslEval
  const domainEval = evaluateExpiryAlarm(domainRaw.expiresAt, domainAlarmDays, now)

  return {
    hostname,
    rootDomain,
    checkedAt: now.toISOString(),
    ssl: {
      ...sslEval,
      issuer: sslRaw.issuer,
      subject: sslRaw.subject,
      validFrom: sslRaw.validFrom,
      trusted: sslRaw.trusted,
      trustError: sslRaw.trustError,
    },
    domain: {
      ...domainEval,
      registrar: domainRaw.registrar || rdapRaw.registrar,
      rdapSource: domainRaw.rdapSource || rdapRaw.rdapSource,
    },
  }
}
