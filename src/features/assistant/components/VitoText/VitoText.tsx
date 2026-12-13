import { Fragment } from 'react'
import { useRouter } from '@tanstack/react-router'
import { VitoChart } from '@/features/assistant/components/VitoChart'
import { parseMarkdown, type Inline } from '@/domain/markdown'
import styles from './VitoText.module.scss'

function Line({ parts }: { parts: Inline[] }) {
  const router = useRouter()
  return (
    <>
      {parts.map((p, i) => {
        if (p.kind === 'strong') return <strong key={i}>{p.text}</strong>
        if (p.kind === 'em') return <em key={i}>{p.text}</em>
        // Only paths inside Visitario get here (see markdown.ts); they open in the app.
        if (p.kind === 'link') {
          return (
            <a key={i} href={p.href} className={styles.link} onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
              e.preventDefault()
              router.history.push(p.href)
            }}>{p.text}</a>
          )
        }
        if (p.kind === 'code') return <code key={i} className={styles.code}>{p.text}</code>
        return <Fragment key={i}>{p.text}</Fragment>
      })}
    </>
  )
}

// A cell that is a figure ("4", "12,5 %", "2 de 7", "14:06", "-") stays on one line.
const FIGURE = /^(?:[-–—]|[\d.,:%$\s]+|\d+ de \d+)$/
const figure = (parts: Inline[]) => FIGURE.test(parts.map((p) => p.text).join('').trim())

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
            <div key={i} className={styles.tableWrap} tabIndex={0} role="region" aria-label="Tabla (se puede desplazar)">
              <table className={styles.table}>
                <thead><tr>{b.head.map((c, j) => <th key={j} scope="col"><Line parts={c} /></th>)}</tr></thead>
                <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} className={k > 0 && figure(c) ? styles.number : undefined}><Line parts={c} /></td>)}</tr>)}</tbody>
              </table>
            </div>
          )
        }
        if (b.kind === 'code') return <pre key={i} className={styles.pre}>{b.text}</pre>
        if (b.kind === 'chart') return <VitoChart key={i} chart={b.chart} />
        return <p key={i}><Line parts={b.inline} /></p>
      })}
    </div>
  )
}
