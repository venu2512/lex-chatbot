import { useState, useRef, useEffect, useCallback } from 'react'
import Sidebar from './components/Sidebar.jsx'
import ChatMessage from './components/ChatMessage.jsx'
import ChatInput from './components/ChatInput.jsx'
import Welcome from './components/Welcome.jsx'
import { useStatus } from './hooks/useStatus.js'
import { streamChat } from './api/client.js'
import styles from './App.module.css'

export default function App() {
  const [messages, setMessages]   = useState([])
  const [streaming, setStreaming] = useState(false)
  const bottomRef = useRef()
  const { status, refresh } = useStatus()

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const sendMessage = useCallback(async (text) => {
    if (streaming) return

    const userMsg = { role: 'user', content: text, sources: [] }
    const botMsg  = { role: 'assistant', content: '', sources: [], streaming: true }

    setMessages(prev => [...prev, userMsg, botMsg])
    setStreaming(true)

    const history = [...messages, userMsg].map(m => ({
      role: m.role, content: m.content,
    }))

    await streamChat(
      history,
      status.rag_ready,
      {
        onSources: (sources) => {
          setMessages(prev => {
            const updated = [...prev]
            updated[updated.length - 1] = { ...updated[updated.length - 1], sources }
            return updated
          })
        },
        onToken: (token) => {
          setMessages(prev => {
            const updated = [...prev]
            const last = updated[updated.length - 1]
            updated[updated.length - 1] = { ...last, content: last.content + token }
            return updated
          })
        },
        onDone: () => {
          setMessages(prev => {
            const updated = [...prev]
            updated[updated.length - 1] = { ...updated[updated.length - 1], streaming: false }
            return updated
          })
          setStreaming(false)
        },
        onError: (err) => {
          setMessages(prev => {
            const updated = [...prev]
            updated[updated.length - 1] = {
              ...updated[updated.length - 1],
              content: `❌ Error: ${err}`,
              streaming: false,
            }
            return updated
          })
          setStreaming(false)
        },
      }
    )
  }, [messages, streaming, status.rag_ready])

  const handleNewChat = () => {
    setMessages([])
    setStreaming(false)
  }

  return (
    <div className={styles.layout}>
      <Sidebar
        status={status}
        onStatusChange={refresh}
        onNewChat={handleNewChat}
        chatCount={messages.length}
      />

      <main className={styles.main}>
        {/* Mode badge */}
        <div className={styles.modeBadge}>
          <span className={`${styles.dot} ${status.ollama_online ? styles.dotGreen : styles.dotRed}`} />
          {status.rag_ready
            ? `RAG mode · ${status.doc_count} doc(s)`
            : 'Direct mode · Gemma3:4b'}
        </div>

        {/* Chat area */}
        <div className={styles.chatArea}>
          {messages.length === 0 ? (
            <Welcome onSuggest={sendMessage} />
          ) : (
            <div className={styles.messages}>
              {messages.map((msg, i) => (
                <ChatMessage
                  key={i}
                  role={msg.role}
                  content={msg.content}
                  sources={msg.sources}
                  streaming={msg.streaming}
                />
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Input */}
        <ChatInput onSend={sendMessage} disabled={streaming || !status.ollama_online} />

        {!status.ollama_online && (
          <div className={styles.offlineBanner}>
            ⚠️ Ollama is offline — run <code>ollama serve</code> in your terminal
          </div>
        )}
      </main>
    </div>
  )
}