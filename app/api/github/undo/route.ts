import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { requirePlanAccess } from '@/lib/user-plans'

const GITHUB_API = 'https://api.github.com'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to undo a Rank Riot pull request.' }, { status: 401 })
  }
  const planError = await requirePlanAccess(session.user.id, 'pro')
  if (planError) return planError

  let body: {
    repositoryOwner?: unknown
    repositoryName?: unknown
    baseBranch?: unknown
    pullRequestNumber?: unknown
    githubToken?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const owner = typeof body.repositoryOwner === 'string' ? body.repositoryOwner.trim() : ''
  const repo = typeof body.repositoryName === 'string' ? body.repositoryName.trim() : ''
  const baseBranch = typeof body.baseBranch === 'string' && body.baseBranch.trim() ? body.baseBranch.trim() : 'main'
  const prNumber = Number(body.pullRequestNumber)
  const token = typeof body.githubToken === 'string' ? body.githubToken.trim() : ''

  const validSegment = (v: string) => /^[A-Za-z0-9_.-]{1,100}$/.test(v) && v !== '.' && v !== '..'
  const validBranch = (v: string) => v.length > 0 && v.length <= 200 && !v.startsWith('-') && !/[\s~^:?*[\\]/.test(v) && !v.endsWith('/') && !v.includes('..')

  if (!validSegment(owner) || !validSegment(repo) || !validBranch(baseBranch) || !Number.isSafeInteger(prNumber) || prNumber <= 0 || !token) {
    return NextResponse.json(
      { error: 'Provide valid repositoryOwner, repositoryName, baseBranch, pullRequestNumber, and your GitHub token.' },
      { status: 400 }
    )
  }

  const ghHeaders = {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${token}`,
    'x-github-api-version': '2022-11-28',
    'content-type': 'application/json',
  }

  const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
  const prFilesRes = await fetch(`${GITHUB_API}${repoPath}/pulls/${prNumber}/files?per_page=50`, {
    headers: ghHeaders,
    cache: 'no-store',
  })
  if (!prFilesRes.ok) {
    return NextResponse.json({ error: `Could not read PR #${prNumber} files from GitHub.` }, { status: 502 })
  }

  const prFiles = (await prFilesRes.json()) as Array<{ filename: string; status: string }>
  const prRes = await fetch(`${GITHUB_API}${repoPath}/pulls/${prNumber}`, { headers: ghHeaders, cache: 'no-store' })
  if (!prRes.ok) {
    return NextResponse.json({ error: `Could not read PR #${prNumber} metadata.` }, { status: 502 })
  }
  const prData = (await prRes.json()) as { base?: { sha?: string } }
  const baseRefRes = await fetch(`${GITHUB_API}${repoPath}/git/ref/heads/${encodeURIComponent(baseBranch)}`, {
    headers: ghHeaders,
    cache: 'no-store',
  })
  if (!baseRefRes.ok) {
    return NextResponse.json({ error: `Could not read base branch ${baseBranch}.` }, { status: 404 })
  }
  const baseRef = (await baseRefRes.json()) as { object?: { sha?: string } }
  const headSha = baseRef.object?.sha
  const prePrSha = prData.base?.sha
  if (!headSha || !prePrSha) {
    return NextResponse.json({ error: 'GitHub did not return branch SHAs for revert.' }, { status: 502 })
  }

  const undoBranch = `rank-riot/undo-pr-${prNumber}-${Date.now().toString().slice(-4)}`
  const createBranchRes = await fetch(`${GITHUB_API}${repoPath}/git/refs`, {
    method: 'POST',
    headers: ghHeaders,
    body: JSON.stringify({ ref: `refs/heads/${undoBranch}`, sha: headSha }),
  })
  if (!createBranchRes.ok) {
    return NextResponse.json({ error: 'Could not create undo branch on GitHub.' }, { status: 502 })
  }

  const revertedFiles: string[] = []
  for (const file of prFiles) {
    const encodedPath = file.filename.split('/').map(encodeURIComponent).join('/')
    const currentFileRes = await fetch(`${GITHUB_API}${repoPath}/contents/${encodedPath}?ref=${encodeURIComponent(undoBranch)}`, {
      headers: ghHeaders,
      cache: 'no-store',
    })
    const currentSha = currentFileRes.ok ? ((await currentFileRes.json()) as { sha?: string }).sha : undefined

    if (file.status === 'added' && currentSha) {
      const delRes = await fetch(`${GITHUB_API}${repoPath}/contents/${encodedPath}`, {
        method: 'DELETE',
        headers: ghHeaders,
        body: JSON.stringify({ message: `revert(seo): remove ${file.filename} from PR #${prNumber}`, sha: currentSha, branch: undoBranch }),
      })
      if (delRes.ok) revertedFiles.push(file.filename)
    } else {
      const prevRes = await fetch(`${GITHUB_API}${repoPath}/contents/${encodedPath}?ref=${encodeURIComponent(prePrSha)}`, {
        headers: ghHeaders,
        cache: 'no-store',
      })
      if (!prevRes.ok) continue
      const prevData = (await prevRes.json()) as { content?: string }
      if (!prevData.content) continue
      const putRes = await fetch(`${GITHUB_API}${repoPath}/contents/${encodedPath}`, {
        method: 'PUT',
        headers: ghHeaders,
        body: JSON.stringify({
          message: `revert(seo): restore ${file.filename} before PR #${prNumber}`,
          content: prevData.content.replace(/\s/g, ''),
          branch: undoBranch,
          ...(currentSha ? { sha: currentSha } : {}),
        }),
      })
      if (putRes.ok) revertedFiles.push(file.filename)
    }
  }

  const undoPrRes = await fetch(`${GITHUB_API}${repoPath}/pulls`, {
    method: 'POST',
    headers: ghHeaders,
    body: JSON.stringify({
      title: `[Rank Riot] Undo PR #${prNumber}`,
      head: undoBranch,
      base: baseBranch,
      body: `One-click undo pull request reverting changes from PR #${prNumber}.\n\nReverted files:\n${revertedFiles.map((f) => `- \`${f}\``).join('\n')}`,
    }),
  })
  if (!undoPrRes.ok) {
    return NextResponse.json({ error: 'Created undo branch, but failed to open undo pull request.' }, { status: 502 })
  }
  const undoPr = (await undoPrRes.json()) as { html_url: string; number: number }
  return NextResponse.json({ undoPullRequest: { url: undoPr.html_url, number: undoPr.number, branch: undoBranch, revertedFiles } }, { status: 201 })
}
