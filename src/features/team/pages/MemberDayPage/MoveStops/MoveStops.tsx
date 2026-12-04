import { useState } from 'react'
import { ArrowRightLeft, Send } from 'lucide-react'
import clsx from 'clsx'
import type { TeamMember } from '@/domain/team'
import { Banner } from '@/ui/Banner'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { useMoveVisits } from '@/features/team/api/mutations'
import styles from './MoveStops.module.scss'

interface MoveStopsProps {
  /** The stops that can go (not started yet), in the day's order. */
  movable: string[]
  /** null: not choosing. */
  chosen: Set<string> | null
  onChosen: (chosen: Set<string> | null) => void
  /** Whose day it is, and who else could take the stops. */
  personId: string
  first: string
  team: TeamMember[]
  /** Said once they moved: what happened and whose day they went to. */
  onDone: (text: string, personId: string) => void
}

const locales = (n: number) => `${n} ${n === 1 ? 'local' : 'locales'}`

/**
 * The route was split: the supervisor checks the stops that go and picks who takes them,
 * the same day. Only stops not started yet can go. Before the list it is a button; while
 * choosing, a bar after the list that stays in sight while scrolling.
 */
export function MoveStops({ movable, chosen, onChosen, personId, first, team, onDone }: MoveStopsProps) {
  const move = useMoveVisits()
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState<string | null>(null)
  const others = team.filter((m) => m.personId !== personId)
  const target = others.find((m) => m.personId === to) ?? null
  const count = chosen?.size ?? 0

  const send = () => {
    if (!chosen || !target) return
    move.mutate({ visitIds: movable.filter((id) => chosen.has(id)), to: target.personId }, {
      onSuccess: ({ moved, already }) => {
        setOpen(false)
        onChosen(null)
        const extra = already ? ` ${already === 1 ? '1 ya estaba' : `${already} ya estaban`} en su jornada.` : ''
        onDone(`Pasamos ${locales(moved)} a la jornada de ${target.firstName}.${extra}`, target.personId)
      },
    })
  }

  if (!chosen) {
    if (!movable.length || !others.length) return null
    return (
      <Button variant="secondary" size="md" className={styles.start} onClick={() => { move.reset(); onChosen(new Set()) }}>
        <ArrowRightLeft size={18} aria-hidden />Pasar locales a otro activador
      </Button>
    )
  }

  const all = count === movable.length
  return (
    <>
      <div className={styles.bar} role="region" aria-label="Locales para pasar">
        <p className={styles.count} role="status">
          {count ? `${locales(count)} para pasar` : `Elegí los locales que pasan. Solo los que ${first} no empezó.`}
        </p>
        <div className={styles.actions}>
          <Button variant="ghost" size="md" onClick={() => onChosen(all ? new Set() : new Set(movable))}>{all ? 'Ninguno' : 'Todos'}</Button>
          <Button variant="ghost" size="md" onClick={() => onChosen(null)}>Cancelar</Button>
          <Button size="md" disabled={!count} onClick={() => { setTo(null); move.reset(); setOpen(true) }}><Send size={18} aria-hidden />Pasar a…</Button>
        </div>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title={`Pasar ${locales(count)}`} subtitle={`De la jornada de ${first}, el mismo día. Van al final de la otra jornada.`}
        footer={<>
          <Button variant="secondary" size="md" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button size="md" disabled={!target} loading={move.isPending} onClick={send}>
            {target ? `Pasar a ${target.firstName}` : 'Elegí a quién'}
          </Button>
        </>}>
        <fieldset className={styles.people}>
          <legend className={styles.legend}>¿A quién?</legend>
          {others.map((m) => (
            <label key={m.personId} className={clsx(styles.person, to === m.personId && styles.personOn)}>
              <input type="radio" name="move-to" checked={to === m.personId} onChange={() => setTo(m.personId)} />
              <span className={styles.personText}>
                <span className={styles.personName}>{m.firstName} {m.lastName}</span>
                <span className={styles.personNote}>{m.workdayId ? `Ya tiene ${locales(m.total)} ese día` : 'Sin jornada ese día: se la creamos'}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {move.error ? <Banner tone="error">{move.error.message}</Banner> : null}
      </Sheet>
    </>
  )
}
