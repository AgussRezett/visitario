import { directorySort } from './fake-sort'
import { reportFacts } from './fake-reports'
import { handleIssues } from './fake-issues'
import { handleRequests } from './fake-requests'
import { handleSellerVisits } from './fake-seller-visits'
import { handlePlanner } from './fake-planner'
import { handleClosure } from './fake-closure'
import type { Request, Route } from '@playwright/test'
import { COMPANY, type FakeState, type Row } from './fake-supabase'

interface Ctx {
  path: string
  url: URL
  req: Request
  route: Route
  state: FakeState
  json: (body: unknown, status?: number) => Promise<void>
  body: () => Row
}

/** Admin and directory endpoints: people, teams, catalogs, company, templates, stores. Undefined when not handled. */
export async function handleAdmin({ path, url, req, route, state, json, body }: Ctx): Promise<true | undefined> {
  const done = async (p: Promise<void>) => {
    await p
    return true as const
  }
  if (await handleIssues({ path, url, req, route, state, json, body })) return true
  if (await handleRequests({ path, url, method: req.method(), route, state, json, body })) return true
  if (await handleSellerVisits({ path, url, method: req.method(), route, state, json, body })) return true
  if (await handlePlanner({ path, url, method: req.method(), route, state, json, body })) return true
  if (await handleClosure({ path, route, state, json, body })) return true
    // ---- The route of the day, and fixing where a store is
    if (path.endsWith('/rpc/save_route_plan')) {
      const b = body()
      state.routePlan = { workday_id: b.p_workday, mode: b.p_mode, from_origin: b.p_from_origin, stop_ids: b.p_stop_ids, km: b.p_km, minutes: b.p_minutes ?? null, by_street: b.p_by_street, line: b.p_line ?? null, custom: b.p_custom ?? false, updated_at: new Date().toISOString() }
      return done(route.fulfill({ status: 204 }))
    }
    if (path.endsWith('/functions/v1/route')) {
      const b = body()
      ;(state.routeAsked ??= []).push(b)
      if (b.fixed && state.route) return done(json({ ids: (b.stops as Row[]).map((s) => s.id), km: 7.3, minutes: 25, line: state.fixedLine ?? [] }))
      return done(state.route ? json(state.route) : json({ error: 'not_configured' }, 503))
    }
    if (path.endsWith('/functions/v1/photos/file')) {
      const file = state.photoFiles?.[String(body().id)]
      return done(file ? route.fulfill({ contentType: 'application/octet-stream', body: file }) : json({ error: 'not_found' }, 404))
    }
    if (path.endsWith('/rpc/set_photo_crop')) {
      const b = body()
      ;(state.crops ??= []).push(b)
      for (const v of state.visits) for (const p of (v.photo as Row[] | undefined) ?? []) if (p.id === b.p_photo) p.crop = b.p_crop
      return done(route.fulfill({ status: 204 }))
    }
    if (path.endsWith('/rpc/fix_store_location')) {
      const b = body()
      ;(state.locationFixes ??= []).push(b)
      for (const v of state.visits) {
        const s = v.store as Row | null
        if (s && s.id === b.p_store) Object.assign(s, { lat: b.p_lat, lng: b.p_lng, location_status: 'verified', ...(b.p_address ? { address: b.p_address } : {}) })
      }
      return done(route.fulfill({ status: 204 }))
    }
    // ---- Admin
    if (path.endsWith('/rpc/company_people')) return done(json(state.members ?? []))
    if (path.endsWith('/membership') && req.method() === 'PATCH') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      const m = (state.members ?? []).find((x) => x.membership_id === id)
      if (m) Object.assign(m, body())
      return done(json({ id }))
    }
    if (path.endsWith('/team')) {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      if (req.method() === 'POST') {
        const t = { id: `t${(state.teams ??= []).length + 1}`, ...body() }
        state.teams.push(t)
        return done(json({ id: t.id }))
      }
      if (req.method() === 'PATCH') {
        Object.assign((state.teams ?? []).find((t) => t.id === id) ?? {}, body())
        return done(json({ id }))
      }
      if (req.method() === 'DELETE') {
        state.teams = (state.teams ?? []).filter((t) => t.id !== id)
        ;(state.members ?? []).forEach((m) => { if (m.team_id === id) m.team_id = null })
        return done(json([{ id }]))
      }
      return done(json(state.teams ?? []))
    }
    if (path.endsWith('/company') && state.company) {
      if (req.method() === 'PATCH') {
        Object.assign(state.company, Object.fromEntries(Object.entries(body()).filter(([, v]) => v !== undefined)))
        return done(route.fulfill({ status: 204 }))
      }
      const one = (req.headers().accept ?? '').includes('vnd.pgrst.object')
      return done(json(one ? state.company : [state.company]))
    }
    // ---- Directory
    if (path.endsWith('/rpc/report_facts')) return done(json(reportFacts(state, body())))
    if (path.endsWith('/rpc/store_directory') || path.endsWith('/rpc/store_directory_v2')) {
      const b = body()
      // Several at once; none means all; 0 means without one.
      const anyOf = (value: unknown, wanted: unknown) => !Array.isArray(wanted) || wanted.length === 0 || wanted.includes(value ?? 0)
      const q = String(b.p_query ?? '').toLowerCase()
      const rows = (state.stores ?? []).filter((x) => (b.p_filter === 'archived' ? Boolean(x.deleted_at) && !x.merged_into && !x.removed_at : !x.deleted_at))
        .filter((x) => !q || `${x.name ?? ''} ${x.address} ${x.customer_number ?? ''}`.toLowerCase().includes(q))
        .filter((x) => b.p_filter !== 'unverified' || x.location_status !== 'verified')
        .filter((x) => b.p_filter !== 'added' || x.source === 'merchandiser')
        .filter((x) => anyOf(x.channel_id, b.p_channels) && anyOf(x.seller_id, b.p_sellers))
        .filter((x) => anyOf(x.area, b.p_areas))
        .sort(directorySort(String(b.p_sort ?? 'name')))
      return done(json(rows.map((x) => ({
        channel_id: x.channel_id ?? null, seller_id: x.seller_id ?? null,
        id: x.id, name: x.name ?? null, address: x.address, area: x.area ?? null, customer_number: x.customer_number ?? null,
        location_status: x.location_status ?? 'unverified', source: x.source ?? 'manual', created_by_name: x.created_by_name ?? null,
        last_visit_date: x.last_visit_date ?? null, last_visit_status: x.last_visit_date ? 'done' : null, last_visit_review: x.last_visit_date ? 'approved' : null,
        last_merchandiser: x.last_visit_date ? 'Lucía' : null, visits_30d: x.visits_30d ?? 0, total: rows.length,
      }))))
    }
    if (path.endsWith('/rpc/store_directory_counts')) {
      const live = (state.stores ?? []).filter((x) => !x.deleted_at)
      return done(json([{ total: live.length, unverified: live.filter((x) => x.location_status !== 'verified').length, added: live.filter((x) => x.source === 'merchandiser').length, areas: [...new Set(live.map((x) => x.area).filter(Boolean))] }]))
    }
    if (path.endsWith('/rpc/seller_stores')) return done(json(state.clients ?? []))
    if (path.endsWith('/rpc/store_open_stops_count')) return done(json(state.openStops?.[String(body().p_store)] ?? 0))
    if (path.endsWith('/rpc/remove_store')) {
      const found = (state.stores ?? []).find((x) => x.id === body().p_store)
      if (!found?.deleted_at) return done(json({ code: '23514', message: 'Only an archived store can be removed' }, 400))
      found.removed_at = new Date().toISOString()
      return done(route.fulfill({ status: 204 }))
    }
    if (path.endsWith('/rpc/merge_stores')) {
      const b = body()
      const drop = (state.stores ?? []).find((x) => x.id === b.p_drop)
      const keep = (state.stores ?? []).find((x) => x.id === b.p_keep)
      if (drop && keep) {
        drop.deleted_at = new Date().toISOString()
        drop.merged_into = keep.id
        keep.customer_number ??= drop.customer_number
      }
      const moved = state.visits.filter((v) => v.store_id === b.p_drop)
      moved.forEach((v) => { v.store_id = b.p_keep })
      return done(json(moved.length))
    }
    if (path.endsWith('/store') && state.stores) {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      const found = state.stores.find((x) => x.id === id)
      if (req.method() === 'HEAD') {
        const n = state.stores.filter((x) => x.deleted_at && !x.merged_into && !x.removed_at).length // the "Archivados" count
        return done(route.fulfill({ status: 200, headers: { 'content-range': `*/${n}`, 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' } }))
      }
      if (req.method() === 'PATCH') {
        const patch = Object.fromEntries(Object.entries(body()).filter(([, v]) => v !== undefined))
        // Many at once: id=in.(a,b), answering the rows changed.
        const many = url.searchParams.get('id')?.match(/^in\.\((.*)\)$/)?.[1]?.split(',')
        if (many) {
          const changed = state.stores.filter((x) => many.includes(String(x.id)) && !x.removed_at)
          changed.forEach((x) => Object.assign(x, patch))
          state.bulkUpdates = [...(state.bulkUpdates ?? []), { ids: changed.map((x) => String(x.id)), patch }]
          return done(json(changed.map((x) => ({ id: x.id }))))
        }
        Object.assign(found ?? {}, patch)
        return done(route.fulfill({ status: 204 }))
      }
      if (id) {
        const row = found ? { company_id: COMPANY, created_at: '2026-10-01T12:00:00Z', source: 'manual', lat: null, lng: null, location_status: 'unverified', creator: null, deleted_at: null, merged_into: null, removed_at: null, ...found } : null
        const one = (req.headers().accept ?? '').includes('vnd.pgrst.object')
        return done(one ? json(row) : json(row ? [row] : []))
      }
    }
    if (path.endsWith('/subscription')) return done(json(state.subscription ?? null))
    if (path.endsWith('/rpc/company_usage')) return done(json(state.usage ? [state.usage] : []))
    if (path.endsWith('/message_template')) {
      if (req.method() === 'POST') {
        const b = body()
        state.templates = [...(state.templates ?? []).filter((t) => t.kind !== b.kind), b]
        return done(route.fulfill({ status: 201 }))
      }
      return done(json(state.templates ?? []))
    }
    // ---- The store's history for the activador (read only)
    if (path.endsWith('/rpc/store_history')) return done(json(state.storeHistory ?? []))
    if (path.endsWith('/rpc/history_visit')) return done(json(state.pastVisits?.[String(body().p_visit)] ?? null))
    if (path.endsWith('/rpc/delete_seller')) {
      const id = Number(body().p_seller)
      const seller = state.catalogs?.seller?.find((x) => x.id === id)
      if (seller?.person_id) return done(json({ code: '23503', message: 'The seller has a Visitario user' }, 400))
      const stores = state.sellerStores?.[id] ?? 0
      if (stores) return done(json({ code: '23503', message: `The seller has ${stores} stores` }, 400))
      if (state.catalogs?.seller) state.catalogs.seller = state.catalogs.seller.filter((x) => x.id !== id)
      return done(route.fulfill({ status: 204 }))
    }
    if (path.endsWith('/rpc/merge_sellers')) {
      const b = body()
      const list = state.catalogs?.seller ?? []
      const [keep, drop] = [list.find((x) => x.id === b.p_keep), list.find((x) => x.id === b.p_drop)]
      if (keep?.person_id && drop?.person_id) return done(json({ code: '23514', message: 'Both sellers have a Visitario user' }, 400))
      if (keep && drop) {
        if (drop.person_id) [keep.person_id, drop.person_id] = [drop.person_id, null]
        drop.active = false
      }
      ;(state.sellerMerges ??= []).push({ keep: Number(b.p_keep), drop: Number(b.p_drop) })
      return done(json(2))
    }
    const table = (['brand', 'display_type', 'work_metric', 'channel', 'seller'] as const).find((t) => path.endsWith(`/${t}`))
    if (table && state.catalogs) {
      const list = (state.catalogs[table] ??= [])
      const id = Number(url.searchParams.get('id')?.replace('eq.', ''))
      if (req.method() === 'POST') {
        const b = body()
        if (list.some((x) => x.name === b.name)) return done(json({ code: '23505', message: `duplicate key value violates unique constraint "${table}_company_id_name_key"` }, 409))
        const row = { id: list.length + 100, active: true, group_name: null, report_label: null, sort_order: 0, person_id: null, ...b }
        list.push(row)
        // insert(...).select().single() wants the row back
        return done(url.searchParams.has('select') ? json(row, 201) : route.fulfill({ status: 201 }))
      }
      if (req.method() === 'PATCH') {
        Object.assign(list.find((x) => x.id === id) ?? {}, body())
        return done(route.fulfill({ status: 204 }))
      }
      return done(json(list))
    }
    if (path.endsWith('/import_format') && req.method() !== 'GET') {
      const id = url.searchParams.get('id')?.replace('eq.', '')
      if (req.method() === 'DELETE') state.formats = (state.formats ?? []).filter((f) => f.id !== id)
      else Object.assign((state.formats ?? []).find((f) => f.id === id) ?? {}, body())
      return done(route.fulfill({ status: 204 }))
    }
    if (path.endsWith('/rpc/find_person_by_dni')) {
      const p = state.dnis?.[String(body().p_dni)]
      return done(json(p ? [p] : []))
    }
    if (path.endsWith('/rpc/invite_person')) {
      const b = body()
      const known = state.dnis?.[String(b.p_dni)]
      const id = `m${(state.members ??= []).length + 1}`
      state.members.push({
        membership_id: id, person_id: known?.person_id ?? `p-${b.p_dni}`, first_name: known?.first_name ?? b.p_first_name, last_name: known?.last_name ?? b.p_last_name,
        roles: b.p_roles, team_id: b.p_team ?? null, status: 'invited', starts_on: b.p_starts_on, phone_last4: String(b.p_phone ?? known?.phone_last4 ?? '').slice(-4) || null,
        last_activity_at: null, invited_at: new Date().toISOString(),
      })
      return done(json(id))
    }

  return undefined
}
