import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { applyCodePatches, type CodeFile } from '@/lib/seo/zip-patcher'

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return NextResponse.json({ error: 'Sign in to patch codebase files.' }, { status: 401 })
  }
  try {
    const body = await request.json()
    const files: CodeFile[] = Array.isArray(body.files) ? body.files : []
    const changes = Array.isArray(body.changes) ? body.changes : []

    if (!files.length && !changes.length) {
      return NextResponse.json({ error: 'Please provide files or approved changes to patch.' }, { status: 400 })
    }

    const result = applyCodePatches(files, changes)

    return NextResponse.json(result)
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to patch codebase files.' },
      { status: 500 }
    )
  }
}
