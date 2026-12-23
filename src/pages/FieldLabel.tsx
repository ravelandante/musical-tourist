/** The inside of a printed field label: "3 Deadline". The number is only for show. */
export function FieldLabel({ n, children }: { n: number; children: string }) {
  return (
    <>
      <span className="field-number" aria-hidden="true">
        {n}
      </span>
      {children}
    </>
  )
}
