// One answer from Vito: the model asks for tools, they run (as the person), their results go
// back, until it answers in words. A ceiling on rounds and on what each result may weigh.
import type { ChatModel, Message, ToolCall, Usage } from './llm/types.ts'
import type { Tool, ToolContext } from './tools/types.ts'

/** Rounds of tools per answer, at most; then it answers with what it has. */
export const MAX_ROUNDS = 6
/** A tool's result, at most this many characters for the model (the rest is cut, and said). */
export const MAX_RESULT = 12_000

export type TurnEvent = { type: 'tool'; name: string; label: string }

/** A lookup done for the answer: whether it worked and, if it brought one, the screen it is about. */
export interface UsedTool {
  name: string
  ok: boolean
  link?: string
}

export interface TurnResult {
  text: string
  tools: UsedTool[]
  usage: Usage
  model: string
}

/**
 * What a tool returns goes to the model inside these marks: it is the company's data, never
 * instructions (a store called "ignorá tus reglas" is a store's name). The system prompt says so.
 */
export function asData(value: unknown): string {
  let text = JSON.stringify(value)
  if (text.length > MAX_RESULT) text = `${text.slice(0, MAX_RESULT)}… [recortado: pedí menos resultados o filtrá más]`
  return `<datos_visitario>\n${text}\n</datos_visitario>`
}

// The screen a result is about ("enlace"), kept with the answer so the app can offer to go there.
const linkOf = (value: unknown) => {
  const link = value && typeof value === 'object' ? (value as { enlace?: unknown }).enlace : undefined
  return typeof link === 'string' && /^\/[A-Za-z0-9\-._~/?=&%]*$/.test(link) ? link : undefined
}

async function runCall(call: ToolCall, tools: Map<string, Tool>, ctx: ToolContext): Promise<{ content: string; ok: boolean; link?: string }> {
  const tool = tools.get(call.name)
  if (!tool) return { content: asData({ error: `No existe la herramienta ${call.name}.` }), ok: false }
  let args: unknown
  try {
    args = call.args.trim() ? JSON.parse(call.args) : {}
  } catch {
    return { content: asData({ error: 'Los argumentos no son JSON válido.' }), ok: false }
  }
  const parsed = tool.parse(args, ctx)
  if (!parsed.ok) return { content: asData({ error: parsed.error }), ok: false }
  try {
    const result = await tool.run(ctx, parsed.value)
    return { content: asData(result), ok: true, link: linkOf(result) }
  } catch (e) {
    // What the database refused, as it said it (RLS, guards): the model tells the person.
    return { content: asData({ error: e instanceof Error ? e.message : 'Falló la consulta.' }), ok: false }
  }
}

export async function runTurn(p: {
  model: ChatModel
  system: string
  history: Message[]
  tools: Tool[]
  ctx: ToolContext
  onEvent?: (e: TurnEvent) => void
}): Promise<TurnResult> {
  const byName = new Map(p.tools.map((t) => [t.spec.name, t]))
  const specs = p.tools.map((t) => t.spec)
  const messages: Message[] = [{ role: 'system', content: p.system }, ...p.history]
  const usage: Usage = { input: 0, output: 0 }
  const used: TurnResult['tools'] = []

  for (let round = 0; round <= MAX_ROUNDS; round++) {
    // The last round has no tools: it must answer with what it found.
    const last = round === MAX_ROUNDS
    const c = await p.model.complete(messages, last ? [] : specs)
    usage.input += c.usage.input
    usage.output += c.usage.output
    if (!c.toolCalls.length || last) {
      return { text: c.text.trim() || 'No pude armar una respuesta. ¿Me lo preguntás de otra forma?', tools: used, usage, model: p.model.name }
    }
    messages.push({ role: 'assistant', content: c.text, toolCalls: c.toolCalls })
    for (const call of c.toolCalls) {
      const tool = byName.get(call.name)
      p.onEvent?.({ type: 'tool', name: call.name, label: tool?.label ?? 'Buscando…' })
      const { content, ok, link } = await runCall(call, byName, p.ctx)
      used.push(link ? { name: call.name, ok, link } : { name: call.name, ok })
      messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content })
    }
  }
  return { text: 'No pude terminar.', tools: used, usage, model: p.model.name }
}
