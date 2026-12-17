import { describe, expect, it } from 'vitest'
import { englishVoices, isUsableVoice, pickVoice } from './speech'

const v = (name: string, lang: string) => ({ name, lang })

describe('pickVoice', () => {
  it('優先リストの順で en-US の声を選ぶ', () => {
    const voices = [v('Alex', 'en-US'), v('Google US English', 'en-US'), v('Ava', 'en-US'), v('Samantha', 'en-US')]
    expect(pickVoice(voices)?.name).toBe('Samantha')
    expect(pickVoice(voices.filter((x) => x.name !== 'Samantha'))?.name).toBe('Ava')
    expect(pickVoice([v('Alex', 'en-US'), v('Google US English', 'en-US')])?.name).toBe('Google US English')
  })

  it('同名なら Premium / Enhanced を優先する', () => {
    const voices = [v('Ava', 'en-US'), v('Ava (Premium)', 'en-US'), v('Ava (Enhanced)', 'en-US')]
    expect(pickVoice(voices)?.name).toBe('Ava (Premium)')
  })

  it('en-US 以外の同名の声は選ばない', () => {
    const voices = [v('Samantha', 'en-GB'), v('Alex', 'en_US')]
    expect(pickVoice(voices)?.name).toBe('Alex')
  })

  it('en-US がなければイギリス英語、それもなければ null', () => {
    expect(pickVoice([v('Kyoko', 'ja-JP'), v('Karen', 'en-AU'), v('Daniel', 'en-GB')])?.name).toBe('Daniel')
    expect(pickVoice([v('Kyoko', 'ja-JP'), v('Karen', 'en-AU')])).toBeNull()
  })

  it('名前の一部が一致するだけの声は優先しない', () => {
    expect(pickVoice([v('Java Voice', 'en-US'), v('Ava', 'en-US')])?.name).toBe('Ava')
  })
})

describe('englishVoices', () => {
  it('アメリカ英語 → イギリス英語の順で、ほかの言語・地域は除く', () => {
    const voices = [v('Daniel', 'en-GB'), v('Kyoko', 'ja-JP'), v('Samantha', 'en-US'), v('Karen', 'en-AU'), v('Ava', 'en_US')]
    expect(englishVoices(voices).map((x) => x.name)).toEqual(['Ava', 'Samantha', 'Daniel'])
  })
})

describe('isUsableVoice', () => {
  it('効果音的な声・古い合成音声は使わない', () => {
    for (const name of ['Albert', 'Bad News', 'Zarvox', 'Eddy (English (US))', 'Grandma (English (UK))', 'Fred']) {
      expect(isUsableVoice(v(name, 'en-US'))).toBe(false)
    }
  })
  it('普通の声は使う（名前の一部が一致するだけなら除かない）', () => {
    for (const name of ['Samantha', 'Ava (Premium)', 'Google US English', 'Reedy', 'Fredrik', 'Daniel']) {
      expect(isUsableVoice(v(name, 'en-US'))).toBe(true)
    }
  })
  it('自動選択と一覧からも除く', () => {
    expect(pickVoice([v('Albert', 'en-US'), v('Eddy (English (US))', 'en-US'), v('Daniel', 'en-GB')])?.name).toBe('Daniel')
    expect(englishVoices([v('Bubbles', 'en-US'), v('Samantha', 'en-US')]).map((x) => x.name)).toEqual(['Samantha'])
  })
})
