export function detectSpaShell(html: string, words: number): { isSpaShell: boolean; frameworkHint: string | null } {
  const hasRootMount = /<div\b[^>]*\bid\s*=\s*(["'])(?:root|app|__next|__nuxt)\1[^>]*>\s*<\/div>/i.test(html)
  const scriptTags = (html.match(/<script\b/gi) ?? []).length
  const hasNextData = /<script\b[^>]*\bid\s*=\s*(["'])__NEXT_DATA__\1/i.test(html)
  if ((hasRootMount || scriptTags >= 3) && words < 80) {
    const frameworkHint = hasNextData
      ? 'Next.js hydration shell'
      : /id\s*=\s*(["'])__nuxt\1/i.test(html)
        ? 'Nuxt client shell'
        : 'Client-rendered SPA shell'
    return { isSpaShell: true, frameworkHint }
  }
  return { isSpaShell: false, frameworkHint: null }
}
