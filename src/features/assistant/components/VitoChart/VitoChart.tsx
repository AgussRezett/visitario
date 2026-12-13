import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import clsx from 'clsx'
import { formatNumber, niceMax, type ChartSpec } from '@/domain/vito-chart'
import styles from './VitoChart.module.scss'

const SERIES = [styles.s1, styles.s2, styles.s3]

/** Who is who when there is more than one series (never color alone: the names are written). */
function Legend({ chart }: { chart: ChartSpec }) {
  if (chart.series.length < 2) return null
  return (
    <ul className={styles.legend} aria-label="Referencias">
      {chart.series.map((s, i) => <li key={s.name}><span className={clsx(styles.swatch, SERIES[i])} aria-hidden />{s.name}</li>)}
    </ul>
  )
}

/** Comparing: one row per label, biggest first as Vito sent them, the value at the end of the bar. */
function Bars({ chart }: { chart: ChartSpec }) {
  const top = niceMax(Math.max(...chart.series.flatMap((s) => s.values)))
  return (
    <ul className={styles.bars}>
      {chart.labels.map((label, i) => (
        <li key={`${label}-${i}`} className={styles.row}>
          <span className={styles.label} title={label}>{label}</span>
          <span className={styles.tracks}>
            {chart.series.map((s, k) => {
              const v = s.values[i] ?? 0
              return (
                <span key={s.name} className={styles.track} title={`${label}${chart.series.length > 1 ? ` · ${s.name}` : ''}: ${formatNumber(v)}`}>
                  <span className={clsx(styles.bar, SERIES[k])} style={{ width: `${Math.max(0, (v / top) * 100)}%` }} />
                  <span className={styles.value}>{formatNumber(v)}</span>
                </span>
              )
            })}
          </span>
        </li>
      ))}
    </ul>
  )
}

const H = 200
const PAD = { top: 12, right: 12, bottom: 24, left: 36 }

/** Over time: a line per series, the axis from zero, and a crosshair that tells each day's values. */
function Lines({ chart }: { chart: ChartSpec }) {
  const [at, setAt] = useState<number | null>(null)
  // Drawn at its real width, so the axis text is the same size on a phone and a computer.
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(600)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => { if (e) setW(Math.max(240, Math.round(e.contentRect.width))) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const n = chart.labels.length
  const top = niceMax(Math.max(...chart.series.flatMap((s) => s.values)))
  const x = (i: number) => PAD.left + (n === 1 ? (W - PAD.left - PAD.right) / 2 : (i / (n - 1)) * (W - PAD.left - PAD.right))
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom)
  const ticks = [0, top / 2, top]
  const xTicks = n <= 2 ? chart.labels.map((_, i) => i) : [0, Math.floor((n - 1) / 2), n - 1]
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    const i = n === 1 ? 0 : Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (n - 1))
    setAt(Math.min(n - 1, Math.max(0, i)))
  }
  return (
    <div ref={box} className={styles.lineWrap}>
      <svg className={styles.lines} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={chart.title ?? 'Gráfico de líneas'}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className={styles.grid} x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className={styles.axis} x={PAD.left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle">{formatNumber(t)}</text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} className={styles.axis} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{chart.labels[i]}</text>
        ))}
        {at !== null ? <line className={styles.cross} x1={x(at)} x2={x(at)} y1={PAD.top} y2={H - PAD.bottom} /> : null}
        {chart.series.map((s, k) => (
          <g key={s.name} className={SERIES[k]}>
            <polyline className={styles.path} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
            {at !== null ? <circle className={styles.dot} cx={x(at)} cy={y(s.values[at] ?? 0)} r={5} /> : null}
          </g>
        ))}
      </svg>
      {at !== null ? (
        <div className={styles.tip} style={{ left: `${(x(at) / W) * 100}%` }} role="status">
          <b>{chart.labels[at]}</b>
          {chart.series.map((s, k) => (
            <span key={s.name}><span className={clsx(styles.swatch, SERIES[k])} aria-hidden />{chart.series.length > 1 ? `${s.name}: ` : ''}{formatNumber(s.values[at] ?? 0)}</span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** A chart in one of Vito's answers, with its numbers as a table one tap away. */
export function VitoChart({ chart }: { chart: ChartSpec }) {
  const [table, setTable] = useState(false)
  const id = useId()
  return (
    <figure className={styles.chart} aria-labelledby={chart.title ? `${id}-t` : undefined}>
      <div className={styles.head}>
        {chart.title ? <figcaption id={`${id}-t`} className={styles.title}>{chart.title}</figcaption> : <span />}
        <button type="button" className={styles.toggle} onClick={() => setTable((t) => !t)} aria-pressed={table}>
          {table ? 'Ver gráfico' : 'Ver tabla'}
        </button>
      </div>
      {table ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th scope="col" /> {chart.series.map((s) => <th key={s.name} scope="col">{s.name}</th>)}</tr></thead>
            <tbody>
              {chart.labels.map((l, i) => (
                <tr key={`${l}-${i}`}><th scope="row">{l}</th>{chart.series.map((s) => <td key={s.name}>{formatNumber(s.values[i] ?? 0)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <Legend chart={chart} />
          {chart.type === 'bar' ? <Bars chart={chart} /> : <Lines chart={chart} />}
        </>
      )}
    </figure>
  )
}
