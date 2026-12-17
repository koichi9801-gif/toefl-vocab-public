import { useEffect, useState } from 'react'
import {
  availableVoices,
  getPreferredVoiceURI,
  onVoicesChanged,
  setPreferredVoiceURI,
  speak,
  speechSupported,
  unlockSpeech,
} from '../lib/speech'

const SAMPLE = 'The hypothesis seems plausible given the data.'

/** 端末の声を一覧から選んで試聴する（辞書の録音・合成音声が使えないときの声） */
export default function VoicePicker() {
  const [voices, setVoices] = useState(availableVoices)
  const [selected, setSelected] = useState(() => getPreferredVoiceURI() ?? '')

  // iOS や Chrome は声の一覧が後から読み込まれる
  useEffect(() => onVoicesChanged(() => setVoices(availableVoices())), [])

  if (!speechSupported || voices.length === 0) return null
  // 以前選んだ声が除外された・端末から消えた場合は「自動」として表示する
  const value = voices.some((v) => v.voiceURI === selected) ? selected : ''

  function choose(uri: string) {
    setSelected(uri)
    setPreferredVoiceURI(uri || null)
    unlockSpeech()
    speak(SAMPLE)
  }

  return (
    <div className="stack">
      <label htmlFor="voice">端末の声</label>
      <div className="row">
        <select id="voice" value={value} onChange={(e) => choose(e.target.value)}>
          <option value="">自動（おすすめ）</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name}（{/gb/i.test(v.lang) ? 'イギリス' : 'アメリカ'}）
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            unlockSpeech()
            speak(SAMPLE)
          }}
        >
          試聴
        </button>
      </div>
      <p className="muted small">
        辞書の録音や合成音声が使えないときの声です（この端末だけの設定）。iPhoneでは 設定 → アクセシビリティ →
        読み上げコンテンツ → 声 → 英語 から声を追加できます。
      </p>
    </div>
  )
}
