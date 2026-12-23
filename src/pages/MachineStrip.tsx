/** The machine-readable lines along the foot of a document. Only decoration to a reader. */
export function MachineStrip({ lines }: { lines: string[] }) {
  return (
    <div className="machine-strip" aria-hidden="true">
      {lines.map((line, i) => (
        <span key={i}>{line}</span>
      ))}
    </div>
  )
}
