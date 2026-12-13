// What the fake Supabase holds for a test (see fake-supabase.ts).
export type Row = Record<string, unknown>

export interface FakeState {
  /** The activador's positions of the day, as workday_position rows. */
  positions?: Row[]
  /** What the activador's phone sent (share_day_position bodies). */
  shared?: Row[]
  /** store_map rows, and client_history answers by store id. */
  mapPoints?: Row[]
  clientHistory?: Record<string, Row>
  /** person rows with avatar_path, for the people photos read. */
  photos?: Row[]
  /** My own rows as the profile changed them (person, person_private, a pending new_email). */
  profile?: Row
  avatarsUploaded?: string[]
  avatarsRemoved?: string[]
  /** Novedades (store_issue rows, with their embeds), and the resolve_store_issue calls. */
  issues?: Row[]
  /** Pedidos de activación (with their embeds), the store new ones point to, and the schedule calls. */
  requests?: Row[]
  /** The seller's visits, the coverage rows and the targets set. */
  sellerVisits?: Row[]
  coverage?: Row[]
  targets?: Row[]
  requestStore?: Row
  scheduled?: Row[]
  resolved?: Row[]
  /** set_photo_crop calls received (the crop is also kept on the photo row). */
  crops?: Row[]
  /** Signed photo links (https://photos.test/<id>.jpg); the spec serves them. */
  photoUrls?: boolean
  /** How many times the links were signed. */
  urlCalls?: number
  workday: Row | null
  visits: Row[]
  uploads: { bytes: Buffer; meta: Row }[]
  /** Defaults to one Panda merchandiser membership. */
  memberships?: Row[]
  /** Supervisor side: comments, people of the team, workdays planned, sync reports received. */
  comments?: Row[]
  people?: Row[]
  workdays?: Row[]
  reports?: Row[]
  /** Admin: company_people rows, teams, and people Visitario knows by DNI. */
  members?: Row[]
  teams?: Row[]
  dnis?: Record<string, Row>
  /** tag_store calls: the store's channel and seller. */
  tagged?: Row[]
  /** Operativos: day_operations rows, the activadores to pick, and the actions called. */
  operations?: Row[]
  teammates?: Row[]
  operationCalls?: Row[]
  /** Let the install guide open by itself (other tests keep it away). */
  installOffer?: boolean
  /** A seller's clients (seller_stores). */
  clients?: Row[]
  catalogs?: Partial<Record<'brand' | 'display_type' | 'work_metric' | 'channel' | 'seller' | 'issue_type', Row[]>>
  /** The company's own row and templates. */
  company?: Row
  templates?: Row[]
  subscription?: Row
  usage?: Row
  /** Stops of other people's days that day_overlaps reports (store_id / address / customer_number to match). */
  overlaps?: Row[]
  /** Import: the directory, saved formats and what the geocoder finds (by address). */
  stores?: Row[]
  /** Sellers merged from the catalog (the same person loaded twice). */
  sellerMerges?: { keep: number; drop: number }[]
  /** Bulk edits from the directory: which stores and what changed. */
  bulkUpdates?: { ids: string[]; patch: Row }[]
  /** Pending stops from today on, per store (what archiving removes). */
  openStops?: Record<string, number>
  /** Assigning: the merchandiser's pending stops offered, and the ones added. */
  pending?: Row[]
  resumed?: string[]
  formats?: Row[]
  geocode?: Record<string, Row>
  /** Stores the app asked the server to locate and save. */
  verifyCalls?: string[]
  /** What the route function answers by streets (503 without it) and what it was asked. */
  route?: Row
  routeAsked?: Row[]
  moved?: Row[]
  /** Vito: its conversations and messages, what was asked, and the answers to give, in order. */
  vitoChats?: Row[]
  vitoMessages?: Row[]
  vitoAsked?: Row[]
  vitoAnswers?: (string | { text: string; tools: { name: string; ok: boolean; link?: string }[] })[]
  /** Ratings sent for Vito's answers. */
  vitoRatings?: { message: number; value: number | null }[]
  /** Vito's questions left (assistant_quota); default: 3 of 40 used today. */
  vitoQuota?: Row
  /** The visits' history (visit_event). */
  events?: Row[]
  /** The path by streets the route service draws for a fixed order. */
  fixedLine?: [number, number][]
  /** The day's saved route (route_plan), as save_route_plan left it. */
  routePlan?: Row
  /** What fix_store_location was asked (the activador fixing where a store is). */
  locationFixes?: Row[]
  /** The JPEG each photo answers with through /photos/file (the PowerPoint's photos). */
  photoFiles?: Record<string, Buffer>
  /** How many stores each seller has (delete_seller refuses those with any). */
  sellerStores?: Record<number, number>
  /** The store's past visits (store_history) and each one in full (history_visit). */
  storeHistory?: Row[]
  pastVisits?: Record<string, Row>
  /** What reading a capture with AI answers: its transcript, or an error status. */
  /** Closing the company: today's published days, and the companies closed (with their memberships as they were). */
  closure?: { daysToday?: number; closed?: (Row & { kept?: Row[] })[] }
  /** Known names of stores (store_contact rows). */
  contacts?: Row[]
  /** A PDF with indications, as read-brief answers: the pages' text and the AI's reading. */
  brief?: { pages?: string[]; brief?: Row; status?: number; error?: string; sent?: Row }
  /** Several captures read at once: each read takes the next one (then `capture`). */
  captures?: NonNullable<FakeState['capture']>[]
  capture?: { title?: string; headers?: string[]; rows?: string[][]; unreadable?: number; status?: number }
  /** Armar recorrido: zones drawn, what stores have pending, and routes added to a day. */
  routeZones?: Row[]
  routeCandidates?: Row[]
  addedToDay?: { workday: string; stores: string[] }[]
  /** A written route request: the AI's answer, or an error. */
  planRequest?: { plan?: Row; status?: number; error?: string; asked?: string[] }
  /** What is left of the AI (ai_quota), and the company's use by person and day (admins). */
  aiQuota?: { month_used: number; month_limit: number; my_today: number; my_daily_limit: number | null }
  aiUsage?: { people: { name: string; month: number; today: number }[]; days: { day: string; captures: number }[] }
  /** Reputation: store_reputation rows and rapport_facts rows (by week). */
  reputation?: Row[]
  rapportFacts?: Row[]
  /** Pending visits of earlier days offered to resume, and the ones discarded. */
  resumable?: Row[]
  dismissed?: string[]
  /** Work totals per day and merchandiser (the daily_metrics view). */
  dailyMetrics?: Row[]
  /** Simulates a slow connection when loading a day. */
  workdayDelayMs?: number
  /** Answer photo uploads with this status (e.g. 503 down, 403 refused) instead of storing them. */
  photoStatus?: number
  /** Simulates a slow connection for photo uploads. */
  uploadDelayMs?: number
  /** Super admin: platform_companies rows, what was created, support sessions opened. */
  platform?: { companies: Row[]; created?: Row[]; sessions?: Row[]; snapshot?: Row }
  /** What a company admin sees in "Accesos de soporte". */
  supportLog?: Row[]
  /** Invitations by email: the admin's list, what was sent, and the link's side. */
  invite?: {
    list?: Row[]; sent?: boolean; created?: Row[]; resent?: string[]; canceled?: string[]
    preview?: Row; accepted?: Row[]; acceptError?: string; mine?: Row[]; signups?: Row[]; emailTaken?: boolean; noPerson?: boolean
    /** Times the app asked to email the inviting admin after accepting. */
    toldInviter?: number
  }
}
