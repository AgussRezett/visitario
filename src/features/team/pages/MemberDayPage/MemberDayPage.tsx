import { Suspense, useState } from 'react'
import clsx from 'clsx'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarPlus, ChevronLeft, ChevronRight, Map as MapIcon, Users } from 'lucide-react'
import { addDays, formatDayMonth, formatLongDate, todayInArgentina } from '@/domain/dates'
import { agoText, lastActivityText } from '@/domain/team'
import { follow, whereabouts, type StopTimes } from '@/domain/tracking'
import { workdayProgress } from '@/domain/visit'
import { PersonAvatar } from '@/features/people/PersonAvatar'
import { BackLink } from '@/ui/BackLink'
import { Banner } from '@/ui/Banner'
import { Button } from '@/ui/Button'
import { Refreshing } from '@/ui/Refreshing'
import { Skeleton } from '@/ui/Skeleton'
import { useWorkContext } from '@/features/workday/context'
import { AskVito } from '@/features/assistant/components/AskVito'
import type { Workday } from '@/features/workday/api/queries'
import { memberWorkdayQuery, teamDayQuery } from '@/features/team/api/queries'
import { useOperationDay } from '@/features/operation/useOperationDay'
import { RouteSketch } from '@/features/route/pages/RoutePage/RouteSketch'
import { StreetMap } from '@/features/route/pages/RoutePage/StreetMap'
import { MemberStops, type MemberFilter } from './MemberStops'
import { MoveStops } from './MoveStops'
import { canMove } from '@/domain/member-day'
import { useDayLine } from '@/features/route/useDayLine'
import type { TeamMember } from '@/domain/team'
import styles from './MemberDayPage.module.scss'
import { useDocumentTitle } from '@/lib/useDocumentTitle'
import { LocalBoundary } from '@/features/errors/components/LocalBoundary'
import { dayPositionsQuery } from '@/features/tracking/api'
import { FollowStatus } from '@/features/tracking/components/FollowStatus'

/**
 * An activador's day as their supervisor sees it, in the activador's own order, with what
 * is done, where they are and what comes next, on the map too. The work is theirs: from here
 * the supervisor only hands stops not started yet to someone else.
 */
export function MemberDayPage({ personId, date: requested }: { personId: string; date?: string }) {
  const ctx = useWorkContext()
  const navigate = useNavigate()
  const today = todayInArgentina()
  const date = requested ?? today
  const companyId = ctx?.companyId ?? ''
  const on = Boolean(ctx)
  const team = useQuery({ ...teamDayQuery(companyId, date), enabled: on, placeholderData: keepPreviousData })
  const workday = useQuery({ ...memberWorkdayQuery(companyId, personId, date), enabled: on, placeholderData: keepPreviousData })
  const who = team.data?.find((m) => m.personId === personId)
  useDocumentTitle(who ? `Jornada de ${who.firstName}` : null)
  if (!ctx) return null

  const member = team.data?.find((m) => m.personId === personId)
  const first = member?.firstName ?? 'El activador'
  const goTo = (d: string) => navigate({ to: '/s/today/$personId', params: { personId }, search: d === today ? {} : { date: d } })
  const back = date === today ? {} : { date }

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <BackLink href={back.date ? `/s/today?date=${back.date}` : '/s/today'} label="Hoy en el equipo" />
        <div className={styles.titles}>
          {member ? <PersonAvatar personId={personId} firstName={member.firstName} lastName={member.lastName} size={48} /> : null}
          <div>
            <span className={styles.eyebrow}>{formatLongDate(date)}</span>
            <h1 className={styles.title}>{member ? `Jornada de ${member.firstName} ${member.lastName}` : team.isPending ? 'Jornada' : 'Jornada del activador'}</h1>
          </div>
        </div>
        <div className={styles.actions}>
          <Button variant="secondary" size="sm" onClick={() => goTo(addDays(date, -1))} aria-label="Día anterior"><ChevronLeft size={18} aria-hidden />Anterior</Button>
          {date !== today ? <Button variant="secondary" size="sm" onClick={() => goTo(today)}>Hoy</Button> : null}
          <Button variant="secondary" size="sm" onClick={() => goTo(addDays(date, 1))} aria-label="Día siguiente">Siguiente<ChevronRight size={18} aria-hidden /></Button>
          {member ? <AskVito question={`¿Cómo viene la jornada de ${member.firstName} ${member.lastName} del ${formatDayMonth(date)}?`} /> : null}
        </div>
      </header>

      {team.isError || workday.isError ? <Banner tone="error">No pudimos cargar la jornada. Revisá la conexión.</Banner> : null}

      {workday.isPending || team.isPending ? (
        <div className={styles.skeletons}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={72} />)}</div>
      ) : !member && !workday.data ? (
        <p className={styles.empty}>Esta persona no está en tu equipo o no trabaja ese día.</p>
      ) : !workday.data ? (
        <section className={styles.none}>
          <p className={styles.noneText}>{first} no tiene jornada {date === today ? 'hoy' : 'ese día'}.</p>
          <Link to="/s/assign" search={{ date }} className={styles.assign}><CalendarPlus size={18} aria-hidden />Armarle la jornada</Link>
        </section>
      ) : (
        <Refreshing active={workday.isPlaceholderData || team.isPlaceholderData}>
          <MemberDay companyId={companyId} personId={personId} workday={workday.data} first={first} team={team.data ?? []}
            activity={member ? lastActivityText(member.lastActivityAt, new Date()) + (member.lastActivityAt && member.lastPlace ? ` · ${member.lastPlace}` : '') : null} />
        </Refreshing>
      )}
    </div>
  )
}

interface MemberDayProps {
  companyId: string
  personId: string
  workday: Workday
  first: string
  activity: string | null
  /** Who else could take stops of this day. */
  team: TeamMember[]
}

/** The day itself, once there is one: progress, the stops in order and the map. */
function MemberDay({ companyId, personId, workday, first, activity, team }: MemberDayProps) {
  const day = useOperationDay(companyId, personId, workday, workday.workDate)
  const [filter, setFilter] = useState<MemberFilter>('all')
  // Stops checked to hand to another activador (null: not choosing).
  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const [moved, setMoved] = useState<{ text: string; personId: string } | null>(null)
  // The same path by streets the activador sees, not straight lines.
  const path = useDayLine(workday.id, day.visits ?? [])
  // Where they are: live today, the path they walked another day.
  const live = workday.workDate === todayInArgentina()
  const positions = useQuery({ ...dayPositionsQuery(workday.id), enabled: workday.status !== 'draft', refetchInterval: live ? 15_000 : false })
  const now = new Date()
  // Between stops the app is closed: the stops they reached and left fill in the path.
  const times: StopTimes[] = (day.visits ?? []).map((v) => ({ name: v.store.name ?? v.store.address, lat: v.store.lat, lng: v.store.lng, workStatus: v.workStatus, arrivedAt: v.arrivedAt, finishedAt: v.finishedAt }))
  const seen = workday.status !== 'draft' ? follow(positions.data ?? [], now, times) : null
  const where = whereabouts(times)
  const next = live && where?.kind === 'between' && where.to.lat !== null && where.to.lng !== null ? [where.to.lng, where.to.lat] as [number, number] : null
  const tracker = seen ? { name: first, lat: seen.last.lat, lng: seen.last.lng, ahead: next, stale: seen.stale, seen: agoText(seen.last.at, now) } : null
  const fresh = seen && seen.last.device !== null && !seen.stale ? agoText(seen.last.at, now) : null
  // The map is heavy: open on a computer, one tap away on a phone (open when they are out today).
  const [mapChoice, setMapOpen] = useState<boolean | null>(null)
  const out = live && Boolean(fresh || where?.kind === 'at' || where?.kind === 'between')
  const mapOpen = mapChoice ?? (window.matchMedia('(min-width: 1024px)').matches || out)
  if (day.isPending) return <div className={styles.skeletons}>{[0, 1, 2].map((i) => <Skeleton key={i} height={72} />)}</div>
  if (day.isError) return <Banner tone="error">No pudimos cargar los locales. Revisá la conexión.</Banner>

  const stops = day.visits ?? []
  const progress = workdayProgress(stops)
  const located = stops.filter((v) => v.store.lat !== null && v.store.lng !== null)
  const movable = stops.filter((v) => canMove(v, workday.id)).map((v) => v.id)
  const move = (
    <MoveStops movable={movable} chosen={chosen} onChosen={(c) => { setMoved(null); setChosen(c) }} personId={personId} first={first} team={team}
      onDone={(text, to) => setMoved({ text, personId: to })} />
  )

  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <div className={styles.summary}>
          <span className={styles.figure}><b>{progress.visited}</b> de {progress.total} con resultado</span>
          {workday.status === 'draft' ? <span className={styles.draft}>Sin publicar: {first} todavía no la ve</span> : null}
          {day.op ? <span className={styles.op}><Users size={14} aria-hidden />En un operativo</span> : null}
          {activity ? <span className={styles.activity}>{activity}</span> : null}
        </div>
        {stops.length ? (
          <>
            {moved ? (
              <Banner tone="ok">
                {moved.text}{' '}
                <Link to="/s/today/$personId" params={{ personId: moved.personId }} search={{ date: workday.workDate }} className={styles.inlineLink}>Ver su jornada</Link>
              </Banner>
            ) : null}
            {chosen ? null : move}
            <MemberStops stops={stops} filter={filter} onFilter={setFilter} member={first} operationStops={day.operationStops}
              picking={chosen ? { chosen, can: (v) => canMove(v, workday.id), onToggle: (id) => setChosen((c) => {
                const next = new Set(c)
                if (next.has(id)) next.delete(id)
                else next.add(id)
                return next
              }) } : null} />
            {chosen ? move : null}
          </>
        ) : (
          <p className={styles.empty}>La jornada de {first} está abierta y todavía no tiene locales.</p>
        )}
      </div>

      {stops.length ? (
        <aside className={clsx(styles.aside, out && styles.asideLive)} aria-label="Recorrido en el mapa">
          <div className={styles.mapHead}>
            <h2 className={styles.mapTitle}>Su recorrido</h2>
            <Button variant="secondary" size="sm" className={styles.mapToggle} onClick={() => setMapOpen(!mapOpen)} aria-expanded={mapOpen}>
              <MapIcon size={16} aria-hidden />{mapOpen ? 'Ocultar mapa' : 'Ver en el mapa'}
            </Button>
          </div>
          {workday.status !== 'draft' && !positions.isPending ? (
            <FollowStatus first={first} live={live} fresh={fresh} where={where} otherPhones={seen?.otherPhones ?? 0} hasPath={Boolean(seen)} now={now} />
          ) : null}
          {mapOpen ? (
            located.length || tracker ? (
              <LocalBoundary what="el mapa"><Suspense fallback={<RouteSketch stops={located} origin={null} />}>
                <StreetMap stops={stops} origin={null} line={path.line} mode={path.mode} progress tracker={tracker} />
              </Suspense></LocalBoundary>
            ) : (
              <p className={styles.empty}>Ningún local de la jornada tiene ubicación todavía.</p>
            )
          ) : null}
          <p className={styles.legend}><span className={styles.dotDone} aria-hidden />Hecho<span className={styles.dotNow} aria-hidden />En curso<span className={styles.dotTodo} aria-hidden />Por hacer</p>
        </aside>
      ) : null}
    </div>
  )
}
