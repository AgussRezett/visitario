import { Fragment } from 'react'
import { parseMarkdown, type Inline } from '@/domain/markdown'
import styles from './VitoText.module.scss'

function Line({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => {
        if (p.kind === 'strong') return <strong key={i}>{p.text}</strong>
        if (p.kind === 'em') return <em key={i}>{p.text}</em>
        if (p.kind === 'code') return <code key={i} className={styles.code}>{p.text}</code>
        return <Fragment key={i}>{p.text}</Fragment>
      })}
    </>
  )
}

/** An answer of Vito's: its light Markdown drawn as elements (never as HTML). */
export function VitoText({ text }: { text: string }) {
  return (
    <div className={styles.text}>
      {parseMarkdown(text).map((b, i) => {
        if (b.kind === 'heading') return <p key={i} className={styles.heading}><Line parts={b.inline} /></p>
        if (b.kind === 'list') {
          const items = b.items.map((it, j) => <li key={j}><Line parts={it} /></li>)
          return b.ordered ? <ol key={i} className={styles.list}>{items}</ol> : <ul key={i} className={styles.list}>{items}</ul>
        }
        if (b.kind === 'table') {
          return (
            <div key={i} className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr>{b.head.map((c, j) => <th key={j}><Line parts={c} /></th>)}</tr></thead>
                <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}><Line parts={c} /></td>)}</tr>)}</tbody>
              </table>
            </div>
          )
        }
        if (b.kind === 'code') return <pre key={i} className={styles.pre}>{b.text}</pre>
        return <p key={i}><Line parts={b.inline} /></p>
      })}
    </div>
  )
}
