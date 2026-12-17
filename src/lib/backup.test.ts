import { describe, expect, it } from 'vitest'
import { BACKUP_COLUMNS, exportCsv, parseDate, planImport } from './backup'
import { toCsv } from './csv'
import type { Word } from './types'

const header = BACKUP_COLUMNS.join(',')

describe('parseDate', () => {
  it('ハイフン・スラッシュ区切りを YYYY-MM-DD にする', () => {
    expect(parseDate('2026-12-09')).toBe('2026-12-09')
    expect(parseDate('2026/1/5')).toBe('2026-01-05')
    expect(parseDate('2026-02-30')).toBeNull()
    expect(parseDate('')).toBeNull()
  })
})

describe('planImport', () => {
  it('Artifact 版のバックアップの行を words の形にする', () => {
    const csv =
      header +
      '\ngeothermal,形,地熱の、地熱を利用した,"Geothermal energy is extracted from heat stored beneath the Earth\'s surface.",地熱エネルギーは地表下に蓄えられた熱から取り出される。,2,2026-12-12,,3,1,2026-12-09\n'
    const { toAdd, skipped, invalidRows } = planImport(csv, [], '2026-12-11')
    expect(skipped).toEqual([])
    expect(invalidRows).toEqual([])
    expect(toAdd).toHaveLength(1)
    expect(toAdd[0]).toMatchObject({
      word: 'geothermal',
      pos: '形',
      meaning: '地熱の、地熱を利用した',
      example_ja: '地熱エネルギーは地表下に蓄えられた熱から取り出される。',
      level: 2,
      due: '2026-12-12',
      mastered: false,
      right_count: 3,
      wrong_count: 1,
    })
    expect(new Date(toAdd[0].created_at!).getDate()).toBe(9)
  })

  it('習得「済」は level 6・due なし、未習得で日付がなければ今日', () => {
    const csv = header + '\nalpha,,,,,5,2026-12-20,済,9,0,\nbeta,,,,,1,,,0,0,\n'
    const [a, b] = planImport(csv, [], '2026-12-11').toAdd
    expect(a).toMatchObject({ level: 6, mastered: true, due: null })
    expect(a.created_at).toBeUndefined()
    expect(b).toMatchObject({ level: 1, mastered: false, due: '2026-12-11', meaning: null })
  })

  it('登録済み・ファイル内の重複（大文字小文字無視）はスキップ、空の単語は無効行', () => {
    const csv = header + '\nMitigate\nnew\nNEW\n,形\n'
    const plan = planImport(csv, [{ word: 'mitigate' }], '2026-12-11')
    expect(plan.toAdd.map((w) => w.word)).toEqual(['new'])
    expect(plan.skipped).toEqual(['Mitigate', 'NEW'])
    expect(plan.invalidRows).toEqual([5])
  })

  it('列の順番が違っても見出しで読む。「単語」列がなければエラー', () => {
    const plan = planImport(toCsv([['段階', '単語'], ['3', 'x']]), [], '2026-12-11')
    expect(plan.toAdd[0]).toMatchObject({ word: 'x', level: 3 })
    expect(() => planImport('a,b\n1,2', [])).toThrow('「単語」')
  })
})

describe('exportCsv', () => {
  const word = (p: Partial<Word>): Word => ({
    id: '1', user_id: 'u', word: 'w', pos: null, meaning: null, example: null, example_ja: null,
    level: 0, due: '2026-12-11', mastered: false, right_count: 0, wrong_count: 0,
    last_answered_at: null, created_at: new Date(2026, 11, 9, 10).toISOString(), ...p,
  })

  it('バックアップと同じ列で書き出し、取り込み直すと同じ内容になる', () => {
    const words = [
      word({ word: 'later', created_at: new Date(2026, 11, 10, 9).toISOString() }),
      word({ word: 'done', level: 6, due: null, mastered: true, right_count: 6, meaning: '済んだ、"完了"' }),
    ]
    const csv = exportCsv(words)
    expect(csv.split('\r\n')[0]).toBe('﻿' + header)
    expect(csv.split('\r\n')[1]).toBe('done,,"済んだ、""完了""",,,6,,済,6,0,2026-12-09')
    const back = planImport(csv, [], '2026-12-11').toAdd
    expect(back.map((w) => w.word)).toEqual(['done', 'later'])
    expect(back[0]).toMatchObject({ level: 6, mastered: true, due: null, meaning: '済んだ、"完了"', right_count: 6 })
    expect(back[1]).toMatchObject({ level: 0, due: '2026-12-11' })
  })
})
