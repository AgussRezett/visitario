// Vito answers in light Markdown. This reads it into blocks the app draws as React elements:
// never as HTML, so nothing in an answer (or in the data it quotes) can inject markup.
import { parseChart, type ChartSpec } from './vito-chart'

export type Inline = { kind: 'text' | 'strong' | 'em' | 'code'; text: string } | { kind: 'link'; text: string; href: string }

/** Only paths inside Visitario open as links ("/s/today/…"); any other address stays plain text. */
export const INTERNAL = /^\/(?![/\\])[A-Za-z0-9\-._~/?=&%]*$/

export type Block =
  | { kind: 'p'; inline: Inline[] }
  | { kind: 'heading'; inline: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { kind: 'code'; text: string }
  | { kind: 'chart'; chart: ChartSpec }

const INLINE = /(\[[^\]\n]+\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g

/** `[link](/path)`, `**bold**`, `*italic*` / `_italic_`, `` `code` `` within a line; the rest is plain text. */
export function inline(line: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const m of line.matchAll(INLINE)) {
    const at = m.index ?? 0
    if (at > last) out.push({ kind: 'text', text: line.slice(last, at) })
    const token = m[0]
    if (token.startsWith('[')) {
      const [, text = '', href = ''] = token.match(/^\[(.+)\]\((.+)\)$/) ?? []
      out.push(INTERNAL.test(href) ? { kind: 'link', text, href } : { kind: 'text', text })
    } else if (token.startsWith('**')) out.push({ kind: 'strong', text: token.slice(2, -2) })
    else if (token.startsWith('`')) out.push({ kind: 'code', text: token.slice(1, -1) })
    else out.push({ kind: 'em', text: token.slice(1, -1) })
    last = at + token.length
  }
  if (last < line.length) out.push({ kind: 'text', text: line.slice(last) })
  return out
}

const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBER = /^\s*\d+[.)]\s+(.*)$/
const HEADING = /^\s*#{1,6}\s+(.*)$/
const ROW = /^\s*\|(.*)\|\s*$/
const RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/

const cells = (line: string) => (line.match(ROW)?.[1] ?? '').split('|').map((c) => inline(c.trim()))

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) blocks.push({ kind: 'p', inline: inline(para.join(' ')) })
    para = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (!line.trim()) {
      flush()
      continue
    }
    if (line.trim().startsWith('```')) {
      flush()
      const lang = line.trim().slice(3).trim().toLowerCase()
      const code: string[] = []
      while (++i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) code.push(lines[i] ?? '')
      // A chart Vito asked for: drawn when valid, left out when not (never shown as code).
      if (lang === 'chart') {
        const chart = parseChart(code.join('\n'))
        if (chart) blocks.push({ kind: 'chart', chart })
        continue
      }
      blocks.push({ kind: 'code', text: code.join('\n') })
      continue
    }
    const heading = line.match(HEADING)
    if (heading) {
      flush()
      blocks.push({ kind: 'heading', inline: inline(heading[1] ?? '') })
      continue
    }
    // A table: a header row, the dashes under it, then its rows.
    if (ROW.test(line) && RULE.test(lines[i + 1] ?? '')) {
      flush()
      const head = cells(line)
      const rows: Inline[][][] = []
      i += 1
      while (i + 1 < lines.length && ROW.test(lines[i + 1] ?? '')) rows.push(cells(lines[++i] ?? ''))
      blocks.push({ kind: 'table', head, rows })
      continue
    }
    const item = line.match(BULLET) ?? line.match(NUMBER)
    if (item) {
      flush()
      const ordered = NUMBER.test(line) && !BULLET.test(line)
      const prev = blocks.at(-1)
      if (prev?.kind === 'list' && prev.ordered === ordered) prev.items.push(inline(item[1] ?? ''))
      else blocks.push({ kind: 'list', ordered, items: [inline(item[1] ?? '')] })
      continue
    }
    para.push(line.trim())
  }
  flush()
  return blocks
}
