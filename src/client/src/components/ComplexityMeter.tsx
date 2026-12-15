import { COMPLEXITY_MAX } from '@patchyard/shared'

export function ComplexityMeter({ value, label }: { value: number; label?: string }) {
  const normalized = Math.min(COMPLEXITY_MAX, Math.max(1, value))
  return (
    <span
      className="complexity-meter"
      role="img"
      aria-label={label ?? `Complexity ${normalized} of ${COMPLEXITY_MAX}`}
      title={label ?? `Complexity ${normalized} of ${COMPLEXITY_MAX}`}
    >
      {Array.from({ length: COMPLEXITY_MAX }, (_, index) => (
        <span
          key={index}
          className={`complexity-bar ${index < normalized ? 'filled' : ''}`}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}
