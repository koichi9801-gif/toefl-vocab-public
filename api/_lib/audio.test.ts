import { describe, expect, it } from 'vitest'
import { mwAudioUrl, pickDictAudio, pickMwAudio } from './audio'

const base = 'https://media.merriam-webster.com/audio/prons/en/us/mp3'

describe('mwAudioUrl', () => {
  it('サブディレクトリの規則どおりに URL を作る', () => {
    expect(mwAudioUrl('pajama02')).toBe(`${base}/p/pajama02.mp3`)
    expect(mwAudioUrl('3d000001')).toBe(`${base}/number/3d000001.mp3`)
    expect(mwAudioUrl('_abc001')).toBe(`${base}/number/_abc001.mp3`)
    expect(mwAudioUrl('bixdoo01')).toBe(`${base}/bix/bixdoo01.mp3`)
    expect(mwAudioUrl('ggmitt01')).toBe(`${base}/gg/ggmitt01.mp3`)
  })
})

describe('pickMwAudio', () => {
  const entry = (id: string, audio?: string, stems: string[] = []) => ({
    meta: { id, stems },
    hwi: { prs: audio ? [{ mw: 'x', sound: { audio } }] : [{ mw: 'x' }] },
  })

  it('見出し語が一致するエントリの音声を選ぶ（homograph 番号は無視）', () => {
    const res = [entry('mitigation', 'mitiga02', ['mitigate']), entry('mitigate:1', 'mitiga01')]
    expect(pickMwAudio(res, 'Mitigate')).toBe('mitiga01')
  })

  it('見出し語がなければ変化形（stems）で一致するもの', () => {
    expect(pickMwAudio([entry('erode', 'erode001', ['eroded', 'erodes'])], 'eroded')).toBe('erode001')
  })

  it('音声のないエントリは飛ばし、見つからなければ null', () => {
    expect(pickMwAudio([entry('test:1'), entry('test:2', 'test0002')], 'test')).toBe('test0002')
    expect(pickMwAudio([entry('other', 'other001')], 'test')).toBeNull()
  })

  it('候補語の配列（見つからなかったとき）は null', () => {
    expect(pickMwAudio(['mitigate', 'migrate'], 'mitigat')).toBeNull()
    expect(pickMwAudio({ error: 'x' }, 'test')).toBeNull()
  })
})

describe('pickDictAudio', () => {
  const res = (...audios: string[]) => [{ phonetics: audios.map((audio) => ({ text: '/x/', audio })) }]

  it('米音声を優先し、なければ英音声', () => {
    expect(pickDictAudio(res('https://a/hello-uk.mp3', 'https://a/hello-us.mp3'))).toEqual({
      url: 'https://a/hello-us.mp3',
      source: 'dict-us',
    })
    expect(pickDictAudio(res('', '//ssl.gstatic.com/hello-uk.mp3'))).toEqual({
      url: 'https://ssl.gstatic.com/hello-uk.mp3',
      source: 'dict-uk',
    })
  })

  it('米英どちらもなければ null（オーストラリア英語などは使わない）', () => {
    expect(pickDictAudio(res('https://a/hello-au.mp3', ''))).toBeNull()
    expect(pickDictAudio({ title: 'No Definitions Found' })).toBeNull()
  })
})
