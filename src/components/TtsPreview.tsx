import { useEffect, useState } from 'react'
import { fetchAudioStatus, previewTts, unlockAudio, type AudioStatus } from '../lib/pronounce'
import { errorMessage } from '../lib/errors'

const SAMPLE = 'The hypothesis seems plausible given the data.'

/** 'en-US-Chirp3-HD-Leda' → 'Leda' */
const voiceName = (voice: string) => voice.split('-').pop() ?? voice

/** 合成音声（Google）の設定状況と試聴 */
export default function TtsPreview() {
  const [status, setStatus] = useState<AudioStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [playError, setPlayError] = useState<string | null>(null)

  useEffect(() => {
    fetchAudioStatus()
      .then(setStatus)
      .catch((e) => setStatusError(errorMessage(e)))
  }, [])

  async function preview() {
    unlockAudio() // iOS: タップの中で再生を許可しておく
    setPlaying(true)
    setPlayError(null)
    try {
      await previewTts(SAMPLE)
    } catch (e) {
      setPlayError(errorMessage(e))
    } finally {
      setPlaying(false)
    }
  }

  return (
    <div className="stack">
      <span>合成音声（例文と、辞書に録音のない単語）</span>
      <div className="row">
        <span className={status?.tts ? 'en' : 'muted'}>
          {statusError
            ? '確認できませんでした'
            : !status
              ? '確認中…'
              : status.tts
                ? `${voiceName(status.voice)}（Google）`
                : '未設定'}
        </span>
        <button type="button" onClick={preview} disabled={!status?.tts || playing}>
          {playing ? '準備中…' : '試聴'}
        </button>
      </div>
      {status && !status.tts && (
        <p className="muted small">
          サーバーに GOOGLE_TTS_API_KEY を設定すると使えます。未設定の間は下の「端末の声」で読みます。
        </p>
      )}
      {status && (
        <p className="muted small">
          単語の録音: {status.dictionary ? 'Merriam-Webster（アメリカ英語）→ Free Dictionary' : 'Free Dictionary のみ（MW_API_KEY 未設定）'}
        </p>
      )}
      {statusError && <p className="error small">{statusError}</p>}
      {playError && <p className="error small">試聴できませんでした: {playError}</p>}
    </div>
  )
}
