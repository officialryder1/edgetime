// CSV for spreadsheets (the bib list). Names and clubs come from users, so a cell that starts like a formula is defused.

/** One CSV field: quoted when it holds a comma, quote or line break; a leading = + - @ tab or CR gets a ' so Excel shows text, not a formula. */
export function csvField(value: string | number | null | undefined): string {
  if (typeof value === 'number') return String(value)
  let s = value ?? ''
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

/** A file's worth of rows, with a UTF-8 BOM so Excel reads accents, and CRLF line ends. */
export function csvFile(rows: (string | number | null | undefined)[][]): string {
  return `\uFEFF${rows.map((r) => r.map(csvField).join(',')).join('\r\n')}\r\n`
}
