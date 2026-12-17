import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAutoSpeak } from '../lib/prefs'
import { pronunciationSupported } from '../lib/pronounce'
import VoicePicker from './VoicePicker'
import TtsPreview from './TtsPreview'
import PasskeySettings from './PasskeySettings'
import QuickAddSettings from './QuickAddSettings'
import BackupSettings from './BackupSettings'
import type { Word } from '../lib/types'

interface Props {
  session: Session
  words: Word[]
  onImported: () => void
}

export default function Settings({ session, words, onImported }: Props) {
  const [autoSpeak, setAutoSpeak] = useAutoSpeak()
  return (
    <section className="stack">
      <h2>設定</h2>
      {pronunciationSupported ? (
        <label className="toggle">
          <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} />
          <span>
            出題時に自動で読み上げ
            <span className="muted small block">この端末だけの設定です</span>
          </span>
        </label>
      ) : (
        <p className="muted small">このブラウザは音声読み上げに対応していません</p>
      )}
      {pronunciationSupported && <TtsPreview />}
      <VoicePicker />
      <BackupSettings words={words} onImported={onImported} />
      <PasskeySettings />
      <QuickAddSettings />
      <p className="small">ログイン中: {session.user.email}</p>
      <div>
        <button onClick={() => supabase.auth.signOut()}>ログアウト</button>
      </div>
    </section>
  )
}
