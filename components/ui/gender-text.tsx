const GENDER = /\b((?:wo)?men(?:’s)?|(?:fe)?male)\b/i

/** A label such as "100m, Women, U20" with the gender word coloured: women pink, men blue. The word itself stays, so colour is never the only sign. */
export function GenderText({ children }: { children: string }) {
  // split with one group: every second part is a gender word.
  return children.split(GENDER).map((part, i) =>
    i % 2 === 0 ? (
      part
    ) : (
      <span key={i} className={/^(wo|fe)/i.test(part) ? 'text-women' : 'text-men'}>
        {part}
      </span>
    ),
  )
}
