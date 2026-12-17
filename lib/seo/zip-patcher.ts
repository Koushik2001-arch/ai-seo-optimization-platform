import type { AgentChange } from '../db/schema.ts'
import { validateSecurityGuardrail } from './agent-pipeline.ts'

export type CodeFile = {
  path: string
  content: string
}

export type PatchResult = {
  patchedFiles: CodeFile[]
  unifiedDiff: string
  summary: {
    filePath: string
    changeType: string
    linesAdded: number
    linesRemoved: number
  }[]
  rejectedFiles: string[]
}

/**
 * Applies approved SEO/GEO agent changes to an uploaded project codebase.
 * Strictly enforces security guardrails (rejecting .env, secrets, and auth files).
 */
export function applyCodePatches(
  uploadedFiles: CodeFile[],
  approvedChanges: { filePath: string; diff: string; changeType: string }[]
): PatchResult {
  const fileMap = new Map<string, string>()
  const rejectedFiles: string[] = []

  // Ingest uploaded files, filtering through security guardrail
  for (const file of uploadedFiles) {
    const cleanPath = file.path.replace(/^\/+/, '')
    if (!validateSecurityGuardrail(cleanPath)) {
      rejectedFiles.push(cleanPath)
      continue
    }
    fileMap.set(cleanPath, file.content)
  }

  const summary: PatchResult['summary'] = []
  let fullDiff = ''

  for (const change of approvedChanges) {
    const targetPath = change.filePath.replace(/^\/+/, '')
    if (!validateSecurityGuardrail(targetPath)) {
      rejectedFiles.push(targetPath)
      continue
    }

    const originalContent = fileMap.get(targetPath) ?? ''
    const patchLines = change.diff.split('\n')
    const addedLines = patchLines.filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1))
    const removedLines = patchLines.filter((l) => l.startsWith('-') && !l.startsWith('---')).map((l) => l.slice(1))

    let nextContent = originalContent

    if (!originalContent) {
      // New file created by agent (e.g. public/robots.txt or components/schema.tsx)
      nextContent = addedLines.join('\n').trim() + '\n'
    } else {
      // Existing file patching
      // Remove lines matching deletion
      for (const line of removedLines) {
        const trimmed = line.trim()
        if (trimmed && nextContent.includes(trimmed)) {
          nextContent = nextContent.replace(trimmed, '')
        }
      }

      // Insert additions (e.g. before </head> or </html> or append to file)
      const additionsBlock = addedLines.join('\n').trim()
      if (nextContent.includes('</head>')) {
        nextContent = nextContent.replace('</head>', `  ${additionsBlock}\n</head>`)
      } else if (nextContent.includes('</html>')) {
        nextContent = nextContent.replace('</html>', `  ${additionsBlock}\n</html>`)
      } else {
        nextContent = `${nextContent.trimEnd()}\n\n${additionsBlock}\n`
      }
    }

    fileMap.set(targetPath, nextContent)

    const diffEntry = `diff --git a/${targetPath} b/${targetPath}
--- a/${targetPath}
+++ b/${targetPath}
${change.diff}
`
    fullDiff += (fullDiff ? '\n' : '') + diffEntry

    summary.push({
      filePath: targetPath,
      changeType: change.changeType,
      linesAdded: addedLines.length,
      linesRemoved: removedLines.length,
    })
  }

  const patchedFiles: CodeFile[] = Array.from(fileMap.entries()).map(([path, content]) => ({
    path,
    content,
  }))

  return {
    patchedFiles,
    unifiedDiff: fullDiff,
    summary,
    rejectedFiles,
  }
}
