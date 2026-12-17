import type { ScanProgress, ScanStreamResult } from '@/lib/seo/types'

type ScanEvent =
  | { type: 'progress'; data: ScanProgress }
  | { type: 'complete'; data: { result: ScanStreamResult } }
  | { type: 'error'; data: { error?: string } }

export async function consumeScanResponse(
  response: Response,
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanStreamResult> {
  if (!response.ok && response.headers.get('content-type')?.includes('application/json')) {
    const payload: unknown = await response.json()
    const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string'
      ? payload.error
      : 'The live scan could not be completed.'
    throw new Error(message)
  }
  if (!response.body) throw new Error('The live scan stream ended unexpectedly. Please try again.')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let completed: ScanStreamResult | null = null

  function handleBlock(block: string) {
    const lines = block.split(/\r?\n/)
    const eventName = lines.find((line) => line.startsWith('event:'))?.slice(6).trim()
    const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('\n')
    if (!eventName || !data) return
    const payload: unknown = JSON.parse(data)
    if (eventName === 'progress' && typeof payload === 'object' && payload !== null) {
      onProgress?.(payload as ScanProgress)
      return
    }
    if (eventName === 'error') {
      const message = typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : 'The live scan could not be completed.'
      throw new Error(message)
    }
    if (eventName === 'complete' && typeof payload === 'object' && payload !== null && 'result' in payload) {
      completed = payload.result as ScanStreamResult
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop() ?? ''
      for (const block of blocks) handleBlock(block)
      if (done) break
    }
  } finally {
    reader.releaseLock()
  }

  if (!completed) throw new Error('The live scan ended before a report was saved. Please try again.')
  return completed
}
