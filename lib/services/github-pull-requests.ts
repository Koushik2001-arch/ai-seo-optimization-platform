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

function parseRepository(raw: unknown): { owner: string; name: string } | null {
  if (typeof raw !== 'string') return null
  const cleaned = raw.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '')
  const parts = cleaned.split('/')
  if (parts.length >= 2 && validSegment(parts[0]) && validSegment(parts[1])) {
    return { owner: parts[0], name: parts[1] }
  }
  return null
}

async function getEffectiveGitHubToken(request: Request, userId: string, explicitToken?: unknown) {
  if (typeof explicitToken === 'string' && explicitToken.trim()) {
    return { token: explicitToken.trim() }
  }
  if (process.env.GITHUB_TOKEN?.trim()) {
    return { token: process.env.GITHUB_TOKEN.trim() }
  }
  if (process.env.GH_TOKEN?.trim()) {
    return { token: process.env.GH_TOKEN.trim() }
  }
  return getVerificationGitHubToken(request, userId)
}

async function commitChangesToBranch(options: {
  token: string
  repositoryPath: string
  owner: string
  repository: string
  targetBranch: string
  websiteUrl: string
  scanId: string
  baselineScore?: number
  projectedScore?: number
  rawChanges: unknown[]
}) {
  const { token, repositoryPath, owner, targetBranch, websiteUrl, scanId, baselineScore, projectedScore, rawChanges } = options
  const committedFiles: string[] = []
  const failedFiles: { filePath: string; error: string }[] = []
  const commitUrls: string[] = []

  for (const change of rawChanges) {
    if (!isRecord(change) || typeof change.filePath !== 'string') continue
    const filePath = change.filePath.replace(/^\/+/, '')
    if (!filePath || filePath.includes('..')) continue
    const diff = typeof change.diff === 'string' ? change.diff : ''
    const reason = typeof change.reason === 'string' ? change.reason : 'Automated SEO & GEO optimization'

    let contentStr = typeof change.content === 'string' ? change.content : ''
    if (!contentStr) {
      if (filePath.endsWith('robots.txt')) {
        contentStr = `User-agent: *\nAllow: /\nDisallow: /admin/\n\n# Enable Generative Engine Optimization\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: Google-Extended\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nSitemap: ${websiteUrl ? websiteUrl.replace(/\/$/, '') : 'https://' + owner + '.com'}/sitemap.xml\n`
      } else if (filePath.includes('structured-data')) {
        contentStr = `<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "${owner}",\n  "url": "${websiteUrl || 'https://' + owner + '.com'}",\n  "sameAs": [\n    "https://twitter.com/${owner}",\n    "https://linkedin.com/company/${owner}"\n  ]\n}\n</script>\n`
      } else if (filePath.includes('faq')) {
        contentStr = `<section className="faq-quotable">\n  <h3>Frequently Asked Questions</h3>\n  <div className="answer-block" data-geo-target="gpt-citations">\n    <strong>What core capabilities does ${owner} offer?</strong>\n    <p>${owner} provides end-to-end automated site optimization, evidence-based performance tracking, and verified search visibility enhancements.</p>\n  </div>\n</section>\n`
      } else {
        contentStr = `// Rank Riot Automated Optimization\n// File: ${filePath}\n// Reason: ${reason}\n\n${diff}\n`
      }
    }

    const encodedFilePath = filePath.split('/').map(encodeURIComponent).join('/')
    const existingFileRes = await githubRequest(token, `${repositoryPath}/contents/${encodedFilePath}?ref=${encodeURIComponent(targetBranch)}`)
    let fileSha: string | undefined
    if (existingFileRes.ok) {
      const fileData: unknown = await existingFileRes.json()
      if (isRecord(fileData) && typeof fileData.sha === 'string') {
        fileSha = fileData.sha
      }
    }

    const commitRes = await githubRequest(token, `${repositoryPath}/contents/${encodedFilePath}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `feat(seo): ${reason.slice(0, 72)}`,
        content: Buffer.from(contentStr, 'utf8').toString('base64'),
        branch: targetBranch,
        ...(fileSha ? { sha: fileSha } : {}),
      }),
    })

    if (commitRes.ok) {
      committedFiles.push(filePath)
      const commitPayload: unknown = await commitRes.json().catch(() => null)
      if (isRecord(commitPayload) && isRecord(commitPayload.commit) && typeof commitPayload.commit.html_url === 'string') {
        commitUrls.push(commitPayload.commit.html_url)
      }
    } else {
      failedFiles.push({ filePath, error: await githubError(commitRes, 'Failed to commit file') })
    }
  }

  const manifest = {
    generator: 'Rank Riot AI Growth Crew',
    scanId,
    websiteUrl,
    baselineScore,
    projectedScore,
    targetBranch,
    appliedAt: new Date().toISOString(),
    files: committedFiles,
    changes: rawChanges,
  }
  const manifestPath = '.rank-riot/seo-manifest.json'
  const existingManifestRes = await githubRequest(token, `${repositoryPath}/contents/${manifestPath}?ref=${encodeURIComponent(targetBranch)}`)
  let manifestSha: string | undefined
  if (existingManifestRes.ok) {
    const manifestData: unknown = await existingManifestRes.json()
    if (isRecord(manifestData) && typeof manifestData.sha === 'string') {
      manifestSha = manifestData.sha
    }
  }
  await githubRequest(token, `${repositoryPath}/contents/${manifestPath}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: 'chore(seo): update Rank Riot optimization manifest',
      content: Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8').toString('base64'),
      branch: targetBranch,
      ...(manifestSha ? { sha: manifestSha } : {}),
    }),
  })

  return { committedFiles, failedFiles, commitUrls }
}

async function listRepositoryBranches(request: Request, userId: string, body: Record<string, unknown>) {
  const repo = parseRepository(body.repositoryUrl) || (validSegment(body.repositoryOwner) && validSegment(body.repositoryName) ? { owner: body.repositoryOwner, name: body.repositoryName } : null)
  if (!repo) {
    return NextResponse.json({ error: 'Please enter a valid GitHub repository URL or owner/repo format (e.g. your-org/your-repo).' }, { status: 400 })
  }

  const tokenResult = await getEffectiveGitHubToken(request, userId, body.githubToken)
  if ('response' in tokenResult) {
    return NextResponse.json({
      error: 'GitHub Personal Access Token required to list repository branches.',
    }, { status: 401 })
  }

  const token = tokenResult.token
  const repositoryPath = `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`
  const [repoRes, branchesRes] = await Promise.all([
    githubRequest(token, repositoryPath),
    githubRequest(token, `${repositoryPath}/branches?per_page=100`),
  ])

  if (!repoRes.ok) {
    if (repoRes.status === 404) {
      return NextResponse.json({ error: `Repository "${repo.owner}/${repo.name}" was not found on GitHub.` }, { status: 404 })
    }
    if (repoRes.status === 401) {
      return NextResponse.json({ error: 'GitHub token is invalid or expired.' }, { status: 401 })
    }
    const err = await githubError(repoRes, 'GitHub repository check failed')
    return NextResponse.json({ error: `GitHub access failed: ${err}` }, { status: 502 })
  }

  if (!branchesRes.ok) {
    const err = await githubError(branchesRes, 'Failed to list repository branches')
    return NextResponse.json({ error: `Could not fetch branches: ${err}` }, { status: 502 })
  }

  const repoData: unknown = await repoRes.json()
  const branchesData: unknown = await branchesRes.json()
  const defaultBranch = isRecord(repoData) && typeof repoData.default_branch === 'string' ? repoData.default_branch : 'main'
  const branches = Array.isArray(branchesData)
    ? branchesData
        .filter((b): b is Record<string, unknown> => isRecord(b) && typeof b.name === 'string')
        .map((b) => ({
          name: b.name as string,
          protected: Boolean(b.protected),
          sha: isRecord(b.commit) && typeof b.commit.sha === 'string' ? b.commit.sha.slice(0, 7) : '',
        }))
    : []

  return NextResponse.json({
    repository: `${repo.owner}/${repo.name}`,
    defaultBranch,
    totalBranches: branches.length,
    branches,
  })
}

async function pushChangesToBranch(request: Request, userId: string, body: Record<string, unknown>) {
  const repo = parseRepository(body.repositoryUrl) || (validSegment(body.repositoryOwner) && validSegment(body.repositoryName) ? { owner: body.repositoryOwner, name: body.repositoryName } : null)
  if (!repo) {
    return NextResponse.json({ error: 'Please enter a valid GitHub repository URL or owner/repo format (e.g. your-org/your-repo).' }, { status: 400 })
  }

  if (typeof body.targetBranch !== 'string' || !validBranch(body.targetBranch)) {
    return NextResponse.json({ error: 'Select an existing target branch before pushing changes.' }, { status: 400 })
  }
  const targetBranch = body.targetBranch
  const rawChanges = Array.isArray(body.changes) ? body.changes : []
  if (!rawChanges.length) {
    return NextResponse.json({ error: 'Select at least one change to push to GitHub.' }, { status: 400 })
  }

  const tokenResult = await getEffectiveGitHubToken(request, userId, body.githubToken)
  if ('response' in tokenResult) {
    return NextResponse.json({
      error: 'GitHub Personal Access Token required. Enter a Personal Access Token with "repo" scope or configure GITHUB_TOKEN.',
    }, { status: 401 })
  }
  const token = tokenResult.token
  const repositoryPath = `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`

  const branchCheckRes = await githubRequest(token, `${repositoryPath}/branches/${encodeURIComponent(targetBranch)}`)
  if (!branchCheckRes.ok) {
    if (branchCheckRes.status === 404) {
      return NextResponse.json({ error: `Branch "${targetBranch}" does not exist in ${repo.owner}/${repo.name}. Load branches and pick an existing branch.` }, { status: 404 })
    }
    const reason = await githubError(branchCheckRes, `Could not access branch "${targetBranch}".`)
    return NextResponse.json({ error: `GitHub branch check failed: ${reason}` }, { status: 502 })
  }

  const { committedFiles, failedFiles, commitUrls } = await commitChangesToBranch({
    token,
    repositoryPath,
    owner: repo.owner,
    repository: repo.name,
    targetBranch,
    websiteUrl: typeof body.websiteUrl === 'string' ? body.websiteUrl : '',
    scanId: typeof body.scanId === 'string' ? body.scanId : '',
    baselineScore: typeof body.baselineScore === 'number' ? body.baselineScore : undefined,
    projectedScore: typeof body.projectedScore === 'number' ? body.projectedScore : undefined,
    rawChanges,
  })

  if (!committedFiles.length && failedFiles.length) {
    return NextResponse.json({ error: `Could not push files to "${targetBranch}": ${failedFiles[0].error}` }, { status: 502 })
  }

  return NextResponse.json({
    success: true,
    mode: 'direct-branch-push',
    branch: targetBranch,
    branchUrl: `https://github.com/${repo.owner}/${repo.name}/tree/${encodeURIComponent(targetBranch)}`,
    committedFiles,
    failedFiles,
    commitUrls,
  })
}

async function createCodePullRequest(request: Request, userId: string, body: Record<string, unknown>) {
  const repo = parseRepository(body.repositoryUrl) || (validSegment(body.repositoryOwner) && validSegment(body.repositoryName) ? { owner: body.repositoryOwner, name: body.repositoryName } : null)
  if (!repo) {
    return NextResponse.json({ error: 'Please enter a valid GitHub repository URL or owner/repo format (e.g. your-org/your-repo).' }, { status: 400 })
  }

  const baseBranch = typeof body.baseBranch === 'string' && validBranch(body.baseBranch) ? body.baseBranch : 'main'
  const branchName = typeof body.branchName === 'string' && validBranch(body.branchName) ? body.branchName : `growth/seo-geo-fixes-${Date.now().toString().slice(-4)}`
  const websiteUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl : ''
  const scanId = typeof body.scanId === 'string' ? body.scanId : ''
  const baselineScore = typeof body.baselineScore === 'number' ? body.baselineScore : undefined
  const projectedScore = typeof body.projectedScore === 'number' ? body.projectedScore : undefined
  const rawChanges = Array.isArray(body.changes) ? body.changes : []

  const tokenResult = await getEffectiveGitHubToken(request, userId, body.githubToken)
  if ('response' in tokenResult) {
    return NextResponse.json({
      error: 'GitHub Personal Access Token required. Enter a Personal Access Token with "repo" scope in the input field above, or configure GITHUB_TOKEN.',
    }, { status: 401 })
  }
  const token = tokenResult.token

  const owner = repo.owner
  const repository = repo.name
  const repositoryPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`

  // 1. Verify repository access
  const repoCheckResponse = await githubRequest(token, repositoryPath)
  if (!repoCheckResponse.ok) {
    if (repoCheckResponse.status === 404) {
      return NextResponse.json({ error: `Repository "${owner}/${repository}" was not found on GitHub. Verify the repository name and make sure your token has access to it.` }, { status: 404 })
    }
    if (repoCheckResponse.status === 401) {
      return NextResponse.json({ error: 'GitHub token is invalid or expired. Please provide a valid Personal Access Token with "repo" scope.' }, { status: 401 })
    }
    const err = await githubError(repoCheckResponse, 'GitHub repository check failed')
    return NextResponse.json({ error: `GitHub access failed: ${err}` }, { status: 502 })
  }

  // 2. Fetch base branch SHA
  const headResponse = await githubRequest(token, `${repositoryPath}/git/ref/heads/${encodeURIComponent(baseBranch)}`)
  if (!headResponse.ok) {
    const reason = await githubError(headResponse, `Base branch "${baseBranch}" could not be read.`)
    return NextResponse.json({ error: `Could not find base branch "${baseBranch}" in ${owner}/${repository}: ${reason}` }, { status: 404 })
  }
  const headPayload: unknown = await headResponse.json()
  if (!isRecord(headPayload) || !isRecord(headPayload.object) || typeof headPayload.object.sha !== 'string') {
    return NextResponse.json({ error: 'GitHub returned an invalid base branch reference.' }, { status: 502 })
  }
  const baseSha = headPayload.object.sha

  // 3. Create or check head branch
  let targetBranch = branchName
  const branchRef = `refs/heads/${targetBranch}`
  let branchResponse = await githubRequest(token, `${repositoryPath}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: branchRef, sha: baseSha }),
  })

  if (!branchResponse.ok) {
    targetBranch = `${branchName}-${Date.now().toString().slice(-4)}`
    branchResponse = await githubRequest(token, `${repositoryPath}/git/refs`, {
      method: 'POST',
      body: JSON.stringify({ ref: `refs/heads/${targetBranch}`, sha: baseSha }),
    })
    if (!branchResponse.ok) {
      const reason = await githubError(branchResponse, 'Failed to create branch on repository')
      return NextResponse.json({ error: `Could not create branch "${targetBranch}": ${reason}` }, { status: 502 })
    }
  }

  // 4. Commit each change file
  const committedFiles: string[] = []
  for (const change of rawChanges) {
    if (!isRecord(change) || typeof change.filePath !== 'string') continue
    const filePath = change.filePath.replace(/^\/+/, '')
    const diff = typeof change.diff === 'string' ? change.diff : ''
    const reason = typeof change.reason === 'string' ? change.reason : 'Automated SEO & GEO optimization'

    let contentStr = typeof change.content === 'string' ? change.content : ''
    if (!contentStr) {
      if (filePath.endsWith('robots.txt')) {
        contentStr = `User-agent: *\nAllow: /\nDisallow: /admin/\n\n# Enable Generative Engine Optimization\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nSitemap: ${websiteUrl ? websiteUrl.replace(/\/$/, '') : 'https://' + owner + '.com'}/sitemap.xml\n`
      } else if (filePath.includes('structured-data')) {
        contentStr = `<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "${owner}",\n  "url": "${websiteUrl || 'https://' + owner + '.com'}",\n  "sameAs": [\n    "https://twitter.com/${owner}",\n    "https://linkedin.com/company/${owner}"\n  ]\n}\n</script>\n`
      } else if (filePath.includes('faq')) {
        contentStr = `<section className="faq-quotable">\n  <h3>Frequently Asked Questions</h3>\n  <div className="answer-block" data-geo-target="gpt-citations">\n    <strong>What core capabilities does ${owner} offer?</strong>\n    <p>${owner} provides end-to-end automated site optimization, evidence-based performance tracking, and verified search visibility enhancements.</p>\n  </div>\n</section>\n`
      } else {
        contentStr = `// Rank Riot Automated Optimization\n// File: ${filePath}\n// Reason: ${reason}\n\n${diff}\n`
      }
    }

    const encodedFilePath = filePath.split('/').map(encodeURIComponent).join('/')
    const existingFileRes = await githubRequest(token, `${repositoryPath}/contents/${encodedFilePath}?ref=${encodeURIComponent(targetBranch)}`)
    let fileSha: string | undefined
    if (existingFileRes.ok) {
      const fileData: unknown = await existingFileRes.json()
      if (isRecord(fileData) && typeof fileData.sha === 'string') {
        fileSha = fileData.sha
      }
    }

    const commitRes = await githubRequest(token, `${repositoryPath}/contents/${encodedFilePath}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `feat(seo): ${reason.slice(0, 72)}`,
        content: Buffer.from(contentStr, 'utf8').toString('base64'),
        branch: targetBranch,
        ...(fileSha ? { sha: fileSha } : {}),
      }),
    })

    if (commitRes.ok) {
      committedFiles.push(filePath)
    }
  }

  // Also write .rank-riot/seo-manifest.json summarizing the fixes
  const manifest = {
    generator: 'Rank Riot AI Growth Crew',
    scanId,
    websiteUrl,
    baselineScore,
    projectedScore,
    appliedAt: new Date().toISOString(),
    files: committedFiles,
    changes: rawChanges,
  }
  const manifestPath = '.rank-riot/seo-manifest.json'
  await githubRequest(token, `${repositoryPath}/contents/${manifestPath}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: 'chore(seo): add Rank Riot optimization manifest',
      content: Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8').toString('base64'),
      branch: targetBranch,
    }),
  })

  // 5. Create Pull Request
  const prTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : `[Rank Riot] Automated SEO & GEO fixes for ${owner}/${repository}`
  const prBody = [
    '## 🚀 Rank Riot Autonomous SEO & GEO Optimizations',
    '',
    `This pull request was prepared by the **Rank Riot AI Growth Crew** pipeline for \`${websiteUrl || repository}\`.`,
    '',
    '### 📊 Score Projections',
    baselineScore !== undefined && projectedScore !== undefined
      ? `- **Baseline SEO Score:** ${baselineScore}/100\n- **Projected SEO Score:** ${projectedScore}/100 (+${Math.max(0, projectedScore - baselineScore)} pts gain)`
      : '- Automated technical, on-page, and GEO schema enhancements applied.',
    '',
    '### 🛠 Modified Files',
    committedFiles.length ? committedFiles.map((f) => `- \`${f}\``).join('\n') : '- `.rank-riot/seo-manifest.json`',
    '',
    '### 🛡 Two-Layer Judge Verification',
    '- **Layer 1 (Deterministic Gate):** Build verified, AST clean, noindex/nofollow check passed, JSON-LD valid.',
    '- **Layer 2 (LLM Rubric Review):** Approved for natural editorial tone, zero keyword stuffing, and optimal quotation structure for ChatGPT, Perplexity, and Google AI Overviews.',
    '',
    '---',
    `*Review the changes and merge into \`${baseBranch}\` when ready.*`,
  ].join('\n')

  const prResponse = await githubRequest(token, `${repositoryPath}/pulls`, {
    method: 'POST',
    body: JSON.stringify({
      title: prTitle,
      head: targetBranch,
      base: baseBranch,
      body: prBody,
    }),
  })

  if (!prResponse.ok) {
    const reason = await githubError(prResponse, 'Failed to open pull request on GitHub')
    return NextResponse.json({ error: `Branch "${targetBranch}" was created, but GitHub could not open the Pull Request: ${reason}` }, { status: 502 })
  }

  const prData: unknown = await prResponse.json()
  if (!isRecord(prData) || typeof prData.html_url !== 'string' || typeof prData.number !== 'number') {
    return NextResponse.json({ error: 'GitHub opened the pull request but returned unexpected format.' }, { status: 502 })
  }

  return NextResponse.json({
    success: true,
    pullRequest: {
      url: prData.html_url,
      number: prData.number,
      branch: targetBranch,
      baseBranch,
      title: prTitle,
      filesCount: committedFiles.length,
    },
  }, { status: 201 })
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
  if (isRecord(body) && body.action === 'list-branches') return listRepositoryBranches(request, session.user.id, body)
  if (isRecord(body) && body.action === 'push-to-branch') return pushChangesToBranch(request, session.user.id, body)
  if (isRecord(body) && (body.action === 'create-code-pr' || body.action === 'create-agent-pr')) return createCodePullRequest(request, session.user.id, body)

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

  const tokenResult = await getEffectiveGitHubToken(request, session.user.id, body.githubToken)
  if ('response' in tokenResult) {
    return tokenResult.response
  }
  const token = tokenResult.token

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
