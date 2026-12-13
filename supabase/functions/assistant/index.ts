// Vito, the assistant for supervisors and admins.
//   POST { company, conversation?, message, replace?, device?, context? }  →  text/event-stream:
//     conversation {id, question}  ·  tool {name, label}  ·  answer {id, text}  ·  error {code}  ·  done
// Everything it looks up runs with the caller's own session (RLS, guards): it sees and does only
// what they could in the app. The conversation is written here (service role), so its words,
// model and cost can't be forged from the app. Limits: the company must have AI in its plan,
// ASSISTANT_PERSON_DAILY messages a person a day, ASSISTANT_PLATFORM_DAILY for everyone (the
// provider's free allowance). Model and provider: see llm/index.ts.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { costOf, modelFromEnv } from './llm/index.ts'
import { ProviderError, type Message } from './llm/types.ts'
import { runTurn } from './loop.ts'
import { parseContext } from './context.ts'
import { systemPrompt } from './prompt.ts'
import { TOOLS } from './tools/index.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

const env = (name: string) => Deno.env.get(name)
const supabaseUrl = env('SUPABASE_URL') ?? ''
const anonKey = env('SUPABASE_ANON_KEY') ?? ''
const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const personDaily = Number(env('ASSISTANT_PERSON_DAILY') ?? '60') || null
const platformDaily = Number(env('ASSISTANT_PLATFORM_DAILY') ?? '400') || null

const UUID = /^[0-9a-f-]{36}$/
const MAX_MESSAGE = 2000
/** The last messages that go with each question (older ones stay saved, not sent). */
const HISTORY = 16

// Why a message is not allowed, as the app tells it apart.
const REFUSED: Record<string, [number, string]> = {
  role: [403, 'forbidden'], plan: [402, 'plan'], month: [429, 'limit_month'], person_day: [429, 'limit_person'], platform_day: [429, 'limit_platform'],
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
function argentinaToday() {
  const now = new Date(Date.now() - 3 * 3600_000)
  return { date: now.toISOString().slice(0, 10), weekday: WEEKDAYS[now.getUTCDay()] ?? '' }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: auth } = await createClient(supabaseUrl, anonKey, { auth: { persistSession: false } }).auth.getUser(token)
  if (!auth.user) return json({ error: 'unauthorized' }, 401)
  const model = modelFromEnv(env)
  if (!model) return json({ error: 'not_configured' }, 503)

  const body = (await req.json().catch(() => null)) as { company?: unknown; conversation?: unknown; message?: unknown; replace?: unknown; device?: unknown; context?: unknown } | null
  const company = String(body?.company ?? '')
  const conversation = body?.conversation ? String(body.conversation) : null
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  // Where the answer will be read: on a phone, narrower tables.
  const device = body?.device === 'phone' ? 'phone' : 'computer'
  // The screen it was asked from (the side panel), checked; null when unknown.
  const screen = parseContext(body?.context)
  // Retrying or editing: the person's question this replaces (it and everything after it go).
  const replace = Number.isSafeInteger(body?.replace) && Number(body?.replace) > 0 ? Number(body?.replace) : null
  if (!UUID.test(company) || (conversation && !UUID.test(conversation)) || (replace && !conversation) || !message || message.length > MAX_MESSAGE) {
    return json({ error: 'invalid' }, 400)
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  const { data: person } = await admin.from('person').select('id, first_name').eq('auth_user_id', auth.user.id).maybeSingle()
  if (!person) return json({ error: 'forbidden' }, 403)
  const { data: refused, error: checkError } = await admin.rpc('assistant_allow', {
    p_company: company, p_person: person.id, p_person_daily: personDaily, p_platform_daily: platformDaily,
  })
  if (checkError) return json({ error: 'ai_failed' }, 502)
  if (refused) {
    const [status, code] = REFUSED[refused] ?? [429, 'limit']
    return json({ error: code }, status)
  }

  // The conversation: theirs, of this company, or a new one named after the first question.
  let chatId = conversation
  if (chatId) {
    const { data: own } = await admin.from('assistant_conversation').select('id')
      .eq('id', chatId).eq('company_id', company).eq('person_id', person.id).is('deleted_at', null).maybeSingle()
    if (!own) return json({ error: 'not_found' }, 404)
    if (replace) {
      const { data: target } = await admin.from('assistant_message').select('id')
        .eq('id', replace).eq('conversation_id', chatId).eq('role', 'user').is('replaced_at', null).maybeSingle()
      if (!target) return json({ error: 'not_found' }, 404)
      await admin.from('assistant_message').update({ replaced_at: new Date().toISOString() })
        .eq('conversation_id', chatId).gte('id', replace).is('replaced_at', null)
    }
  } else {
    const { data: created, error } = await admin.from('assistant_conversation')
      .insert({ company_id: company, person_id: person.id, title: message.replace(/\s+/g, ' ').slice(0, 60) }).select('id').single()
    if (error || !created) return json({ error: 'ai_failed' }, 502)
    chatId = created.id as string
  }
  const { data: past } = await admin.from('assistant_message').select('role, content')
    .eq('conversation_id', chatId).is('replaced_at', null).order('id', { ascending: false }).limit(HISTORY)
  const { data: asked } = await admin.from('assistant_message')
    .insert({ company_id: company, conversation_id: chatId, role: 'user', content: message }).select('id').single()

  const [{ data: firm }, { data: member }] = await Promise.all([
    admin.from('company').select('name').eq('id', company).single(),
    admin.from('membership').select('roles').eq('company_id', company).eq('person_id', person.id).eq('status', 'active').single(),
  ])
  const today = argentinaToday()
  const system = systemPrompt({
    company: firm?.name ?? 'tu empresa', person: person.first_name ?? '', roles: (member?.roles ?? []) as string[],
    today: today.date, weekday: today.weekday, device, screen,
  })
  const history: Message[] = [
    ...((past ?? []) as { role: 'user' | 'assistant'; content: string }[]).reverse().map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: message },
  ]
  // The tools see the database as this person: their token, so RLS and the guards apply.
  const asPerson = createClient(supabaseUrl, anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } })

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      send('conversation', { id: chatId, question: asked?.id ?? null })
      try {
        const turn = await runTurn({
          model, system, history, tools: TOOLS, ctx: { db: asPerson, company, today: today.date },
          onEvent: (e) => send('tool', { name: e.name, label: e.label }),
        })
        const { data: saved } = await admin.from('assistant_message').insert({
          company_id: company, conversation_id: chatId, role: 'assistant', content: turn.text.slice(0, 20000), tools: turn.tools,
          model: turn.model, input_tokens: turn.usage.input, output_tokens: turn.usage.output, cost_micro_usd: costOf(turn.model, turn.usage),
        }).select('id').single()
        await admin.from('assistant_conversation').update({ updated_at: new Date().toISOString() }).eq('id', chatId)
        send('answer', { id: saved?.id ?? null, text: turn.text })
      } catch (e) {
        // What failed, for the function's logs (the provider's status and message; never keys).
        console.error('assistant: turn failed', e instanceof ProviderError ? e.code : 'error', e instanceof Error ? e.message.slice(0, 1500) : String(e))
        send('error', { code: e instanceof ProviderError ? e.code : 'ai_failed' })
      } finally {
        send('done', {})
        controller.close()
      }
    },
  })
  return new Response(stream, { headers: { ...corsHeaders, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } })
})
