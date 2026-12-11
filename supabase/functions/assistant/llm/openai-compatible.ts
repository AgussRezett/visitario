// Adapter for the OpenAI Chat Completions format, which many providers speak: Cloudflare
// Workers AI (/ai/v1), OpenAI, AI Gateway, OpenRouter, Groq… Only the base URL, the key and
// the model change.
import { ProviderError, type ChatModel, type Completion, type Message, type ToolSpec } from './types.ts'

interface Options {
  baseUrl: string
  apiKey: string
  model: string
  /** For tests. */
  fetcher?: typeof fetch
}

type Wire = Record<string, unknown>

/** Our messages, as Chat Completions wants them. */
export function toWire(messages: Message[]): Wire[] {
  return messages.map((m) => {
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: m.content }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.args } })),
      }
    }
    return { role: m.role, content: m.content }
  })
}

/** The model's answer, from Chat Completions. */
export function fromWire(body: Wire, model: string): Completion {
  const choice = (body.choices as Wire[] | undefined)?.[0]
  const message = (choice?.message ?? {}) as Wire
  const calls = (message.tool_calls as Wire[] | undefined) ?? []
  const usage = (body.usage ?? {}) as Wire
  return {
    text: typeof message.content === 'string' ? message.content : '',
    toolCalls: calls.map((c, i) => {
      const fn = (c.function ?? {}) as Wire
      const args = fn.arguments
      return { id: String(c.id ?? `call_${i}`), name: String(fn.name ?? ''), args: typeof args === 'string' ? args : JSON.stringify(args ?? {}) }
    }),
    usage: { input: Number(usage.prompt_tokens ?? 0), output: Number(usage.completion_tokens ?? 0) },
    model,
  }
}

export function openAICompatible({ baseUrl, apiKey, model, fetcher = fetch }: Options): ChatModel {
  return {
    name: model,
    async complete(messages: Message[], tools: ToolSpec[], options = {}) {
      const res = await fetcher(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: toWire(messages),
          ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: t })), tool_choice: 'auto' } : {}),
          max_tokens: options.maxTokens ?? 3000,
          temperature: 0.2,
        }),
      }).catch(() => null)
      if (!res) throw new ProviderError('ai_failed', 'network')
      if (res.status === 429) throw new ProviderError('ai_busy', await res.text().catch(() => ''))
      if (!res.ok) throw new ProviderError('ai_failed', `${res.status} ${(await res.text().catch(() => '')).slice(0, 1500)}`)
      return fromWire((await res.json()) as Wire, model)
    },
  }
}
