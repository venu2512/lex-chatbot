import { useState, useRef } from 'react'
import { Upload, Link, Trash2, Plus, FileText, Globe, CheckCircle, XCircle, AlertCircle } from 'lucide-react'
import { uploadFiles, scrapeUrl, resetIndex } from '../api/client'
import styles from './Sidebar.module.css'

export default function Sidebar({ status, onStatusChange, onNewChat, chatCount }) {
  const [uploading, setUploading]   = useState(false)
  const [scraping, setScraping]     = useState(false)
  const [urlInput, setUrlInput]     = useState('')
  const [uploadMsg, setUploadMsg]   = useState(null)
  const [scrapeMsg, setScrapeMsg]   = useState(null)
  const [dragOver, setDragOver]     = useState(false)
  const fileRef = useRef()

  const handleFiles = async (files) => {
    if (!files.length) return
    setUploading(true)
    setUploadMsg(null)
    try {
      const res = await uploadFiles(Array.from(files))
      setUploadMsg({ ok: true, text: `✅ Indexed ${res.docs} file(s) — ${res.chunks} chunks` })
      onStatusChange()
    } catch (e) {
      setUploadMsg({ ok: false, text: `❌ ${e.message}` })
    } finally {
      setUploading(false)
    }
  }

  const handleScrape = async () => {
    if (!urlInput.trim()) return
    setScraping(true)
    setScrapeMsg(null)
    try {
      const res = await scrapeUrl(urlInput.trim())
      setScrapeMsg({ ok: true, text: `✅ Scraped ${res.docs} page(s)` })
      setUrlInput('')
      onStatusChange()
    } catch (e) {
      setScrapeMsg({ ok: false, text: `❌ ${e.message}` })
    } finally {
      setScraping(false)
    }
  }

  const handleReset = async () => {
    if (!confirm('Reset all indexed documents?')) return
    await resetIndex()
    onStatusChange()
  }

  return (
    <aside className={styles.sidebar}>

      {/* Logo */}
      <div className={styles.logo}>
        <span className={styles.logoIcon}>⚖️</span>
        <span className={styles.logoText}>LexBot</span>
      </div>

      {/* New Chat */}
      <button className={styles.newChat} onClick={onNewChat}>
        <Plus size={15} />
        New chat
      </button>

      {/* Status */}
      <div className={styles.section}>
        <div className={styles.sectionLabel}>Status</div>
        <StatusRow
          ok={status.ollama_online}
          label={status.ollama_online ? 'Ollama running' : 'Ollama offline'}
          hint={!status.ollama_online ? 'Run: ollama serve' : null}
        />
        <StatusRow
          ok={status.rag_ready}
          label={status.rag_ready ? `RAG ready · ${status.doc_count} doc(s) · ${status.chunk_count} chunks` : 'No documents indexed'}
        />
      </div>

      <div className={styles.divider} />

      {/* Upload */}
      <div className={styles.section}>
        <div className={styles.sectionLabel}>Upload Documents</div>
        <div
          className={`${styles.dropzone} ${dragOver ? styles.dragOver : ''}`}
          onClick={() => fileRef.current.click()}
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={e => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files) }}
        >
          <Upload size={18} className={styles.dropIcon} />
          <span className={styles.dropText}>
            {uploading ? 'Indexing…' : 'Drop files or click to upload'}
          </span>
          <span className={styles.dropHint}>PDF · TXT · DOCX</span>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".pdf,.txt,.docx,.doc"
            style={{ display: 'none' }}
            onChange={e => handleFiles(e.target.files)}
          />
        </div>
        {uploadMsg && (
          <div className={`${styles.msg} ${uploadMsg.ok ? styles.msgOk : styles.msgErr}`}>
            {uploadMsg.text}
          </div>
        )}
      </div>

      {/* URL Scrape */}
      <div className={styles.section}>
        <div className={styles.sectionLabel}>Add from Web</div>
        <div className={styles.urlRow}>
          <input
            className={styles.urlInput}
            placeholder="https://indiankanoon.org/doc/..."
            value={urlInput}
            onChange={e => setUrlInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleScrape()}
          />
          <button className={styles.urlBtn} onClick={handleScrape} disabled={scraping || !urlInput.trim()}>
            <Globe size={14} />
          </button>
        </div>
        {scrapeMsg && (
          <div className={`${styles.msg} ${scrapeMsg.ok ? styles.msgOk : styles.msgErr}`}>
            {scrapeMsg.text}
          </div>
        )}
      </div>

      {/* Indexed files */}
      {status.indexed_files?.length > 0 && (
        <div className={styles.section}>
          <div className={styles.sectionLabel}>Indexed Sources</div>
          <div className={styles.fileList}>
            {status.indexed_files.slice(-6).map((f, i) => (
              <div key={i} className={styles.fileChip}>
                <FileText size={13} />
                <span title={f}>{f.length > 28 ? f.slice(0, 25) + '…' : f}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.spacer} />

      {/* Reset */}
      {status.rag_ready && (
        <button className={styles.resetBtn} onClick={handleReset}>
          <Trash2 size={13} />
          Reset knowledge base
        </button>
      )}
    </aside>
  )
}

function StatusRow({ ok, label, hint }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginBottom: 6 }}>
      <div style={{
        width: 7, height: 7, borderRadius: '50%', marginTop: 6, flexShrink: 0,
        background: ok ? 'var(--green)' : 'var(--red)',
      }} />
      <div>
        <div style={{ fontSize: '0.78rem', color: ok ? 'var(--text2)' : 'var(--muted)' }}>{label}</div>
        {hint && <div style={{ fontSize: '0.7rem', color: 'var(--red)', marginTop: 1 }}>{hint}</div>}
      </div>
    </div>
  )
}