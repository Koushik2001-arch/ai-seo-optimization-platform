import { and, desc, eq, gte, isNull } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { getToken, startAuthorization, ConnectorInstallationRequiredError, NoValidTokenError, UserAuthorizationRequiredError } from '@vercel/connect'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { seoContentDrafts, seoDeploymentVerifications, seoGithubPullRequests, seoScans, type SeoFinding } from '@/lib/db/schema'
import { scanWebsite } from '@/lib/seo/scan'
import { isMatchingProposalContent, isMatchingProposalPullRequest } from '@/lib/seo/github-proposal'

export const maxDuration = 60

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

function pullRequestView(pullRequest: typeof seoGithubPullRequests.$inferSelect) {
  return {
    id: pullRequest.id,
    url: pullRequest.pullRequestUrl,
    number: pullRequest.pullRequestNumber,
    branch: pullRequest.headBranch,
    filePath: pullRequest.filePath,
    repositoryOwner: pullRequest.repositoryOwner,
    repositoryName: pullRequest.repositoryName,
    baseBranch: pullRequest.baseBranch,
  }
}

async function getVerificationGitHubToken(request: Request, userId: string) {
  try {
    return { token: await getToken(GITHUB_CONNECTOR_UID, { subject: { type: 'user' as const, id: userId } }) }
  } catch (error) {
    if (error instanceof UserAuthorizationRequiredError || error instanceof NoValidTokenError) {
      try {
        const callbackUrl = new URL('/dashboard?github=authorized', await getAuthorizationOrigin(request)).toString()
        const authorization = await startAuthorization(GITHUB_CONNECTOR_UID, { subject: { type: 'user' as const, id: userId } }, { callbackUrl })
        return { response: NextResponse.json({ error: 'Connect your own GitHub account before verifying this deployment.', authorizationUrl: authorization.url }, { status: 403 }) }
      } catch {
        return { response: NextResponse.json({ error: 'GitHub authorization could not be started. No deployment verification was created.' }, { status: 503 }) }
      }
    }
    if (error instanceof ConnectorInstallationRequiredError) {
      return { response: NextResponse.json({ error: 'The GitHub App is not installed for this project. Complete its GitHub App setup, then try again.' }, { status: 409 }) }
    }
    return { response: NextResponse.json({ error: 'GitHub access is temporarily unavailable. No deployment verification was created.' }, { status: 503 }) }
  }
}

async function verifyDeployment(request: Request, userId: string, body: Record<string, unknown>) {
  if (typeof body.pullRequestId !== 'string' || body.pullRequestId.length > 100 || typeof body.deploymentUrl !== 'string' || body.deploymentUrl.length > 2048) {
    return NextResponse.json({ error: 'Select a saved pull request and enter its deployed HTTPS URL.' }, { status: 400 })
  }

  let deploymentUrl: URL
  try {
    deploymentUrl = new URL(body.deploymentUrl)
    if (deploymentUrl.protocol !== 'https:' || deploymentUrl.username || deploymentUrl.password || deploymentUrl.port) throw new Error('Invalid URL')
  } catch {
    return NextResponse.json({ error: 'Enter a valid public HTTPS deployment URL.' }, { status: 400 })
  }

  const [pullRequest] = await db.select().from(seoGithubPullRequests)
    .where(and(eq(seoGithubPullRequests.id, body.pullRequestId), eq(seoGithubPullRequests.userId, userId)))
    .limit(1)
  if (!pullRequest) return NextResponse.json({ error: 'That pull request could not be found in your workspace.' }, { status: 404 })

  const [baselineScan] = await db.select().from(seoScans)
    .where(and(eq(seoScans.id, pullRequest.scanId), eq(seoScans.userId, userId)))
    .limit(1)
  if (!baselineScan) return NextResponse.json({ error: 'The original scan linked to this pull request could not be found.' }, { status: 404 })

  const [draft] = await db.select().from(seoContentDrafts)
    .where(and(eq(seoContentDrafts.id, pullRequest.draftId), eq(seoContentDrafts.userId, userId)))
    .limit(1)
  if (!draft) return NextResponse.json({ error: 'The approved content proposal linked to this pull request could not be found.' }, { status: 404 })

  let sourceHostname: string
  try {
    sourceHostname = new URL(draft.url).hostname.toLowerCase()
  } catch {
    return NextResponse.json({ error: 'The source website URL linked to this proposal is invalid.' }, { status: 409 })
  }
  if (deploymentUrl.hostname.toLowerCase() !== sourceHostname) {
    return NextResponse.json({ error: 'Use a deployment URL on the same hostname as the original scan.' }, { status: 400 })
  }

  const recentScans = await db.select({ id: seoScans.id }).from(seoScans)
    .where(and(eq(seoScans.userId, userId), gte(seoScans.createdAt, new Date(Date.now() - 60_000))))
    .limit(3)
  if (recentScans.length >= 3) return NextResponse.json({ error: 'For safety, you can run up to three scans per minute. Try again shortly.' }, { status: 429 })

  const authorization = await getVerificationGitHubToken(request, userId)
  if ('response' in authorization) return authorization.response

  const repositoryPath = `/repos/${encodeURIComponent(pullRequest.repositoryOwner)}/${encodeURIComponent(pullRequest.repositoryName)}`
  try {
    const githubResponse = await githubRequest(authorization.token, `${repositoryPath}/pulls/${pullRequest.pullRequestNumber}`)
    if (!githubResponse.ok) {
      const reason = await githubError(githubResponse, 'The saved pull request could not be checked.')
      return NextResponse.json({ error: `GitHub could not confirm this pull request: ${reason}` }, { status: githubResponse.status === 404 ? 404 : 502 })
    }
    const githubPayload: unknown = await githubResponse.json()
    if (!isRecord(githubPayload) || typeof githubPayload.merged_at !== 'string') {
      return NextResponse.json({ error: 'Merge this pull request before running a post-deployment scan.' }, { status: 409 })
    }

    const result = await scanWebsite(deploymentUrl.toString())
    const now = new Date()
    const scanId = crypto.randomUUID()
    const verificationId = crypto.randomUUID()
    const scoreDelta = result.score - baselineScan.score
    const status = scoreDelta > 0 ? 'improved' : scoreDelta < 0 ? 'regressed' : 'unchanged'

    await db.transaction(async (transaction) => {
      await transaction.insert(seoScans).values({
        id: scanId,
        userId,
        projectId: baselineScan.projectId,
        score: result.score,
        pagesScanned: result.pagesScanned,
        findings: result.findings,
        createdAt: now,
      })
      await transaction.insert(seoDeploymentVerifications).values({
        id: verificationId,
        userId,
        pullRequestId: pullRequest.id,
        scanId,
        baselineScanId: baselineScan.id,
        deploymentUrl: result.scannedUrl,
        baselineScore: baselineScan.score,
        score: result.score,
        scoreDelta,
        pagesScanned: result.pagesScanned,
        status,
        createdAt: now,
      })
    })

    return NextResponse.json({
      verification: {
        id: verificationId,
        pullRequestId: pullRequest.id,
        scanId,
        baselineScanId: baselineScan.id,
        deploymentUrl: result.scannedUrl,
        baselineScore: baselineScan.score,
        score: result.score,
        scoreDelta,
        pagesScanned: result.pagesScanned,
        status,
        rollbackAt: null,
        rollbackReason: null,
        rollbackReference: null,
        createdAt: now.toISOString(),
        partial: result.partial,
      },
    }, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The deployed site could not be scanned.'
    return NextResponse.json({ error: message }, { status: 422 })
  }
}

async function recordRollback(userId: string, body: Record<string, unknown>) {
  if (typeof body.verificationId !== 'string' || body.verificationId.length > 100 || body.confirmed !== true) {
    return NextResponse.json({ error: 'Confirm that you already completed the rollback before saving its record.' }, { status: 400 })
  }
  if (typeof body.reason !== 'string' || body.reason.trim().length < 5 || body.reason.trim().length > 1000) {
    return NextResponse.json({ error: 'Enter a rollback reason between 5 and 1000 characters.' }, { status: 400 })
  }

  let rollbackReference: string | null = null
  if (typeof body.rollbackReference === 'string' && body.rollbackReference.trim()) {
    if (body.rollbackReference.length > 2048) return NextResponse.json({ error: 'The rollback reference is too long.' }, { status: 400 })
    try {
      const referenceUrl = new URL(body.rollbackReference.trim())
      if (referenceUrl.protocol !== 'https:' || referenceUrl.username || referenceUrl.password) throw new Error('Invalid URL')
      rollbackReference = referenceUrl.toString()
    } catch {
      return NextResponse.json({ error: 'Use a valid HTTPS URL for the rollback reference, or leave it blank.' }, { status: 400 })
    }
  }

  const [verification] = await db.update(seoDeploymentVerifications).set({
    rollbackAt: new Date(),
    rollbackReason: body.reason.trim(),
    rollbackReference,
  }).where(and(
    eq(seoDeploymentVerifications.id, body.verificationId),
    eq(seoDeploymentVerifications.userId, userId),
    isNull(seoDeploymentVerifications.rollbackAt),
  )).returning()

  if (!verification) return NextResponse.json({ error: 'This verification is unavailable or already has a rollback record.' }, { status: 409 })
  return NextResponse.json({ verification })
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

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: 'Sign in to view deployment verification history.' }, { status: 401 })

  const draftId = new URL(request.url).searchParams.get('draftId')
  if (!draftId || draftId.length > 100) return NextResponse.json({ error: 'Select an approved content draft.' }, { status: 400 })

  const [pullRequest] = await db.select().from(seoGithubPullRequests)
    .where(and(eq(seoGithubPullRequests.draftId, draftId), eq(seoGithubPullRequests.userId, session.user.id)))
    .limit(1)
  if (!pullRequest) return NextResponse.json({ error: 'No saved pull request is linked to this draft yet.' }, { status: 404 })

  const verifications = await db.select().from(seoDeploymentVerifications)
    .where(and(eq(seoDeploymentVerifications.pullRequestId, pullRequest.id), eq(seoDeploymentVerifications.userId, session.user.id)))
    .orderBy(desc(seoDeploymentVerifications.createdAt))

  return NextResponse.json({ pullRequest: pullRequestView(pullRequest), verifications })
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

  if (isRecord(body) && body.action === 'verify-deployment') return verifyDeployment(request, session.user.id, body)
  if (isRecord(body) && body.action === 'record-rollback') return recordRollback(session.user.id, body)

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
    return NextResponse.json({ pullRequest: pullRequestView(existing) })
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
  const headBranch = `rank-riot/seo-${draft.id}`
  const filePath = `.rank-riot/proposals/${draft.id}.json`
  const proposal = buildProposal(draft, scan.findings as SeoFinding[])
  const proposalContent = `${JSON.stringify(proposal, null, 2)}\n`
  const proposalPath = filePath.split('/').map(encodeURIComponent).join('/')
  const expectedPullRequest = {
    repositoryOwner: owner,
    repositoryName: repository,
    baseBranch,
    headBranch,
    filePath,
    scanId: draft.scanId,
    findingId: draft.findingId,
    title: `Review SEO content proposal for ${new URL(draft.url).hostname}`,
  }

  try {
    const existingPullRequestsResponse = await githubRequest(token, `${repositoryPath}/pulls?${new URLSearchParams({
      head: `${owner}:${headBranch}`,
      base: baseBranch,
      state: 'all',
      per_page: '100',
    })}`)
    if (!existingPullRequestsResponse.ok) {
      const reason = await githubError(existingPullRequestsResponse, 'Existing review pull requests could not be checked.')
      return NextResponse.json({ error: `GitHub could not check for a previous proposal pull request: ${reason}` }, { status: 502 })
    }
    const existingPullRequests: unknown = await existingPullRequestsResponse.json()
    if (!Array.isArray(existingPullRequests)) return NextResponse.json({ error: 'GitHub returned an invalid pull request list.' }, { status: 502 })

    const matchingPullRequest = existingPullRequests.find((candidate) => isMatchingProposalPullRequest(candidate, expectedPullRequest))
    if (matchingPullRequest && isRecord(matchingPullRequest)) {
      const contentResponse = await githubRequest(token, `${repositoryPath}/contents/${proposalPath}?ref=${encodeURIComponent(headBranch)}`)
      if (!contentResponse.ok) return NextResponse.json({ error: 'An earlier proposal pull request was found, but its proposal file could not be verified.' }, { status: 409 })
      const contentPayload: unknown = await contentResponse.json()
      if (!isRecord(contentPayload) || typeof contentPayload.content !== 'string' || typeof contentPayload.sha !== 'string' || !isMatchingProposalContent(contentPayload.content, proposalContent)) {
        return NextResponse.json({ error: 'An earlier proposal pull request was found, but its file no longer matches the approved content. Review it on GitHub before continuing.' }, { status: 409 })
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
        fileSha: contentPayload.sha,
        pullRequestUrl: matchingPullRequest.html_url as string,
        pullRequestNumber: matchingPullRequest.number as number,
      }).returning()
      return NextResponse.json({ pullRequest: pullRequestView(saved) }, { status: 200 })
    }

    const conflictingPullRequest = existingPullRequests.some((candidate) => {
      if (!isRecord(candidate) || !isRecord(candidate.head) || !isRecord(candidate.base)) return false
      return candidate.head.ref === headBranch && candidate.base.ref === baseBranch
    })
    if (conflictingPullRequest) return NextResponse.json({ error: 'A pull request already uses this proposal branch but does not match the approved proposal. Review it on GitHub; no new pull request was created.' }, { status: 409 })

    const headResponse = await githubRequest(token, `${repositoryPath}/git/ref/heads/${encodeURIComponent(baseBranch)}`)
    if (!headResponse.ok) {
      const reason = await githubError(headResponse, 'The repository or base branch could not be read.')
      return NextResponse.json({ error: `GitHub could not read that repository/base branch: ${reason}` }, { status: headResponse.status === 404 ? 404 : 502 })
    }
    const headPayload: unknown = await headResponse.json()
    if (!isRecord(headPayload) || !isRecord(headPayload.object) || typeof headPayload.object.sha !== 'string') {
      return NextResponse.json({ error: 'GitHub returned an invalid base-branch reference.' }, { status: 502 })
    }

    const branchRef = `refs/heads/${headBranch}`
    const branchResponse = await githubRequest(token, `${repositoryPath}/git/refs`, {
      method: 'POST',
      body: JSON.stringify({ ref: branchRef, sha: headPayload.object.sha }),
    })
    if (!branchResponse.ok) {
      const reason = await githubError(branchResponse, 'The reviewed branch could not be created.')
      return NextResponse.json({ error: `GitHub could not create the review branch: ${reason}` }, { status: branchResponse.status === 422 ? 409 : 502 })
    }

    const fileResponse = await githubRequest(token, `${repositoryPath}/contents/${proposalPath}`, {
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

    return NextResponse.json({ pullRequest: pullRequestView(saved) }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'The GitHub request could not be completed. Check repository access and try again.' }, { status: 502 })
  }
}
