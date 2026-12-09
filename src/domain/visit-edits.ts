// Changes made to a visit after it was finished: the database logs one line per person and
// kind of change every 15 minutes ('edited' in the visit's history). Here, how they read.

export type EditKind = 'photos' | 'displays' | 'metrics' | 'brands' | 'notes' | 'answer'

export const EDIT_LABEL: Record<EditKind, string> = {
  photos: 'fotos',
  displays: 'exhibiciones',
  metrics: 'estadísticas',
  brands: 'marcas',
  notes: 'notas',
  answer: 'respuesta del local',
}

export interface VisitEdit {
  at: string
  what: string
  actorId: string | null
}

/**
 * The changes after finishing, oldest first; changes of the same minute by the same person
 * read as one ("fotos y estadísticas").
 */
export function editsAfterFinish(events: readonly { kind: string; to_value: string | null; occurred_at: string; actor_id: string | null }[]): VisitEdit[] {
  const out: (VisitEdit & { kinds: string[] })[] = []
  for (const e of events) {
    if (e.kind !== 'edited' || !e.to_value) continue
    const label = EDIT_LABEL[e.to_value as EditKind] ?? e.to_value
    const last = out.at(-1)
    if (last && last.actorId === e.actor_id && last.at.slice(0, 16) === e.occurred_at.slice(0, 16)) {
      if (!last.kinds.includes(label)) last.kinds.push(label)
      continue
    }
    out.push({ at: e.occurred_at, actorId: e.actor_id, what: '', kinds: [label] })
  }
  return out.map(({ kinds, ...e }) => ({ ...e, what: listText(kinds) }))
}

/** "fotos", "fotos y notas", "fotos, marcas y notas". */
function listText(items: string[]): string {
  if (items.length < 2) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`
}
