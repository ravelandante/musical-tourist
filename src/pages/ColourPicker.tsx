import { PALETTE } from '@/domain'

export function ColourPicker({
  value,
  onChange,
}: {
  value: string
  onChange: (colour: string) => void
}) {
  return (
    <fieldset className="colours">
      <legend>Colour</legend>
      {PALETTE.map((c, i) => (
        <label key={c} className="swatch" style={{ background: c }}>
          <input
            type="radio"
            name="colour"
            value={c}
            checked={value === c}
            onChange={() => onChange(c)}
            aria-label={`Colour ${i + 1}`}
          />
        </label>
      ))}
    </fieldset>
  )
}
