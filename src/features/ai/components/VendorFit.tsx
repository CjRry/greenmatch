import { useState } from 'react'
import { RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react'
import { DEFAULT_WEIGHTS, FACTOR_LABEL } from '../../../core/domain/matching'
import { mostRaised } from '../../../core/domain/personalWeights'
import type { FactorKey, RecommendFeedback } from '../../../core/types'
import { Button, cx } from '../../../ui'

const REASONS: readonly { key: FactorKey | null; label: string }[] = [
  { key: 'distance', label: '距離太遠' },
  { key: 'scale', label: '規模不合' },
  { key: 'track', label: '實績不夠' },
  { key: 'specialty', label: '專長不符' },
  { key: 'rating', label: '評價不夠' },
  { key: null, label: '其他原因' },
]

const chip = 'inline-flex h-11 items-center gap-1.5 rounded-sm border px-3 text-sm transition-colors disabled:pointer-events-none disabled:opacity-50'
const chipOff = 'border-line bg-surface text-ink-soft hover:border-brand hover:text-ink'
const chipOn = 'border-brand bg-brand-soft font-bold text-brand-strong'

/** 「適合／不適合」 at the foot of a recommended vendor's card. 「不適合」 opens one row of reasons; one tap finishes. */
export function VendorFit({
  name,
  current,
  busy,
  onRate,
  onUndo,
}: {
  name: string
  current?: RecommendFeedback
  busy: boolean
  onRate: (fits: boolean, reason: FactorKey | null) => void
  onUndo: (feedback: RecommendFeedback) => void
}) {
  const [asking, setAsking] = useState(false)
  const fits = current?.fits === true
  const unfit = current?.fits === false
  return (
    <div role="group" aria-label={`${name}適合嗎`} className="mt-auto flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm text-ink-soft">這家適合你嗎？</span>
        <button
          type="button"
          aria-pressed={fits}
          disabled={busy}
          onClick={() => {
            setAsking(false)
            if (fits) onUndo(current)
            else onRate(true, null)
          }}
          className={cx(chip, fits ? chipOn : chipOff)}
        >
          <ThumbsUp className="size-4" aria-hidden />
          適合
        </button>
        <button
          type="button"
          aria-pressed={unfit}
          aria-expanded={asking}
          disabled={busy}
          onClick={() => (unfit ? onUndo(current) : setAsking((v) => !v))}
          className={cx(chip, unfit || asking ? chipOn : chipOff)}
        >
          <ThumbsDown className="size-4" aria-hidden />
          不適合
        </button>
      </div>
      {asking && !unfit ? (
        <div role="group" aria-label="不適合的原因" className="flex flex-wrap gap-2">
          {REASONS.map((r) => (
            <button
              key={r.label}
              type="button"
              disabled={busy}
              onClick={() => {
                setAsking(false)
                onRate(false, r.key)
              }}
              className={cx(chip, chipOff)}
            >
              {r.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

const pct = (w: number) => `${Math.round(w * 100)}%`

/** One line above the cards: what the taps changed, with a way back. */
export function FeedbackSummary({
  weights,
  dismissed,
  busy,
  onUndo,
  onReset,
}: {
  weights: Record<FactorKey, number>
  dismissed: readonly { feedback: RecommendFeedback; name: string }[]
  busy: boolean
  onUndo: (feedback: RecommendFeedback) => void
  onReset: () => void
}) {
  const top = mostRaised(weights)
  return (
    <div role="status" className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-sm bg-brand-soft px-3 py-2 text-sm text-brand-strong">
      <span className="font-bold">已依你的回饋調整</span>
      {top ? (
        <span>
          {FACTOR_LABEL[top]}權重 <span className="tabular font-mono">{pct(DEFAULT_WEIGHTS[top])} → {pct(weights[top])}</span>
        </span>
      ) : null}
      {dismissed.map((d) => (
        <span key={d.feedback.id} className="inline-flex flex-wrap items-center gap-1">
          不適合：{d.name}
          <button type="button" disabled={busy} onClick={() => onUndo(d.feedback)} aria-label={`復原${d.name}`} className="min-h-9 px-1 font-bold underline underline-offset-2 disabled:opacity-50">
            復原
          </button>
        </span>
      ))}
      <Button size="sm" variant="ghost" className="ml-auto px-2!" disabled={busy} icon={<RotateCcw className="size-3.5" aria-hidden />} onClick={onReset}>
        清除我的回饋
      </Button>
    </div>
  )
}
