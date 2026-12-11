// Which model Vito uses: configuration only.
//   ASSISTANT_PROVIDER  cloudflare (default) · openai · gateway
//   ASSISTANT_MODEL     the model's name for that provider
// cloudflare: Workers AI with CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_TOKEN (already loaded for
// captures). openai: OPENAI_API_KEY. gateway: any OpenAI-compatible endpoint at
// ASSISTANT_BASE_URL with ASSISTANT_API_KEY (Cloudflare AI Gateway reaches Anthropic,
// OpenAI, Google… this way). A new provider with its own format = one more adapter here.
import { openAICompatible } from './openai-compatible.ts'
import type { ChatModel, Usage } from './types.ts'

type Env = (name: string) => string | undefined

// Cloudflare: GLM 4.7 Flash speaks Chat Completions with tools as they are. gpt-oss only takes
// the Responses format there: through /chat/completions it refuses every message (seen in
// production, 11/12/2026), so it is not the default.
const DEFAULTS: Record<string, string> = {
  cloudflare: '@cf/zai-org/glm-4.7-flash',
  openai: 'gpt-5-mini',
}

export function modelFromEnv(env: Env): ChatModel | null {
  const provider = env('ASSISTANT_PROVIDER') || 'cloudflare'
  const model = env('ASSISTANT_MODEL') || DEFAULTS[provider] || ''
  if (provider === 'cloudflare') {
    const account = env('CLOUDFLARE_ACCOUNT_ID')
    const token = env('CLOUDFLARE_AI_TOKEN')
    if (!account || !token) return null
    return openAICompatible({ baseUrl: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`, apiKey: token, model })
  }
  if (provider === 'openai') {
    const key = env('OPENAI_API_KEY')
    return key ? openAICompatible({ baseUrl: 'https://api.openai.com/v1', apiKey: key, model }) : null
  }
  if (provider === 'gateway') {
    const base = env('ASSISTANT_BASE_URL')
    const key = env('ASSISTANT_API_KEY')
    return base && key && model ? openAICompatible({ baseUrl: base, apiKey: key, model }) : null
  }
  return null
}

// USD per million tokens (input, output), to estimate what each answer costs. Estimates: the
// provider's bill is the truth. A model not listed counts at a cautious 1 / 4.
const PRICES: Record<string, [number, number]> = {
  '@cf/zai-org/glm-4.7-flash': [0.0605, 0.4],
  '@cf/openai/gpt-oss-120b': [0.35, 0.75],
  '@cf/openai/gpt-oss-20b': [0.2, 0.3],
}

/** Millionths of a dollar. */
export function costOf(model: string, usage: Usage): number {
  const [i, o] = PRICES[model] ?? [1, 4]
  return Math.ceil(usage.input * i + usage.output * o)
}
