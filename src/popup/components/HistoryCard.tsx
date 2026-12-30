import { useState } from 'react'
import { describeChange, formatBytes, formatGrams } from '@/lib/format'
import type {
  HistoryPoint,
  HistorySkipReason,
  HistoryState,
  HostingStatus,
} from '@/core/types'

const SKIPPED: Record<HistorySkipReason, string> = {
  incognito: __SAFARI_BUILD__
    ? 'Not saved: PageLens keeps nothing from private browsing.'
    : 'Not saved: PageLens keeps nothing from incognito windows.',
  'several-views':
    'Not saved: these figures cover more than this view. Reload and measure to save and compare.',
  'cached-files':
    'Not saved: the size of some files is missing. Reload and measure to save and compare.',
  'unsupported-address': 'Not saved: only http and https pages are.',
  failed: 'This result could not be saved.',
}

const HOSTING: Record<HostingStatus, string> = {
  green: 'green',
  unknown: 'unknown',
  'not-green': 'not green',
}

const LINK =
  'rounded-ij-sm font-medium text-ij-primary underline-offset-2 hover:underline'

function formatDate(at: number): string {
  return new Date(at).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

/** Rounded as shown, so 0.07 g → 0.45 g reads +0.38 g and not +0.39 g. */
function toCentigram(grams: number): number {
  return Math.round(grams * 100) / 100
}

interface RowProps {
  label: string
  before: number
  after: number
  format: (value: number) => string
  /** Which way is an improvement. */
  better: 'up' | 'down'
}

function ChangeRow({ label, before, after, format, better }: RowProps) {
  const change = describeChange(before, after, format)
  const improved = change.direction === better
  return (
    <tr>
      <th
        scope="row"
        className="py-0.5 text-left font-normal text-ij-text-secondary"
      >
        {label}
      </th>
      <td className="py-0.5 text-right tabular-nums">
        {change.before} <span aria-hidden>→</span>
        <span className="sr-only">to</span> {change.after}
      </td>
      <td
        className={`py-0.5 pl-3 text-right font-medium tabular-nums ${
          change.amount === null
            ? 'text-ij-text-tertiary'
            : improved
              ? 'text-ij-success'
              : 'text-ij-error'
        }`}
      >
        {change.amount === null ? (
          'same'
        ) : (
          <>
            {change.direction === 'up' ? '+' : '−'}
            {change.amount}
            <span className="sr-only">, {improved ? 'better' : 'worse'}</span>
          </>
        )}
      </td>
    </tr>
  )
}

const CHART = { width: 300, height: 36, pad: 4, minRange: 20 }

/** The Eco Score over the saved results, once there are enough for a line. */
function ScoreTrend({ points }: { points: HistoryPoint[] }) {
  const scores = points.map((point) => point.score)
  // At least 20 points of range, so a change of one or two stays small.
  const middle = (Math.min(...scores) + Math.max(...scores)) / 2
  const range = Math.max(
    CHART.minRange,
    Math.max(...scores) - Math.min(...scores),
  )
  const x = (i: number) =>
    CHART.pad + (i / (scores.length - 1)) * (CHART.width - 2 * CHART.pad)
  const y = (score: number) =>
    CHART.height / 2 -
    ((score - middle) / range) * (CHART.height - 2 * CHART.pad)
  return (
    <svg
      viewBox={`0 0 ${CHART.width} ${CHART.height}`}
      role="img"
      aria-label={`Eco Score over the last ${scores.length} results: ${scores.join(', ')}`}
      className="w-full text-ij-primary"
    >
      <polyline
        points={scores.map((score, i) => `${x(i)},${y(score)}`).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={x(scores.length - 1)}
        cy={y(scores[scores.length - 1])}
        r={3.5}
        fill="currentColor"
      />
    </svg>
  )
}

function Comparison({ points }: { points: HistoryPoint[] }) {
  const current = points[points.length - 1]
  const previous = points[points.length - 2]
  if (!previous) {
    return (
      <p>
        Saved. Measure this page again after a change, and you&rsquo;ll see the
        difference here.
      </p>
    )
  }
  return (
    <>
      <p>Since {formatDate(previous.at)}</p>
      <table className="w-full text-ij-text">
        <tbody>
          <ChangeRow
            label="Eco Score"
            before={previous.score}
            after={current.score}
            format={String}
            better="up"
          />
          <ChangeRow
            label="Page weight"
            before={previous.bytes}
            after={current.bytes}
            format={formatBytes}
            better="down"
          />
          <ChangeRow
            label="CO₂ per view"
            before={toCentigram(previous.gramsPerView)}
            after={toCentigram(current.gramsPerView)}
            format={formatGrams}
            better="down"
          />
        </tbody>
      </table>
      {previous.hosting !== current.hosting && (
        <p>
          The hosting result went from {HOSTING[previous.hosting]} to{' '}
          {HOSTING[current.hosting]}, which moves the score and CO₂ too.
        </p>
      )}
      {points.length > 2 && <ScoreTrend points={points} />}
    </>
  )
}

interface Props {
  history: HistoryState
  onTurnOn: () => Promise<void>
  onTurnOff: () => Promise<void>
}

/**
 * What changed since this page was last measured (#5). Off until the user
 * turns it on, because the saved results say which pages they measured.
 */
export function HistoryCard({ history, onTurnOn, onTurnOff }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [failed, setFailed] = useState(false)

  function run(change: () => Promise<void>) {
    setFailed(false)
    setConfirming(false)
    change().catch(() => setFailed(true))
  }

  return (
    <section className="flex flex-col gap-2 rounded-ij-md border border-ij-border p-3 text-xs text-ij-text-secondary">
      <h2 className="text-sm font-semibold text-ij-text">
        Compare with last time
      </h2>

      {history.status === 'off' && (
        <>
          <p>
            Save your results and see what changed the next time you measure a
            page. They stay on this device.
          </p>
          <button
            type="button"
            onClick={() => run(onTurnOn)}
            className="self-start rounded-ij-sm border border-ij-border px-2 py-1 font-medium text-ij-primary transition-colors hover:border-ij-primary"
          >
            Turn on
          </button>
        </>
      )}
      {history.status === 'skipped' && <p>{SKIPPED[history.reason]}</p>}
      {history.status === 'saved' && <Comparison points={history.points} />}

      {history.status !== 'off' &&
        (confirming ? (
          <p>
            Delete the saved results for every page?{' '}
            <button
              type="button"
              onClick={() => run(onTurnOff)}
              className={LINK}
            >
              Delete
            </button>
            {' · '}
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className={LINK}
            >
              Keep
            </button>
          </p>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className={`self-start ${LINK}`}
          >
            Turn off and delete saved results
          </button>
        ))}

      <p role="status" className={failed ? 'text-ij-error' : 'sr-only'}>
        {failed && 'That didn’t work. Please try again.'}
      </p>
    </section>
  )
}
