import { describe, expect, it } from 'vitest'
import { inline, parseMarkdown } from './markdown'

describe('parseMarkdown', () => {
  it('bold, italic and code inside a line; the rest as it is', () => {
    expect(inline('**Diego** va *bien*, con `7` locales')).toEqual([
      { kind: 'strong', text: 'Diego' }, { kind: 'text', text: ' va ' }, { kind: 'em', text: 'bien' },
      { kind: 'text', text: ', con ' }, { kind: 'code', text: '7' }, { kind: 'text', text: ' locales' },
    ])
  })

  it('links open only inside Visitario; any other address is plain text', () => {
    expect(inline('Mirá [la jornada de Diego](/s/today/abc?date=2026-12-11).')).toEqual([
      { kind: 'text', text: 'Mirá ' }, { kind: 'link', text: 'la jornada de Diego', href: '/s/today/abc?date=2026-12-11' }, { kind: 'text', text: '.' },
    ])
    for (const href of ['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:void', '/s/x"onclick'])
      expect(inline(`[acá](${href})`)).toEqual([{ kind: 'text', text: 'acá' }])
  })

  it('paragraphs, headings and lists', () => {
    const blocks = parseMarkdown('## Hoy\nEl equipo va bien.\nSigue así.\n\n- Diego: 2 de 7\n- Lucía: 5 de 6\n\n1. Primero\n2. Después')
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'p', 'list', 'list'])
    expect(blocks[1]).toEqual({ kind: 'p', inline: [{ kind: 'text', text: 'El equipo va bien. Sigue así.' }] })
    expect(blocks[2]).toMatchObject({ ordered: false, items: [[{ text: 'Diego: 2 de 7' }], [{ text: 'Lucía: 5 de 6' }]] })
    expect(blocks[3]).toMatchObject({ ordered: true })
  })

  it('a table with its header and rows', () => {
    const [table] = parseMarkdown('| Activador | Hechos |\n|---|---:|\n| Diego | 2 |\n| Lucía | 5 |')
    expect(table).toEqual({
      kind: 'table',
      head: [[{ kind: 'text', text: 'Activador' }], [{ kind: 'text', text: 'Hechos' }]],
      rows: [[[{ kind: 'text', text: 'Diego' }], [{ kind: 'text', text: '2' }]], [[{ kind: 'text', text: 'Lucía' }], [{ kind: 'text', text: '5' }]]],
    })
  })

  it('markup is text: a tag stays a tag, never HTML', () => {
    expect(parseMarkdown('<img src=x onerror=alert(1)>')).toEqual([{ kind: 'p', inline: [{ kind: 'text', text: '<img src=x onerror=alert(1)>' }] }])
  })
  it('a chart block is drawn when valid and left out when not, never shown as code', () => {
    const ok = 'Mirá:\n\n```chart\n{"tipo":"barras","etiquetas":["A"],"series":[{"valores":[1]}]}\n```'
    expect(parseMarkdown(ok).map((b) => b.kind)).toEqual(['p', 'chart'])
    expect(parseMarkdown('```chart\n{roto\n```').length).toBe(0)
  })
})
