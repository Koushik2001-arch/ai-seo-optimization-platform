import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { requirePlanAccess } from '@/lib/user-plans'

const GITHUB_API = 'https://api.github.com'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to merge a pull request.' }, { status: 401 })
  }
  const planError = await requirePlanAccess(session.user.id, 'pro')
  if (planError) return planError

  let body: {
    repositoryOwner?: unknown
    repositoryName?: unknown
    pullRequestNumber?: unknown
    githubToken?: unknown
    mergeMethod?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 })
  }

  const owner = typeof body.repositoryOwner === 'string' ? body.repositoryOwner.trim() : ''
  const repo = typeof body.repositoryName === 'string' ? body.repositoryName.trim() : ''
  const prNumber = Number(body.pullRequestNumber)
  const token = typeof body.githubToken === 'string' ? body.githubToken.trim() : ''
  const mergeMethod = body.mergeMethod === 'rebase' || body.mergeMethod === 'merge' ? body.mergeMethod : 'squash'

  const validSegment = (v: string) => /^[A-Za-z0-9_.-]{1,100}$/.test(v) && v !== '.' && v !== '..'
  if (!validSegment(owner) || !validSegment(repo) || !Number.isSafeInteger(prNumber) || prNumber <= 0 || !token) {
    return NextResponse.json(
      { error: 'Provide valid repositoryOwner, repositoryName, pullRequestNumber, and your GitHub token.' },
      { status: 400 }
    )
  }

  const res = await fetch(
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/merge`,
    {
      method: 'PUT',
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ merge_method: mergeMethod }),
    }
  )

  const payload = (await res.json().catch(() => ({}))) as { merged?: boolean; sha?: string; message?: string }
  if (!res.ok) {
    return NextResponse.json({ error: payload.message || `GitHub merge failed (HTTP ${res.status}).` }, { status: 502 })
  }

  return NextResponse.json({ merged: Boolean(payload.merged), sha: payload.sha ?? null })
}
