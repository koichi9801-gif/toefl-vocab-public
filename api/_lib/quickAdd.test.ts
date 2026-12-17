import { describe, expect, it } from 'vitest'
import { bearerToken, cleanContext, cleanWord, handleQuickAdd } from './quickAdd.js'

describe('cleanWord', () => {
  it('前後の空白と記号を取り除く', () => {
    expect(cleanWord('  “ubiquitous,” ')).toBe('ubiquitous')
    expect(cleanWord('(mitigate).')).toBe('mitigate')
  })
  it('文頭の大文字は小文字に、略語はそのまま', () => {
    expect(cleanWord('Moreover')).toBe('moreover')
    expect(cleanWord('DNA')).toBe('DNA')
  })
  it('フレーズの空白を整える', () => {
    expect(cleanWord('carry   out\n')).toBe('carry out')
  })
  it('単語にならないものは null', () => {
    expect(cleanWord('')).toBeNull()
    expect(cleanWord('123')).toBeNull()
    expect(cleanWord('---')).toBeNull()
    expect(cleanWord(5)).toBeNull()
    expect(cleanWord('a'.repeat(101))).toBeNull()
  })
})

describe('cleanContext', () => {
  it('空白を整え、500字で切る', () => {
    expect(cleanContext(' a \n b ')).toBe('a b')
    expect(cleanContext('x'.repeat(600))).toHaveLength(500)
    expect(cleanContext('   ')).toBeNull()
    expect(cleanContext(undefined)).toBeNull()
  })
})

describe('handleQuickAdd（Supabase を呼ぶ前に弾く）', () => {
  const post = (headers: Record<string, string> = {}, body = '{"word":"test"}') =>
    handleQuickAdd(new Request('http://x/api/quick-add', { method: 'POST', headers, body }))

  it('トークンなしは 401', async () => {
    const res = await post()
    expect(res.status).toBe(401)
    expect((await res.json()).ok).toBe(false)
  })
  it('形式の違うトークンは 401', async () => {
    expect((await post({ authorization: 'Bearer abc' })).status).toBe(401)
  })
  it('POST 以外は 405', async () => {
    expect((await handleQuickAdd(new Request('http://x/api/quick-add'))).status).toBe(405)
  })
  it('トークンの形式が正しければ本文を検証する（400）', async () => {
    const token = `Bearer tv_${'a'.repeat(43)}`
    expect((await post({ authorization: token }, '{"word":"123"}')).status).toBe(400)
    expect((await post({ authorization: token }, 'x')).status).toBe(400)
  })
  it('bearerToken', () => {
    const h = (v: string) => new Request('http://x', { headers: { authorization: v } })
    expect(bearerToken(h(`Bearer tv_${'a'.repeat(43)}`))).toBe(`tv_${'a'.repeat(43)}`)
    expect(bearerToken(h('Bearer eyJhbGci'))).toBeNull()
  })
})
