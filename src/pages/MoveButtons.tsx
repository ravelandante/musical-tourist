/**
 * Up and down buttons for one item in a list being reordered. At either end the button is only
 * marked disabled, so that it keeps keyboard focus when the item gets there.
 */
export function MoveButtons({
  label,
  index,
  count,
  disabled = false,
  onMove,
}: {
  /** What's being moved, for screen readers. */
  label: string
  index: number
  count: number
  disabled?: boolean
  onMove: (by: -1 | 1) => void
}) {
  const button = (by: -1 | 1, words: string, arrow: string) => {
    const atEnd = by === -1 ? index === 0 : index === count - 1
    return (
      <button
        type="button"
        aria-label={`Move ${label} ${words}`}
        aria-disabled={atEnd}
        disabled={disabled}
        onClick={() => {
          if (!atEnd) onMove(by)
        }}
      >
        <span aria-hidden="true">{arrow}</span>
      </button>
    )
  }
  return (
    <span className="move-buttons">
      {button(-1, 'up', '↑')}
      {button(1, 'down', '↓')}
    </span>
  )
}
