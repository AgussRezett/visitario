import { useQuery } from '@tanstack/react-query'
import { monthShare, renewsOn } from '@/domain/ai-quota'
import { todayInArgentina } from '@/domain/dates'
import { Select } from '@/ui/Select'
import { Skeleton } from '@/ui/Skeleton'
import { assistantQuotaQuery } from '@/features/assistant/api'
import { companyVitoUsageQuery } from '@/features/admin/api/ai-usage'
import styles from './VitoUsage.module.scss'

const PER_PERSON = [10, 20, 40, 80, 150]
const NO_LIMIT = 'none'
const usd = (n: number) => n.toLocaleString('es-AR', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 1 ? 3 : 2 })

interface VitoUsageProps {
  companyId: string
  /** Questions each person may ask a day; null: no limit. */
  perPerson: number | null | undefined
  onPerPerson: (n: number | null) => void
  cardClass?: string
  headingClass?: string
  helpClass?: string
}

/** Vito this month: questions used of the company's limit, who asked how many, and each person's day. */
export function VitoUsage({ companyId, perPerson, onPerPerson, cardClass, headingClass, helpClass }: VitoUsageProps) {
  const quota = useQuery(assistantQuotaQuery(companyId))
  const usage = useQuery(companyVitoUsageQuery(companyId))
  const q = quota.data
  const share = q ? monthShare(q.monthUsed, q.monthLimit) : 0
  const people = usage.data?.people ?? []
  const rated = (usage.data?.useful ?? 0) + (usage.data?.notUseful ?? 0)

  return (
    <section className={cardClass} aria-label="Vito">
      <h2 className={headingClass}>Vito</h2>
      {q ? (
        q.monthLimit > 0 ? (
          <div className={styles.month}>
            <p className={styles.count}><b>{q.monthUsed}</b> de {q.monthLimit} preguntas este mes</p>
            <div className={styles.bar} role="progressbar" aria-label="Preguntas a Vito este mes" aria-valuemin={0} aria-valuemax={q.monthLimit} aria-valuenow={q.monthUsed} data-level={share >= 90 ? 'high' : share >= 70 ? 'mid' : undefined}>
              <span style={{ width: `${share}%` }} />
            </div>
            <p className={helpClass}>
              Se renuevan el {renewsOn(todayInArgentina())}. El límite del mes lo fija Visitario según el plan.
              {usage.data ? ` Costo estimado del mes: ${usd(usage.data.costUsd)}.` : ''}
            </p>
          </div>
        ) : (
          <p className={helpClass}>Vito no está incluido en el plan. Para sumarlo, avisale a Visitario.</p>
        )
      ) : quota.isPending ? <Skeleton height={64} /> : null}

      {rated ? (
        <p className={helpClass}>
          <b>{Math.round(((usage.data?.useful ?? 0) / rated) * 100)} %</b> de las respuestas valoradas este mes le sirvieron al equipo ({usage.data?.useful} de {rated}).
        </p>
      ) : null}

      <Select
        label="Preguntas por persona, por día"
        value={perPerson == null ? NO_LIMIT : perPerson}
        disabled={perPerson === undefined}
        onChange={(v) => onPerPerson(v === NO_LIMIT ? null : Number(v))}
        options={[...PER_PERSON.map((n) => ({ value: n, label: `${n} preguntas` })), { value: NO_LIMIT, label: 'Sin límite' }]}
      />
      <p className={helpClass}>Cada mensaje a Vito es una pregunta, también si se reintenta o se edita. Cada uno ve cuántas le quedan; las conversaciones son privadas.</p>

      {people.length ? (
        <ul className={styles.people} aria-label="Quién le preguntó a Vito este mes">
          {people.map((p) => (
            <li key={p.name} className={styles.person}>
              <span className={styles.name}>{p.name}</span>
              <span className={styles.uses}>{p.month} este mes{p.today ? ` · ${p.today} hoy` : ''}</span>
            </li>
          ))}
        </ul>
      ) : usage.isSuccess ? (
        <p className={helpClass}>Todavía nadie le preguntó a Vito este mes.</p>
      ) : null}
    </section>
  )
}
