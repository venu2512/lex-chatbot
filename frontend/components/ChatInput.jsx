import { useState, useRef, useEffect } from 'react'
import { Send } from 'lucide-react'
import styles from './ChatInput.module.css'

export default function ChatInput({ onSend, disabled }) {
  const [text, setText] = useState('')
  const ref = useRef()

  useEffect(() => {
    if (!disabled) ref.current?.focus()
  }, [disabled])

  const handleSend = () => {
    const trimmed = text.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setText('')
  }

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.inputBox}>
        <textarea
          ref={ref}
          className={styles.textarea}
          placeholder="Ask a legal question…"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={handleKey}
          rows={1}
          disabled={disabled}
        />
        <button
          className={styles.sendBtn}
          onClick={handleSend}
          disabled={disabled || !text.trim()}
          title="Send (Enter)"
        >
          <Send size={16} />
        </button>
      </div>
      <div className={styles.hint}>
        ⚠️ LexBot provides general legal information only — not legal advice. Consult a qualified lawyer.
      </div>
    </div>
  )
}