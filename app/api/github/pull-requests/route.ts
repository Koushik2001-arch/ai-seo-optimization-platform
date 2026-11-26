import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { getToken, startAuthorization, ConnectorInstallationRequiredError, NoValidTokenError, UserAuthorizationRequiredError } from '@vercel/connect'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoContentDrafts, seoGithubPullRequests, seoScans, type SeoFinding } from '@/lib/db/schema'

export const maxDuration = 30

const GITHUB_CONNECTOR_UID = 'github/rank-riot-pull-requests'
const GITHUB_API = 'https://api.github.com'
const GITHUB_API_VERSION = '2022-11-28'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validSegment(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_.-]{1,100}$/.test(value) && value !== '.' && value !== '..'
}

function validBranch(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200 && !value.startsWith('-') && !/[\s~^:?*[\\]/.test(value) && !value.endsWith('/') && !value.includes('..')
}

async function getAuthorizationOrigin(request: Request) {
  if (process.env.NODE_ENV !== 'production' && process.env.V0_RUNTIME_URL) return process.env.V0_RUNTIME_URL
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  const requestHeaders = await headers()
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host')
  if (host) return `${requestHeaders.get('x-forwarded-proto') ?? 'https'}://${host}`
  return new URL(request.url).origin
}

async function githubRequest(token: string, path: string, init?: RequestInit) {
  return fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'x-github-api-version': GITHUB_API_VERSION,
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
    cache: 'no-store',
  })
}

async function githubError(response: Response, fallback: string) {
  const payload: unknown = await response.json().catch(() => null)
  const message = isRecord(payload) && typeof payload.message === 'string' ? payload.message : fallback
  return message.slice(0, 240)
}

function buildProposal(draft: typeof seoContentDrafts.$inferSelect, findings: SeoFinding[]) {
  const finding = findings.find((item) => item.id === draft.findingId)
  return {
    format: 'rank-riot-seo-proposal-v1',
    reviewStatus: 'approved-in-workspace',
    source: {
      scanId: draft.scanId,
      findingId: draft.findingId,
      findingTitle: finding?.title ?? 'SEO content update',
      evidence: finding?.evidence ?? '',
      recommendation: finding?.recommendation ?? '',
      pageUrl: draft.url,
    },
    proposedContent: {
      seoTitle: draft.seoTitle,
      metaDescription: draft.metaDescription,
      h1: draft.h1,
      intro: draft.intro,
    },
    note: 'Review and apply this proposal to the appropriate page manually. This file does not modify website source code or publish content.',
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to create a reviewed pull request.' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'A valid pull request request is required.' }, { status: 400 })
  }

  if (
    !isRecord(body) ||
    typeof body.draftId !== 'string' || body.draftId.length > 100 ||
    !validSegment(body.repositoryOwner) ||
    !validSegment(body.repositoryName) ||
    !validBranch(body.baseBranch) ||
    body.confirmed !== true
  ) {
    return NextResponse.json({ error: 'Confirm the approved proposal and provide a valid repository owner/name and base branch.' }, { status: 400 })
  }

  const [draft] = await db.select().from(seoContentDrafts)
    .where(and(eq(seoContentDrafts.id, body.draftId), eq(seoContentDrafts.userId, session.user.id)))
    .limit(1)
  if (!draft) return NextResponse.json({ error: 'That content draft could not be found in your workspace.' }, { status: 404 })
  if (draft.status !== 'approved') return NextResponse.json({ error: 'Approve this content draft in your workspace before creating a pull request.' }, { status: 409 })

  const [existing] = await db.select().from(seoGithubPullRequests)
    .where(and(eq(seoGithubPullRequests.proposalId, draft.id), eq(seoGithubPullRequests.userId, session.user.id)))
    .limit(1)
  if (existing) {
    return NextResponse.json({ pullRequest: { url: existing.pullRequestUrl, number: existing.pullRequestNumber, branch: existing.headBranch, filePath: existing.filePath } })
  }

  const [scan] = await db.select().from(seoScans)
    .where(and(eq(seoScans.id, draft.scanId), eq(seoScans.userId, session.user.id)))
    .limit(1)
  if (!scan) return NextResponse.json({ error: 'The scan linked to this draft could not be found.' }, { status: 404 })

  const subject = { type: 'user' as const, id: session.user.id }
  let token: string
  try {
    token = await getToken(GITHUB_CONNECTOR_UID, { subject })
  } catch (error) {
    if (error instanceof UserAuthorizationRequiredError || error instanceof NoValidTokenError) {
      try {
        const callbackUrl = new URL('/dashboard?github=authorized', await getAuthorizationOrigin(request)).toString()
        const authorization = await startAuthorization(GITHUB_CONNECTOR_UID, { subject }, { callbackUrl })
        return NextResponse.json({ error: 'Connect your own GitHub account before creating a pull request.', authorizationUrl: authorization.url }, { status: 403 })
      } catch {
        return NextResponse.json({ error: 'GitHub authorization could not be started. No pull request was created.' }, { status: 503 })
      }
    }
    if (error instanceof ConnectorInstallationRequiredError) {
      return NextResponse.json({ error: 'The GitHub App is not installed for this project. Complete its GitHub App setup, then try again.' }, { status: 409 })
    }
    return NextResponse.json({ error: 'GitHub access is temporarily unavailable. No pull request was created.' }, { status: 503 })
  }

  const owner = body.repositoryOwner
  const repository = body.repositoryName
  const baseBranch = body.baseBranch
  const repositoryPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`

  try {
    const headResponse = await githubRequest(token, `${repositoryPath}/git/ref/heads/${encodeURIComponent(baseBranch)}`)
    if (!headResponse.ok) {
      const reason = await githubError(headResponse, 'The repository or base branch could not be read.')
      return NextResponse.json({ error: `GitHub could not read that repository/base branch: ${reason}` }, { status: headResponse.status === 404 ? 404 : 502 })
    }
    const headPayload: unknown = await headResponse.json()
    if (!isRecord(headPayload) || !isRecord(headPayload.object) || typeof headPayload.object.sha !== 'string') {
      return NextResponse.json({ error: 'GitHub returned an invalid base-branch reference.' }, { status: 502 })
    }

    const headBranch = `rank-riot/seo-${draft.id}`
    const filePath = `.rank-riot/proposals/${draft.id}.json`
    const branchRef = `refs/heads/${headBranch}`
    const branchResponse = await githubRequest(token, `${repositoryPath}/git/refs`, {
      method: 'POST',
      body: JSON.stringify({ ref: branchRef, sha: headPayload.object.sha }),
    })
    if (!branchResponse.ok) {
      const reason = await githubError(branchResponse, 'The reviewed branch could not be created.')
      return NextResponse.json({ error: `GitHub could not create the review branch: ${reason}` }, { status: branchResponse.status === 422 ? 409 : 502 })
    }

    const proposal = buildProposal(draft, scan.findings as SeoFinding[])
    const proposalContent = `${JSON.stringify(proposal, null, 2)}\n`
    const fileResponse = await githubRequest(token, `${repositoryPath}/contents/${filePath.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `Add reviewed SEO proposal for ${new URL(draft.url).hostname}`,
        content: Buffer.from(proposalContent, 'utf8').toString('base64'),
        branch: headBranch,
      }),
    })
    if (!fileResponse.ok) {
      const reason = await githubError(fileResponse, 'The proposal file could not be added to the review branch.')
      return NextResponse.json({ error: `GitHub could not add the proposal file: ${reason}` }, { status: 502 })
    }
    const filePayload: unknown = await fileResponse.json()
    if (!isRecord(filePayload) || !isRecord(filePayload.content) || typeof filePayload.content.sha !== 'string') {
      return NextResponse.json({ error: 'GitHub saved the proposal but returned no file revision.' }, { status: 502 })
    }

    const pullRequestResponse = await githubRequest(token, `${repositoryPath}/pulls`, {
      method: 'POST',
      body: JSON.stringify({
        title: `Review SEO content proposal for ${new URL(draft.url).hostname}`,
        head: headBranch,
        base: baseBranch,
        body: [
          '## Reviewed SEO content proposal',
          '',
          'This pull request adds an approved Rank Riot proposal artifact. It does not change website source code or publish content.',
          '',
          `- Scan: \`${draft.scanId}\``,
          `- Finding: ${draft.findingId}`,
          `- Page: ${draft.url}`,
          `- Proposal file: \`${filePath}\``,
          '',
          'Review the proposed title, description, H1, and introduction, then apply them to the appropriate page in a separate change if approved.',
        ].join('\n'),
      }),
    })
    if (!pullRequestResponse.ok) {
      const reason = await githubError(pullRequestResponse, 'The pull request could not be opened.')
      return NextResponse.json({ error: `GitHub saved the proposal branch, but could not open a pull request: ${reason}` }, { status: 502 })
    }
    const pullRequestPayload: unknown = await pullRequestResponse.json()
    if (!isRecord(pullRequestPayload) || typeof pullRequestPayload.html_url !== 'string' || typeof pullRequestPayload.number !== 'number') {
      return NextResponse.json({ error: 'GitHub opened the pull request but returned incomplete details.' }, { status: 502 })
    }

    const [saved] = await db.insert(seoGithubPullRequests).values({
      id: crypto.randomUUID(),
      proposalId: draft.id,
      userId: session.user.id,
      scanId: draft.scanId,
      draftId: draft.id,
      repositoryOwner: owner,
      repositoryName: repository,
      baseBranch,
      headBranch,
      filePath,
      fileSha: filePayload.content.sha,
      pullRequestUrl: pullRequestPayload.html_url,
      pullRequestNumber: pullRequestPayload.number,
    }).returning()

    return NextResponse.json({ pullRequest: { url: saved.pullRequestUrl, number: saved.pullRequestNumber, branch: saved.headBranch, filePath: saved.filePath } }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'The GitHub request could not be completed. Check repository access and try again.' }, { status: 502 })
  }
}
