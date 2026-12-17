import { describe, expect, it } from 'vitest'
import { parseCsv, toCsv } from './csv'

describe('parseCsv', () => {
  it('BOM・CRLF・クォート内のカンマ・改行・"" を読む', () => {
    const csv = '﻿a,b,c\r\n"x, y","line1\nline2","say ""hi"""\r\n'
    expect(parseCsv(csv)).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'line1\nline2', 'say "hi"'],
    ])
  })

  it('最後の改行がなくても、空行があっても読める', () => {
    expect(parseCsv('a,b\n\n1,\n2,3')).toEqual([['a', 'b'], ['1', ''], ['2', '3']])
  })
})

describe('toCsv', () => {
  it('必要な値だけクォートし、読み戻すと同じになる', () => {
    const rows = [['単語', '例文'], ['plain', 'He said "no", then left.\nNext'], [' padded ', '']]
    const csv = toCsv(rows)
    expect(csv.startsWith('﻿単語,例文\r\nplain,"He said ""no"", then left.')).toBe(true)
    expect(parseCsv(csv)).toEqual(rows)
  })
})
