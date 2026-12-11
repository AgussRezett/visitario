// Visitario's own way to talk with a model. Everything else (the tool loop, the tools, the
// log, the app) speaks only this; each provider has an adapter that translates it. Changing
// model or provider is configuration (see index.ts), not code.

/** A tool the model may ask for: its name, what it is for, and its arguments as JSON Schema. */
export interface ToolSpec {
  name: string
  description: string
  parameters: Record<string, unknown>
}

/** A call the model asked for; `args` is the JSON text the model wrote. */
export interface ToolCall {
  id: string
  name: string
  args: string
}

export type Message =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; name: string; content: string }

export interface Usage {
  input: number
  output: number
}

export interface Completion {
  text: string
  toolCalls: ToolCall[]
  usage: Usage
  model: string
}

export interface ChatModel {
  /** The model's name, as logged with each answer. */
  name: string
  complete(messages: Message[], tools: ToolSpec[], options?: { maxTokens?: number }): Promise<Completion>
}

/** The provider failed or refused; `code` is what the app is told. */
export class ProviderError extends Error {
  constructor(public code: 'ai_failed' | 'ai_busy' | 'ai_refused', detail?: string) {
    super(detail ?? code)
  }
}
