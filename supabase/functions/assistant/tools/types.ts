import type { ToolSpec } from '../llm/types.ts'

/**
 * What a tool runs with: the database AS THE PERSON (their session: RLS and guards apply,
 * so it sees and does only what they could in the app), their company (from the session,
 * never from the model), and today's date in Argentina.
 */
export interface Db {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>
}

export interface ToolContext {
  db: Db
  company: string
  today: string
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }

export interface Tool<T = unknown> {
  spec: ToolSpec
  /** What the app shows while it runs ("Mirando el equipo…"). */
  label: string
  /** The model's arguments checked: types, ranges. Never trusted as they come. */
  parse(args: unknown): Parsed<T>
  run(ctx: ToolContext, args: T): Promise<unknown>
}

/** A tool with its own arguments, in the list with the rest (each one checks its own). */
export const tool = <T>(t: Tool<T>) => t as unknown as Tool<unknown>
