import { describe, expect, it } from 'vitest'
import { editsAfterFinish } from './visit-edits'

const ev = (to: string, at: string, actor = 'p1', kind = 'edited') => ({ kind, to_value: to, occurred_at: at, actor_id: actor })

describe('editsAfterFinish', () => {
  it('only the changes after finishing, in words', () => {
    expect(editsAfterFinish([ev('done', '2026-12-09T13:00:00Z', 'p1', 'work'), ev('metrics', '2026-12-09T16:05:10Z')])).toEqual([
      { at: '2026-12-09T16:05:10Z', actorId: 'p1', what: 'estadísticas' },
    ])
  })

  it('the same minute and person read as one; another minute or person is another line', () => {
    const edits = editsAfterFinish([
      ev('photos', '2026-12-09T16:05:10Z'), ev('brands', '2026-12-09T16:05:40Z'), ev('notes', '2026-12-09T16:05:50Z'),
      ev('photos', '2026-12-09T16:30:00Z'), ev('photos', '2026-12-09T16:30:20Z', 'p2'),
    ])
    expect(edits.map((e) => e.what)).toEqual(['fotos, marcas y notas', 'fotos', 'fotos'])
  })
})
