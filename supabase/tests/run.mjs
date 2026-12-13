// Runs the migrations on Postgres (PGlite) and checks permissions with real users of every role.
// Usage: node supabase/tests/run.mjs
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { readFileSync, readdirSync } from 'node:fs';

const db = new PGlite({ extensions: { pg_trgm } });
const here = new URL('.', import.meta.url);
const migrations = new URL('../migrations/', import.meta.url);
await db.exec(readFileSync(new URL('stub_supabase.sql', here), 'utf8'));
for (const f of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(new URL(f, migrations), 'utf8'));
}

let passed = 0, failed = 0;
const U = {
  carla: '00000000-0000-7000-8000-000000000001', martin: '00000000-0000-7000-8000-000000000002',
  agus: '00000000-0000-7000-8000-000000000003', lucia: '00000000-0000-7000-8000-000000000004',
  beto: '00000000-0000-7000-8000-000000000005', intruder: '00000000-0000-7000-8000-000000000006',
  nora: '00000000-0000-7000-8000-000000000007', omar: '00000000-0000-7000-8000-000000000008',
  sara: '00000000-0000-7000-8000-000000000009',
};
const email = { nora: 'nora@example.com', omar: 'omar@example.com', agus: 'agus@example.com', sara: 'sara@example.com' };
const phone = { agus: '+5491155554521', martin: '+5491144441020', lucia: '+5491133330000', beto: '+5491122220000' };
for (const [k, id] of Object.entries(U)) await db.query('insert into auth.users (id, phone, email) values ($1, $2, $3)', [id, phone[k] ?? null, email[k] ?? null]);

async function as(who, sql, params = []) {
  const claims = JSON.stringify({ sub: U[who], phone: phone[who] ?? null, email: email[who] ?? null, role: 'authenticated' });
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${U[who]}', false), set_config('request.jwt.claims', '${claims}', false);`);
  try { return (await db.query(sql, params)).rows; }
  finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claims', '', false);`); }
}
async function asAnon(sql) {
  await db.exec('set role anon;');
  try { return (await db.query(sql)).rows; } finally { await db.exec('reset role;'); }
}
const sys = async (sql, params = []) => (await db.query(sql, params)).rows;
function check(name, cond) { cond ? passed++ : failed++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); }
async function expectError(name, fn, pattern) {
  try { await fn(); check(`${name} (should have failed)`, false); }
  catch (e) { check(`${name} → ${e.message}`, pattern ? pattern.test(e.message) : true); }
}
const pid = async who => (await sys(`select id from person where auth_user_id = $1`, [U[who]]))[0].id;

// ---- Platform setup: Panda and another company, each with an admin (done by a platform admin / service role)
const [{ id: panda }] = await sys(`insert into company (name, kind) values ('Panda', 'distributor') returning id`);
const [{ id: other }] = await sys(`insert into company (name, kind) values ('Distribuidora Sur', 'distributor') returning id`);
await sys(`insert into subscription (company_id, plan) values ($1, 'pilot'), ($2, 'free')`, [panda, other]);

await as('carla', `select complete_identity('30111222', 'Carla', 'López', '1990-01-01', '+5491100000001')`);
await as('beto', `select complete_identity('31222333', 'Beto', 'Ruiz', '1985-05-05', '+5491122220000')`);
await sys(`insert into membership (company_id, person_id, roles, status) values ($1, $2, '{admin}', 'active'), ($3, $4, '{admin,merchandiser}', 'active')`,
  [panda, await pid('carla'), other, await pid('beto')]);
const [{ id: north }] = await sys(`insert into team (company_id, name) values ($1, 'Norte') returning id`, [panda]);
const [{ id: south }] = await sys(`insert into team (company_id, name) values ($1, 'Sur') returning id`, [panda]);
const [{ id: endcap }] = await sys(`insert into display_type (company_id, name) values ($1, 'Puntera') returning id`, [panda]);
const [{ id: kits }] = await sys(`insert into work_metric (company_id, name, report_label) values ($1, 'Kits de bolsas', 'CUANTOS KIT DE BOLSAS ARME') returning id`, [panda]);
const [{ id: skyy }] = await sys(`insert into brand (company_id, name) values ($1, 'SKYY') returning id`, [panda]);

// ---- Identity and invitations
await expectError('Supervisor cannot search by DNI', () => as('martin', `select * from find_person_by_dni($1, '34567890')`, [panda]));
check('Admin searching an unknown DNI gets nothing', (await as('carla', `select * from find_person_by_dni($1, '34567890')`, [panda])).length === 0);
check('Lookup is logged with a hash, never the DNI', (await sys(`select count(*)::int n from dni_lookup where length(dni_hash) = 32`))[0].n === 1);

await as('carla', `select invite_person($1, '34567890', '{merchandiser}', $2, current_date, 'Agustín', 'Rezett', '+5491155554521')`, [panda, north]);
await as('carla', `select invite_person($1, '28441906', '{supervisor}', $2, current_date, 'Martín', 'Sosa', '+5491144441020')`, [panda, north]);
await as('carla', `select invite_person($1, '40111222', '{merchandiser}', $2, current_date, 'Lucía', 'Gómez', '+5491133330000')`, [panda, south]);

await expectError('Someone else cannot claim Agus’s DNI without his phone', () =>
  as('intruder', `select complete_identity('34567890', 'X', 'Y', null, '+5491100000000')`), /phone/);
await as('agus', `select complete_identity('34567890', 'Agustín', 'Rezett', '1995-04-12', '+5491155554521')`);
await as('martin', `select complete_identity('28441906', 'Martín', 'Sosa', null, '+5491144441020')`);
await as('lucia', `select complete_identity('40111222', 'Lucía', 'Gómez', null, '+5491133330000')`);
check('Agus claimed the person created by the invitation', (await sys(`select count(*)::int n from person_private where dni = '34567890'`))[0].n === 1);

const membershipOf = async who => (await sys(`select id from membership where person_id = $1 and company_id = $2`, [await pid(who), panda]))[0].id;
await expectError('Admin cannot accept an invitation for someone else', async () => {
  await as('carla', `update membership set status = 'active' where id = $1`, [await membershipOf('agus')]);
}, /invited person/);
for (const w of ['agus', 'martin', 'lucia']) await as(w, `select respond_invitation($1, true)`, [await membershipOf(w)]);
check('Three invitations accepted', (await sys(`select count(*)::int n from membership where company_id = $1 and status = 'active'`, [panda]))[0].n === 4);

check('Agus cannot read Martín’s private data', (await as('agus', `select * from person_private`)).length === 1);
check('Anonymous sees nothing', (await asAnon(`select * from person`).catch(() => [])).length === 0);
check('Beto (other company) cannot see Panda people', (await as('beto', `select first_name from person`)).every(r => r.first_name === 'Beto'));
check('Agus sees his company only', (await as('agus', `select name from company`)).map(r => r.name).join() === 'Panda');
check('Agus cannot see the subscription', (await as('agus', `select * from subscription`)).length === 0);
check('Carla (admin) sees the subscription', (await as('carla', `select * from subscription`)).length === 1);

// ---- Workday and visits
const agus = await pid('agus'), martin = await pid('martin');
const [{ id: s1 }] = await as('martin', `insert into store (company_id, customer_number, name, address, created_by, source)
  values ($1, '12345', 'Mas Ahorro', 'Tres Arroyos 762', $2, 'imported') returning id`, [panda, martin]);
const [{ id: w1 }] = await as('martin', `insert into workday (company_id, merchandiser_id, work_date) values ($1, $2, '2026-10-09') returning id`, [panda, agus]);
const v1 = '01926f00-0000-7000-8000-00000000a001';
await as('martin', `insert into visit (id, company_id, workday_id, merchandiser_id, work_date, store_id, added_by, task)
  values ($1, $2, $3, $4, '2000-01-01', $5, $4, 'Ordenar puntera')`, [v1, panda, w1, agus, s1]);
check('Visit copies the date from its workday (ignores the client value)', (await sys(`select work_date::text d from visit where id = $1`, [v1]))[0].d === '2026-10-09');
check('Agus cannot see the draft workday', (await as('agus', `select * from visit`)).length === 0);
await as('martin', `update workday set status = 'published' where id = $1`, [w1]);
check('Published: Agus sees his visit', (await as('agus', `select * from visit`)).length === 1);
check('Lucía (other team) cannot see Agus’s visit', (await as('lucia', `select * from visit`)).length === 0);
check('Beto (other company) cannot see the visit', (await as('beto', `select * from visit`)).length === 0);

// Agus adds his own address (offline: id comes from the phone)
const [{ id: s2 }] = await as('agus', `insert into store (company_id, address, created_by, source) values ($1, 'Cabildo 2280', $2, 'merchandiser') returning id`, [panda, agus]);
const v2 = '01926f00-0000-7000-8000-00000000a002';
await as('agus', `insert into visit (id, company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, $4, current_date, $5, $4)`, [v2, panda, w1, agus, s2]);
check('A visit Agus adds is marked as added by him', (await sys(`select added_by = $2 mine from visit where id = $1`, [v2, agus]))[0].mine === true);
await as('agus', `insert into visit (id, company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, $4, current_date, $5, $4) on conflict (id) do nothing`, [v2, panda, w1, agus, s2]);
check('Re-sending the same insert does not duplicate', (await sys(`select count(*)::int n from visit`))[0].n === 2);

await expectError('Agus cannot change the store of an assigned visit', () => as('agus', `update visit set store_id = $1 where id = $2`, [s2, v1]), /supervisor/);
await expectError('Invalid jump (pending → done)', () => as('agus', `update visit set work_status = 'done' where id = $1`, [v1]), /transition/);

// Visit work
await as('agus', `update visit set work_status = 'in_progress', arrived_at = now(), consent = 'with_objection', objection = 'Sin cartelería' where id = $1`, [v1]);
const p1 = '01926f00-0000-7000-8000-00000000f001', d1 = '01926f00-0000-7000-8000-00000000e001', p2 = '01926f00-0000-7000-8000-00000000f002';
await as('agus', `insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by, uploaded_at) values ($1, $2, $3, 'storefront', now(), 210000, 1400, 1050, $4, now())`, [p1, panda, v1, martin]);
const ph = (await sys(`select created_by = $2 mine, uploaded_at is null pending from photo where id = $1`, [p1, agus]))[0];
check('Photo belongs to the uploader and starts unconfirmed', ph.mine === true && ph.pending === true);
await as('agus', `insert into display (id, company_id, visit_id, display_type_id) values ($1, $2, $3, $4)`, [d1, panda, v1, endcap]);
check('Display without an after photo: not arranged', (await as('agus', `select arranged from display_status where id = $1`, [d1]))[0].arranged === false);
await as('agus', `insert into photo (id, company_id, visit_id, display_id, kind, taken_at, bytes, width, height, created_by) values ($1, $2, $3, $4, 'after', now(), 190000, 1400, 1050, $5)`, [p2, panda, v1, d1, agus]);
check('With an after photo: arranged (derived)', (await as('agus', `select arranged from display_status where id = $1`, [d1]))[0].arranged === true);
await expectError('Storefront photo with a display is rejected', () => as('agus', `insert into photo (id, company_id, visit_id, display_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, $3, 'storefront', now(), 1, 1, 1, $4)`, [panda, v1, d1, agus]));
await as('agus', `insert into visit_metric (company_id, visit_id, metric_id, quantity) values ($1, $2, $3, 2)`, [panda, v1, kits]);
await as('agus', `insert into visit_brand (company_id, visit_id, brand_id) values ($1, $2, $3)`, [panda, v1, skyy]);
await expectError('Supervisor cannot upload photos', () => as('martin', `insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), 1, 1, 1, $3)`, [panda, v1, martin]), /merchandiser/);
await expectError('Supervisor cannot record the work', () => as('martin', `update visit set notes = 'x' where id = $1`, [v1]), /merchandiser/);
await as('agus', `update visit set work_status = 'done', notes = 'Faltó SKYY' where id = $1`, [v1]);
check('Done: finished_at is stamped', (await sys(`select finished_at is not null f from visit where id = $1`, [v1]))[0].f === true);

// Cross-company isolation
await expectError('Beto cannot attach a photo to a Panda visit', () => as('beto', `insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), 1, 1, 1, $3)`, [other, v1, U.beto]));
await expectError('Not even the service role: the composite FK blocks crossing companies', () => sys(`insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), 1, 1, 1, $3)`, [other, v1, agus]), /foreign key/);

// Review
await expectError('Agus cannot approve his own visit', () => as('agus', `update visit set review_status = 'approved' where id = $1`, [v1]), /resubmit/);
await expectError('Requesting a fix without a comment', () => as('martin', `update visit set review_status = 'needs_fix' where id = $1`, [v1]), /comment/);
await as('martin', `insert into comment (company_id, visit_id, display_id, author_id, kind, body) values ($1, $2, $3, $4, 'fix_request', 'Falta la foto del antes')`, [panda, v1, d1, martin]);
await as('martin', `update visit set review_status = 'needs_fix' where id = $1`, [v1]);
await as('agus', `update visit set review_status = 'unreviewed' where id = $1`, [v1]);
check('Agus resubmits the fix', (await sys(`select review_status::text r from visit where id = $1`, [v1]))[0].r === 'unreviewed');
await as('martin', `update visit set review_status = 'approved' where id = $1`, [v1]);
check('Approved with reviewer and date', (await sys(`select reviewed_by = $2 r from visit where id = $1`, [v1, martin]))[0].r === true);
await expectError('An approved visit is locked', () => as('agus', `update visit set notes = 'otra' where id = $1`, [v1]), /approved/);
await expectError('Nor can photos be added to it', () => as('agus', `insert into photo (id, company_id, visit_id, display_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, $3, 'before', now(), 1, 1, 1, $4)`, [panda, v1, d1, agus]), /approved/);
await expectError('Nobody writes the history by hand', () => as('martin', `insert into visit_event (company_id, visit_id, kind) values ($1, $2, 'created')`, [panda, v1]));
const ev = await as('agus', `select kind::text, to_value from visit_event where visit_id = $1 order by id`, [v1]);
check(`Automatic history (${ev.map(e => e.to_value ?? e.kind).join(' → ')})`, ev.length === 6);

// Resume: v2 is still pending; Agus moves it to a new workday of his own
const [{ id: w2 }] = await as('agus', `insert into workday (company_id, merchandiser_id, work_date, status) values ($1, $2, '2026-10-10', 'published') returning id`, [panda, agus]);
const [{ resume_visit: v3 }] = await as('agus', `select resume_visit($1, $2)`, [v2, w2]);
const r = (await sys(`select v.work_date::text d, v.added_by = o.added_by same_author, v.resumed_from = $2 r from visit v join visit o on o.id = v.resumed_from where v.id = $1`, [v3, v2]))[0];
check('Resumed: new visit in the new workday, original author kept', r.r === true && r.d === '2026-10-10' && r.same_author === true);

// Views and search
const prog = await as('martin', `select * from daily_progress where work_date = '2026-10-09'`);
check(`Supervisor daily progress (${prog[0]?.total} visits, ${prog[0]?.visited} visited)`, prog.length === 1 && prog[0].total === 2 && prog[0].visited === 1);
check('Agus sees his progress; Lucía does not', (await as('agus', `select * from daily_progress`)).length === 2 && (await as('lucia', `select * from daily_progress`)).length === 0);
const found = await as('agus', `select name from store where private.normalize(coalesce(name, '') || ' ' || address || ' ' || coalesce(customer_number, '')) like '%' || private.normalize('mas ahórro') || '%'`);
check('Accent-insensitive store search', found.length === 1);

// ---- Stage 1: the merchandiser's day
const wOwn = (await as('agus', `select open_workday($1, '2026-10-12') id`, [panda]))[0].id;
check('open_workday returns the same workday twice', (await as('agus', `select open_workday($1, '2026-10-12') id`, [panda]))[0].id === wOwn);
check('Own workday is published and created by Agus', (await sys(`select status::text s, created_by = $2 mine from workday where id = $1`, [wOwn, agus])).every(r => r.s === 'published' && r.mine));
await as('martin', `insert into workday (company_id, merchandiser_id, work_date) values ($1, $2, '2026-10-20')`, [panda, agus]);
await expectError('Cannot open a day the supervisor is drafting', () => as('agus', `select open_workday($1, '2026-10-20')`, [panda]), /preparing/);

const va = (await as('agus', `select add_visit($1, p_address => 'Moldes 1365', p_name => 'Autoservicio Lili', p_display_types => $2) id`, [wOwn, [endcap, endcap]]))[0].id;
const vb = (await as('agus', `select add_visit($1, p_address => 'Vidal 2044') id`, [wOwn]))[0].id;
const order = await sys(`select id, sort_order from visit where workday_id = $1 order by sort_order`, [wOwn]);
check('Added addresses keep their order', order.map(r => r.id).join() === [va, vb].join() && order[1].sort_order === 1);
check('New store is the merchandiser’s, unverified', (await sys(`select s.source::text src, s.location_status::text loc from visit v join store s on s.id = v.store_id where v.id = $1`, [va]))[0].src === 'merchandiser');
check('Expected displays are created with the visit', (await sys(`select count(*)::int n from display where visit_id = $1`, [va]))[0].n === 2);
const sLili = (await sys(`select store_id from visit where id = $1`, [va]))[0].store_id;
check('Adding the same store twice returns the same visit', (await as('agus', `select add_visit($1, p_store => $2) id`, [wOwn, sLili]))[0].id === va);
await expectError('Beto cannot add to Agus’s workday', () => as('beto', `select add_visit($1, p_address => 'X 123')`, [wOwn]), /not found/);

check('Directory search ignores accents and case', (await as('agus', `select name from search_stores($1, 'MÁS ahorro')`, [panda])).some(r => r.name === 'Mas Ahorro'));
check('Directory search by customer number', (await as('agus', `select name from search_stores($1, '12345')`, [panda])).length === 1);
check('Another company’s directory is empty for Beto', (await as('beto', `select * from search_stores($1, 'mas')`, [panda])).length === 0);

await as('agus', `update visit set work_status = 'in_progress', arrived_at = now() where id = $1`, [va]);
await expectError('Cannot finish without the storefront photo', () => as('agus', `update visit set work_status = 'closed', consent = 'closed' where id = $1`, [va]), /storefront/);
await as('agus', `insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), 180000, 1400, 1050, $3)`, [panda, va, agus]);
await expectError('Cannot finish as done without consent', () => as('agus', `update visit set work_status = 'done' where id = $1`, [va]), /consent/);
await as('agus', `update visit set work_status = 'closed', consent = 'closed' where id = $1`, [va]);
check('Closed with the storefront photo', (await sys(`select work_status::text s from visit where id = $1`, [va]))[0].s === 'closed');

const resumable = await as('agus', `select * from resumable_visits($1, '2026-10-13')`, [panda]);
check(`Resumable: pending and closed from earlier days (${resumable.length})`, resumable.some(r => r.visit_id === va && r.pending_displays === 2) && resumable.some(r => r.visit_id === vb));
const wNext = (await as('agus', `select open_workday($1, '2026-10-13') id`, [panda]))[0].id;
await as('agus', `select add_visit($1, p_address => 'Monroe 2650') id`, [wNext]);
const vr = (await as('agus', `select resume_visit($1, $2) id`, [va, wNext]))[0].id;
check('Resumed visit goes to the end of the day', (await sys(`select sort_order from visit where id = $1`, [vr]))[0].sort_order === 1);
check('A resumed visit is not offered again', !(await as('agus', `select visit_id from resumable_visits($1, '2026-10-14')`, [panda])).some(r => r.visit_id === va));
check('Lucía cannot list Agus’s resumable visits', (await as('lucia', `select * from resumable_visits($1, '2026-10-14')`, [panda])).length === 0);
check('Lucía cannot dismiss Agus’s pending visits', (await as('lucia', `select dismiss_resumable($1) n`, [[vb]]))[0].n === 0);
check('Agus dismisses a pending visit: it is not offered again', (await as('agus', `select dismiss_resumable($1) n`, [[vb]]))[0].n === 1
  && !(await as('agus', `select visit_id from resumable_visits($1, '2026-10-14')`, [panda])).some(r => r.visit_id === vb));
check('…and stays in its day as it was', (await sys(`select work_status::text s from visit where id = $1`, [vb]))[0].s === 'pending');
const vStale = (await as('agus', `select add_visit($1, p_address => 'Cabildo 2280') id`, [wOwn]))[0].id
check('A pending visit is offered…', (await as('agus', `select visit_id from resumable_visits($1, '2026-10-14')`, [panda])).some(r => r.visit_id === vStale))
const staleStore = (await sys(`select store_id from visit where id = $1`, [vStale]))[0].store_id
const vFresh = (await as('agus', `select add_visit($1, p_store => $2) id`, [wNext, staleStore]))[0].id
const sameStore = (await sys(`select (select store_id from visit where id = $1) = (select store_id from visit where id = $2) same`, [vStale, vFresh]))[0].same
check('…until the same store has a newer visit of mine', sameStore && !(await as('agus', `select visit_id from resumable_visits($1, '2026-10-14')`, [panda])).some(r => r.visit_id === vStale))
{
  // A visit the supervisor already approved is not offered, and dismissing the rest skips it (it is locked).
  const vOk = (await as('agus', `select add_visit($1, p_address => 'Ciudad de la Paz 353') id`, [wOwn]))[0].id
  const vLeft = (await as('agus', `select add_visit($1, p_address => 'Ciudad de la Paz 561') id`, [wOwn]))[0].id
  // As in production: a closed visit the supervisor approved (set directly, past the review flow's guards).
  await sys(`set session_replication_role = replica`)
  await sys(`update visit set work_status = 'closed', consent = 'closed', finished_at = now(), review_status = 'approved', reviewed_at = now() where id = $1`, [vOk])
  await sys(`set session_replication_role = origin`)
  const offered = (await as('agus', `select visit_id from resumable_visits($1, '2026-10-14')`, [panda])).map((r) => r.visit_id)
  check('An approved visit is not offered to resume', !offered.includes(vOk) && offered.includes(vLeft))
  check('Dismissing with an approved one among them does not fail: the rest are dismissed', (await as('agus', `select dismiss_resumable($1) n`, [[vOk, vLeft]]))[0].n === 1)
}
check('Only the last 7 days are offered', (await as('agus', `select visit_id from resumable_visits($1, '2026-12-01')`, [panda])).length === 0);

// ---- The storefront photo decides whether the visit started
const vs = (await as('agus', `select add_visit($1, p_address => 'Gorostiaga 1801') id`, [wNext]))[0].id;
const visitState = async () => (await sys(`select work_status::text s, arrived_at is not null arrived, consent::text c, finished_at is not null f from visit where id = $1`, [vs]))[0];
const storefront = async () => (await as('agus', `insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), 180000, 1400, 1050, $3) returning id`, [panda, vs, agus]))[0].id;
const sf1 = await storefront();
check('A storefront photo still uploading does not start the visit', (await visitState()).s === 'pending');
await sys(`update photo set uploaded_at = now() where id = $1`, [sf1]); // the Edge Function confirms the file
let st = await visitState();
check('Uploaded storefront photo: the visit is in progress with its arrival', st.s === 'in_progress' && st.arrived);
const sf2 = await storefront();
await as('agus', `update photo set deleted_at = now() where id = $1`, [sf1]);
check('Deleting one of two storefront photos keeps it in progress', (await visitState()).s === 'in_progress');
await as('agus', `update visit set consent = 'yes', work_status = 'done' where id = $1`, [vs]);
await expectError('A merchandiser still cannot jump from done to pending', () => as('agus', `update visit set work_status = 'pending' where id = $1`, [vs]), /transition/);
await as('agus', `update photo set deleted_at = now() where id = $1`, [sf2]);
st = await visitState();
check('Deleting the last storefront photo of a finished visit: back to pending, clean', st.s === 'pending' && !st.arrived && st.c === null && !st.f);
const sf3 = await storefront();
await sys(`update photo set uploaded_at = now() where id = $1`, [sf3]);
await as('agus', `update visit set consent = 'refused', work_status = 'refused' where id = $1`, [vs]);
await as('agus', `update visit set work_status = 'in_progress' where id = $1`, [vs]);
st = await visitState();
check('A not-authorized visit can be undone: back to in progress, not finished', st.s === 'in_progress' && !st.f);
await as('agus', `update visit set work_status = 'refused' where id = $1`, [vs]);
await as('agus', `update photo set deleted_at = now() where id = $1`, [sf3]);
check('Also from refused', (await visitState()).s === 'pending');

// ---- Removing a stop from the day
const vAssigned = (await as('martin', `insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, '2000-01-01', $4, $5) returning id`, [panda, wNext, agus, s1, martin]))[0].id;
await expectError('Agus cannot remove a stop the supervisor assigned', () => as('agus', `update visit set deleted_at = now() where id = $1`, [vAssigned]), /supervisor/);
await as('agus', `update visit set deleted_at = now() where id = $1`, [vs]);
check('Agus removes a stop he added', (await sys(`select deleted_at is not null d from visit where id = $1`, [vs]))[0].d === true);
await as('agus', `update visit set deleted_at = now() where id = $1`, [vr]);
check('Removing a resumed stop makes the original resumable again', (await as('agus', `select visit_id from resumable_visits($1, '2026-10-14')`, [panda])).some(r => r.visit_id === va));
await as('martin', `update visit set deleted_at = now() where id = $1`, [vAssigned]);
check('The supervisor removes the assigned stop', (await sys(`select deleted_at is not null d from visit where id = $1`, [vAssigned]))[0].d === true);

// ---- Stage 3 · Supervisor: assign, publish, team day, review and corrections
const fri = '2026-10-16'
const luciaId = await pid('lucia')
const wFri = (await as('martin', `select plan_workday($1, $2, $3) id`, [panda, agus, fri]))[0].id
check('Supervisor plans a draft for Agus', (await sys(`select status::text s, created_by = $2 mine from workday where id = $1`, [wFri, martin]))[0].s === 'draft')
check('plan_workday twice returns the same draft', (await as('martin', `select plan_workday($1, $2, $3) id`, [panda, agus, fri]))[0].id === wFri)
check('Agus does not see the draft', (await as('agus', `select id from workday where id = $1`, [wFri])).length === 0)
await expectError('Agus opening that day is told the supervisor is preparing it', () => as('agus', `select open_workday($1, $2)`, [panda, fri]), /preparing/)
await expectError('Martín cannot plan for Lucía (another team)', () => as('martin', `select plan_workday($1, $2, $3)`, [panda, luciaId, fri]))
const vAssign = (await as('martin', `select add_visit($1, p_store => $2, p_task => 'Ordenar puntera', p_display_types => $3) id`, [wFri, s1, [endcap, endcap]]))[0].id
await as('martin', `select add_visit($1, p_address => 'Echeverría 1580') id`, [wFri])
check('Assigned stop: source, author, task and indicated displays', (await sys(`select v.source::text s, v.added_by = $2 by, v.task, (select count(*)::int from display d where d.visit_id = v.id and d.source = 'assigned') n from visit v where v.id = $1`, [vAssign, martin]))[0].n === 2)
await as('martin', `update workday set status = 'published' where id = $1`, [wFri])
check('Published: Agus sees the day and its 2 stops', (await as('agus', `select id from visit where workday_id = $1`, [wFri])).length === 2)
const vExtra = (await as('agus', `select add_visit($1, p_address => 'Moldes 1365') id`, [wFri]))[0].id
check('A stop Agus adds to an assigned day shows as his', (await as('martin', `select source::text s, added_by = $2 mine from visit where id = $1`, [vExtra, agus]))[0].mine === true)

const wSat = (await as('martin', `select plan_workday($1, $2, '2026-10-17') id`, [panda, agus]))[0].id
check('Copy a day: all its stops', (await as('martin', `select copy_workday($1, $2) n`, [wFri, wSat]))[0].n === 3)
check('Copy again adds nothing', (await as('martin', `select copy_workday($1, $2) n`, [wFri, wSat]))[0].n === 0)
check('Copied stops keep task and indicated displays', (await sys(`select count(*)::int n from display d join visit v on v.id = d.visit_id where v.workday_id = $1`, [wSat]))[0].n === 2)
check('Supervisor lists Agus’s pending stops', (await as('martin', `select * from merchandiser_pending($1, $2, '2026-10-18')`, [panda, agus])).length > 0)
check('Lucía cannot list Agus’s pending stops', (await as('lucia', `select * from merchandiser_pending($1, $2, '2026-10-18')`, [panda, agus])).length === 0)
const supPending = (await as('martin', `select visit_id from merchandiser_pending($1, $2, '2026-10-18')`, [panda, agus])).map(r => r.visit_id)
const agusPending = (await as('agus', `select visit_id from resumable_visits($1, '2026-10-18')`, [panda])).map(r => r.visit_id)
const drafted = (await sys(`select v.id from visit v join workday w on w.id = v.workday_id where w.status = 'draft' and v.merchandiser_id = $1`, [agus])).map(r => r.id)
check(`The supervisor offers only what Agus could resume, never stops of a draft day (${supPending.length} of ${agusPending.length})`,
  supPending.length > 0 && supPending.every(id => agusPending.includes(id)) && !supPending.some(id => drafted.includes(id)))
check('…and nothing older than 7 days', (await as('martin', `select * from merchandiser_pending($1, $2, '2026-12-01')`, [panda, agus])).length === 0)

await as('agus', `select report_sync($1, 7, 0, 2, now() - interval '10 minutes')`, [panda])
await as('agus', `select report_sync($1, 3, 1, 1, null)`, [panda])
check('Sync report keeps the last numbers', (await as('martin', `select pending, failed from sync_report where person_id = $1`, [agus]))[0]?.pending === 3)
check('Lucía and Beto do not see Agus’s sync', (await as('lucia', `select * from sync_report where person_id = $1`, [agus])).length === 0 && (await as('beto', `select * from sync_report`)).length === 0)
await as('beto', `select report_sync($1, 9, 9, 9, null)`, [panda])
check('Reporting for a company where you do not work saves nothing', (await sys(`select count(*)::int n from sync_report where person_id = $1`, [U.beto]))[0].n === 0)

// Agus works the assigned stop and finishes it
await as('agus', `insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), 1, 1, 1, $3)`, [panda, vAssign, agus])
await as('agus', `update visit set work_status = 'in_progress', consent = 'yes' where id = $1`, [vAssign])
await as('agus', `update visit set work_status = 'done' where id = $1`, [vAssign])
let team = await as('martin', `select * from team_day($1, $2)`, [panda, fri])
let agusRow = team.find(r => r.person_id === agus)
check(`Team day: Agus 1 of 3 visited, 1 to review, sync 3 (${JSON.stringify({ t: agusRow?.total, v: agusRow?.visited, r: agusRow?.to_review, s: agusRow?.sync_pending })})`, agusRow?.total === 3 && agusRow.visited === 1 && agusRow.to_review === 1 && agusRow.sync_pending === 3 && agusRow.last_activity_at !== null)
check('Team day does not show Lucía to Martín', !team.some(r => r.first_name === 'Lucía'))
check('Lucía’s team day only has herself', (await as('lucia', `select * from team_day($1, $2)`, [panda, fri])).every(r => r.first_name === 'Lucía'))

await expectError('A fix request needs a comment', () => as('martin', `select request_fix($1, '  ')`, [vAssign]), /comment/)
await expectError('Lucía cannot ask for a fix on Agus’s visit', () => as('lucia', `select request_fix($1, 'x')`, [vAssign]))
const dFix = (await sys(`select id from display where visit_id = $1 order by sort_order limit 1`, [vAssign]))[0].id
await as('martin', `select request_fix($1, 'Falta el después de la puntera', $2)`, [vAssign, dFix])
check('Fix requested with its comment on the display', (await sys(`select v.review_status::text r, (select display_id = $2 from comment c where c.visit_id = v.id and c.kind = 'fix_request') d from visit v where v.id = $1`, [vAssign, dFix]))[0].d === true)
await as('agus', `insert into comment (company_id, visit_id, author_id, kind, body) values ($1, $2, $3, 'reply', 'Ahora la saco')`, [panda, vAssign, agus])
await as('agus', `update visit set review_status = 'unreviewed' where id = $1`, [vAssign])
team = await as('martin', `select * from team_day($1, $2)`, [panda, fri])
check('The resubmitted fix is back in the supervisor’s queue', team.find(r => r.person_id === agus)?.to_review === 1)
await as('martin', `update visit set review_status = 'approved' where id = $1`, [vAssign])
check('Approved', (await sys(`select review_status::text r from visit where id = $1`, [vAssign]))[0].r === 'approved')
check('The conversation is visible to both, not to Lucía', (await as('agus', `select * from comment where visit_id = $1`, [vAssign])).length === 2 && (await as('lucia', `select * from comment where visit_id = $1`, [vAssign])).length === 0)

// ---- Stage 4 · Import: match against the directory, then one transaction
const thu = '2026-10-22'
const s19008 = (await sys(`insert into store (company_id, customer_number, name, address) values ($1, '19008', 'Maxi Olazábal', 'Olazábal 1550') returning id`, [panda]))[0].id
const matched = await as('martin', `select * from match_stores($1, $2)`, [panda, JSON.stringify([{ customer_number: '19008', address: 'Olazabal 155O' }, { address: 'OLAZÁBAL  1550' }, { address: 'Cabildo 2245' }])])
check('Match by customer number even with another address, then by address', matched.length === 2 && matched[0].idx === 0 && matched[0].matched_by === 'customer' && matched[1].idx === 1 && matched[1].matched_by === 'address')
check('Another company matches nothing in Panda', (await as('beto', `select * from match_stores($1, $2)`, [panda, JSON.stringify([{ customer_number: '19008' }])])).length === 0)
const rows = [
  { merchandiser: agus, customer_number: '19008', address: 'Olazabal 155O', task: 'Armar isla' },
  { merchandiser: agus, customer_number: '20990', name: 'Kiosco Cabildo', address: 'Cabildo 2245', area: 'Belgrano', lat: -34.56, lng: -58.45, location_status: 'verified' },
  { merchandiser: agus, address: 'cabildo 2245' },
  { merchandiser: agus, address: 'Ciudad de la Paz 1700' },
]
const fmt = { name: 'Panda diaria', signature: 'cliente|razon social|domicilio|repositor', mapping: { columns: ['customer_number', 'name', 'address', 'merchandiser'], hasHeader: true } }
await expectError('A merchandiser cannot import', () => as('lucia', `select import_workdays($1, $2, $3)`, [panda, thu, JSON.stringify(rows)]), /supervisors/)
await expectError('Importing for someone of another team fails as a whole', () => as('martin', `select import_workdays($1, $2, $3, $4)`, [panda, thu, JSON.stringify([{ merchandiser: agus, address: 'Atómica 100' }, { merchandiser: luciaId, address: 'Atómica 200' }]), fmt]))
check('…and leaves nothing created: no store, no workday, no format', (await sys(`select (select count(*)::int from store where address like 'Atómica%') s, (select count(*)::int from workday where work_date = $1) w, (select count(*)::int from import_format) f`, [thu]))[0].s + (await sys(`select count(*)::int n from workday where work_date = $1`, [thu]))[0].n + (await sys(`select count(*)::int n from import_format`))[0].n === 0)
const result = (await as('martin', `select import_workdays($1, $2, $3, $4) r`, [panda, thu, JSON.stringify(rows), fmt]))[0].r
check(`Import: 1 draft, 3 visits, 2 new stores (${JSON.stringify(result)})`, result.workdays === 1 && result.visits === 3 && result.stores === 2)
const wThu = (await sys(`select id, status::text s from workday where work_date = $1 and merchandiser_id = $2`, [thu, agus]))[0]
check('The imported day is a draft Agus does not see yet', wThu.s === 'draft' && (await as('agus', `select id from workday where id = $1`, [wThu.id])).length === 0)
check('Recognised store keeps its address; the task is on the visit', (await sys(`select s.address, v.task, v.source::text src from visit v join store s on s.id = v.store_id where v.workday_id = $1 and s.id = $2`, [wThu.id, s19008]))[0]?.task === 'Armar isla')
const newStores = await sys(`select address, source::text src, location_status::text loc, customer_number cn from store where address in ('Cabildo 2245', 'Ciudad de la Paz 1700') order by address`)
check('New stores: imported, located or left to verify', newStores.length === 2 && newStores.every(s => s.src === 'imported') && newStores[0].loc === 'verified' && newStores[1].loc === 'unverified')
check('Importing the same file again adds nothing', (await as('martin', `select import_workdays($1, $2, $3) r`, [panda, thu, JSON.stringify(rows)]))[0].r.visits === 0)
check('The format is saved for the company', (await as('martin', `select name from import_format where signature = $1`, [fmt.signature]))[0]?.name === 'Panda diaria')
check('Merchandisers and other companies do not see formats', (await as('agus', `select * from import_format`)).length === 0 && (await as('beto', `select * from import_format`)).length === 0)
await as('martin', `select import_workdays($1, $2, $3, $4)`, [panda, thu, JSON.stringify(rows.slice(0, 1)), { ...fmt, name: 'Panda viernes' }])
check('Saving the same columns again renames, never duplicates', (await sys(`select count(*)::int n, max(name) name from import_format`))[0].n === 1 && (await sys(`select name from import_format`))[0].name === 'Panda viernes')
const fid = (await sys(`select id from import_format limit 1`))[0].id
await as('carla', `update import_format set name = 'Panda semanal' where id = $1`, [fid])
check('Admin renames a saved format', (await sys(`select name from import_format where id = $1`, [fid]))[0].name === 'Panda semanal')
await expectError('A row without store or address is refused', () => as('martin', `select import_workdays($1, $2, $3)`, [panda, thu, JSON.stringify([{ merchandiser: agus, name: 'Sin dirección' }])]), /address/)

// ---- Stage 5 · Admin: people and teams
const people = await as('carla', `select * from company_people($1)`, [panda])
const agusRow5 = people.find(r => r.person_id === agus)
check(`Admin lists the company's people with role, team, state and last activity (${people.length})`, people.length >= 4 && agusRow5?.status === 'active' && agusRow5.team_id === north && agusRow5.phone_last4 === '4521' && agusRow5.last_activity_at !== null)
await expectError('A supervisor cannot list people', () => as('martin', `select * from company_people($1)`, [panda]), /admin/)
await expectError('Another company cannot list Panda’s people', () => as('beto', `select * from company_people($1)`, [panda]), /admin/)
const agusM = (await sys(`select id from membership where company_id = $1 and person_id = $2`, [panda, agus]))[0].id
await as('carla', `update membership set status = 'disabled' where id = $1`, [agusM])
check('Admin deactivates someone: they lose access', (await as('agus', `select id from workday where company_id = $1`, [panda])).length === 0)
await as('carla', `update membership set status = 'active' where id = $1`, [agusM])
check('…and brings them back without a new invitation', (await sys(`select status::text s from membership where id = $1`, [agusM]))[0].s === 'active')
await as('carla', `update membership set roles = '{merchandiser,supervisor}', team_id = $2 where id = $1`, [agusM, north])
check('Admin changes roles and team', (await sys(`select roles::text r from membership where id = $1`, [agusM]))[0].r === '{merchandiser,supervisor}')
await as('carla', `update membership set roles = '{merchandiser}' where id = $1`, [agusM])
const sofiM = await as('carla', `select invite_person($1, '41207553', '{merchandiser}', $2, current_date, 'Sofía', 'Benítez', '+5491166667777') id`, [panda, north])
await expectError('Admin cannot accept an invitation for someone', () => as('carla', `update membership set status = 'active' where id = $1`, [sofiM[0].id]), /invited person/)
await as('carla', `update membership set status = 'declined' where id = $1`, [sofiM[0].id])
check('Admin cancels a pending invitation', (await sys(`select status::text s from membership where id = $1`, [sofiM[0].id]))[0].s === 'declined')
await expectError('A cancelled invitation cannot be turned active by the admin either', () => as('carla', `update membership set status = 'active' where id = $1`, [sofiM[0].id]), /invited person/)
await expectError('A supervisor cannot change memberships', () => as('martin', `update membership set roles = '{admin}' where id = $1 returning id`, [agusM]).then(r => { if (!r.length) throw new Error('no rows: denied by RLS') }), /denied|RLS/)
const west = (await as('carla', `insert into team (company_id, name, areas) values ($1, 'Oeste', 'Liniers, Mataderos') returning id`, [panda]))[0].id
await as('carla', `update team set name = 'Equipo Oeste' where id = $1`, [west])
check('Admin creates and renames a team', (await sys(`select name from team where id = $1`, [west]))[0].name === 'Equipo Oeste')
await expectError('A supervisor cannot create teams', () => as('martin', `insert into team (company_id, name) values ($1, 'Mío')`, [panda]))

// ---- Stage 5 · Admin: catalogs (deactivated, never deleted: past visits keep their names)
const aperol = (await as('carla', `insert into brand (company_id, name, group_name) values ($1, 'Aperol', 'Grupo Campari') returning id`, [panda]))[0].id
await as('carla', `update brand set active = false where id = $1`, [aperol])
check('Admin adds and deactivates a brand', (await as('agus', `select active from brand where id = $1`, [aperol]))[0]?.active === false)
await expectError('Catalog items are not deleted', () => as('carla', `delete from brand where id = $1`, [aperol]))
await expectError('A supervisor cannot edit catalogs', () => as('martin', `insert into work_metric (company_id, name) values ($1, 'Otra cosa')`, [panda]))
await expectError('Names are unique per company', () => as('carla', `insert into display_type (company_id, name) values ($1, 'Puntera')`, [panda]), /unique|duplicate/)
check('Another company does not see Panda’s catalogs', (await as('beto', `select * from brand where company_id = $1`, [panda])).length === 0)

// ---- Stage 5 · Admin: company and plan
const usage = (await as('carla', `select * from company_usage($1)`, [panda]))[0]
check(`Usage: active people, photos, visits this month, stores (${JSON.stringify(usage)})`, usage.active_people >= 4 && usage.photos >= 1 && Number(usage.photo_bytes) >= 1 && usage.stores >= 2)
await expectError('A supervisor cannot see usage', () => as('martin', `select * from company_usage($1)`, [panda]), /admin/)
await as('carla', `update company set geocoding_scope = 'argentina', photo_retention_months = 24, show_whatsapp = false where id = $1`, [panda])
check('Admin changes address search, photo retention and WhatsApp', (await sys(`select geocoding_scope::text g, photo_retention_months m, show_whatsapp w from company where id = $1`, [panda]))[0].m === 24)
await sys(`update company set geocoding_scope = 'caba', show_whatsapp = true where id = $1`, [panda])
check('Messages per display are off by default', (await sys(`select messages_per_display m from company where id = $1`, [panda]))[0].m === false)
await as('carla', `update company set messages_per_display = true where id = $1`, [panda])
check('Admin turns on one ANTES / DESPUÉS per display', (await as('agus', `select messages_per_display m from company where id = $1`, [panda]))[0]?.m === true)
await as('martin', `update company set messages_per_display = false where id = $1`, [panda])
check('…a supervisor cannot turn it off', (await sys(`select messages_per_display m from company where id = $1`, [panda]))[0].m === true)
await sys(`update company set messages_per_display = false where id = $1`, [panda])
check('ANTES and DESPUÉS go one per visit by default', JSON.stringify(await sys(`select messages_before b, messages_after a from company where id = $1`, [panda])) === '[{"b":"visit","a":"visit"}]')
await as('carla', `update company set messages_before = 'visit', messages_after = 'type' where id = $1`, [panda])
check('Admin sends the DESPUÉS one per kind of display, the ANTES one per visit', (await as('lucia', `select company_catalogs($1) -> 'company' c`, [panda]))[0]?.c?.messages_after === 'type')
await as('martin', `update company set messages_after = 'visit' where id = $1`, [panda])
check('…a supervisor cannot change it', (await sys(`select messages_after a from company where id = $1`, [panda]))[0].a === 'type')
await expectError('Only the three ways', () => sys(`update company set messages_before = 'brand' where id = $1`, [panda]))
await sys(`update company set messages_after = 'visit' where id = $1`, [panda])
await expectError('The company kind is not editable by the admin', () => as('carla', `update company set kind = 'brand' where id = $1`, [panda]))
check('Admin reads the plan; the subscription is not editable from the app', (await as('carla', `select plan::text p from subscription where company_id = $1`, [panda]))[0]?.p === 'pilot')
await expectError('…not even by its admin', () => as('carla', `update subscription set plan = 'team' where company_id = $1`, [panda]))

// ---- Stage 5 · Directory: list, counts, merge duplicates
const dir = await as('martin', `select * from store_directory($1, 'olazabal')`, [panda])
check(`Directory search by name or address, with total (${dir.length})`, dir.length >= 1 && Number(dir[0].total) === dir.length && dir[0].address === 'Olazábal 1550')
const withVisit = (await as('martin', `select * from store_directory($1, 'echeverria')`, [panda]))[0]
check('Directory row carries the last visit of my team', withVisit?.last_visit_date !== null && withVisit?.last_merchandiser === 'Agustín')
const counts = (await as('martin', `select * from store_directory_counts($1)`, [panda]))[0]
check(`Directory counts and areas (${JSON.stringify(counts)})`, counts.total >= 5 && counts.unverified >= 1 && Array.isArray(counts.areas))
const carried = (await sys(`select s.id, s.address, (select count(*)::int from visit x where x.store_id = s.id and x.deleted_at is null and x.work_date >= current_date - 30) n from visit v join store s on s.id = v.store_id where v.id = $1`, [v2]))[0]
const carriedRow = (await as('martin', `select * from store_directory($1)`, [panda])).find(r => r.id === carried.id)
check(`A pending visit resumed later counts once in the directory (${carriedRow?.visits_30d} of ${carried.n} rows)`, carriedRow?.visits_30d === Math.max(carried.n - 1, 0))
// Archiving: out of the directory and the searches, back when restored
const lili = (await as('martin', `select * from store_directory($1, 'mas ahorro')`, [panda]))[0]
await expectError('A merchandiser cannot archive a store', async () => {
  const r = await as('agus', `update store set deleted_at = now() where id = $1 returning id`, [lili.id])
  if (!r.length) throw new Error('no rows: denied')
})
await as('martin', `update store set deleted_at = now() where id = $1`, [lili.id])
check('An archived store leaves the directory and the searches', !(await as('martin', `select id from store_directory($1)`, [panda])).some(r => r.id === lili.id)
  && !(await as('agus', `select name from search_stores($1, 'mas ahorro')`, [panda])).length)
check('…and is listed under Archivados', (await as('martin', `select id from store_directory($1, null, 'archived')`, [panda])).some(r => r.id === lili.id))
await as('martin', `update store set deleted_at = null where id = $1`, [lili.id])
check('Restored, it is back in the directory', (await as('martin', `select id from store_directory($1)`, [panda])).some(r => r.id === lili.id))
// Stores are saved tidy, however they come in
const tidy = (await sys(`select private.tidy_text($1) a, private.tidy_text($2) b, private.tidy_text($3) c, private.tidy_text($4) d, private.tidy_text($5) e`,
  ['  MANUELA   PEDRAZA 3526 ', 'SOLDADO DE LA INDEPENDENCIA 1065', 'almacen la esquina s.r.l.', "AV. O'HIGGINS 2001 4B", 'PASAJE JUAN XXIII']))[0]
check(`Tidy text (${JSON.stringify(tidy)})`, tidy.a === 'Manuela Pedraza 3526' && tidy.b === 'Soldado de la Independencia 1065'
  && tidy.c === 'Almacen La Esquina S.R.L.' && tidy.d === "Av. O'Higgins 2001 4B" && tidy.e === 'Pasaje Juan XXIII')
const future = (await sys(`select ((now() at time zone 'America/Argentina/Buenos_Aires')::date + 37)::text d`))[0].d
const wFut = (await as('agus', `select open_workday($1, $2) id`, [panda, future]))[0].id
const vTidy = (await as('agus', `select add_visit($1, p_address => 'MANUELA PEDRAZA 3526', p_area => 'COGHLAN', p_customer_number => '9755') id`, [wFut]))[0].id
const tidyStore = (await sys(`select s.id, s.address, s.area, s.customer_number from store s join visit v on v.store_id = s.id where v.id = $1`, [vTidy]))[0]
check(`A store added by the merchandiser is saved tidy (${tidyStore.address}; ${tidyStore.area})`, tidyStore.address === 'Manuela Pedraza 3526' && tidyStore.area === 'Coghlan' && tidyStore.customer_number === '9755')
await as('martin', `update store set address = 'CIUDAD DE LA PAZ 2001' where id = $1`, [tidyStore.id])
check('…and edited from the directory too', (await sys(`select address from store where id = $1`, [tidyStore.id]))[0].address === 'Ciudad de la Paz 2001')
// Archiving takes the store out of the open days; the past stays
const vPast = (await as('agus', `select add_visit($1, p_store => $2) id`, [wOwn, tidyStore.id]))[0].id
check('Before archiving, the supervisor sees how many open stops it has', (await as('martin', `select store_open_stops_count($1) n`, [tidyStore.id]))[0].n === 1
  && (await as('agus', `select store_open_stops_count($1) n`, [tidyStore.id]))[0].n === 0)
await as('martin', `update store set deleted_at = now() where id = $1`, [tidyStore.id])
const after = await sys(`select id, deleted_at is not null gone from visit where id in ($1, $2)`, [vTidy, vPast])
check('Archiving removes its pending stop from an open day, not the past one', after.find(r => r.id === vTidy)?.gone === true && after.find(r => r.id === vPast)?.gone === false)
await expectError('No new stop for an archived store', () => as('agus', `select add_visit($1, p_store => $2)`, [wFut, tidyStore.id]), /archived/)
// Removing: only archived stores, only supervisors and admins; the history stays
await expectError('A merchandiser cannot remove a store', () => as('agus', `select remove_store($1)`, [tidyStore.id]), /supervisors and admins/)
await expectError('A store in use cannot be removed', () => as('martin', `select remove_store($1)`, [lili.id]), /archived/)
await as('martin', `select remove_store($1)`, [tidyStore.id])
check('A removed store leaves Archivados', !(await as('martin', `select id from store_directory($1, null, 'archived')`, [panda])).some(r => r.id === tidyStore.id))
await expectError('…and cannot come back', () => as('martin', `update store set deleted_at = null where id = $1`, [tidyStore.id]), /removed/)
check('Its visits stay in the history, with the address', (await as('martin', `select s.address from visit v join store s on s.id = v.store_id where v.id = $1`, [vPast]))[0]?.address === 'Ciudad de la Paz 2001')
// Capture with AI: usage is added up per month, only by the server
await sys(`select record_ai_usage($1, 3)`, [panda])
const [{ record_ai_usage: nCaptures }] = await sys(`select record_ai_usage($1, 2)`, [panda])
const aiRow = (await as('carla', `select captures, cost_usd_thousandths c from ai_usage where company_id = $1`, [panda]))[0]
check(`AI captures add up in the month (${nCaptures} captures, ${aiRow?.c} thousandths)`, nCaptures === 2 && aiRow?.captures === 2 && aiRow?.c === 5)
await expectError('The app cannot record AI usage', () => as('carla', `select record_ai_usage($1, 1)`, [panda]))
// Reputation: the merchandiser rates how they were received; everyone in the company sees
// the store's numbers (never who rated); the dashboard follows RLS.
const vbStore = (await sys(`select store_id from visit where id = $1`, [vb]))[0].store_id
await as('agus', `update visit set rapport = 'restricted' where id = $1`, [vb])
check('The merchandiser marks how the buyer received them', (await sys(`select rapport::text r from visit where id = $1`, [vb]))[0].r === 'restricted')
await expectError('The supervisor cannot change that rating', () => as('martin', `update visit set rapport = 'welcoming' where id = $1`, [vb]), /merchandiser records/)
check('A refused visit without a rating counts as unwilling; other visits without one do not count', (await sys(`select private.rapport_points(null, 'refused') a, private.rapport_points(null, 'yes') b, private.rapport_points('welcoming', 'refused') c`))[0].a === 0
  && (await sys(`select private.rapport_points(null, 'yes') b`))[0].b === null && (await sys(`select private.rapport_points('welcoming', 'refused') c`))[0].c === 3)
const repLucia = (await as('lucia', `select * from store_reputation($1, $2)`, [panda, [vbStore]]))[0]
check(`Anyone in the company sees the store's reputation, only numbers (${JSON.stringify(repLucia)})`, Number(repLucia?.score) === 2 && repLucia?.rated === 1 && !('merchandiser_id' in (repLucia ?? {})))
check('Another company sees no reputation', (await as('beto', `select * from store_reputation($1, $2)`, [panda, [vbStore]])).length === 0)
const facts = await as('martin', `select * from rapport_facts($1, '2026-01-01', '2026-12-31')`, [panda])
check(`The supervisor's dashboard has the team's ratings (${facts.length} rows)`, facts.some(f => f.store_id === vbStore && f.rapport === 'restricted' && f.first_name === 'Agustín'))
check('Lucía (other team) does not get Agus’s ratings in the dashboard', !(await as('lucia', `select * from rapport_facts($1, '2026-01-01', '2026-12-31')`, [panda])).some(f => f.store_id === vbStore))
check('Another company sees nothing in Panda’s directory', (await as('beto', `select * from store_directory($1)`, [panda])).length === 0)
check('The directory filters unverified and added stores', (await as('martin', `select * from store_directory($1, null, 'unverified')`, [panda])).every(r => r.location_status !== 'verified') && (await as('martin', `select * from store_directory($1, null, 'added')`, [panda])).every(r => r.source === 'merchandiser'))

const dupKeep = (await sys(`insert into store (company_id, name, address, location_status, lat, lng) values ($1, 'Lili', 'Moldes 1365', 'verified', -34.56, -58.45) returning id`, [panda]))[0].id
const dupDrop = (await sys(`insert into store (company_id, customer_number, address, area) values ($1, '20577', 'Moldes 1365 PB', 'Belgrano') returning id`, [panda]))[0].id
const wMerge = (await as('martin', `select plan_workday($1, $2, '2026-10-26') id`, [panda, agus]))[0].id
const vMergeA = (await as('martin', `select add_visit($1, p_store => $2) id`, [wMerge, dupDrop]))[0].id
await sys(`insert into photo (id, company_id, visit_id, kind, taken_at, uploaded_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), now(), 1, 1, 1, $3)`, [panda, vMergeA, agus])
await sys(`update visit set work_status = 'in_progress', consent = 'yes', arrived_at = now() where id = $1`, [vMergeA])
await sys(`update visit set work_status = 'done', review_status = 'approved' where id = $1`, [vMergeA])
await expectError('A merchandiser cannot merge stores', () => as('agus', `select merge_stores($1, $2)`, [dupKeep, dupDrop]), /supervisors/)
await expectError('Another company cannot merge Panda’s stores', () => as('beto', `select merge_stores($1, $2)`, [dupKeep, dupDrop]))
{
  console.log('\nKnown names of a store');
  await as('lucia', `insert into store_contact (store_id, name, role) values ($1, '  Don Julio ', 'Dueño')`, [dupDrop])
  const [c] = await sys(`select * from store_contact where store_id = $1`, [dupDrop])
  check('A merchandiser adds a name: trimmed, with its company and who added it', c?.name === 'Don Julio' && c?.company_id === panda && c?.created_by === await pid('lucia'))
  check('The supervisor sees it', (await as('martin', `select name from store_contact where store_id = $1`, [dupDrop])).length === 1)
  check('Another company does not', (await as('beto', `select name from store_contact`)).length === 0)
  await expectError('…nor adds names to Panda’s stores', () => as('beto', `insert into store_contact (store_id, name) values ($1, 'Intruso')`, [dupDrop]))
  await as('martin', `update store_contact set role = 'Dueño, va de mañana' where id = $1`, [c.id])
  check('Anyone fixes it, and who did is kept', (await sys(`select updated_by = $2 ok from store_contact where id = $1`, [c.id, await pid('martin')]))[0].ok)
  await as('beto', `update store_contact set name = 'Otro' where id = $1`, [c.id])
  check('…but not another company', (await sys(`select name from store_contact where id = $1`, [c.id]))[0].name === 'Don Julio')
  await expectError('A name cannot be empty', () => as('lucia', `insert into store_contact (store_id, name) values ($1, '   ')`, [dupDrop]))
  await expectError('…nor change its store', () => as('lucia', `update store_contact set store_id = $2 where id = $1`, [c.id, dupKeep]))
  await as('lucia', `insert into store_contact (store_id, name) values ($1, 'Marta')`, [dupDrop])
  await as('lucia', `update store_contact set deleted_at = now() where name = 'Marta'`)
  check('Removing keeps it, out of the list', (await sys(`select deleted_at is not null gone from store_contact where name = 'Marta'`))[0].gone)
}
check('Merging moves every visit, even an approved one', (await as('martin', `select merge_stores($1, $2) n`, [dupKeep, dupDrop]))[0].n === 1 && (await sys(`select store_id = $2 ok from visit where id = $1`, [vMergeA, dupKeep]))[0].ok)
check('…and its known names', (await sys(`select count(*)::int n from store_contact where store_id = $1`, [dupKeep]))[0].n === 2)
const merged = (await sys(`select (select deleted_at is not null and merged_into = $1 from store where id = $2) gone, customer_number, area, name, location_status::text loc from store where id = $1`, [dupKeep, dupDrop]))[0]
check(`The one that stays takes what only the duplicate had (${JSON.stringify(merged)})`, merged.gone && merged.customer_number === '20577' && merged.area === 'Belgrano' && merged.name === 'Lili' && merged.loc === 'verified')
await expectError('An approved visit still cannot be moved by hand', () => as('martin', `update visit set store_id = $2 where id = $1`, [vMergeA, s1]), /pending|locked/)
await as('martin', `update store set name = 'Autoservicio Lili', area = 'Belgrano' where id = $1`, [dupKeep])
check('A supervisor fixes a store’s data', (await sys(`select name from store where id = $1`, [dupKeep]))[0].name === 'Autoservicio Lili')

// ---- Work hours
check('Companies start with 9 to 14', (await sys(`select shift_start::text a, shift_end::text b from company where id = $1`, [panda]))[0].a === '09:00:00')
await as('carla', `update company set shift_start = '08:30', shift_end = '15:00' where id = $1`, [panda])
await as('carla', `update membership set shift_start = '10:00', shift_end = '16:00' where company_id = $1 and person_id = $2`, [panda, agus])
check('Admin sets the company hours and someone’s own', (await as('martin', `select shift_start::text s from membership where company_id = $1 and person_id = $2`, [panda, agus]))[0]?.s === '10:00:00')
await expectError('A schedule ends after it starts', () => as('carla', `update company set shift_start = '15:00', shift_end = '09:00' where id = $1`, [panda]), /check/)
await expectError('Own hours come in pairs', () => as('carla', `update membership set shift_start = null where company_id = $1 and person_id = $2`, [panda, agus]), /check/)
await expectError('A supervisor cannot change hours', () => as('martin', `update company set shift_end = '23:00' where id = $1 returning id`, [panda]).then(r => { if (!r.length) throw new Error('denied by RLS') }), /RLS|denied/)

// ---- Maintenance: retention and purge keep how visits ended
const wOld = (await sys(`insert into workday (company_id, merchandiser_id, work_date, status, created_by) values ($1, $2, '2024-03-01', 'published', $2) returning id`, [panda, agus]))[0].id
const vOld = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, '2024-03-01', $4, $3) returning id`, [panda, wOld, agus, s1]))[0].id
const fOld = (await sys(`insert into photo (id, company_id, visit_id, kind, taken_at, uploaded_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', '2024-03-01T12:00:00Z', '2024-03-01T12:00:00Z', 1, 1, 1, $3) returning id`, [panda, vOld, agus]))[0].id
await sys(`update visit set work_status = 'in_progress', arrived_at = '2024-03-01T12:00:00Z', consent = 'yes' where id = $1`, [vOld])
await sys(`update visit set work_status = 'done' where id = $1`, [vOld])
const vGone = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, '2024-03-01', $4, $3) returning id`, [panda, wOld, agus, s1]))[0].id
const fGone = (await sys(`insert into photo (id, company_id, visit_id, kind, taken_at, uploaded_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), now(), 1, 1, 1, $3) returning id`, [panda, vGone, agus]))[0].id
await sys(`update visit set deleted_at = now() - interval '40 days' where id = $1`, [vGone])
const purged = await sys(`select * from private.purge()`)
check('Purge returns the photos past retention and those of visits deleted long ago', purged.some(r => r.photo_id === fOld) && purged.some(r => r.photo_id === fGone))
check('An old finished visit stays finished when its storefront photo expires', (await sys(`select work_status::text s, arrived_at is not null a from visit where id = $1`, [vOld]))[0].s === 'done')
check('Visits deleted 30+ days ago are gone, with their photos', (await sys(`select (select count(*)::int from visit where id = $1) v, (select count(*)::int from photo where id = $2) f`, [vGone, fGone]))[0].v + (await sys(`select count(*)::int n from photo where id = $1`, [fGone]))[0].n === 0)
await expectError('Nobody can run the purge from the app', () => as('carla', `select * from private.purge()`))
const vTrash = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, '2024-03-01', $4, $3) returning id`, [panda, wOld, agus, s1]))[0].id
const fTrash = (await sys(`insert into photo (id, company_id, visit_id, kind, taken_at, uploaded_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), now(), 1, 1, 1, $3) returning id`, [panda, vTrash, agus]))[0].id
await sys(`update visit set deleted_at = now() - interval '40 days' where id = $1`, [vTrash])
check('run_purge queues the files to delete from R2', (await sys(`select public.run_purge() n`))[0].n >= 1 && (await sys(`select count(*)::int n from r2_trash where key = $1`, [`c/${panda}/v/${vTrash}/${fTrash}.jpg`]))[0].n === 1)
await expectError('The app cannot run the daily purge', () => as('carla', `select public.run_purge()`))
await expectError('The app cannot read the R2 trash', () => as('carla', `select * from r2_trash`))

// ---- MVP backup import (platform admin, own work)
const mvp = {
  stores: [{ id: '01926f00-0000-5000-8000-0000000000b1', cn: '9874', name: null, address: 'Arce 730', area: 'Palermo 5', lat: -34.56, lng: -58.43 }],
  workdays: [{ id: '01926f00-0000-4000-8000-0000000000d1', date: '2026-10-01' }],
  visits: [
    { id: '01926f00-0000-4000-8000-0000000000e1', wd: '01926f00-0000-4000-8000-0000000000d1', date: '2026-10-01', store: '01926f00-0000-5000-8000-0000000000b1', sort: 0, task: 'Activar', status: 'done', consent: 'yes', objection: null, arrived: '2026-10-01T12:37:00-03:00', finished: '2026-10-01T12:37:00-03:00', notes: 'Collarines', approved: true, resumed: null },
    { id: '01926f00-0000-4000-8000-0000000000e2', wd: '01926f00-0000-4000-8000-0000000000d1', date: '2026-10-01', store: '01926f00-0000-5000-8000-0000000000b1', sort: 1, task: null, status: 'pending', consent: null, objection: null, arrived: null, finished: null, notes: null, approved: false, resumed: null },
  ],
  displays: [{ id: '01926f00-0000-4000-8000-0000000000f1', visit: '01926f00-0000-4000-8000-0000000000e1', type: 'Puntera', ref: null, source: 'found', sort: 0 }],
  photos: [{ id: '01926f00-0000-5000-8000-0000000000a1', visit: '01926f00-0000-4000-8000-0000000000e1', display: '01926f00-0000-4000-8000-0000000000f1', kind: 'before', taken: '2026-10-01T12:37:00-03:00', bytes: 200000, w: 1400, h: 1050 }],
  metrics: [{ visit: '01926f00-0000-4000-8000-0000000000e1', metric: 'Kits de bolsas', qty: 4 }],
  brands: [{ visit: '01926f00-0000-4000-8000-0000000000e1', brand: 'SKYY' }],
}
await expectError('Only a platform admin can import an MVP backup', () => as('agus', `select import_mvp_backup($1, $2)`, [panda, mvp]), /platform admin/)
await sys(`insert into platform_admin (person_id) values ($1)`, [agus])
const imported = (await as('agus', `select import_mvp_backup($1, $2) r`, [panda, mvp]))[0].r
check(`Import returns what was saved (${JSON.stringify(imported)})`, imported.workdays === 1 && imported.visits === 2 && imported.photos === 1)
const iv = (await sys(`select work_status::text w, review_status::text r, source::text s, added_by = $2 mine, finished_at is not null f from visit where id = $1`, ['01926f00-0000-4000-8000-0000000000e1', agus]))[0]
check('Imported visit keeps its history: done, approved, assigned', iv.w === 'done' && iv.r === 'approved' && iv.s === 'assigned' && iv.mine && iv.f)
check('Imported work and brand', (await sys(`select (select quantity from visit_metric where visit_id = $1) q, (select count(*)::int from visit_brand where visit_id = $1) b`, ['01926f00-0000-4000-8000-0000000000e1']))[0].q === 4)
await as('agus', `select import_mvp_backup($1, $2)`, [panda, mvp])
check('Importing twice does not duplicate', (await sys(`select count(*)::int n from visit where workday_id = '01926f00-0000-4000-8000-0000000000d1'`))[0].n === 2)
await as('agus', `update visit set work_status = 'in_progress' where id = '01926f00-0000-4000-8000-0000000000e2'`)
await expectError('After the import the storefront rule applies again', () => as('agus', `update visit set work_status = 'closed', consent = 'closed' where id = '01926f00-0000-4000-8000-0000000000e2'`), /storefront/)

// A backup of a day already in Visitario: the stops merge into that workday, known addresses are skipped
const wMerge2 = (await as('agus', `select open_workday($1, '2026-09-30') id`, [panda]))[0].id
await as('agus', `select add_visit($1, p_address => 'Gorriti 4410')`, [wMerge2])
const mvp2 = {
  stores: [
    { id: '01926f00-0000-5000-8000-0000000000b2', cn: null, name: null, address: 'GORRITI 4410', area: null, lat: null, lng: null },
    { id: '01926f00-0000-5000-8000-0000000000b3', cn: '9874', name: null, address: 'Arce 730 (otro texto)', area: null, lat: null, lng: null },
    { id: '01926f00-0000-5000-8000-0000000000b4', cn: null, name: null, address: 'Thames 1902', area: null, lat: null, lng: null },
  ],
  workdays: [{ id: '01926f00-0000-4000-8000-0000000000d2', date: '2026-09-30' }],
  visits: [
    { id: '01926f00-0000-4000-8000-0000000000e3', wd: '01926f00-0000-4000-8000-0000000000d2', date: '2026-09-30', store: '01926f00-0000-5000-8000-0000000000b2', sort: 0, task: null, status: 'done', consent: 'yes', objection: null, arrived: '2026-09-30T11:00:00-03:00', finished: '2026-09-30T11:20:00-03:00', notes: null, approved: false, resumed: null },
    { id: '01926f00-0000-4000-8000-0000000000e4', wd: '01926f00-0000-4000-8000-0000000000d2', date: '2026-09-30', store: '01926f00-0000-5000-8000-0000000000b3', sort: 1, task: null, status: 'pending', consent: null, objection: null, arrived: null, finished: null, notes: null, approved: false, resumed: null },
    { id: '01926f00-0000-4000-8000-0000000000e5', wd: '01926f00-0000-4000-8000-0000000000d2', date: '2026-09-30', store: '01926f00-0000-5000-8000-0000000000b4', sort: 2, task: null, status: 'pending', consent: null, objection: null, arrived: null, finished: null, notes: null, approved: false, resumed: null },
  ],
  displays: [], metrics: [], brands: [],
  photos: [{ id: '01926f00-0000-5000-8000-0000000000a2', visit: '01926f00-0000-4000-8000-0000000000e3', display: null, kind: 'storefront', taken: '2026-09-30T11:00:00-03:00', bytes: 1000, w: 10, h: 10 }],
}
const mergedBackup = (await as('agus', `select import_mvp_backup($1, $2) r`, [panda, mvp2]))[0].r
check(`A backup day merges into the existing workday (${JSON.stringify(mergedBackup)})`, mergedBackup.merged_days === 1 && mergedBackup.workdays === 1)
check('The address the day already had is skipped, and said so', mergedBackup.skipped.length === 1 && mergedBackup.skipped[0].address === 'Gorriti 4410'
  && (await sys(`select count(*)::int n from visit where workday_id = $1 and deleted_at is null`, [wMerge2]))[0].n === 3)
check('…with its photo (not saved, not to upload)', mergedBackup.photos === 0)
check('Known stores are reused, by customer number or address (no duplicates)', mergedBackup.stores_reused === 2
  && (await sys(`select count(*)::int n from store where customer_number = '9874'`))[0].n === 1
  && (await sys(`select count(*)::int n from store where private.normalize(address) = 'gorriti 4410'`))[0].n === 1)
check('The new stop goes after what the day had', (await sys(`select sort_order from visit where id = '01926f00-0000-4000-8000-0000000000e5'`))[0].sort_order === 2)
const again = (await as('agus', `select import_mvp_backup($1, $2) r`, [panda, mvp2]))[0].r
check(`Running it again adds and skips nothing new (${JSON.stringify(again.skipped)})`, again.skipped.length === 1
  && (await sys(`select count(*)::int n from visit where workday_id = $1 and deleted_at is null`, [wMerge2]))[0].n === 3)

// Visits that approve themselves, for merchandisers nobody reviews
const agusMembership = (await sys(`select id from membership where person_id = $1 and company_id = $2`, [agus, panda]))[0].id
const waiting = (await sys(`select id from visit where merchandiser_id = $1 and review_status = 'unreviewed' and work_status in ('done','refused','closed') and deleted_at is null`, [agus])).map(r => r.id)
check(`Agus has finished visits waiting for review (${waiting.length})`, waiting.length > 0)
await expectError('A supervisor cannot turn auto-approval on', async () => {
  const r = await as('martin', `update membership set auto_approve = true where id = $1 returning id`, [agusMembership])
  if (!r.length) throw new Error('no rows: denied')
})
await as('carla', `update membership set auto_approve = true where id = $1`, [agusMembership])
const autoAfter = await sys(`select review_status::text r, auto_approved a, reviewed_by from visit where id = any($1)`, [waiting])
check('Turning it on approves what was waiting, on its own', autoAfter.every(v => v.r === 'approved' && v.a && v.reviewed_by === null))
await as('agus', `update visit set notes = 'Corregí la nota' where id = $1`, [waiting[0]])
check('An auto-approved visit is still the merchandiser\'s to fix', (await sys(`select notes, review_status::text r from visit where id = $1`, [waiting[0]]))[0].notes === 'Corregí la nota')
check('It never waits in the review inbox', (await as('martin', `select count(*)::int n from visit where merchandiser_id = $1 and review_status = 'unreviewed' and work_status in ('done','refused','closed')`, [agus]))[0].n === 0)
const withPhoto = (await sys(`select v.id from visit v where v.id = any($1) and exists (select 1 from photo f where f.visit_id = v.id and f.kind = 'storefront' and f.deleted_at is null)`, [waiting]))[0]?.id
check('There is an auto-approved visit with its storefront to reopen', Boolean(withPhoto))
await as('agus', `update visit set work_status = 'in_progress' where id = $1`, [withPhoto])
check('Back to work: unreviewed again', (await sys(`select review_status::text r from visit where id = $1`, [withPhoto]))[0].r === 'unreviewed')
await as('agus', `update visit set work_status = 'done', consent = 'yes' where id = $1`, [withPhoto])
check('Finishing it again approves it again', (await sys(`select review_status::text r, auto_approved a from visit where id = $1`, [withPhoto]))[0].a === true)

// Fixing it after finishing, without undoing it: the finish time stays; the change is logged, lightly
{
  const before = (await sys(`select finished_at from visit where id = $1`, [withPhoto]))[0].finished_at
  await sys(`delete from visit_brand where visit_id = $1 and brand_id = $2`, [withPhoto, aperol])
  await as('agus', `insert into visit_brand (company_id, visit_id, brand_id) values ($1, $2, $3)`, [panda, withPhoto, aperol])
  await as('agus', `update visit set notes = 'Faltaba una bolsa' where id = $1`, [withPhoto])
  await as('agus', `update visit set notes = 'Faltaban dos bolsas' where id = $1`, [withPhoto])
  const after = (await sys(`select finished_at, work_status::text w, review_status::text r from visit where id = $1`, [withPhoto]))[0]
  check('An auto-approved finished visit takes a brand without undoing it', after.w === 'done' && after.r === 'approved')
  check('…and keeps the time it was finished', String(after.finished_at) === String(before))
  const edits = await sys(`select to_value, actor_id from visit_event where visit_id = $1 and kind = 'edited' order by id`, [withPhoto])
  check('Each kind of change after finishing is logged once, by whom', edits.map((e) => e.to_value).join() === 'brands,notes' && edits.every((e) => e.actor_id === agus))
  check('An activador sees the log of their visit', (await as('agus', `select count(*)::int n from visit_event where visit_id = $1 and kind = 'edited'`, [withPhoto]))[0].n === 2)
  check('Another company does not', (await as('beto', `select count(*)::int n from visit_event where visit_id = $1`, [withPhoto]))[0].n === 0)
  // Not while working: only changes once finished count.
  const working = (await sys(`select count(*)::int n from visit_event where kind = 'edited' and visit_id = $1`, [v1]))[0].n
  check('Changes while working are not logged as edits', working === 0)
  // A supervisor's approval still locks it.
  await sys(`update visit set auto_approved = false, reviewed_by = $2 where id = $1`, [withPhoto, martin])
  await expectError('A visit a supervisor approved stays locked', () => as('agus', `delete from visit_brand where visit_id = $1`, [withPhoto]), /approved visit is locked/)
  await sys(`update visit set auto_approved = true, reviewed_by = null where id = $1`, [withPhoto])
}
await as('carla', `update membership set auto_approve = false where id = $1`, [agusMembership])

// Reviewing one's own visits: only who also supervises or runs the company
await as('agus', `update visit set work_status = 'in_progress' where id = $1`, [withPhoto])
await as('agus', `update visit set work_status = 'done', consent = 'yes' where id = $1`, [withPhoto])
check('Without auto-approval a finished visit waits for review', (await sys(`select review_status::text r from visit where id = $1`, [withPhoto]))[0].r === 'unreviewed')
await expectError('A merchandiser cannot approve their own visit', () => as('agus', `update visit set review_status = 'approved' where id = $1`, [withPhoto]), /resubmit/)
await as('carla', `update membership set roles = '{merchandiser,supervisor}' where id = $1`, [agusMembership])
await expectError('Asking oneself a fix still needs the comment', () => as('agus', `update visit set review_status = 'needs_fix' where id = $1`, [withPhoto]), /comment/)
await as('agus', `update visit set review_status = 'approved' where id = $1`, [withPhoto])
const selfApproved = (await sys(`select review_status::text r, reviewed_by, auto_approved a from visit where id = $1`, [withPhoto]))[0]
check('A merchandiser who also supervises approves their own visit', selfApproved.r === 'approved' && selfApproved.reviewed_by === agus && !selfApproved.a)
await as('carla', `update membership set roles = '{merchandiser}' where id = $1`, [agusMembership])

// Super admin: companies, plans and read-only support with a reason
await expectError('A company admin cannot list the platform', () => as('carla', `select * from platform_companies()`), /Visitario admins/)
const platformRows = await as('agus', `select * from platform_companies()`)
const pandaRow = platformRows.find(r => r.id === panda)
check(`The super admin sees every company with its usage (${platformRows.length})`, platformRows.length >= 2 && pandaRow && pandaRow.members >= 3 && pandaRow.plan === 'pilot')
const totals = (await as('agus', `select * from platform_totals()`))[0]
check('…and the platform totals', totals.active_people >= 3 && Number(totals.db_bytes) > 0)
const sur = (await as('agus', `select platform_create_company('Agencia Delta', 'distributor', 'pilot', '2026-12-31', '33444555', 'Rita', 'Paz', '+5491166667777') id`))[0].id
const surMember = (await sys(`select roles::text r, status::text s from membership where company_id = $1`, [sur]))
check('Creating a company invites its first admin by DNI', surMember.length === 1 && surMember[0].r === '{admin}' && surMember[0].s === 'invited')
check('…on the chosen plan, with the base display types', (await sys(`select plan::text p from subscription where company_id = $1`, [sur]))[0].p === 'pilot'
  && (await sys(`select count(*)::int n from display_type where company_id = $1`, [sur]))[0].n === 4)
await expectError('Two companies cannot share a name', () => as('agus', `select platform_create_company('agencia delta', 'agency', 'free', null, '33444556', 'Ana', 'Ruiz', '+5491166667778')`), /already exists/)
await expectError('A company admin cannot create companies', () => as('carla', `select platform_create_company('Otra', 'agency', 'free', null, '33444557', 'Ana', 'Ruiz', '+5491166667779')`), /Visitario admins/)
await as('agus', `select platform_set_plan($1, 'team', 'active', null)`, [sur])
check('The super admin changes the plan', (await sys(`select plan::text p, ends_on from subscription where company_id = $1`, [sur]))[0].p === 'team')
await expectError('A company admin cannot change plans', () => as('carla', `select platform_set_plan($1, 'internal', 'active', null)`, [panda]), /Visitario admins/)
await expectError('Support needs an open session', () => as('agus', `select support_company($1)`, [panda]), /support session/)
await expectError('…opened with a reason', () => as('agus', `select start_support($1, 'mirar')`, [panda]), /10 characters/)
await as('agus', `select start_support($1, 'Martín no ve las visitas de Lucía')`, [panda])
const look = (await as('agus', `select support_company($1) j`, [panda]))[0].j
check('With a session the super admin sees the company, read only', look.company.name === 'Panda' && look.members.length >= 3 && look.sessions.length === 1)
check('The company admin sees who entered and why', (await as('carla', `select reason from support_access where company_id = $1`, [panda]))[0]?.reason === 'Martín no ve las visitas de Lucía')
check('…a supervisor does not', (await as('martin', `select count(*)::int n from support_access`))[0].n === 0)

// Invitations by email: a one-time link that lasts an hour, accepted by the invited DNI
const tok = (s) => `${s}-0123456789abcdef0123456789abcdef`
await expectError('A supervisor cannot invite', () => as('martin', `select create_invitation($1, '41222333', 'nora@example.com', '{merchandiser}', null, null, $2)`, [panda, tok('m')]), /admin/)
const nora1 = (await as('carla', `select create_invitation($1, '41222333', ' Nora@Example.com ', '{merchandiser}', $2, null, $3) j`, [panda, north, tok('nora1')]))[0].j
check('An admin invites by DNI and email; the email data comes back', nora1.company === 'Panda' && nora1.email === 'nora@example.com' && nora1.inviter.startsWith('Carla'))
check('Only the token’s fingerprint is stored', (await sys(`select count(*)::int n from invitation where token_hash = $1`, [tok('nora1')]))[0].n === 0)
const preview1 = (await asAnon(`select invitation_preview('${tok('nora1')}') j`))[0].j
check(`Anyone with the link sees the invitation, and that the email already has an account (${preview1.state})`, preview1.state === 'pending' && preview1.dni_end === '333' && preview1.has_account === true && preview1.company === 'Panda')
check('A wrong link is just invalid', (await asAnon(`select invitation_preview('${tok('nope')}') j`))[0].j.state === 'invalid')
await as('carla', `select resend_invitation($1, $2)`, [nora1.id, tok('nora2')])
check('Resending replaces the link', (await asAnon(`select invitation_preview('${tok('nora1')}') j`))[0].j.state === 'invalid'
  && (await sys(`select sends from invitation where id = $1`, [nora1.id]))[0].sends === 2)
await as('carla', `select mark_invitation_sent($1, 'domain not verified')`, [nora1.id])
check('A failed email is on record', (await sys(`select send_error from invitation where id = $1`, [nora1.id]))[0].send_error === 'domain not verified')
check('Another company sees none of Panda’s invitations', (await as('beto', `select count(*)::int n from invitation`))[0].n === 0)
await expectError('Without a profile one cannot accept', () => as('nora', `select accept_invitation($1)`, [tok('nora2')]), /identity/)
await as('nora', `select complete_identity('41222333', 'Nora', 'Díaz', '1995-03-03', '+5491177778888')`)
await as('nora', `select accept_invitation($1)`, [tok('nora2')])
const noraM = (await sys(`select m.status::text s, m.roles::text r, m.team_id from membership m join person p on p.id = m.person_id where p.auth_user_id = $1`, [U.nora]))[0]
check('Accepting with the invited DNI makes them part of the company, with role and team', noraM.s === 'active' && noraM.r === '{merchandiser}' && noraM.team_id === north)
check('…and the link is used', (await asAnon(`select invitation_preview('${tok('nora2')}') j`))[0].j.state === 'accepted')
await expectError('A used link does not work again', () => as('nora', `select accept_invitation($1)`, [tok('nora2')]), /already answered/)
await expectError('A member is not invited again', () => as('carla', `select create_invitation($1, '41222333', 'nora@example.com', '{merchandiser}', null, null, $2)`, [panda, tok('again')]), /Already a member/)

await as('carla', `select create_invitation($1, '42000111', 'otro@example.com', '{merchandiser}', null, null, $2)`, [panda, tok('other')])
await expectError('Someone with another email cannot take the invitation', () => as('agus', `select accept_invitation($1)`, [tok('other')]), /another email/)
await sys(`update invitation set expires_at = now() - interval '1 minute' where dni = '42000111' and status = 'pending'`)
check('After an hour the link has expired', (await asAnon(`select invitation_preview('${tok('other')}') j`))[0].j.state === 'expired')
const otherInv = (await sys(`select id from invitation where dni = '42000111' and status = 'pending'`))[0].id
await as('carla', `select resend_invitation($1, $2)`, [otherInv, tok('other2')])
check('Resending gives it another hour', (await asAnon(`select invitation_preview('${tok('other2')}') j`))[0].j.state === 'pending')
await as('carla', `select cancel_invitation($1)`, [otherInv])
check('A canceled invitation says so', (await asAnon(`select invitation_preview('${tok('other2')}') j`))[0].j.state === 'canceled')

// A DNI an admin loaded before (old invitations) is claimed with the email invitation, without SMS
await as('carla', `select invite_person($1, '43000999', '{merchandiser}', null, current_date, 'Omar', 'Paz', '+5491100009999')`, [panda])
await as('carla', `select create_invitation($1, '43000999', 'omar@example.com', '{merchandiser}', null, null, $2)`, [panda, tok('omar')])
await as('omar', `select complete_identity('43000999', 'Omar', 'Paz', '1990-09-09', '+5491100009999')`)
await as('omar', `select accept_invitation($1)`, [tok('omar')])
check('The invited email lets them claim the DNI and join', (await sys(`select m.status::text s from membership m join person p on p.id = m.person_id where p.auth_user_id = $1 and m.company_id = $2`, [U.omar, panda]))[0].s === 'active')

// From the profile: open invitations for my email, accepted or declined without the email
await as('beto', `select create_invitation($1, '34567890', 'agus@example.com', '{supervisor}', null, null, $2)`, [other, tok('agus-other')])
const mine = await as('agus', `select * from my_invitations()`)
check('My open invitations show in my profile', mine.length === 1 && mine[0].company === 'Distribuidora Sur')
await as('agus', `select accept_invitation(p_invitation => $1, p_accept => false)`, [mine[0].id])
check('Declining leaves me out', (await as('agus', `select count(*)::int n from my_invitations()`))[0].n === 0
  && (await sys(`select count(*)::int n from membership where person_id = $1 and company_id = $2`, [agus, other]))[0].n === 0)
await as('beto', `select create_invitation($1, '45000111', 'Agus@Example.com', '{supervisor}', null, null, $2)`, [other, tok('agus-dni')])
check('My invitations are those sent to my email, whatever DNI the admin typed', (await as('agus', `select count(*)::int n from my_invitations()`))[0].n === 1)
await as('agus', `select accept_invitation($1)`, [tok('agus-dni')])
check('…and the invited email accepts them', (await sys(`select status::text s from membership where person_id = $1 and company_id = $2`, [agus, other]))[0]?.s === 'active')

// Super admin: a new company, and its first admin invited by email
const fresh = (await as('agus', `select platform_new_company('Marca Norte', 'brand', 'pilot', null) id`))[0].id
const freshInv = (await as('agus', `select create_invitation($1, '44555666', 'admin@marca.com', '{admin}', null, null, $2) j`, [fresh, tok('fresh')]))[0].j
check('Visitario creates a company and invites its first admin', freshInv.company === 'Marca Norte' && (await sys(`select count(*)::int n from membership where company_id = $1`, [fresh]))[0].n === 0)

// Channels and sellers: catalogs the admin keeps; every store can have one of each
const [{ id: autoservicio }] = await as('carla', `insert into channel (company_id, name, sort_order) values ($1, 'Autoservicio', 1) returning id`, [panda])
const [{ id: kiosco }] = await as('carla', `insert into channel (company_id, name, sort_order) values ($1, 'Kiosco', 3) returning id`, [panda])
const [{ id: flor }] = await as('carla', `insert into seller (company_id, name) values ($1, 'Florencia') returning id`, [panda])
const [{ id: noraSeller }] = await as('carla', `insert into seller (company_id, name) values ($1, 'Nora') returning id`, [panda])
await expectError('A supervisor cannot add channels', () => as('martin', `insert into channel (company_id, name) values ($1, 'Otro')`, [panda]))
await expectError('…nor sellers', () => as('martin', `insert into seller (company_id, name) values ($1, 'Pedro')`, [panda]))
await expectError('An admin cannot point a seller at a person', () => as('carla', `update seller set person_id = $2 where id = $1`, [flor, agus]))
check('Another company sees none of Panda’s channels or sellers', (await as('beto', `select (select count(*) from channel)::int + (select count(*) from seller)::int n`))[0].n === 0)
check('Members read them', (await as('agus', `select count(*)::int n from seller`))[0].n === 2)

const noraMembership = (await sys(`select m.id from membership m join person p on p.id = m.person_id where p.auth_user_id = $1 and m.company_id = $2`, [U.nora, panda]))[0].id
await as('carla', `update membership set roles = '{merchandiser,seller}' where id = $1`, [noraMembership])
check('Joining as seller links the name the admin loaded', (await sys(`select person_id from seller where id = $1`, [noraSeller]))[0].person_id === (await sys(`select person_id from membership where id = $1`, [noraMembership]))[0].person_id)
check('…without creating another', (await sys(`select count(*)::int n from seller where company_id = $1`, [panda]))[0].n === 2)
await as('carla', `update membership set roles = '{merchandiser,seller,supervisor,admin}' where id = $1`, [noraMembership])
check('A membership can hold the four roles', (await sys(`select cardinality(roles) n from membership where id = $1`, [noraMembership]))[0].n === 4)
await as('carla', `update membership set roles = '{merchandiser,seller}' where id = $1`, [noraMembership])

const [{ id: tagged }] = await as('agus', `insert into store (company_id, address, created_by, source) values ($1, 'Altolaguirre 1952', $2, 'merchandiser') returning id`, [panda, agus])
await as('agus', `select tag_store($1, $2, $3)`, [tagged, autoservicio, flor])
check('Whoever adds a store fills its channel and seller', (await sys(`select channel_id, seller_id from store where id = $1`, [tagged]))[0].seller_id === flor)
await as('agus', `select tag_store($1, $2, $3)`, [tagged, kiosco, noraSeller])
check('…but an activador does not change them once set', (await sys(`select channel_id from store where id = $1`, [tagged]))[0].channel_id === autoservicio)
await as('martin', `select tag_store($1, $2, $3)`, [tagged, kiosco, noraSeller])
check('A supervisor changes them', (await sys(`select channel_id, seller_id from store where id = $1`, [tagged]))[0].seller_id === noraSeller)
await expectError('Another company cannot tag Panda’s stores', () => as('beto', `select tag_store($1, null, null)`, [tagged]), /not found/)
const otherChannel = (await as('beto', `insert into channel (company_id, name) values ($1, 'Mayorista') returning id`, [other]))[0].id
await expectError('…nor use another company’s channel', () => as('martin', `select tag_store($1, $2, null)`, [tagged, otherChannel]), /not found/)

check('The directory filters by seller', (await as('martin', `select * from store_directory_v2($1, p_sellers => $2)`, [panda, [noraSeller]])).map((r) => r.id).join() === tagged)
check('…and by "without channel"', (await as('martin', `select * from store_directory_v2($1, p_channels => '{0}')`, [panda])).every((r) => r.channel_id === null))
{
  const both = await as('martin', `select * from store_directory_v2($1, p_channels => $2, p_limit => 200)`, [panda, [0, kiosco]])
  check('…several channels at once (with or without one)', both.length > 0 && both.every((r) => r.channel_id === null || r.channel_id === kiosco) && both.some((r) => r.channel_id === kiosco))
  const areas = [...new Set((await as('martin', `select area from store_directory_v2($1, p_limit => 200)`, [panda])).map((r) => r.area).filter(Boolean))].slice(0, 2)
  const twoAreas = await as('martin', `select area from store_directory_v2($1, p_areas => $2, p_limit => 200)`, [panda, areas])
  check('…several zones at once', areas.length < 2 || (twoAreas.every((r) => areas.includes(r.area)) && new Set(twoAreas.map((r) => r.area)).size === 2))
  check('…none chosen is all', (await as('martin', `select * from store_directory_v2($1, p_areas => '{}', p_limit => 200)`, [panda])).length === (await as('martin', `select * from store_directory_v2($1, p_limit => 200)`, [panda])).length)
}
const clients = await as('nora', `select * from seller_stores($1)`, [panda])
check('A seller sees their clients', clients.length === 1 && clients[0].id === tagged && clients[0].channel_id === kiosco)
check('…someone who is not a seller sees none', (await as('agus', `select count(*)::int n from seller_stores($1)`, [panda]))[0].n === 0)

// ---- The points of sale map
{
  await sys(`update store set lat = -34.56, lng = -58.46 where id = $1`, [tagged])
  const mine = await as('nora', `select * from store_map($1)`, [panda])
  check('Map: a seller sees only their clients, with their place', mine.length === 1 && mine[0].id === tagged && mine[0].lat === -34.56 && mine[0].seller_id === noraSeller)
  const all = await as('martin', `select * from store_map($1)`, [panda])
  check('Map: a supervisor sees every point of the company', all.length === (await sys(`select count(*)::int n from store where company_id = $1 and deleted_at is null`, [panda]))[0].n)
  check('Map: an activador sees nothing', (await as('agus', `select count(*)::int n from store_map($1)`, [panda]))[0].n === 0)
  check('Map: another company sees nothing of Panda', (await as('beto', `select count(*)::int n from store_map($1)`, [panda]))[0].n === 0)
  const vMap = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, current_date, $4, $3) returning id`, [panda, w2, agus, tagged]))[0].id
  await sys(`update visit set work_status = 'in_progress', arrived_at = now(), consent = 'yes', rapport = 'welcoming' where id = $1`, [vMap])
  await sys(`update workday set status = 'published' where id = $1`, [w2])
  const going = (await as('nora', `select * from store_map($1)`, [panda]))[0]
  check('Map: a visit in progress is the last one, but not an activation yet', going.last_visit_status === 'in_progress' && going.visits_30d === 0)
  await sys(`insert into photo (id, company_id, visit_id, kind, taken_at, uploaded_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), now(), 1, 1, 1, $3)`, [panda, vMap, agus])
  await sys(`update visit set work_status = 'done', finished_at = now() where id = $1`, [vMap])
  const point = (await as('nora', `select * from store_map($1)`, [panda]))[0]
  check('Map: the last activation, its counts and the reputation', point.last_visit_status === 'done' && point.last_merchandiser === 'Agustín' && Number(point.rapport) === 3)
  check('Map: a point without displays recorded has none', Array.isArray(point.display_types) && point.display_types.length === 0)
  // Its displays: those of its last activation that recorded any.
  const [{ id: shelfType }] = await sys(`insert into display_type (company_id, name) values ($1, 'Góndola mapa') returning id`, [panda])
  await sys(`insert into display (company_id, visit_id, display_type_id) values ($1, $2, $3), ($1, $2, $3), ($1, $2, $4)`, [panda, vMap, endcap, shelfType])
  const typed = (await as('nora', `select display_types from store_map($1)`, [panda]))[0].display_types
  check('Map: a point says its display types, each once', typed.length === 2 && typed.includes(endcap) && typed.includes(shelfType))
  check('Map: another company never sees them', (await as('beto', `select count(*)::int n from store_map($1)`, [panda]))[0].n === 0)
  const h = (await as('nora', `select client_history($1, $2) j`, [panda, tagged]))[0].j
  check('Client history: the point and its activations, for its seller', h.store.id === tagged && h.visits.some((v) => v.id === vMap && v.merchandiser === 'Agustín Rezett'))
  const other = (await as('nora', `select id from store where company_id = $1 and id <> $2 limit 1`, [panda, tagged]))[0]
  check('Client history: nothing about someone else’s client', other ? (await as('nora', `select client_history($1, $2) j`, [panda, other.id]))[0].j === null : true)
  check('Client history: the supervisor sees any point', (await as('martin', `select client_history($1, $2) j`, [panda, tagged]))[0].j?.store.id === tagged)
  await expectError('Anonymous cannot read the map', () => asAnon(`select * from store_map('${panda}')`))

  // A day the activador built for themself and never published: what was done there counts.
  const sDraft = (await sys(`insert into store (company_id, address, seller_id) values ($1, 'Av. Brasil 3076', $2) returning id`, [panda, noraSeller]))[0].id
  const wDraft = (await sys(`insert into workday (company_id, merchandiser_id, work_date, status, created_by) values ($1, $2, current_date - 2, 'draft', $2) returning id`, [panda, agus]))[0].id
  const vDraft = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, current_date - 2, $4, $3) returning id`, [panda, wDraft, agus, sDraft]))[0].id
  await sys(`insert into photo (id, company_id, visit_id, kind, taken_at, uploaded_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), now(), 1, 1, 1, $3)`, [panda, vDraft, agus])
  await sys(`update visit set work_status = 'in_progress', arrived_at = now(), consent = 'yes' where id = $1`, [vDraft])
  await sys(`update visit set work_status = 'done', review_status = 'approved', finished_at = now() where id = $1`, [vDraft])
  const worked = (await as('martin', `select * from store_map($1)`, [panda])).find((r) => r.id === sDraft)
  check('Map: a visit done on a day left as a draft counts as an activation', worked?.last_visit_status === 'done' && worked.visits_30d === 1 && worked.visits_90d === 1)
  check('Seller’s clients: it counts there too', (await as('nora', `select * from seller_stores($1)`, [panda])).find((r) => r.id === sDraft)?.visits_30d === 1)
  check('Client history: and it is in the store’s history', (await as('martin', `select client_history($1, $2) j`, [panda, sDraft]))[0].j.visits.some((v) => v.id === vDraft))
  // Only planned: not an activation, even on a published day.
  const sPlanned = (await sys(`insert into store (company_id, address) values ($1, 'Av. La Plata 1200') returning id`, [panda]))[0].id
  const vPlanned = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, current_date, $4, $3) returning id`, [panda, w2, agus, sPlanned]))[0].id
  const planned = (await as('martin', `select * from store_map($1)`, [panda])).find((r) => r.id === sPlanned)
  check('Map: a store only planned for today is not activated', planned?.last_visit_date === null && planned.visits_30d === 0)
  check('Client history: the planned visit of a published day shows', (await as('martin', `select client_history($1, $2) j`, [panda, sPlanned]))[0].j.visits.some((v) => v.id === vPlanned))
  await sys(`update visit set deleted_at = now() where id = any($1::uuid[])`, [[vDraft, vPlanned]])
  await sys(`update store set deleted_at = now() where id = any($1::uuid[])`, [[sDraft, sPlanned]])
}

const tagDay = '2026-10-23'
await as('martin', `select import_workdays($1, $2, $3)`, [panda, tagDay, JSON.stringify([{ merchandiser: agus, address: 'Cuba 2200', seller: flor, channel: autoservicio }])])
check('An import row sets its store’s seller and channel', (await sys(`select seller_id, channel_id from store where address = 'Cuba 2200'`))[0].seller_id === flor)

// Operativos: a shared day; each member works its stops and it counts in each one's day
const opDay = '2026-10-30'
await expectError('An operativo needs someone else', () => as('agus', `select create_operation($1, $2, '{}')`, [panda, opDay]), /at least two/)
await expectError('Only merchandisers join', () => as('agus', `select create_operation($1, $2, array[$3]::uuid[])`, [panda, opDay, martin]), /not an active merchandiser/)
await expectError('A merchandiser does not create one for someone else', () => as('agus', `select create_operation($1, $2, array[$3]::uuid[], $3)`, [panda, opDay, luciaId]), /someone else/)
const op = (await as('agus', `select create_operation($1, $2, array[$3]::uuid[], null, 'Coto Cabildo') id`, [panda, opDay, luciaId]))[0].id
const opRow = (await sys(`select workday_id, host_id from operation where id = $1`, [op]))[0]
check('Agus hosts it: his day is the operativo, published', opRow.host_id === agus && (await sys(`select status::text s from workday where id = $1`, [opRow.workday_id]))[0].s === 'published')
check('Lucía got her own day for that date', (await sys(`select count(*)::int n from workday where merchandiser_id = $1 and work_date = $2`, [luciaId, opDay]))[0].n === 1)
await expectError('Nobody is in two operativos the same day', () => as('lucia', `select create_operation($1, $2, array[$3]::uuid[])`, [panda, opDay, agus]), /already in an operativo/)

const [{ id: opS1 }] = await as('agus', `select add_visit($1, $2) id`, [opRow.workday_id, s1])
const opS2 = (await as('lucia', `select add_visit($1, p_address => 'Cabildo 2280') id`, [opRow.workday_id]))[0].id
check('Lucía adds a stop to the operativo (as added by her)', (await sys(`select source::text s, added_by from visit where id = $1`, [opS2]))[0].added_by === luciaId)
check('Lucía sees the operativo’s stops', (await as('lucia', `select count(*)::int n from visit where workday_id = $1`, [opRow.workday_id]))[0].n === 2)
await as('lucia', `update visit set work_status = 'in_progress' where id = $1`, [opS1])
await as('lucia', `insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height) values ('01926f00-0000-7000-8000-00000000e001', $1, $2, 'storefront', now(), 100, 10, 10)`, [panda, opS1])
check('…and works them: arrival and photos are hers', (await sys(`select created_by from photo where id = '01926f00-0000-7000-8000-00000000e001'`))[0].created_by === luciaId)
await expectError('…but does not review them', () => as('lucia', `update visit set review_status = 'approved' where id = $1`, [opS1]))
check('Someone outside the operativo does not see it', (await as('nora', `select count(*)::int n from visit where workday_id = $1`, [opRow.workday_id]))[0].n === 0
  && (await as('nora', `select count(*)::int n from operation`))[0].n === 0)
check('Another company does not see it', (await as('beto', `select count(*)::int n from operation`))[0].n === 0)
check('Agus’s supervisor sees it', (await as('martin', `select jsonb_array_length(day_operations($1, $2)) n`, [panda, opDay]))[0].n === 1)

const luciaDay = (await as('lucia', `select total from daily_progress where merchandiser_id = $1 and work_date = $2`, [luciaId, opDay]))[0]
check(`The operativo counts in Lucía’s day too (${JSON.stringify(luciaDay)})`, Number(luciaDay?.total) === 2)
const opTeam = await as('carla', `select first_name, total, in_progress from team_day($1, $2)`, [panda, opDay])
check('The team view counts it for both', opTeam.find((r) => r.first_name === 'Lucía')?.total === 2 && opTeam.find((r) => r.first_name === 'Agustín')?.total === 2)

const own = (await as('lucia', `select add_visit((select id from workday where merchandiser_id = $1 and work_date = $2), p_address => 'Moldes 1365') id`, [luciaId, opDay]))[0].id
check('Lucía brings a pending stop of her day', (await as('lucia', `select bring_to_operation($1, array[$2]::uuid[]) n`, [op, own]))[0].n === 1
  && (await sys(`select deleted_at is not null d from visit where id = $1`, [own]))[0].d
  && (await sys(`select count(*)::int n from visit v join store s on s.id = v.store_id where v.workday_id = $1 and s.address = 'Moldes 1365' and v.deleted_at is null`, [opRow.workday_id]))[0].n === 1)

await expectError('The host does not leave: ends it', () => as('agus', `select leave_operation($1)`, [op]), /host ends/)
await as('lucia', `select leave_operation($1)`, [op])
await expectError('After leaving she no longer works its stops', () => as('lucia', `update visit set notes = 'x' where id = $1`, [opS2]))
check('…but still sees what she did', (await as('lucia', `select count(*)::int n from visit where workday_id = $1`, [opRow.workday_id]))[0].n >= 2)
await as('agus', `select add_operation_member($1, $2)`, [op, luciaId])
await as('agus', `select end_operation($1)`, [op])
check('Ended: Lucía can join another one that day', (await as('lucia', `select create_operation($1, $2, array[$3]::uuid[]) id`, [panda, opDay, agus]))[0].id !== op)

// ---- Who else has this store that day (day_overlaps)
{
  const day = '2026-11-03'
  const wAgus = (await as('martin', `select plan_workday($1, $2, $3) id`, [panda, agus, day]))[0].id
  await as('martin', `select add_visit($1, p_store => $2)`, [wAgus, s1])
  await as('martin', `select add_visit($1, p_address => 'Juramento 2101')`, [wAgus])
  const wLucia = (await as('lucia', `select open_workday($1, $2) id`, [panda, day]))[0].id
  const ask = (who, workday, rows) => as(who, `select * from day_overlaps($1, $2::jsonb)`, [workday, JSON.stringify(rows)])

  check('Draft day: an activador is not told about stops not yet published', (await ask('lucia', wLucia, [{ store_id: s1 }])).length === 0)
  check('…but the admin who assigns is', (await ask('carla', wLucia, [{ store_id: s1 }])).some(r => r.merchandiser_first === 'Agustín'))
  await as('martin', `update workday set status = 'published' where id = $1`, [wAgus])

  const byStore = await ask('lucia', wLucia, [{ store_id: s1 }])
  check('Lucía (another team) is told Agustín has Mas Ahorro that day, assigned by Martín',
    byStore.length === 1 && byStore[0].merchandiser_first === 'Agustín' && byStore[0].added_by_first === 'Martín' && !byStore[0].added_by_merchandiser && !byStore[0].same_workday && byStore[0].idx === 0)
  check('Found by customer number too', (await ask('lucia', wLucia, [{ customer_number: ' 12345 ' }]))[0]?.store_id === s1)
  check('Found by address written another way', (await ask('lucia', wLucia, [{ address: 'juramento   2101' }])).length === 1)
  const rows = await ask('lucia', wLucia, [{ address: 'Cabildo 9999' }, { address: 'JURAMENTO 2101' }])
  check('Each answer says which row it is for', rows.length === 1 && rows[0].idx === 1)
  check('Agus asking about his own day: same workday', (await ask('agus', wAgus, [{ store_id: s1 }]))[0]?.same_workday === true)
  check('A store on another day does not count', (await ask('lucia', wLucia, [{ address: 'Moldes 1365' }])).length === 0)
  check('Beto (another company) gets nothing, even with the workday id', (await ask('beto', wAgus, [{ store_id: s1 }])).length === 0)
  check('Nothing for an empty or odd request', (await ask('lucia', wLucia, [])).length === 0 && (await as('lucia', `select * from day_overlaps($1, '{"a":1}'::jsonb)`, [wLucia])).length === 0)
  await expectError('Anonymous cannot ask', () => asAnon(`select * from day_overlaps('${wAgus}', '[]'::jsonb)`))
  await as('martin', `update visit set deleted_at = now() where workday_id = $1 and store_id = $2`, [wAgus, s1])
  check('A stop taken off the day no longer counts', (await ask('lucia', wLucia, [{ store_id: s1 }])).length === 0)
}

// ---- The last route calculated stays with the day (route_plan)
{
  const wAgus = (await as('agus', `select open_workday($1, '2026-11-04') id`, [panda]))[0].id
  const ids = [crypto.randomUUID(), crypto.randomUUID()]
  const save = (who, km, line = null) => as(who, `select save_route_plan($1, 'walking', true, $2::uuid[], $3, true, 18, $4::jsonb)`, [wAgus, ids, km, line && JSON.stringify(line)])
  await save('agus', 2.4, [[-58.45, -34.56], [-58.46, -34.57]])
  const mine = await as('agus', `select * from route_plan where workday_id = $1`, [wAgus])
  check('Agus saves the route of his day and finds it again', mine.length === 1 && Number(mine[0].km) === 2.4 && mine[0].minutes === 18 && mine[0].line.length === 2 && mine[0].company_id === panda)
  await save('agus', 3.1)
  const again = await as('agus', `select km, version, line from route_plan where workday_id = $1`, [wAgus])
  check('Calculating again replaces it: one route per day', again.length === 1 && Number(again[0].km) === 3.1 && again[0].version === 2 && again[0].line === null)
  check('A route saved without saying how is the suggested one', (await as('agus', `select custom from route_plan where workday_id = $1`, [wAgus]))[0].custom === false)
  await as('agus', `select save_route_plan($1, 'driving', false, $2::uuid[], 4.2, false, null, null, true)`, [wAgus, [...ids].reverse()])
  const custom = (await as('agus', `select custom, stop_ids from route_plan where workday_id = $1`, [wAgus]))[0]
  check('The activador keeps an order of their own: it says so', custom.custom === true && custom.stop_ids[0] === ids[1])
  await save('agus', 3.1)
  check('Calculating the suggested one again leaves the custom one', (await as('agus', `select custom from route_plan where workday_id = $1`, [wAgus]))[0].custom === false)
  check('His supervisor (Martín) sees it', (await as('martin', `select 1 from route_plan where workday_id = $1`, [wAgus])).length === 1)
  check('The admin (Carla) sees it', (await as('carla', `select 1 from route_plan where workday_id = $1`, [wAgus])).length === 1)
  check('Lucía (another team) does not', (await as('lucia', `select 1 from route_plan where workday_id = $1`, [wAgus])).length === 0)
  check('Beto (another company) does not', (await as('beto', `select 1 from route_plan`)).length === 0)
  await expectError('His supervisor cannot save a route on his day', () => save('martin', 1), /Only the activador/)
  await expectError('Nor another company', () => save('beto', 1), /Only the activador/)
  await expectError('No writing the table directly', () => as('agus', `insert into route_plan (workday_id, company_id, merchandiser_id, mode, stop_ids, km) values ($1, $2, $3, 'walking', $4::uuid[], 1)`, [wAgus, panda, agus, ids]), /permission/)
  await expectError('No odd numbers', () => save('agus', -1), /check/)
  await expectError('Anonymous cannot read routes', () => asAnon(`select * from route_plan`))
}

// ---- The admin who invited is told when the invitation is accepted (take_acceptance_notices)
{
  const asService = async (sql, params = []) => {
    await db.exec('set role service_role;')
    try { return (await db.query(sql, params)).rows } finally { await db.exec('reset role;') }
  }
  const take = who => asService(`select * from take_acceptance_notices($1)`, [U[who]])
  await expectError('An activador cannot take notices (the admin\'s email is not for them)', () => as('nora', `select * from take_acceptance_notices($1)`, [U.nora]))
  await expectError('Anonymous cannot take notices', () => asAnon(`select * from take_acceptance_notices('${U.nora}')`))
  await sys(`update auth.users set email = 'carla@example.com' where id = $1`, [U.carla])
  const nora = await take('nora')
  check('Nora accepted: Carla, who invited her, is the one told', nora.length === 1 && nora[0].company === 'Panda' && nora[0].person_first === 'Nora'
    && nora[0].inviter_first === 'Carla' && nora[0].to_inviter && nora[0].recipients.join() === 'carla@example.com' && nora[0].team === 'Norte')
  check('Only once: taking again gives nothing', (await take('nora')).length === 0)
  const agus = await take('agus')
  check('Agus declined one and accepted another: only the accepted one is told', agus.length === 1 && agus[0].company === 'Distribuidora Sur')
  // Carla without an email: the company's other active admins are told instead.
  await sys(`update auth.users set email = null where id = $1`, [U.carla])
  await sys(`update membership set roles = '{merchandiser,admin}' where company_id = $1 and person_id = $2`, [panda, await pid('agus')])
  const omar = await take('omar')
  check('Inviter without email: the other admins with email are told', omar.length === 1 && !omar[0].to_inviter && omar[0].recipients.join() === 'agus@example.com')
  await sys(`update membership set roles = '{merchandiser}' where company_id = $1 and person_id = $2`, [panda, await pid('agus')])
  await sys(`update auth.users set email = null where id = $1`, [U.carla])
}

// ---- A visit left in progress for 12 hours goes back to pending, without its record
{
  const wStale = (await sys(`insert into workday (company_id, merchandiser_id, work_date, status, created_by) values ($1, $2, '2026-09-22', 'published', $2) returning id`, [panda, agus]))[0].id
  const sStale = (await sys(`insert into store (company_id, address) values ($1, 'Holmberg 2800') returning id`, [panda]))[0].id
  const newVisit = async () => (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by, task) values ($1, $2, $3, '2026-09-22', $4, $3, 'Armar puntera') returning id`, [panda, wStale, agus, sStale]))[0].id
  const vStale = await newVisit(), vFresh = await newVisit()
  const assigned = (await sys(`insert into display (company_id, visit_id, display_type_id, source) values ($1, $2, $3, 'assigned') returning id`, [panda, vStale, endcap]))[0].id
  const found = (await sys(`insert into display (company_id, visit_id, display_type_id, source) values ($1, $2, $3, 'found') returning id`, [panda, vStale, endcap]))[0].id
  for (const v of [vStale, vFresh]) {
    await sys(`insert into photo (id, company_id, visit_id, kind, taken_at, uploaded_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), null, 1, 1, 1, $3)`, [panda, v, agus])
    await sys(`update photo set uploaded_at = now() where visit_id = $1`, [v]) // the arrival
  }
  await sys(`insert into photo (id, company_id, visit_id, display_id, kind, taken_at, uploaded_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, $3, 'before', now(), now(), 1, 1, 1, $4)`, [panda, vStale, assigned, agus])
  await sys(`insert into visit_metric (company_id, visit_id, metric_id, quantity) values ($1, $2, $3, 4)`, [panda, vStale, kits])
  await sys(`update visit set consent = 'yes', notes = 'Faltó SKYY', rapport = 'welcoming', arrived_at = now() - interval '13 hours' where id = $1`, [vStale])
  await sys(`update visit set arrived_at = now() - interval '11 hours' where id = $1`, [vFresh])
  await expectError('Nobody can expire visits from the app', () => as('carla', `select private.expire_stale_visits()`))
  check('Only the visits in progress for 12 hours expire', (await sys(`select private.expire_stale_visits() n`))[0].n === 1)
  const after = (await sys(`select work_status::text s, arrived_at, consent, notes, rapport, task, deleted_at from visit where id = $1`, [vStale]))[0]
  check('It is pending again, as if nobody had arrived, and keeps its task', after.s === 'pending' && !after.arrived_at && !after.consent && !after.notes && !after.rapport && after.task === 'Armar puntera' && !after.deleted_at)
  check('Its photos, work numbers and found displays are gone; the assigned display stays',
    (await sys(`select count(*)::int n from photo where visit_id = $1 and deleted_at is null`, [vStale]))[0].n === 0
    && (await sys(`select count(*)::int n from visit_metric where visit_id = $1`, [vStale]))[0].n === 0
    && (await sys(`select deleted_at is null a from display where id = $1`, [assigned]))[0].a === true
    && (await sys(`select deleted_at is not null f from display where id = $1`, [found]))[0].f === true)
  check('The history says it went back to pending, with no one doing it',
    (await sys(`select count(*)::int n from visit_event where visit_id = $1 and kind = 'work' and from_value = 'in_progress' and to_value = 'pending' and actor_id is null`, [vStale]))[0].n === 1)
  check('The one started 11 hours ago stays in progress', (await sys(`select work_status::text s from visit where id = $1`, [vFresh]))[0].s === 'in_progress')
  const offered = await as('agus', `select visit_id from resumable_visits($1, '2026-09-23')`, [panda])
  check('The next day it is offered with the pending ones', offered.some((r) => r.visit_id === vStale))
  check('Running again does nothing', (await sys(`select private.expire_stale_visits() n`))[0].n === 0)
  await sys(`update visit set deleted_at = now() where workday_id = $1`, [wStale])
}

// ---- Bundled reads: who I am and a company's catalogs, one request each
{
  const id = (await as('agus', `select my_identity() j`))[0].j
  const mine = await as('agus', `select id from membership where person_id = $1`, [agus])
  check('my_identity: the person, private data and memberships, as the separate reads gave them',
    id.person?.id === agus && id.person.dni === '34567890' && id.memberships.length === mine.length && id.memberships.every((m) => m.company?.name || m.company === null) && typeof id.has_password === 'boolean' && id.is_platform_admin === ((await as('agus', `select count(*)::int n from platform_admin`))[0].n > 0) && Array.isArray(id.invitations))
  await expectError('Anonymous cannot ask who it is', () => asAnon(`select my_identity()`))
  const cat = (await as('agus', `select company_catalogs($1) j`, [panda]))[0].j
  const direct = await as('agus', `select id from display_type where company_id = $1 and active`, [panda])
  check('company_catalogs: the same display types, channels, sellers and settings', cat.display_types.length === direct.length && Array.isArray(cat.channels) && Array.isArray(cat.sellers) && typeof cat.company?.show_whatsapp === 'boolean')
  const other = (await as('beto', `select company_catalogs($1) j`, [panda]))[0].j
  check('Another company gets nothing of Panda’s catalogs', other.brands.length === 0 && other.display_types.length === 0 && other.templates.length === 0 && other.sellers.length === 0 && other.company === null)
  await expectError('Anonymous cannot read catalogs', () => asAnon(`select company_catalogs('${panda}')`))
}

// ---- Profile: photo and phone, by their owner only
{
  const uid = U.agus
  await as('agus', `update person set avatar_path = $1 where id = $2`, [`${uid}/1792740000000.jpg`, agus])
  check('I set my own profile photo, and my_identity returns it', (await as('agus', `select my_identity() j`))[0].j.person.avatar_path === `${uid}/1792740000000.jpg`)
  check('A coworker sees it with my name', (await as('martin', `select avatar_path from person where id = $1`, [agus]))[0]?.avatar_path === `${uid}/1792740000000.jpg`)
  await expectError('A photo from someone else’s folder is refused', () => as('agus', `update person set avatar_path = $1 where id = $2`, [`${U.martin}/1.jpg`, agus]), /avatar_own_folder/)
  const r = await as('martin', `update person set avatar_path = null where id = $1 returning id`, [agus])
  check('Nobody else changes my photo', r.length === 0)
  await as('agus', `update person set avatar_path = null where id = $1`, [agus])
  await sys(`update person_private set phone_verified_at = now() where person_id = $1`, [agus])
  await as('agus', `update person_private set phone = '+5491144443333' where person_id = $1`, [agus])
  const ph = (await sys(`select phone, phone_verified_at from person_private where person_id = $1`, [agus]))[0]
  check('I change my phone; the new number is not verified', ph.phone === '+5491144443333' && ph.phone_verified_at === null)
  await expectError('…and it must look like a phone', () => as('agus', `update person_private set phone = 'abc' where person_id = $1`, [agus]))
  await expectError('The DNI is not editable', () => as('agus', `update person_private set dni = '11222333' where person_id = $1`, [agus]))
}

// ---- A seller loaded by name is the same seller when that person joins
{
  const loaded = async (name) => (await as('carla', `insert into seller (company_id, name) values ($1, $2) returning id`, [panda, name]))[0].id
  const membershipIn = async (who) => (await sys(`select m.id from membership m join person p on p.id = m.person_id where p.auth_user_id = $1 and m.company_id = $2`, [U[who], panda]))[0].id
  const personOf = async (id) => (await sys(`select person_id from seller where id = $1`, [id]))[0].person_id

  // 1. The admin says who they are when inviting
  const belgrano = await loaded('La de Belgrano')
  const sStore = (await sys(`insert into store (company_id, address, seller_id) values ($1, 'Cabildo 2000', $2) returning id`, [panda, belgrano]))[0].id
  await expectError('Only a seller free to link, and with the seller role', () => as('carla', `select create_invitation($1, '46000111', 'sara@example.com', '{merchandiser}', null, null, $2, $3)`, [panda, tok('sara0'), belgrano]), /not free/)
  await as('carla', `select create_invitation($1, '46000111', 'sara@example.com', '{seller}', null, null, $2, $3)`, [panda, tok('sara'), belgrano])
  await as('sara', `select complete_identity('46000111', 'Sara', 'Ibáñez', null, '+5491166660000')`)
  await as('sara', `select accept_invitation($1)`, [tok('sara')])
  const sara = await pid('sara')
  check('Accepting links the seller the admin chose, with its stores', (await personOf(belgrano)) === sara)
  check('…and no second seller with her name', (await sys(`select count(*)::int n from seller where company_id = $1 and (person_id = $2 or name = 'Sara Ibáñez')`, [panda, sara]))[0].n === 1)
  check('She sees those stores as her clients', (await as('sara', `select id from seller_stores($1)`, [panda])).some((r) => r.id === sStore))

  // 2. Automatic: first name + start of the surname, only when one fits
  const omarSeller = await loaded('Omar Pa')
  const omarM = await membershipIn('omar')
  await as('carla', `update membership set roles = '{merchandiser,seller}' where id = $1`, [omarM])
  check('"Omar Pa" is Omar Paz', (await personOf(omarSeller)) === (await pid('omar')))
  const luciaA = await loaded('Lucía Gó'), luciaB = await loaded('Lucia G')
  const luciaM = await membershipIn('lucia')
  await as('carla', `update membership set roles = '{merchandiser,seller}' where id = $1`, [luciaM])
  const lucia = await pid('lucia')
  const luciaNew = (await sys(`select id from seller where company_id = $1 and person_id = $2`, [panda, lucia]))[0]?.id
  check('With two that could be her, none is guessed: one with her name', (await personOf(luciaA)) === null && (await personOf(luciaB)) === null
    && (await sys(`select name from seller where id = $1`, [luciaNew]))[0]?.name === 'Lucía Gómez')

  // 3. Merging duplicates
  const s2 = (await sys(`insert into store (company_id, address, seller_id) values ($1, 'Juramento 2101', $2) returning id`, [panda, luciaA]))[0].id
  await expectError('A supervisor cannot merge sellers', () => as('martin', `select merge_sellers($1, $2)`, [luciaNew, luciaA]), /admin/)
  await expectError('Another company cannot merge Panda’s', () => as('beto', `select merge_sellers($1, $2)`, [luciaNew, luciaA]), /admin/)
  check('Merging moves the stores to the one kept', (await as('carla', `select merge_sellers($1, $2) n`, [luciaNew, luciaA]))[0].n === 1
    && (await sys(`select seller_id from store where id = $1`, [s2]))[0].seller_id === luciaNew)
  check('…and the other one goes inactive', (await sys(`select active from seller where id = $1`, [luciaA]))[0].active === false)
  await expectError('Two sellers with a user are not merged', () => as('carla', `select merge_sellers($1, $2)`, [luciaNew, belgrano]), /Both/)
  await as('carla', `select merge_sellers($1, $2)`, [luciaB, luciaNew])
  check('Keeping the one by name: the user comes with the stores', (await personOf(luciaB)) === lucia && (await personOf(luciaNew)) === null
    && (await sys(`select seller_id from store where id = $1`, [s2]))[0].seller_id === luciaB)

  await as('carla', `update membership set roles = '{merchandiser}' where id = any($1::uuid[])`, [[omarM, luciaM]])
  await sys(`update store set deleted_at = now() where id = any($1::uuid[])`, [[sStore, s2]])
}

// ---- Pasting several stores: each line on its own, with the reason when it fails
{
  const day = (await as('agus', `select open_workday($1, '2026-11-02') id`, [panda]))[0].id
  const known = (await sys(`insert into store (company_id, address, customer_number) values ($1, 'Mosconi 3235', '91355') returning id`, [panda]))[0].id
  await sys(`insert into store (company_id, address, customer_number, deleted_at) values ($1, 'Congreso 3576', '90525', now())`, [panda])
  const rows = [
    { customer_number: '91362', address: 'José Cubas 2770', channel: autoservicio, seller: flor, task: ' Avisar si falta algo · PDF pág. 2 ' },
    { customer_number: '91355', address: 'Otra dirección 1', channel: autoservicio },
    { customer_number: '90525', address: 'Congreso 3576' },
    { customer_number: '91362', address: 'José Cubas 2770 (repetida)' },
    { customer_number: '99999' },
    { address: 'Vallejos 3136', channel: kiosco },
  ]
  const res = await as('agus', `select * from add_visits($1, $2) order by idx`, [day, JSON.stringify(rows)])
  const by = (i) => res.find((x) => x.idx === i)
  check('add_visits: one result per line', res.length === rows.length)
  check('A new store is created with its channel and seller', by(0).created && by(0).error === null
    && (await sys(`select channel_id, seller_id from store where id = $1`, [by(0).store_id]))[0].seller_id === flor)
  check('A pasted line keeps its task; one without leaves none', (await sys(`select task from visit where id = $1`, [by(0).visit_id]))[0].task === 'Avisar si falta algo · PDF pág. 2'
    && (await sys(`select task from visit where id = $1`, [by(5).visit_id]))[0].task === null)
  check('A known customer number reuses its store', by(1).store_id === known && by(1).matched_by === 'customer'
    && (await sys(`select channel_id from store where id = $1`, [known]))[0].channel_id === autoservicio)
  check('An archived customer number is reported with its address, not reused', by(2).error === 'archived_customer' && by(2).detail === 'Congreso 3576' && by(2).visit_id === null)
  check('The same number twice in the paste is one store, already in the day', by(3).store_id === by(0).store_id && by(3).created === false && by(3).error === null)
  check('Only a number nobody knows: asks for the address', by(4).error === 'no_address')
  check('…and the lines after a failure are still added', by(5).created && by(5).error === null)
  check('The day has the three stores once each', (await sys(`select count(*)::int n from visit where workday_id = $1 and deleted_at is null`, [day]))[0].n === 3)
  const again = await as('agus', `select * from add_visits($1, $2) order by idx`, [day, JSON.stringify(rows)])
  check('Pasting again adds nothing twice', again.filter((x) => x.created).length === 0
    && (await sys(`select count(*)::int n from visit where workday_id = $1 and deleted_at is null`, [day]))[0].n === 3)
  await expectError('Beto cannot paste into Agus’s day', () => as('beto', `select * from add_visits($1, $2)`, [day, '[]']), /not found/)
  await sys(`update visit set deleted_at = now() where workday_id = $1`, [day])
}

// ---- The directory's stores reused: the number with zeros, the address written another way
{
  const day = (await as('agus', `select open_workday($1, '2026-11-03') id`, [panda]))[0].id
  const callao = (await sys(`insert into store (company_id, address) values ($1, 'Av. Callao 2000') returning id`, [panda]))[0].id
  const zeros = (await sys(`insert into store (company_id, address, customer_number) values ($1, 'Pareja 2351', '00975') returning id`, [panda]))[0].id
  const other = (await sys(`insert into store (company_id, address, customer_number) values ($1, 'Lavalle 1500', '91700') returning id`, [panda]))[0].id
  const rows = [
    { customer_number: '99320', address: 'Callao 2000' },
    { customer_number: '975', address: 'Pareja 2351' },
    { customer_number: '91800', address: 'Lavalle 1500' },
  ]
  const seen = await as('agus', `select * from match_day_stores($1, $2) order by idx`, [panda, JSON.stringify(rows)])
  check('The review knows which rows are directory stores, and which', seen.length === 2
    && seen[0].idx === 0 && seen[0].store_id === callao && seen[0].matched_by === 'address' && seen[0].address === 'Av. Callao 2000'
    && seen[1].idx === 1 && seen[1].store_id === zeros && seen[1].matched_by === 'customer')
  check('Another company learns nothing from it', (await as('beto', `select count(*)::int n from match_day_stores($1, $2)`, [panda, JSON.stringify(rows)]))[0].n === 0)
  const res = await as('agus', `select * from add_visits($1, $2) order by idx`, [day, JSON.stringify(rows)])
  check('"Callao 2000" is the directory\'s "Av. Callao 2000", not a new store', res[0].store_id === callao && res[0].matched_by === 'address')
  check('A number with zeros in front is the same customer', res[1].store_id === zeros && res[1].matched_by === 'customer')
  check('The same address with another customer number is another store', res[2].store_id !== other && res[2].created)
  await sys(`update visit set deleted_at = now() where workday_id = $1`, [day])
  await sys(`update store set deleted_at = now() where id = any($1::uuid[])`, [[callao, zeros, other, res[2].store_id]])
}

// ---- Extra means added once the shift started, whoever added it
{
  const today = (await sys(`select (now() at time zone 'America/Argentina/Buenos_Aires')::date::text d`))[0].d
  const member = (await sys(`select m.id from membership m join person p on p.id = m.person_id where p.auth_user_id = $1 and m.company_id = $2`, [U.agus, panda]))[0].id
  const day = (await as('agus', `select open_workday($1, $2) id`, [panda, today]))[0].id
  const sourceOf = async (address) => (await sys(`select v.source::text s from visit v join store s on s.id = v.store_id where v.workday_id = $1 and lower(s.address) = lower($2)`, [day, address]))[0]?.s
  await sys(`update membership set shift_start = '23:59', shift_end = '23:59:59' where id = $1`, [member])
  await as('agus', `select add_visit($1, p_address => 'Antes del turno 100')`, [day])
  check('Added before the shift starts: part of the day, even by the merchandiser', (await sourceOf('Antes del turno 100')) === 'assigned')
  await sys(`update membership set shift_start = '00:00', shift_end = '23:59:59' where id = $1`, [member])
  await as('agus', `select add_visit($1, p_address => 'Ya empezó 200')`, [day])
  check('Added once the shift started: an extra', (await sourceOf('Ya empezó 200')) === 'added')
  const future = (await as('agus', `select open_workday($1, '2099-01-05') id`, [panda]))[0].id
  await as('agus', `select add_visit($1, p_address => 'Mañana 300')`, [future])
  check('A day planned ahead is not extra', (await sys(`select source::text s from visit where workday_id = $1`, [future]))[0].s === 'assigned')
  await sys(`update membership set shift_start = null, shift_end = null where id = $1`, [member])
  await sys(`update visit set deleted_at = now() where workday_id = any($1::uuid[])`, [[day, future]])
}

// ---- The directory in the order picked
{
  const sorted = async (sort) => (await as('martin', `select id, name, address, customer_number, area, last_visit_date, visits_30d from store_directory_v2($1, p_sort => $2, p_limit => 200)`, [panda, sort]))
  const isSorted = (xs, cmp) => xs.every((x, i) => i === 0 || cmp(xs[i - 1], x) <= 0)
  const byName = await sorted('name')
  check('Sorting keeps every store, whatever the order', (await sorted('newest')).length === byName.length && byName.length > 3)
  const nums = (await sorted('customer')).map((r) => r.customer_number)
  const withNum = nums.filter((n) => n !== null)
  check('By customer number: as numbers (9 before 10), the ones without last', nums.slice(withNum.length).every((n) => n === null)
    && isSorted(withNum, (a, b) => a.length - b.length || a.localeCompare(b)))
  const recent = (await sorted('recent_visit')).map((r) => r.last_visit_date && new Date(r.last_visit_date).toISOString())
  const visited = recent.filter(Boolean)
  check('Visited most recently first, never visited last', isSorted(visited, (a, b) => (a < b ? 1 : a > b ? -1 : 0)) && recent.slice(visited.length).every((d) => d === null))
  const oldest = (await sorted('oldest_visit')).map((r) => r.last_visit_date)
  check('Longest without a visit first: never visited at the top', oldest[0] === null)
  check('Most visited in 30 days first', isSorted((await sorted('most_visits')).map((r) => r.visits_30d), (a, b) => b - a))
  const areas = (await sorted('area')).map((r) => r.area).filter(Boolean)
  check('By area: each area together', areas.every((a, i) => i === 0 || a === areas[i - 1] || !areas.slice(0, i).includes(a)))
  check('An unknown order falls back to the name', (await sorted('whatever')).map((r) => r.id).join() === byName.map((r) => r.id).join())
}

// ---- Reports: the raw facts of a period
{
  const facts = async (who) => (await as(who, `select report_facts($1, '2026-01-01', '2026-12-31') f`, [panda]))[0].f
  const sup = await facts('martin')
  const all = await facts('carla')
  check('report_facts: visits, work totals, brands, people and stores', Array.isArray(sup.visits) && Array.isArray(sup.metrics) && Array.isArray(sup.brands) && sup.stores.length > 0
    && sup.visits.every((v) => sup.people.some((p) => p.id === v.m && p.first)))
  check('…an admin sees the company, a supervisor their team', all.visits.length >= sup.visits.length && sup.visits.length > 0)
  check('…each visit once, with its status, store and timing', sup.visits.every((v) => v.id && v.d && v.ws && v.s && typeof v.dt === 'number'))
  check('…a visit moved to another day counts once', new Set(all.visits.map((v) => v.id)).size === all.visits.length
    && !all.visits.some((v) => all.visits.some((w) => w.res && v.id !== w.id && v.s === w.s && v.d === w.d)))
  check('…another company gets nothing of Panda', (await facts('beto')).visits.length === 0 && (await facts('beto')).stores.length === 0)
  const narrow = (await as('carla', `select report_facts($1, '2026-10-12', '2026-10-12') f`, [panda]))[0].f
  check('…only the days asked', narrow.visits.every((v) => String(v.d) === '2026-10-12'))
}

// Password detection (Google users who later set a password)
await sys(`update auth.users set encrypted_password = '$2a$10$hash' where id = $1`, [U.agus]);
check('has_password is true for a user with a password', (await as('agus', `select has_password() v`))[0].v === true);
check('has_password is false for a user without one', (await as('lucia', `select has_password() v`))[0].v === false);
await expectError('Anonymous cannot call has_password', () => asAnon(`select has_password()`));

// ---- The activador fixes where a store of their day is (and only that)
{
  const mine = (await sys(`insert into store (company_id, address, area) values ($1, 'Thames 1100', 'Palermo') returning id`, [panda]))[0].id
  const notMine = (await sys(`insert into store (company_id, address, customer_number) values ($1, 'Gorriti 4000', '777') returning id`, [panda]))[0].id
  const day = (await as('agus', `select open_workday($1, '2099-02-01') id`, [panda]))[0].id
  await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, '2099-02-01', $4, $3)`, [panda, day, agus, mine])
  await as('agus', `select fix_store_location($1, -34.5889, -58.4301, 'Thames 1150')`, [mine])
  const fixed = (await sys(`select lat, lng, address, location_status::text st, located_by, located_at from store where id = $1`, [mine]))[0]
  check('Agus fixes the pin and the street number of a store of his day', fixed.lat === -34.5889 && fixed.address === 'Thames 1150' && fixed.st === 'verified')
  check('The store says who fixed it and when', fixed.located_by === agus && fixed.located_at !== null)
  check('His supervisor sees who fixed it', (await as('martin', `select located_by from store where id = $1`, [mine]))[0].located_by === agus)
  await expectError('Not a store outside his days', () => as('agus', `select fix_store_location($1, -34.58, -58.42)`, [notMine]), /own workdays/)
  await expectError('Lucía (not her day) cannot either', () => as('lucia', `select fix_store_location($1, -34.58, -58.42)`, [mine]), /own workdays/)
  await expectError('Nor another company', () => as('beto', `select fix_store_location($1, -34.58, -58.42)`, [mine]), /not found|own workdays/)
  await expectError('A pin outside Argentina is refused', () => as('agus', `select fix_store_location($1, 40.4, -3.7)`, [mine]), /outside Argentina/)
  await expectError('He still cannot edit the store directly', () => as('agus', `update store set customer_number = '1' where id = $1 returning id`, [mine]).then((r) => { if (!r.length) throw new Error('permission: no rows') }), /permission|no rows/)
  await as('martin', `update store set lat = -34.59, lng = -58.43 where id = $1`, [mine])
  check('Moved by the supervisor: no longer the activador\'s fix', (await sys(`select located_by from store where id = $1`, [mine]))[0].located_by === null)
  await as('martin', `select fix_store_location($1, -34.58, -58.42)`, [notMine])
  check('A supervisor may use it too', (await sys(`select located_by from store where id = $1`, [notMine]))[0].located_by === martin)
  await sys(`update visit set deleted_at = now() where workday_id = $1`, [day])
}

// ---- The company's look for the photo presentations
{
  await as('carla', `update company set slides_cover_path = $2, slides_page_path = $3 where id = $1`, [panda, `${panda}/cover-1.png`, `${panda}/page-1.png`])
  check('An admin sets the presentation backgrounds', (await as('martin', `select slides_cover_path from company where id = $1`, [panda]))[0].slides_cover_path === `${panda}/cover-1.png`)
  const tried = await as('martin', `update company set slides_cover_path = 'x' where id = $1 returning id`, [panda])
  check('A supervisor cannot change them', tried.length === 0 && (await sys(`select slides_cover_path from company where id = $1`, [panda]))[0].slides_cover_path === `${panda}/cover-1.png`)
  check('Another company does not see them', (await as('beto', `select slides_cover_path from company where id = $1`, [panda])).length === 0)
}

// ---- An admin deletes a seller nobody depends on
{
  const [{ id: spare }] = await as('carla', `insert into seller (company_id, name) values ($1, 'Mirko') returning id`, [panda])
  const [{ id: busy }] = await as('carla', `insert into seller (company_id, name) values ($1, 'Con comercios') returning id`, [panda])
  await sys(`insert into store (company_id, address, seller_id, deleted_at) values ($1, 'Archivado 100', $2, now())`, [panda, busy])
  await expectError('A supervisor cannot delete sellers', () => as('martin', `select delete_seller($1)`, [spare]), /admin/)
  await expectError('Nor another company', () => as('beto', `select delete_seller($1)`, [spare]), /admin/)
  await expectError('Not one with stores (archived ones count)', () => as('carla', `select delete_seller($1)`, [busy]), /has 1 stores/)
  await expectError('Not one with a Visitario user', () => as('carla', `select delete_seller($1)`, [noraSeller]), /user/)
  await as('carla', `select delete_seller($1)`, [spare])
  check('The admin deletes a seller without user nor stores', (await sys(`select 1 from seller where id = $1`, [spare])).length === 0)
}

// ---- The activador sees the store's history from a visit of their day (read only)
{
  const lucia = await pid('lucia')
  const corner = (await sys(`insert into store (company_id, address) values ($1, 'Historial 123') returning id`, [panda]))[0].id
  const elsewhere = (await sys(`insert into store (company_id, address) values ($1, 'Ajeno 456') returning id`, [panda]))[0].id
  const wAgus = (await as('agus', `select open_workday($1, '2099-03-01') id`, [panda]))[0].id
  const wLucia = (await as('lucia', `select open_workday($1, '2099-03-08') id`, [panda]))[0].id
  const past = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by, work_status, consent, notes, finished_at)
    values ($1, $2, $3, '2099-03-01', $4, $3, 'done', 'yes', 'Góndola armada', now()) returning id`, [panda, wAgus, agus, corner]))[0].id
  const pending = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, '2099-03-01', $4, $3) returning id`, [panda, wAgus, agus, elsewhere]))[0].id
  // Finished, without walking it through the guards (they want the storefront photo first).
  await sys(`set session_replication_role = replica`)
  await sys(`update visit set work_status = 'done', consent = 'yes', arrived_at = now(), finished_at = now() where id = $1`, [past])
  await sys(`set session_replication_role = origin`)
  const mine = (await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, '2099-03-08', $4, $3) returning id`, [panda, wLucia, lucia, corner]))[0].id
  const shelf = (await sys(`insert into display (company_id, visit_id, display_type_id) values ($1, $2, $3) returning id`, [panda, past, endcap]))[0].id
  const shot = (await sys(`insert into photo (id, company_id, visit_id, display_id, kind, taken_at, bytes, width, height, created_by, uploaded_at)
    values (gen_random_uuid(), $1, $2, $3, 'after', now(), 1000, 1400, 1050, $4, now()) returning id`, [panda, past, shelf, agus]))[0].id

  const list = await as('lucia', `select * from store_history($1)`, [mine])
  check('Lucía sees the store’s past visits from her visit, by anyone', list.length === 1 && list[0].id === past && list[0].merchandiser === 'Agustín' && list[0].afters === 1)
  const one = (await as('lucia', `select history_visit($1) v`, [past]))[0].v
  check('…and each one in detail: notes, displays and photos', one?.notes === 'Góndola armada' && one.display.length === 1 && one.photo[0].id === shot)
  check('…and may get its photos', (await as('lucia', `select id from history_photos($1::uuid[])`, [[shot]])).length === 1)
  check('Not unfinished visits, nor stores outside her days', (await as('lucia', `select history_visit($1) v`, [pending]))[0].v === null)
  check('Not from someone else’s visit', (await as('lucia', `select * from store_history($1)`, [pending])).length === 0)
  check('Still read only: no editing Agus’s displays', (await as('lucia', `update display set reference = 'x' where id = $1 returning id`, [shelf])).length === 0)
  check('Nor seeing them through the tables', (await as('lucia', `select id from visit where id = $1`, [past])).length === 0)
  check('Another company sees nothing', (await as('beto', `select history_visit($1) v`, [past]))[0].v === null && (await as('beto', `select id from history_photos($1::uuid[])`, [[shot]])).length === 0)
  await expectError('Anonymous cannot ask', () => asAnon(`select * from store_history($1)`, [mine]))
  await sys(`update visit set deleted_at = now() where id = any($1::uuid[])`, [[past, pending, mine]])
}

// Cropping a photo: the merchandiser until approval, a supervisor always; only through the function.
{
  await expectError('Agus cannot crop a photo of his approved visit', () => as('agus', `select set_photo_crop($1, '{0.1,0.1,0.8,0.7}')`, [p2]), /approved/)
  await as('martin', `select set_photo_crop($1, '{0.1,0.2,0.8,0.7}')`, [p2])
  const c = (await sys(`select crop from photo where id = $1`, [p2]))[0].crop
  check('Martín crops it, approved and all', Array.isArray(c) && Math.abs(c[1] - 0.2) < 1e-6 && Math.abs(c[3] - 0.7) < 1e-6)
  await expectError('Not by writing the column', () => as('martin', `update photo set crop = '{0,0,0.5,0.5}' where id = $1`, [p2]))
  await expectError('A crop must stay inside the picture', () => as('martin', `select set_photo_crop($1, '{0.5,0,0.8,1}')`, [p2]), /check/)
  await expectError('Another company cannot', () => as('beto', `select set_photo_crop($1, null)`, [p2]), /permission/)
  await as('martin', `select set_photo_crop($1, '{0,0,1,1}')`, [p2])
  check('The whole picture is no crop', (await sys(`select crop from photo where id = $1`, [p2]))[0].crop === null)
  const corner = (await sys(`insert into store (company_id, address) values ($1, 'Recorte 10') returning id`, [panda]))[0].id
  const day = (await as('agus', `select open_workday($1, '2099-04-01') id`, [panda]))[0].id
  const open = (await as('agus', `select add_visit($1, p_store => $2) id`, [day, corner]))[0].id
  const shot = '01926f00-0000-7000-8000-00000000f0c1'
  await as('agus', `insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by) values ($1, $2, $3, 'storefront', now(), 1000, 1400, 1050, $4)`, [shot, panda, open, agus])
  await as('agus', `select set_photo_crop($1, '{0,0.25,1,0.5}')`, [shot])
  const mine = (await sys(`select crop, deleted_at, sort_order from photo where id = $1`, [shot]))[0]
  check('Agus crops a photo of his open visit, nothing else changes', Math.abs(mine.crop[1] - 0.25) < 1e-6 && mine.deleted_at === null && mine.sort_order === 0)
  await sys(`update visit set deleted_at = now() where id = $1`, [open])
}

// Novedades: reported from a visit, seen by whoever sees the visit, resolved by a supervisor or admin.
{
  const types = await as('lucia', `select id, name from issue_type order by sort_order`)
  check('Every company starts with the usual kinds of novedad', types.length === 7 && types[0].name === 'Necesita pedido'
    && (await sys(`select count(*)::int n from issue_type where company_id = $1`, [other]))[0].n === 7)
  check('…and they travel with the catalogs', ((await as('lucia', `select company_catalogs($1) c`, [panda]))[0].c.issue_types ?? []).length === 7)
  const order = types[0].id
  const shop = (await sys(`insert into store (company_id, address) values ($1, 'Novedad 100') returning id`, [panda]))[0].id
  const day = (await as('lucia', `select open_workday($1, '2099-05-01') id`, [panda]))[0].id
  const visit = (await as('lucia', `select add_visit($1, p_store => $2) id`, [day, shop]))[0].id
  const issue = '01926f00-0000-7000-8000-0000000015a1'
  const send = () => as('lucia', `insert into store_issue (id, company_id, store_id, visit_id, type_id, note) values ($1, $2, $3, $4, $5, '  2 cajas de SKYY 750 ') on conflict (id) do nothing`, [issue, panda, s1, visit, order])
  await send()
  await send()
  const row = (await sys(`select * from store_issue where id = $1`, [issue]))[0]
  check('Lucía reports it: hers, open, of the visit’s store (whatever the phone said), sent twice once',
    row.created_by === await pid('lucia') && row.status === 'open' && row.store_id === shop && row.note === '2 cajas de SKYY 750'
    && (await sys(`select count(*)::int n from store_issue where visit_id = $1`, [visit]))[0].n === 1)
  check('Lucía and the admin see it', (await as('lucia', `select id from store_issue`)).length === 1 && (await as('carla', `select id from store_issue where id = $1`, [issue])).length === 1)
  check('Not Martín (another team), nor another company', (await as('martin', `select id from store_issue where id = $1`, [issue])).length === 0 && (await as('beto', `select id from store_issue`)).length === 0)
  await expectError('Another company cannot report on a Panda visit', () => as('beto', `insert into store_issue (id, company_id, store_id, visit_id, type_id) values (gen_random_uuid(), $1, $2, $3, $4)`, [panda, shop, visit, order]), /permission|policy/)
  await expectError('Nobody edits it directly', () => as('lucia', `update store_issue set status = 'resolved' where id = $1`, [issue]), /permission/)
  await expectError('An activador does not resolve it', () => as('lucia', `select resolve_store_issue($1)`, [issue]), /supervisor/)
  await expectError('Martín cannot resolve what he does not see', () => as('martin', `select resolve_store_issue($1)`, [issue]), /not found/)
  await as('carla', `select resolve_store_issue($1, true, 'Pedido cargado')`, [issue])
  const done = (await sys(`select status::text s, resolved_by = $2 who, resolution from store_issue where id = $1`, [issue, await pid('carla')]))[0]
  check('The admin resolves it, with who and a note', done.s === 'resolved' && done.who === true && done.resolution === 'Pedido cargado')
  await as('lucia', `select remove_store_issue($1)`, [issue])
  check('Resolved, Lucía can no longer take it back', (await sys(`select deleted_at from store_issue where id = $1`, [issue]))[0].deleted_at === null)
  await as('carla', `select resolve_store_issue($1, false)`, [issue])
  check('Opened again, without who resolved it', (await sys(`select status::text s, resolved_by from store_issue where id = $1`, [issue]))[0].s === 'open')
  await as('lucia', `select remove_store_issue($1)`, [issue])
  check('Open, Lucía takes it back', (await sys(`select deleted_at is not null d from store_issue where id = $1`, [issue]))[0].d === true)
  await sys(`update visit set deleted_at = now() where id = $1`, [visit])
}

// The seller in the loop: their clients' novedades (they close them) and "después" photos.
{
  const [order] = await as('lucia', `select id from issue_type where name = 'Necesita pedido'`)
  const client = (await sys(`insert into store (company_id, address, seller_id) values ($1, 'Cliente de Nora 10', $2) returning id`, [panda, noraSeller]))[0].id
  const day = (await as('lucia', `select open_workday($1, '2099-06-01') id`, [panda]))[0].id
  const visit = (await as('lucia', `select add_visit($1, p_store => $2) id`, [day, client]))[0].id
  const issue = '01926f00-0000-7000-8000-0000000015b1'
  await as('lucia', `insert into store_issue (id, company_id, store_id, visit_id, type_id, note) values ($1, $2, $3, $4, $5, 'SKYY 750')`, [issue, panda, client, visit, order.id])
  check('The client’s seller sees the novedad', (await as('nora', `select id from store_issue where id = $1`, [issue])).length === 1)
  check('…another seller or another team does not', (await as('martin', `select id from store_issue where id = $1`, [issue])).length === 0)
  await expectError('A seller cannot resolve someone else’s client', () => as('agus', `select resolve_store_issue($1, true, 'x')`, [issue]))
  await as('nora', `select resolve_store_issue($1, true, 'Pedido cargado')`, [issue])
  const done = (await sys(`select status::text s, resolved_by = $2 who, resolution from store_issue where id = $1`, [issue, await pid('nora')]))[0]
  check('The seller closes it: “Pedido cargado”, by them', done.s === 'resolved' && done.who === true && done.resolution === 'Pedido cargado')

  const shot = '01926f00-0000-7000-8000-00000000f0d1'
  await as('lucia', `insert into photo (id, company_id, visit_id, kind, display_id, taken_at, bytes, width, height, created_by)
    select $1, $2, $3, 'storefront', null, now(), 1000, 1400, 1050, $4`, [shot, panda, visit, await pid('lucia')])
  await sys(`update photo set uploaded_at = now() where id = $1`, [shot])
  check('An unfinished activation: its photos are not the seller’s yet', (await as('nora', `select id from history_photos($1)`, [[shot]])).length === 0)
  await sys(`set session_replication_role = replica`)
  await sys(`update visit set work_status = 'done', consent = 'yes', arrived_at = now(), finished_at = now() where id = $1`, [visit])
  await sys(`set session_replication_role = origin`)
  check('Finished, the seller gets its photo links', (await as('nora', `select id from history_photos($1)`, [[shot]])).length === 1)
  check('…not another company', (await as('beto', `select id from history_photos($1)`, [[shot]])).length === 0)
  await sys(`update photo set kind = 'after', display_id = (select id from display where visit_id = $2 limit 1) where id = $1 and exists (select 1 from display where visit_id = $2)`, [shot, visit])
  const h = (await as('nora', `select client_history($1, $2) j`, [panda, client]))[0].j
  check('The client’s history lists each activation’s photos', Array.isArray(h.visits[0].photos))
  await sys(`update visit set deleted_at = now() where id = $1`, [visit])
}

// Pedidos de activación: the seller asks, the supervisor schedules it in a day or dismisses it.
{
  const client = (await sys(`insert into store (company_id, address, seller_id) values ($1, 'Pedido de Nora 20', $2) returning id`, [panda, noraSeller]))[0].id
  const req = (await as('nora', `select request_activation($1, 'Lanzamiento Aperol') id`, [client]))[0].id
  const again = (await as('nora', `select request_activation($1, 'Lanzamiento Aperol Spritz') id`, [client]))[0].id
  const row = (await sys(`select * from activation_request where id = $1`, [req]))[0]
  check('The seller asks to activate a client; asking again keeps one request', again === req && row.status === 'open' && row.note === 'Lanzamiento Aperol Spritz' && row.requested_by === await pid('nora'))
  await expectError('Only the client’s seller asks', () => as('agus', `select request_activation($1)`, [client]), /seller/)
  await expectError('Nobody writes it directly', () => as('nora', `update activation_request set status = 'scheduled' where id = $1`, [req]))
  check('The seller and the supervisor see it', (await as('nora', `select id from activation_request`)).length >= 1 && (await as('martin', `select id from activation_request where id = $1`, [req])).length === 1)
  check('…not an activador, nor another company', (await as('lucia', `select id from activation_request where id = $1`, [req])).length === 0 && (await as('beto', `select id from activation_request`)).length === 0)
  await expectError('A seller does not schedule it', () => as('nora', `select schedule_activation_request($1, $2, '2099-07-01')`, [req, agus]), /supervisor/)
  const stop = (await as('martin', `select schedule_activation_request($1, $2, '2099-07-01') id`, [req, agus]))[0].id
  const visit = (await sys(`select store_id, merchandiser_id, work_date::text d, task from visit where id = $1`, [stop]))[0]
  const done = (await sys(`select status::text s, visit_id, scheduled_for::text d, scheduled_merchandiser, answered_by from activation_request where id = $1`, [req]))[0]
  check('The supervisor schedules it: a stop in Agustín’s day with the seller’s note', visit.store_id === client && visit.merchandiser_id === agus && visit.d === '2099-07-01'
    && visit.task === 'Pedido de Nora: Lanzamiento Aperol Spritz' && done.s === 'scheduled' && done.visit_id === stop && done.d === '2099-07-01' && done.answered_by === await pid('martin'))
  await expectError('Already answered', () => as('martin', `select dismiss_activation_request($1)`, [req]), /already/)
  await as('martin', `update visit set deleted_at = now() where id = $1`, [stop])
  check('The stop taken out of the day: the request is open again', (await sys(`select status::text s, visit_id from activation_request where id = $1`, [req]))[0].s === 'open')
  await as('martin', `select dismiss_activation_request($1, 'Ya se activó la semana pasada')`, [req])
  check('…or dismissed, with a reason', (await sys(`select status::text s, answer from activation_request where id = $1`, [req]))[0].answer === 'Ya se activó la semana pasada')
  const next = (await as('nora', `select request_activation($1) id`, [client]))[0].id
  check('After an answer the seller can ask again', next !== req)
  await as('nora', `select cancel_activation_request($1)`, [next])
  check('…and take it back while open', (await sys(`select deleted_at is not null d from activation_request where id = $1`, [next]))[0].d === true)
}

// Stage B of the seller: their visits (with an order or not), coverage and target.
{
  const client = (await sys(`insert into store (company_id, address, seller_id) values ($1, 'Cliente de Nora 30', $2) returning id`, [panda, noraSeller]))[0].id
  const id = '01926f00-0000-7000-8000-0000000016a1'
  const lines = JSON.stringify([{ qty: 2, item: ' SKYY 750 caja x6 ' }, { qty: 1, item: '' }, { qty: 3, item: 'Aperol 1 L' }])
  await as('nora', `select record_seller_visit($1, $2, 'order', 'ignored', 'Pasar el jueves', $3::jsonb)`, [id, client, lines])
  await as('nora', `select record_seller_visit($1, $2, 'order', null, null, $3::jsonb)`, [id, client, lines])
  const v = (await sys(`select * from seller_visit where id = $1`, [id]))[0]
  check('The seller records a visit with an order: lines tidied, sent twice once', v.outcome === 'order' && v.reason === null && v.seller_id === noraSeller
    && v.order_lines.length === 2 && v.order_lines[0].item === 'SKYY 750 caja x6' && v.note === 'Pasar el jueves'
    && (await sys(`select count(*)::int n from seller_visit where store_id = $1`, [client]))[0].n === 1)
  await expectError('A wrong quantity is refused', () => as('nora', `select record_seller_visit(gen_random_uuid(), $1, 'order', null, null, '[{"qty": 0, "item": "x"}]'::jsonb)`, [client]), /quantity/)
  await expectError('Not someone else’s client', () => as('agus', `select record_seller_visit(gen_random_uuid(), $1, 'no_order', 'Tiene stock')`, [client]), /seller/)
  await expectError('Nobody writes it directly', () => as('nora', `update seller_visit set outcome = 'closed' where id = $1`, [id]))
  await as('nora', `select record_seller_visit(gen_random_uuid(), $1, 'no_order', 'Tiene stock', null, '[{"qty": 1, "item": "x"}]'::jsonb)`, [client])
  check('Without an order: the reason, no lines', (await sys(`select reason, jsonb_array_length(order_lines) n from seller_visit where store_id = $1 and outcome = 'no_order'`, [client]))[0].n === 0)
  check('The seller and the bosses see the visits; not an activador nor another company',
    (await as('nora', `select id from seller_visit where store_id = $1`, [client])).length === 2 && (await as('martin', `select id from seller_visit where store_id = $1`, [client])).length === 2
    && (await as('lucia', `select id from seller_visit`)).length === 0 && (await as('beto', `select id from seller_visit`)).length === 0)
  const mine = (await as('nora', `select * from seller_stores($1) where id = $2`, [panda, client]))[0]
  check('“Mis clientes” says when the seller last went', mine.my_last_outcome === 'no_order' && mine.my_last_visit !== null)

  await expectError('A seller does not set targets', () => as('nora', `select set_seller_target($1, 40)`, [noraSeller]), /target/)
  await as('martin', `select set_seller_target($1, 40)`, [noraSeller])
  const today = (await sys(`select (now() at time zone 'America/Argentina/Buenos_Aires')::date::text d`))[0].d
  const cov = (await as('martin', `select * from seller_coverage($1, $2, $2)`, [panda, today])).find((r) => r.seller_id === noraSeller)
  check('Coverage per seller: target, visits, orders, clients visited', cov?.monthly_target === 40 && cov.visits === 2 && cov.orders === 1 && cov.no_orders === 1 && cov.visited_clients === 1 && cov.clients >= 1)
  const own = await as('nora', `select seller_id from seller_coverage($1, $2, $2)`, [panda, today])
  check('A seller sees only their own coverage', own.length === 1 && own[0].seller_id === noraSeller)
  check('…another company, nothing', (await as('beto', `select * from seller_coverage($1, $2, $2)`, [panda, today])).length === 0)

  await as('agus', `select remove_seller_visit($1)`, [id])
  check('Only who recorded it takes it back', (await sys(`select deleted_at from seller_visit where id = $1`, [id]))[0].deleted_at === null)
  await as('nora', `select remove_seller_visit($1)`, [id])
  check('…the same day', (await sys(`select deleted_at is not null d from seller_visit where id = $1`, [id]))[0].d === true)
  await sys(`update seller set monthly_target = null where id = $1`, [noraSeller])
}

const carlaMembership = (await sys(`select id from membership where person_id = $1`, [await pid('carla')]))[0].id;
await expectError('A company cannot lose its last admin', () => as('carla', `update membership set roles = '{supervisor}' where id = $1`, [carlaMembership]), /admin/);

// ---- Armar recorrido: zones drawn by bosses, what stores have pending, a route into a day
{
  const ring = JSON.stringify([[-58.43, -34.58], [-58.42, -34.58], [-58.42, -34.57], [-58.43, -34.57]])
  const [{ id: zoneId }] = await as('martin', `insert into route_zone (company_id, name, ring, created_by) values ($1, 'Palermo Norte', $2, $3) returning id`, [panda, ring, martin])
  await expectError('A merchandiser does not draw zones', () => as('agus', `insert into route_zone (company_id, name, ring, created_by) values ($1, 'Mía', $2, $3)`, [panda, ring, agus]))
  await expectError('…nor in someone else’s name', () => as('martin', `insert into route_zone (company_id, name, ring, created_by) values ($1, 'Otra', $2, $3)`, [panda, ring, agus]))
  await expectError('Two zones with the same name', () => as('martin', `insert into route_zone (company_id, name, ring, created_by) values ($1, 'palermo norte ', $2, $3)`, [panda, ring, martin]))
  check('Everyone in the company sees the zones; another company does not', (await as('agus', `select id from route_zone`)).some((z) => z.id === zoneId)
    && (await as('beto', `select id from route_zone`)).length === 0)
  await as('agus', `update route_zone set name = 'Cambiada' where id = $1`, [zoneId])
  check('A merchandiser cannot rename a zone', (await sys(`select name from route_zone where id = $1`, [zoneId]))[0].name === 'Palermo Norte')
  await as('martin', `update route_zone set deleted_at = now() where id = $1`, [zoneId])
  check('A boss puts a zone away', (await sys(`select deleted_at is not null gone from route_zone where id = $1`, [zoneId]))[0].gone)
  await expectError('Zones are not deleted for real', () => as('martin', `delete from route_zone where id = $1`, [zoneId]))

  const day = '2026-12-01'
  const [{ plan_workday: wPlan }] = await as('martin', `select plan_workday($1, $2, $3)`, [panda, agus, day])
  const [{ add_stores_to_day: added }] = await as('martin', `select add_stores_to_day($1, $2)`, [wPlan, [s2, s1, s2]])
  const stops = await sys(`select store_id from visit where workday_id = $1 and deleted_at is null order by sort_order`, [wPlan])
  check(`The route goes into the day in order, without repeating (${added})`, added === 2 && stops[0]?.store_id === s2 && stops[1]?.store_id === s1)
  check('…and adding it again adds nothing', (await as('martin', `select add_stores_to_day($1, $2) n`, [wPlan, [s1]]))[0].n === 0)
  await expectError('A merchandiser cannot put stores into someone else’s day', () => as('lucia', `select add_stores_to_day($1, $2)`, [wPlan, [s1]]))
  const cand = await as('martin', `select * from route_candidates($1, $2)`, [panda, day])
  check(`What is planned that day shows, by whom (${JSON.stringify(cand.find((c) => c.store_id === s1))})`, cand.find((c) => c.store_id === s1)?.planned_for?.startsWith('Agus'))
  check('Only bosses see the candidates', (await as('agus', `select * from route_candidates($1, $2)`, [panda, day])).length === 0
    && (await as('beto', `select * from route_candidates($1, $2)`, [panda, day])).length === 0)
}

// ---- AI limits: a month per company (Visitario), a day per person (the admin), a day for the platform
{
  const lucia = await pid('lucia')
  check('A pilot company may use AI; a free one may not', (await sys(`select ai_allow($1, $2) a, ai_allow($3, null) b`, [panda, agus, other]))[0].a === null
    && (await sys(`select ai_allow($1, null) b`, [other]))[0].b === 'plan')
  await as('carla', `update company set ai_daily_per_person = 2 where id = $1`, [panda])
  await as('martin', `update company set ai_daily_per_person = 99 where id = $1`, [panda])
  check('Only the admin sets the captures per person per day', (await sys(`select ai_daily_per_person n from company where id = $1`, [panda]))[0].n === 2)
  await sys(`select record_ai_usage($1, 1, $2)`, [panda, agus])
  await sys(`select record_ai_usage($1, 1, $2)`, [panda, agus])
  check('Two captures today: Agus reached his day, Lucía did not', (await sys(`select ai_allow($1, $2) a, ai_allow($1, $3) l`, [panda, agus, lucia]))[0].a === 'person_day'
    && (await sys(`select ai_allow($1, $2) l`, [panda, lucia]))[0].l === null)
  check('The platform day closes everyone', (await sys(`select ai_allow($1, $2, 1) l`, [panda, lucia]))[0].l === 'platform_day')
  const q = (await as('agus', `select * from ai_quota($1)`, [panda]))[0]
  check(`Each one sees what is left (${JSON.stringify(q)})`, q?.my_today === 2 && q?.my_daily_limit === 2 && q?.month_limit === 1000 && q?.month_used >= 2)
  check('Another company sees no quota', (await as('beto', `select * from ai_quota($1)`, [panda])).length === 0)
  await expectError('Only Visitario sets the monthly limit', () => as('carla', `select platform_set_ai_limit($1, 5000)`, [panda]), /Visitario/)
  await as('agus', `select platform_set_ai_limit($1, 3)`, [panda])
  check('Visitario lowers the month: it is used up', (await sys(`select ai_allow($1, $2) l`, [panda, lucia]))[0].l === 'month')
  const listed = (await as('agus', `select ai_limit, ai_custom_limit from platform_companies() where id = $1`, [panda]))[0]
  check('The platform list shows the limit set', listed?.ai_limit === 3 && listed?.ai_custom_limit === 3)
  await as('agus', `select platform_set_ai_limit($1, null)`, [panda])
  check('Back to the plan', (await sys(`select private.ai_month_limit($1) n`, [panda]))[0].n === 1000)
  check('Today on the platform', (await as('agus', `select ai_captures_today n from platform_totals()`))[0].n >= 2)
  const usage = (await as('carla', `select company_ai_usage($1) u`, [panda]))[0].u
  check(`The admin sees who used it and when (${JSON.stringify(usage.people)})`, usage.people.some((p) => p.name.startsWith('Agus') && p.month === 2 && p.today === 2) && usage.days.length >= 1)
  await expectError('A supervisor does not see the company AI usage', () => as('martin', `select company_ai_usage($1)`, [panda]), /admin/)
  check('Uses are seen by the company admin only', (await as('carla', `select count(*)::int n from ai_event where company_id = $1`, [panda]))[0].n >= 2
    && (await as('martin', `select * from ai_event`)).length === 0 && (await as('beto', `select * from ai_event`)).length === 0)
  await sys(`select record_ai_usage($1, 1, $2, 'plan')`, [panda, lucia])
  check('A route request is logged as a use of AI, apart from captures', (await sys(`select feature from ai_event where person_id = $1 order by id desc limit 1`, [lucia]))[0].feature === 'plan')
  await expectError('Only known uses', () => sys(`select record_ai_usage($1, 1, $2, 'chat')`, [panda, lucia]))
  await expectError('The app cannot log or ask on its own', () => as('carla', `select ai_allow($1, null)`, [panda]))
  await expectError('…nor write the log', () => as('carla', `insert into ai_event (company_id) values ($1)`, [panda]))
}

{
  console.log('\nClosing a company');
  // A company of its own: Beto is its admin, Lucía works there, Carla is invited.
  const [{ id: kiosco }] = await sys(`insert into company (name, kind) values ('Kiosco Sur', 'distributor') returning id`)
  const [beto, lucia, carla] = [await pid('beto'), await pid('lucia'), await pid('carla')]
  await sys(`insert into membership (company_id, person_id, roles, status) values ($1, $2, '{admin}', 'active'), ($1, $3, '{merchandiser}', 'active'), ($1, $4, '{supervisor}', 'invited')`, [kiosco, beto, lucia, carla])
  await sys(`insert into store (company_id, address) values ($1, 'Calle Falsa 123')`, [kiosco])
  // Whether someone is in: their own active membership there.
  const mine = async (who) => (await as(who, `select company_id from membership where company_id = $1 and status = 'active' and person_id = $2`, [kiosco, await pid(who)])).length

  const pre = (await as('beto', `select * from company_close_preview($1)`, [kiosco]))[0]
  check(`The admin sees what closing leaves without access (${JSON.stringify(pre)})`, pre?.members === 2 && pre?.invited === 1 && pre?.stores === 1)
  await expectError('Someone who works there cannot close it', () => as('lucia', `select close_company($1, 'Kiosco Sur')`, [kiosco]), /admins/)
  await expectError('…nor see the preview', () => as('lucia', `select * from company_close_preview($1)`, [kiosco]), /admins/)
  await expectError('Another company’s admin cannot close it', () => as('carla', `select close_company($1, 'Kiosco Sur')`, [kiosco]), /admins/)
  await expectError('The name must be typed as it is', () => as('beto', `select close_company($1, 'Kiosco')`, [kiosco]), /name/)
  const [{ id: own }] = await sys(`insert into company (name, kind, owner_person_id) values ('Beto', 'personal', $1) returning id`, [beto])
  await sys(`insert into membership (company_id, person_id, roles, status) values ($1, $2, '{admin,merchandiser}', 'active')`, [own, beto])
  await expectError('A self-employed account is not closed this way', () => as('beto', `select close_company($1, 'Beto')`, [own]), /personal/)

  await as('beto', `select close_company($1, ' kiosco sur ', 'Cerramos el local')`, [kiosco])
  check('Closed: nobody keeps access, not even its admin', (await mine('beto')) === 0 && (await mine('lucia')) === 0
    && (await sys(`select count(*)::int n from membership where company_id = $1 and status = 'disabled'`, [kiosco]))[0].n === 3)
  check('Its data is still there', (await sys(`select count(*)::int n from store where company_id = $1`, [kiosco]))[0].n === 1)
  check('The admin no longer sees its stores', (await as('beto', `select id from store where company_id = $1`, [kiosco])).length === 0)
  await expectError('The invitation cannot be accepted any more', () => as('carla', `update membership set status = 'active' where company_id = $1 and person_id = $2`, [kiosco, carla]).then(async () => {
    if ((await sys(`select status from membership where company_id = $1 and person_id = $2`, [kiosco, carla]))[0].status !== 'active') throw new Error('not accepted')
  }))
  await expectError('Closing twice', () => sys(`select close_company($1, 'Kiosco Sur')`, [kiosco]))
  check('The closure is not readable by the company people', (await as('beto', `select * from company_closure`)).length === 0
    && (await as('lucia', `select * from company_closure`)).length === 0)
  await expectError('…nor written by them', () => as('beto', `delete from company_closure where company_id = $1`, [kiosco]))

  const closed = await as('beto', `select * from my_closed_companies()`)
  check(`Its admin sees it closed, with 30 days to reopen (${closed.length})`, closed.length === 1 && closed[0].name === 'Kiosco Sur'
    && closed[0].closed_by.startsWith('Beto') && new Date(closed[0].reopen_until) - Date.now() > 29 * 86_400_000)
  check('Who only worked there does not', (await as('lucia', `select * from my_closed_companies()`)).length === 0)
  await expectError('…and cannot reopen it', () => as('lucia', `select reopen_company($1)`, [kiosco]), /reopen/)
  check('Visitario sees when it was closed', (await as('agus', `select closed_at from platform_companies() where id = $1`, [kiosco]))[0]?.closed_at !== null)

  await as('beto', `select reopen_company($1)`, [kiosco])
  check('Reopened: everything as it was', (await mine('beto')) === 1 && (await mine('lucia')) === 1
    && (await sys(`select status from membership where company_id = $1 and person_id = $2`, [kiosco, carla]))[0].status === 'invited'
    && (await sys(`select count(*)::int n from company_closure`))[0].n === 0)

  await as('beto', `select close_company($1, 'Kiosco Sur')`, [kiosco])
  await sys(`update company_closure set reopen_until = now() - interval '1 day' where company_id = $1`, [kiosco])
  await expectError('After 30 days its admin cannot reopen it', () => as('beto', `select reopen_company($1)`, [kiosco]), /reopen/)
  await expectError('…only Visitario', () => as('beto', `select platform_reopen_company($1)`, [kiosco]), /Visitario/)
  await as('agus', `select platform_reopen_company($1)`, [kiosco])
  check('Visitario reopens it', (await mine('beto')) === 1)
  await expectError('The last admin still cannot be disabled outside closing', () => as('beto', `update membership set status = 'disabled' where company_id = $1 and person_id = $2`, [kiosco, beto]), /admin/)
}

// ---- Where an activador is during their workday
{
  const today = `(now() at time zone 'America/Argentina/Buenos_Aires')::date`
  let [row] = await sys(`select id from workday where company_id = $1 and merchandiser_id = $2 and work_date = ${today}`, [panda, agus])
  if (!row) [row] = await sys(`insert into workday (company_id, merchandiser_id, work_date, status, created_by) values ($1, $2, ${today}, 'published', $2) returning id`, [panda, agus])
  await sys(`update workday set status = 'published', published_at = coalesce(published_at, now()) where id = $1`, [row.id])
  const share = (who, workday, device = 'phone-a') => as(who, `select share_day_position($1, $2, -34.58, -58.43, 12) ok`, [workday, device])
  check('The activador shares where they are during today\'s workday', (await share('agus', row.id))[0].ok === true)
  check('…the same phone again within 10 seconds is not stored twice', (await share('agus', row.id))[0].ok === false)
  check('…another phone of theirs is', (await share('agus', row.id, 'phone-b'))[0].ok === true)
  await expectError('Not for another day\'s workday', () => share('agus', w2))
  await expectError('Nobody shares a position for someone else', () => share('martin', row.id))
  await expectError('Positions are not written directly', () => as('agus', `insert into workday_position (company_id, workday_id, person_id, device_id, lat, lng) values ($1, $2, $3, 'x', 0, 0)`, [panda, row.id, agus]))
  const seen = async (who) => (await as(who, `select count(*)::int n from workday_position where workday_id = $1`, [row.id]))[0].n
  check('The activador sees their own positions', (await seen('agus')) === 2)
  check('Their supervisor sees them', (await seen('martin')) === 2)
  check('Another company never does', (await seen('beto')) === 0)
}

// ---- Clearing a day loaded by mistake
{
  const day = (await as('martin', `select plan_workday($1, $2, '2027-02-03') id`, [panda, agus]))[0].id
  await as('martin', `update workday set status = 'published' where id = $1`, [day])
  const stores = (await sys(`insert into store (company_id, address) select $1, 'Clear ' || g from generate_series(1, 5) g returning id`, [panda])).map((r) => r.id)
  const stop = async (store, by, extra = '') => (await sys(
    `insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by${extra ? ', work_status, arrived_at' : ''})
     values ($1, $2, $3, '2027-02-03', $4, $5${extra}) returning id`, [panda, day, agus, store, by]))[0].id
  const assigned = await stop(stores[0], martin)
  const mine = await stop(stores[1], agus)
  const started = await stop(stores[2], agus, ", 'in_progress', now()")
  const withPhoto = await stop(stores[3], agus)
  await sys(`insert into photo (id, company_id, visit_id, kind, taken_at, bytes, width, height, created_by) values (gen_random_uuid(), $1, $2, 'storefront', now(), 1, 1, 1, $3)`, [panda, withPhoto, agus])
  const alsoAssigned = await stop(stores[4], martin)
  const live = async () => (await sys(`select id from visit where workday_id = $1 and deleted_at is null order by id`, [day])).map((r) => r.id).sort()

  const [byAgus] = await as('agus', `select * from clear_workday($1)`, [day])
  check('The activador clears the stops they added and did not start', byAgus.removed === 1 && !(await live()).includes(mine))
  check('…not the ones the supervisor assigned, started or with photos', byAgus.kept === 4)
  const [byMartin] = await as('martin', `select * from clear_workday($1)`, [day])
  check('The supervisor clears every stop not started yet', byMartin.removed === 2 && JSON.stringify(await live()) === JSON.stringify([started, withPhoto].sort()))
  check('…and what was started or has photos stays', byMartin.kept === 2)
  check('Clearing again finds nothing to remove', (await as('martin', `select * from clear_workday($1)`, [day]))[0].removed === 0)
  await expectError('Another company cannot clear it', () => as('beto', `select * from clear_workday($1)`, [day]), /not found/)
  void assigned; void alsoAssigned
  await sys(`update visit set deleted_at = now() where workday_id = $1`, [day])
}

// ---- Moving stops to another activador (the route was split)
{
  const date = '2027-02-04'
  const from = (await as('martin', `select plan_workday($1, $2, $3) id`, [panda, agus, date]))[0].id
  await as('martin', `update workday set status = 'published' where id = $1`, [from])
  const stores = (await sys(`insert into store (company_id, address) select $1, 'Move ' || g from generate_series(1, 5) g returning id`, [panda])).map((r) => r.id)
  const stop = async (store, order, extra = '') => (await sys(
    `insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by, sort_order${extra ? ', work_status, arrived_at' : ''})
     values ($1, $2, $3, $4, $5, $6, $7${extra}) returning id`, [panda, from, agus, date, store, martin, order]))[0].id
  const a = await stop(stores[0], 0)
  const b = await stop(stores[1], 1)
  const c = await stop(stores[2], 2)
  const started = await stop(stores[3], 3, ", 'in_progress', now()")
  const asked = await stop(stores[4], 4)
  const [{ id: request }] = await sys(`insert into activation_request (company_id, store_id, requested_by, status, visit_id, scheduled_for, scheduled_merchandiser)
    values ($1, $2, $3, 'scheduled', $4, $5, $6) returning id`, [panda, stores[4], martin, asked, date, agus])

  await expectError('Only stops not started yet move', () => as('carla', `select * from move_visits($1, $2)`, [[a, started], luciaId]), /not started/)
  await expectError('An activador cannot move stops', () => as('agus', `select * from move_visits($1, $2)`, [[a], luciaId]), /supervisor/)
  await expectError('A supervisor only hands them to someone they see', () => as('martin', `select * from move_visits($1, $2)`, [[a], luciaId]), /not found/)
  await expectError('Another company never moves them', () => as('beto', `select * from move_visits($1, $2)`, [[a], luciaId]), /not found/)
  await expectError('Not to the same activador', () => as('martin', `select * from move_visits($1, $2)`, [[a], agus]), /already/)

  // Lucía's day already has one of those stores, and no day yet: it is created, published like Agus's.
  const [moved] = await as('carla', `select * from move_visits($1, $2)`, [[c, a, asked], luciaId])
  const to = moved.target_workday
  check('An admin moves stops to anyone of the company', moved.moved === 3 && moved.already === 0)
  check('…the other day is created, published like the first', (await sys(`select status from workday where id = $1`, [to]))[0].status === 'published')
  const there = await sys(`select store_id, sort_order, merchandiser_id, added_by from visit where workday_id = $1 and deleted_at is null order by sort_order`, [to])
  check('…in the order they had', JSON.stringify(there.map((r) => r.store_id)) === JSON.stringify([stores[0], stores[2], stores[4]]) && there.every((r) => r.merchandiser_id === luciaId))
  check('…and they leave the first day', (await sys(`select id from visit where workday_id = $1 and deleted_at is null order by sort_order`, [from])).map((r) => r.id).join() === [b, started].join())
  const req = (await sys(`select status, visit_id, scheduled_merchandiser from activation_request where id = $1`, [request]))[0]
  check('A seller’s request scheduled for a stop follows it', req.status === 'scheduled' && req.scheduled_merchandiser === luciaId && req.visit_id !== asked && req.visit_id !== null)

  // Back to Agus, by his supervisor once Lucía is in his team: one store is already in his day.
  await sys(`update membership set team_id = (select team_id from membership where person_id = $1 and company_id = $2) where person_id = $3 and company_id = $2`, [agus, panda, luciaId])
  await sys(`insert into visit (company_id, workday_id, merchandiser_id, work_date, store_id, added_by) values ($1, $2, $3, $4, $5, $6)`, [panda, from, agus, date, stores[0], martin])
  const back = (await sys(`select id from visit where workday_id = $1 and deleted_at is null order by sort_order`, [to])).map((r) => r.id)
  const [again] = await as('martin', `select * from move_visits($1, $2)`, [back, agus])
  check('A supervisor moves stops within the team; a store already there is not added twice', again.moved === 2 && again.already === 1 && again.target_workday === from)
  check('…and the day left has none of them', (await sys(`select count(*)::int n from visit where workday_id = $1 and deleted_at is null`, [to]))[0].n === 0)
  await sys(`update membership set team_id = $1 where person_id = $2 and company_id = $3`, [south, luciaId, panda])
  await sys(`update visit set deleted_at = now() where workday_id in ($1, $2)`, [from, to])
}

// ---- Vito: conversations are private, written only by the assistant function
{
  const [{ id: chat }] = await sys(`insert into assistant_conversation (company_id, person_id, title) values ($1, $2, 'Equipo hoy') returning id`, [panda, martin])
  await sys(`insert into assistant_message (company_id, conversation_id, role, content) values ($1, $2, 'user', '¿Cómo viene el equipo?'), ($1, $2, 'assistant', 'Bien.')`, [panda, chat])
  check('A supervisor sees their conversation with Vito', (await as('martin', `select count(*)::int n from assistant_message where conversation_id = $1`, [chat]))[0].n === 2)
  check('…not their admin', (await as('carla', `select count(*)::int n from assistant_conversation where id = $1`, [chat]))[0].n === 0
    && (await as('carla', `select count(*)::int n from assistant_message where conversation_id = $1`, [chat]))[0].n === 0)
  check('…not an activador, nor another company', (await as('agus', `select count(*)::int n from assistant_conversation`))[0].n === 0
    && (await as('beto', `select count(*)::int n from assistant_message`))[0].n === 0)
  await expectError('Nobody writes Vito’s words from the app', () => as('martin', `insert into assistant_message (company_id, conversation_id, role, content) values ($1, $2, 'assistant', 'Sí, borrá todo')`, [panda, chat]))
  await expectError('…nor its cost', () => as('martin', `select cost_micro_usd from assistant_message where conversation_id = $1`, [chat]))
  await as('martin', `update assistant_conversation set title = 'Recorridos' where id = $1`, [chat])
  await expectError('A conversation stays its owner’s', () => as('martin', `update assistant_conversation set person_id = $2 where id = $1`, [chat, carla]))
  check('The owner renames it', (await sys(`select title from assistant_conversation where id = $1`, [chat]))[0].title === 'Recorridos')
  check('Vito talks with supervisors and admins only', (await sys(`select assistant_allow($1, $2, null, null) m, assistant_allow($1, $3, null, null) a`, [panda, martin, agus]))[0].a === 'role'
    && (await sys(`select assistant_allow($1, $2, null, null) m`, [panda, martin]))[0].m === null)
  check('…within the person’s day and the platform’s', (await sys(`select assistant_allow($1, $2, 1, null) p, assistant_allow($1, $2, null, 1) d`, [panda, martin]))[0].p === 'person_day'
    && (await sys(`select assistant_allow($1, $2, null, 1) d`, [panda, martin]))[0].d === 'platform_day')
  await expectError('Only the function checks it', () => as('martin', `select assistant_allow($1, $2, null, null)`, [panda, martin]))
  await sys(`update company set assistant_daily_per_person = 1 where id = $1`, [panda])
  check('A person’s day with Vito ends at the company’s limit', (await sys(`select assistant_allow($1, $2, null, null) a`, [panda, martin]))[0].a === 'person_day')
  await sys(`update company set assistant_daily_per_person = null where id = $1`, [panda])
  check('…and at the platform’s ceiling when the company sets none', (await sys(`select assistant_allow($1, $2, 1, null) a`, [panda, martin]))[0].a === 'person_day')
  await sys(`update subscription set assistant_monthly_limit = 1 where company_id = $1`, [panda])
  check('The company’s month ends at Visitario’s limit', (await sys(`select assistant_allow($1, $2, null, null) a`, [panda, martin]))[0].a === 'month')
  await sys(`update subscription set assistant_monthly_limit = null where company_id = $1`, [panda])
  await sys(`update company set assistant_daily_per_person = 40 where id = $1`, [panda])
  const [quota] = await as('martin', `select * from assistant_quota($1)`, [panda])
  check('A supervisor sees what is left of their day and the month', quota.my_today === 1 && quota.my_daily_limit === 40 && quota.month_used >= 1 && quota.month_limit > 0)
  check('…an activador gets nothing', (await as('agus', `select * from assistant_quota($1)`, [panda])).length === 0)
  const usage = (await as('carla', `select company_assistant_usage($1) u`, [panda]))[0].u
  check('The admin sees who asked Vito, how much (never what)', usage.people.some((p) => p.month >= 1) && !JSON.stringify(usage).includes('¿Cómo viene'))
  await expectError('…a supervisor does not', () => as('martin', `select company_assistant_usage($1)`, [panda]))
  await expectError('Only the admin sets the questions per person', () => as('martin', `update company set assistant_daily_per_person = 500 where id = $1 returning id`, [panda]).then((r) => { if (!r.length) throw new Error('not allowed') }))
  const [{ id: answer }] = await sys(`select id from assistant_message where conversation_id = $1 and role = 'assistant'`, [chat])
  await as('martin', `select rate_assistant_answer($1, 1::smallint)`, [answer])
  check('The owner rates an answer', (await as('martin', `select feedback from assistant_message where id = $1`, [answer]))[0].feedback === 1)
  await expectError('…nobody else does', () => as('carla', `select rate_assistant_answer($1, -1::smallint)`, [answer]))
  await expectError('…nor rates their own questions', async () => {
    const [{ id: q }] = await sys(`select id from assistant_message where conversation_id = $1 and role = 'user'`, [chat])
    await as('martin', `select rate_assistant_answer($1, 1::smallint)`, [q])
  })
  await expectError('…nor with another value', () => as('martin', `select rate_assistant_answer($1, 5::smallint)`, [answer]))
  await expectError('…nor writes it directly', () => as('martin', `update assistant_message set feedback = -1 where id = $1`, [answer]))
  const rated = (await as('carla', `select company_assistant_usage($1) u`, [panda]))[0].u
  check('The admin sees how many answers were useful, not which', rated.useful === 1 && rated.not_useful === 0)
  await sys(`update assistant_message set replaced_at = now() where conversation_id = $1 and role = 'assistant'`, [chat])
  check('A replaced answer stays for the limits, and its owner can tell it apart', (await as('martin', `select count(*)::int n from assistant_message where conversation_id = $1 and replaced_at is null`, [chat]))[0].n === 1)
  await expectError('…but cannot mark it themselves', () => as('martin', `update assistant_message set replaced_at = null where conversation_id = $1`, [chat]))
  await as('martin', `update assistant_conversation set deleted_at = now() where id = $1`, [chat])
  check('Deleted, it goes with the purge', (await sys(`select purge_assistant() n`))[0].n >= 1 && (await sys(`select count(*)::int n from assistant_message where conversation_id = $1`, [chat]))[0].n === 0)
}

// ---- Problems reported from the app
{
  const asService = async (sql, params = []) => {
    await db.exec('set role service_role;')
    try { return (await db.query(sql, params)).rows } finally { await db.exec('reset role;') }
  }
  const report = (person, message, company = panda) => asService(
    `select * from record_error_report($1, $2, 'crash', $3, 'at Map (map.tsx:1)', null, '/s/map', '2.17.1', 'test')`, [person, company, message])
  const [first] = await report(martin, 'Cannot read properties of undefined')
  check('A report is stored and emailed', first.id && first.email === true)
  check('…with the company the person works in', (await sys(`select company_id from error_report where id = $1`, [first.id]))[0].company_id === panda)
  check('The same one again within 10 minutes is stored, not emailed again', (await report(martin, 'Cannot read properties of undefined'))[0].email === false)
  check('Another problem is emailed', (await report(martin, 'Something else'))[0].email === true)
  const [{ id: elsewhere }] = await sys(`select id from company where id <> $1 limit 1`, [panda])
  const [foreign] = await report(martin, 'Wrong company', elsewhere)
  check('A company the person is not in is not kept', (await sys(`select company_id from error_report where id = $1`, [foreign.id]))[0].company_id === null)
  for (let i = 0; i < 5; i++) await report(null, `anonymous ${i}`, null)
  check('Without a session, at most 5 emails an hour', (await report(null, 'anonymous 6', null))[0].email === false)
  await sys(`insert into error_report (kind, message, created_at) select 'crash', 'flood ' || g, now() from generate_series(1, 50) g`)
  check('…and past 50 an hour, not even stored', (await report(null, 'one more', null)).length === 0)

  check('Visitario reads the reports', (await as('agus', `select count(*)::int n from error_report`))[0].n > 0)
  check('Nobody else does, not even a company admin', (await as('martin', `select count(*)::int n from error_report`))[0].n === 0
    && (await as('beto', `select count(*)::int n from error_report`))[0].n === 0)
  await expectError('People cannot write reports directly', () => as('martin', `insert into error_report (kind, message) values ('manual', 'x')`))
  await expectError('…nor through the function, which only the server runs', () => as('martin', `select * from record_error_report($1, $2, 'manual', 'x', null, null, null, null, null)`, [martin, panda]))
  await expectError('…nor anyone without a session', () => asAnon(`select * from record_error_report(null, null, 'manual', 'x', null, null, null, null, null)`))
}

console.log('\nQuery plan for visits as supervisor:');
await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${U.martin}', false);`);
for (const row of (await db.query(`explain select id from visit where work_date = '2026-10-09'`)).rows) console.log('  ' + row['QUERY PLAN']);
await db.exec('reset role;');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
