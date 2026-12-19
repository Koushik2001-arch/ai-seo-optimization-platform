export type FreeLlmProvider = 'groq' | 'nvidia' | 'gemini'

export type FreeLlmResult = {
  provider: FreeLlmProvider
  model: string
  text: string
}

export function resolveFreeLlmProvider(options: {
  preferredProvider?: FreeLlmProvider
  apiKey?: string
} = {}): { provider: FreeLlmProvider; apiKey: string } | null {
  const userKey = options.apiKey?.trim()
  const groqKey = process.env.GROQ_API_KEY?.trim()
  const nvidiaKey = process.env.NVIDIA_API_KEY?.trim()
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()

  if (options.preferredProvider === 'groq' && (userKey || groqKey)) {
    return { provider: 'groq', apiKey: userKey || groqKey! }
  }
  if (options.preferredProvider === 'nvidia' && (userKey || nvidiaKey)) {
    return { provider: 'nvidia', apiKey: userKey || nvidiaKey! }
  }
  if (options.preferredProvider === 'gemini' && (userKey || geminiKey)) {
    return { provider: 'gemini', apiKey: userKey || geminiKey! }
  }

  if (groqKey) return { provider: 'groq', apiKey: groqKey }
  if (nvidiaKey) return { provider: 'nvidia', apiKey: nvidiaKey }
  if (userKey) return { provider: 'gemini', apiKey: userKey }
  if (geminiKey) return { provider: 'gemini', apiKey: geminiKey }
  return null
}

async function callOpenAiCompatible(
  endpoint: string,
  apiKey: string,
  model: string,
  prompt: string,
  timeoutMs: number,
): Promise<string> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    throw new Error(`LLM API returned HTTP ${res.status}.`)
  }
  const payload = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  return payload.choices?.[0]?.message?.content ?? ''
}

export async function generateWithFreeLlm(
  prompt: string,
  options: {
    preferredProvider?: FreeLlmProvider
    apiKey?: string
    timeoutMs?: number
  } = {},
): Promise<FreeLlmResult> {
  const resolved = resolveFreeLlmProvider(options)
  if (!resolved) {
    throw new Error('Configure GROQ_API_KEY, NVIDIA_API_KEY, or GEMINI_API_KEY (or pass an API key) to run live AI checks.')
  }

  const timeoutMs = options.timeoutMs ?? 20_000

  if (resolved.provider === 'groq') {
    const model = 'llama-3.3-70b-versatile'
    const text = await callOpenAiCompatible(
      'https://api.groq.com/openai/v1/chat/completions',
      resolved.apiKey,
      model,
      prompt,
      timeoutMs,
    )
    return { provider: 'groq', model, text }
  }

  if (resolved.provider === 'nvidia') {
    const model = 'meta/llama-3.1-70b-instruct'
    const text = await callOpenAiCompatible(
      'https://integrate.api.nvidia.com/v1/chat/completions',
      resolved.apiKey,
      model,
      prompt,
      timeoutMs,
    )
    return { provider: 'nvidia', model, text }
  }

  const model = 'gemini-2.5-flash'
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(resolved.apiKey)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3 },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  )
  if (!res.ok) {
    throw new Error(`Gemini API returned HTTP ${res.status}.`)
  }
  const payload = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
  return { provider: 'gemini', model, text }
}
