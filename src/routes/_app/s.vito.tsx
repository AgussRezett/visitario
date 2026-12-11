import { createFileRoute } from '@tanstack/react-router'
import { VitoPage } from '@/features/assistant/pages/VitoPage'

const UUID = /^[0-9a-f-]{36}$/

export const Route = createFileRoute('/_app/s/vito')({
  validateSearch: (search: Record<string, unknown>): { c?: string } => ({
    c: typeof search.c === 'string' && UUID.test(search.c) ? search.c : undefined,
  }),
  component: function Vito() {
    const { c } = Route.useSearch()
    return <VitoPage conversation={c ?? null} />
  },
})
