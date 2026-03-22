const BASE = '/api'

export async function getStatus() {
  const res = await fetch(`${BASE}/status`)
  return res.json()
}

export async function uploadFiles(files) {
  const form = new FormData()
  files.forEach(f => form.append('files', f))
  const res = await fetch(`${BASE}/upload`, { method: 'POST', body: form })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function scrapeUrl(url) {
  const res = await fetch(`${BASE}/scrape`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls: [url] }),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function resetIndex() {
  const res = await fetch(`${BASE}/reset`, { method: 'DELETE' })
  return res.json()
}

/**
 * Streams chat response via SSE.
 * onToken(str) called for each token
 * onSources(arr) called when sources arrive
 * onDone() called when complete
 */
export async function streamChat(messages, useRag, { onToken, onSources, onDone, onError }) {
  try {
    const res = await fetch(`${BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, use_rag: useRag }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop()

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue
        try {
          const data = JSON.parse(line.slice(6))
          if (data.type === 'sources') onSources?.(data.sources)
          else if (data.type === 'token') onToken?.(data.token)
          else if (data.type === 'done') onDone?.()
        } catch {}
      }
    }
    onDone?.()
  } catch (err) {
    onError?.(err.message)
  }
}