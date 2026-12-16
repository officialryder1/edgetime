import { describe, expect, it } from 'vitest'
import { csvField, csvFile } from '@/lib/csv-export'

describe('csvField', () => {
  it('leaves plain text and numbers alone, and empty for nothing', () => {
    expect(csvField('Okon')).toBe('Okon')
    expect(csvField(42)).toBe('42')
    expect(csvField(null)).toBe('')
    expect(csvField(undefined)).toBe('')
  })

  it('quotes fields with a comma, quote or line break, and doubles quotes', () => {
    expect(csvField('Lagos, Striders')).toBe('"Lagos, Striders"')
    expect(csvField('The "Fast" club')).toBe('"The ""Fast"" club"')
    expect(csvField('a\nb')).toBe('"a\nb"')
    expect(csvField('a\r\nb')).toBe('"a\r\nb"')
  })

  it('defuses spreadsheet formulas', () => {
    expect(csvField('=1+1')).toBe("'=1+1")
    expect(csvField('+234')).toBe("'+234")
    expect(csvField('-2')).toBe("'-2")
    expect(csvField('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvField('\tx')).toBe("'\tx")
    expect(csvField('=HYPERLINK("http://x","y")')).toBe(`"'=HYPERLINK(""http://x"",""y"")"`)
  })

  it('keeps accents and does not touch a dash inside text', () => {
    expect(csvField('Ọlá-Ade')).toBe('Ọlá-Ade')
  })
})

describe('csvFile', () => {
  it('starts with a BOM and joins rows with CRLF', () => {
    expect(csvFile([['bib', 'name'], [7, 'Ada, O.']])).toBe('\uFEFFbib,name\r\n7,"Ada, O."\r\n')
  })
})
