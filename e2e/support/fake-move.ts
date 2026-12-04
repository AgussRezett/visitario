import type { FakeState, Row } from './fake-state'

/** A supervisor hands stops not started to another activador, the same day (move_visits). */
export function moveVisits(state: FakeState, b: Row) {
  const ids = b.p_visits as string[]
  const to = String(b.p_to)
  const moving = state.visits.filter((v) => ids.includes(String(v.id))).sort((x, y) => Number(x.sort_order) - Number(y.sort_order))
  const date = moving[0]?.work_date
  const days = (state.workdays ??= [])
  let target = days.find((w) => w.merchandiser_id === to && w.work_date === date)
  if (!target) {
    target = { id: `w-${to}`, company_id: 'c1', merchandiser_id: to, work_date: date, status: 'published' }
    days.push(target)
  }
  const there = state.visits.filter((v) => v.workday_id === target.id)
  let base = there.reduce((n, v) => Math.max(n, Number(v.sort_order) + 1), 0)
  let moved = 0, already = 0
  for (const v of moving) {
    if (there.some((t) => (t.store as Row | undefined)?.id === (v.store as Row | undefined)?.id)) already++
    else {
      moved++
      Object.assign(v, { workday_id: target.id, merchandiser_id: to, sort_order: base++, id: `${String(v.id)}-moved` })
      continue
    }
    state.visits = state.visits.filter((x) => x !== v)
  }
  ;(state.moved ??= []).push({ ids, to })
  return [{ moved, already, target_workday: target.id }]
}
