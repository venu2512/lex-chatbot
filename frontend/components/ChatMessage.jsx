import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { FileText } from 'lucide-react'
import styles from './ChatMessage.module.css'

export default function ChatMessage({ role, content, sources = [], streaming = false }) {
  const isUser = role === 'user'

  return (
    <div className={`${styles.row} ${isUser ? styles.userRow : styles.botRow}`}>
      {/* Avatar */}
      <div className={`${styles.avatar} ${isUser ? styles.userAvatar : styles.botAvatar}`}>
        {isUser ? '👤' : 'LEX'}
      </div>

      <div className={styles.body}>
        {/* Message content */}
        <div className={`${styles.bubble} ${isUser ? styles.userBubble : styles.botBubble}`}>
          {isUser ? (
            <span>{content}</span>
          ) : (
            <div className="prose">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
              {streaming && <span className={styles.cursor}>▍</span>}
            </div>
          )}
        </div>

        {/* Sources */}
        {!isUser && sources.length > 0 && (
          <div className={styles.sources}>
            <div className={styles.sourcesLabel}>Sources</div>
            {sources.map((s, i) => (
              <div key={i} className={styles.sourceCard}>
                <FileText size={13} className={styles.srcIcon} />
                <div className={styles.srcContent}>
                  <div className={styles.srcHeader}>
                    <span className={styles.srcName}>{s.source}</span>
                    {s.page && <span className={styles.srcPage}>p.{s.page}</span>}
                  </div>
                  {s.excerpt && (
                    <div className={styles.srcExcerpt}>"{s.excerpt.slice(0, 180)}…"</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}