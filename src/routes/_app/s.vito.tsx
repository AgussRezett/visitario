import { createFileRoute } from '@tanstack/react-router'
import { VitoPage } from '@/features/assistant/pages/VitoPage'

const UUID = /^[0-9a-f-]{36}$/

export const Route = createFileRoute('/_app/s/vito')({
  staticData: { fill: true },
  // c: the conversation open. q: a question brought from another screen, to send or change.
  validateSearch: (search: Record<string, unknown>): { c?: string; q?: string } => ({
    c: typeof search.c === 'string' && UUID.test(search.c) ? search.c : undefined,
    q: typeof search.q === 'string' && search.q.trim() ? search.q.trim().slice(0, 500) : undefined,
  }),
  component: function Vito() {
    const { c, q } = Route.useSearch()
    return <VitoPage conversation={c ?? null} question={q ?? null} />
  },
})
