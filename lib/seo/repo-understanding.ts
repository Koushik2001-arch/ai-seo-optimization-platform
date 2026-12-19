export type RepoUnderstandingSummary = {
  source: 'readme' | 'codebase-inferred' | 'website-only'
  projectName: string
  description: string
  framework: string
  missingSeoGeoFiles: string[]
  filesInspected: string[]
}

export function parseGitHubRepoUrl(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim().replace(/\.git$/i, '').replace(/\/+$/, '')
  if (!trimmed) return null
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://github.com/${trimmed}`)
    if (url.hostname.toLowerCase() !== 'github.com') return null
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts.length < 2) return null
    return { owner: parts[0], repo: parts[1] }
  } catch {
    return null
  }
}

export function summarizeRepositoryContext(
  repoFiles: Record<string, string>,
  treePaths: string[],
  websiteUrl: string,
): RepoUnderstandingSummary {
  const filesInspected = Object.keys(repoFiles)
  const readmeKey = filesInspected.find((k) => /^readme\.md$/i.test(k))
  const readmeText = readmeKey ? repoFiles[readmeKey] : ''

  let fallbackHost = 'website'
  try {
    fallbackHost = new URL(websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`).hostname.replace(/^www\./, '')
  } catch {
    // ignore
  }

  // Detect framework from package.json or tree paths
  const pkgRaw = repoFiles['package.json']
  let pkgName = ''
  let pkgDesc = ''
  let deps: Record<string, string> = {}
  if (pkgRaw) {
    try {
      const parsed = JSON.parse(pkgRaw) as {
        name?: string
        description?: string
        dependencies?: Record<string, string>
        devDependencies?: Record<string, string>
      }
      pkgName = typeof parsed.name === 'string' ? parsed.name : ''
      pkgDesc = typeof parsed.description === 'string' ? parsed.description : ''
      deps = { ...(parsed.dependencies ?? {}), ...(parsed.devDependencies ?? {}) }
    } catch {
      // ignore invalid package.json
    }
  }

  const allPaths = new Set([...filesInspected, ...treePaths])
  let framework = 'Static / HTML'
  if (deps.next || allPaths.has('next.config.mjs') || allPaths.has('next.config.ts') || allPaths.has('app/layout.tsx') || allPaths.has('src/app/layout.tsx')) {
    framework = 'Next.js'
  } else if (deps.astro || [...allPaths].some((p) => p.endsWith('.astro'))) {
    framework = 'Astro'
  } else if (deps.nuxt || allPaths.has('nuxt.config.ts')) {
    framework = 'Nuxt'
  } else if (deps.vite || deps.react) {
    framework = 'React / Vite'
  }

  const publicPrefix = framework === 'Static / HTML' && !allPaths.has('public/robots.txt') && !allPaths.has('public/index.html')
    ? ''
    : 'public/'

  const requiredSeoGeo = [
    `${publicPrefix}robots.txt`,
    `${publicPrefix}llms.txt`,
    `${publicPrefix}sitemap.xml`,
    `${publicPrefix}ai-schema.json`,
  ]
  const missingSeoGeoFiles = requiredSeoGeo.filter((file) => !allPaths.has(file))

  if (readmeText.trim()) {
    const headingMatch = readmeText.match(/^#\s+(.+)$/m)
    const lines = readmeText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !l.startsWith('![') && !l.startsWith('```'))
    return {
      source: 'readme',
      projectName: headingMatch?.[1]?.trim() || pkgName || fallbackHost,
      description: lines.slice(0, 2).join(' ').slice(0, 260) || pkgDesc || `Web project for ${fallbackHost}`,
      framework,
      missingSeoGeoFiles,
      filesInspected,
    }
  }

  if (filesInspected.length > 0 || treePaths.length > 0) {
    const sampleRoutes = treePaths
      .filter((p) => /(?:page\.tsx?|index\.html|\.astro)$/i.test(p))
      .slice(0, 6)
    return {
      source: 'codebase-inferred',
      projectName: pkgName || fallbackHost,
      description:
        pkgDesc ||
        `${framework} repository (${treePaths.length || filesInspected.length} files inspected${sampleRoutes.length ? `; key routes: ${sampleRoutes.join(', ')}` : ''}) for ${fallbackHost}.`,
      framework,
      missingSeoGeoFiles,
      filesInspected,
    }
  }

  return {
    source: 'website-only',
    projectName: fallbackHost,
    description: `Live website audit for ${fallbackHost} (no GitHub repository connected yet).`,
    framework,
    missingSeoGeoFiles,
    filesInspected: [],
  }
}
