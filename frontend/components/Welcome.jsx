import styles from './Welcome.module.css'

const SUGGESTIONS = [
  { title: 'Rights on arrest', body: 'What are my rights if police arrest me?' },
  { title: 'File an RTI',      body: 'How do I file a Right to Information request?' },
  { title: 'Tenant rights',    body: 'What protections do tenants have in India?' },
  { title: 'Section 498A',     body: 'Explain Section 498A of the IPC in simple terms' },
  { title: 'Domestic violence',body: 'What does the Domestic Violence Act protect against?' },
  { title: 'Consumer rights',  body: 'What are my rights as a consumer in India?' },
]

export default function Welcome({ onSuggest }) {
  return (
    <div className={styles.wrap}>
      <div className={styles.icon}>⚖️</div>
      <h1 className={styles.title}>How can I help you today?</h1>
      <p className={styles.sub}>
        Ask any legal question in plain language. Upload documents in the sidebar
        for answers grounded in specific laws.
      </p>
      <div className={styles.grid}>
        {SUGGESTIONS.map((s, i) => (
          <button key={i} className={styles.card} onClick={() => onSuggest(s.body)}>
            <span className={styles.cardTitle}>{s.title}</span>
            <span className={styles.cardBody}>{s.body}</span>
          </button>
        ))}
      </div>
    </div>
  )
}