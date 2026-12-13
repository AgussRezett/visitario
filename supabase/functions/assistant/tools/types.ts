import type { ToolSpec } from '../llm/types.ts'

/**
 * What a tool runs with: the database AS THE PERSON (their session: RLS and guards apply,
 * so it sees and does only what they could in the app), their company (from the session,
 * never from the model), and today's date in Argentina.
 */
type Result = { data: unknown; error: { message: string } | null }

/** The few query steps the tools use (the Supabase client, as the person). */
export interface Query extends PromiseLike<Result> {
  select(columns: string): Query
  eq(column: string, value: unknown): Query
  in(column: string, values: unknown[]): Query
  is(column: string, value: null): Query
  gte(column: string, value: unknown): Query
  lte(column: string, value: unknown): Query
  order(column: string, options?: { ascending?: boolean }): Query
  limit(n: number): Query
  range(from: number, to: number): Query
}

export interface Db {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<Result>
  from(table: string): Query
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
  parse(args: unknown, ctx: ToolContext): Parsed<T>
  run(ctx: ToolContext, args: T): Promise<unknown>
}

/** A tool with its own arguments, in the list with the rest (each one checks its own). */
export const tool = <T>(t: Tool<T>) => t as unknown as Tool<unknown>
