import { describe, expect, it } from 'vitest'
import { parseCsv, readAthletes, readDate } from '@/lib/athlete-import'

const opts = { today: '2026-12-16', requireDateOfBirth: true }
const read = (csv: string, o = opts) => readAthletes(parseCsv(csv), o)

describe('parseCsv', () => {
  it('reads quotes, doubled quotes, line breaks in fields, CRLF, a BOM and semicolons', () => {
    expect(parseCsv('﻿a,"b, c","say ""hi"""\r\n1,"two\nlines",3\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', 'two\nlines', '3'],
    ])
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']])
  })
})

describe('readDate', () => {
  it('takes ISO and day/month/year, refuses impossible days', () => {
    expect(readDate('2010-03-25')).toBe('2010-03-25')
    expect(readDate('25/03/2010')).toBe('2010-03-25')
    expect(readDate('5.3.2010')).toBe('2010-03-05')
    expect(readDate('31/04/2010')).toBeUndefined()
    expect(readDate('03/25/2010')).toBeUndefined()
  })
})

describe('readAthletes', () => {
  it('reads the template columns with loose headers and values', () => {
    const r = read('First name,Surname,Gender,DOB,Country,School\nAda,Obi,F,25/03/2010,NG,Lagos Sprint\nTunde,Bello,male,2009-01-02,ghana,\n')
    expect(r.problems).toEqual([])
    expect(r.athletes).toEqual([
      { first_name: 'Ada', last_name: 'Obi', sex: 'female', date_of_birth: '2010-03-25', country_code: 'NG', club: 'Lagos Sprint' },
      { first_name: 'Tunde', last_name: 'Bello', sex: 'male', date_of_birth: '2009-01-02', country_code: 'GH', club: null },
    ])
  })

  it('reports every bad row with its spreadsheet line', () => {
    const r = read('first_name,last_name,sex,date_of_birth,country\nAda,,F,2010-01-01,NG\nBo,Ek,X,2010-01-01,NG\nCy,Di,M,2030-01-01,NG\nEd,Fa,M,2010-01-01,Atlantis\nGo,Ha,M,,NG\n\nAda,Ok,F,2010-01-01,NG\nada,ok,F,2010-01-01,NG\n')
    expect(r.problems.map((p) => p.line)).toEqual([2, 3, 4, 5, 6, 9])
    expect(r.athletes).toHaveLength(1)
  })

  it('needs the name and sex columns, and date of birth only when asked', () => {
    expect(read('name,sex\nAda,F').problems[0]?.message).toMatch(/first_name/)
    const noDob = read('first_name,last_name,sex\nAda,Obi,F', { ...opts, requireDateOfBirth: false })
    expect(noDob.problems).toEqual([])
    expect(noDob.athletes[0]).toMatchObject({ date_of_birth: null, country_code: null })
  })
})
