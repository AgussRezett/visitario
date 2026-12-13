// A stand-in for the Supabase client in unit tests: records each query's steps and answers
// from a table of canned results (by table or RPC name). Not deployed: nothing imports it.
import type { Db, Query } from '../tools/types.ts'

type Result = { data: unknown; error: { message: string } | null }

export function query(result: Result, steps: unknown[][] = []): Query {
  const q: Query = {
    select: (c) => (steps.push(['select', c.replace(/\s+/g, ' ')]), q),
    eq: (c, v) => (steps.push(['eq', c, v]), q),
    in: (c, v) => (steps.push(['in', c, v]), q),
    is: (c, v) => (steps.push(['is', c, v]), q),
    gte: (c, v) => (steps.push(['gte', c, v]), q),
    lte: (c, v) => (steps.push(['lte', c, v]), q),
    order: (c, o) => (steps.push(['order', c, o]), q),
    limit: (n) => (steps.push(['limit', n]), q),
    range: (a, b) => (steps.push(['range', a, b]), q),
    then: (ok, ko) => Promise.resolve(result).then(ok, ko),
  }
  return q
}

export function fakeDb(answers: Record<string, unknown>) {
  const calls: { name: string; args?: unknown; steps: unknown[][] }[] = []
  const db: Db = {
    rpc: async (name, args) => (calls.push({ name, args, steps: [] }), { data: answers[name] ?? null, error: null }),
    from: (table) => {
      const call = { name: table, steps: [] as unknown[][] }
      calls.push(call)
      return query({ data: answers[table] ?? [], error: null }, call.steps)
    },
  }
  return { db, calls, ctx: { db, company: 'c1', today: '2026-12-11' } }
}
