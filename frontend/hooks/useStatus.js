import { useState, useEffect, useCallback } from 'react'
import { getStatus } from '../api/client'

export function useStatus() {
  const [status, setStatus] = useState({
    ollama_online: false,
    rag_ready: false,
    doc_count: 0,
    chunk_count: 0,
    indexed_files: [],
  })

  const refresh = useCallback(async () => {
    try {
      const s = await getStatus()
      setStatus(s)
    } catch {}
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 5000)
    return () => clearInterval(id)
  }, [refresh])

  return { status, refresh }
}