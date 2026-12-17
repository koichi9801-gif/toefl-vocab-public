import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from './lib/supabase'
import { fetchWords } from './lib/words'
import { errorMessage } from './lib/errors'
import type { Word } from './lib/types'
import Login from './components/Login'
import Quiz from './components/Quiz'
import Register from './components/Register'
import WordList from './components/WordList'
import Settings from './components/Settings'
import StageSummary from './components/StageSummary'
import UpdateToast from './components/UpdateToast'
import { useMediaQuery } from './lib/useMediaQuery'
import { useKeyboardInset } from './lib/useKeyboardInset'

type Tab = 'today' | 'add' | 'list' | 'settings'
const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: '今日' },
  { id: 'add', label: '登録' },
  { id: 'list', label: '一覧' },
  { id: 'settings', label: '設定' },
]

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [tab, setTab] = useState<Tab>('today')
  const [words, setWords] = useState<Word[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  // 1024px 以上は PC レイアウト、それ未満はスマホ（タブバー）レイアウト
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  useKeyboardInset()

  useEffect(() => {
    if (!supabaseConfigured) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setWords(await fetchWords())
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (userId) reload()
    else setWords([])
  }, [userId, reload])

  // ショートカットで登録した単語を、アプリに戻ったときに反映する（エラーは出さず静かに）
  useEffect(() => {
    if (!userId) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchWords().then(setWords, () => {})
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId])

  const upsertLocal = useCallback((updated: Word) => {
    setWords((ws) => ws.map((w) => (w.id === updated.id ? updated : w)))
  }, [])
  const addLocal = useCallback((added: Word[]) => {
    setWords((ws) => [...added, ...ws])
  }, [])
  const removeLocal = useCallback((id: string) => {
    setWords((ws) => ws.filter((w) => w.id !== id))
  }, [])

  if (!supabaseConfigured) {
    return (
      <main className="center">
        <h1 className="brand">TOEFL単語帳</h1>
        <p>
          <code>.env.local</code> に <code>VITE_SUPABASE_URL</code> と <code>VITE_SUPABASE_ANON_KEY</code>{' '}
          を設定して、開発サーバーを再起動してください。
        </p>
      </main>
    )
  }
  if (!authReady) return <main className="center">読み込み中…</main>
  if (!session)
    return (
      <>
        <Login />
        <UpdateToast />
      </>
    )

  const errorBanner = error && (
    <p className="error">
      読み込みに失敗しました: {error} <button onClick={reload}>再試行</button>
    </p>
  )
  const initialLoading = loading && words.length === 0

  if (isDesktop) {
    return (
      <div className="desk">
        <header className="desk-header">
          <h1 className="brand">TOEFL単語帳</h1>
          <StageSummary words={words} />
          <button onClick={() => setShowSettings((v) => !v)} aria-expanded={showSettings}>
            設定
          </button>
        </header>
        {showSettings && (
          <div className="panel">
            <Settings session={session} words={words} onImported={reload} />
          </div>
        )}
        {errorBanner}
        {initialLoading ? (
          <p>読み込み中…</p>
        ) : (
          <>
            <div className="desk-grid">
              <div className="panel">
                <Quiz words={words} onUpdated={upsertLocal} variant="inline" keyboard />
              </div>
              <div className="panel">
                <Register words={words} onAdded={addLocal} onUpdated={upsertLocal} onDeleted={removeLocal} />
              </div>
            </div>
            <div className="panel">
              <WordList words={words} onUpdated={upsertLocal} onDeleted={removeLocal} layout="table" />
            </div>
          </>
        )}
        <UpdateToast />
      </div>
    )
  }

  return (
    <div className="mobile">
      <header className="mobile-header">
        <h1 className="brand">TOEFL単語帳</h1>
      </header>
      <main className="mobile-content">
        {errorBanner}
        {initialLoading ? (
          <p>読み込み中…</p>
        ) : (
          <>
            {tab === 'today' && <Quiz words={words} onUpdated={upsertLocal} variant="fullscreen" />}
            {tab === 'add' && (
              <Register words={words} onAdded={addLocal} onUpdated={upsertLocal} onDeleted={removeLocal} />
            )}
            {tab === 'list' && (
              <WordList words={words} onUpdated={upsertLocal} onDeleted={removeLocal} layout="cards" />
            )}
            {tab === 'settings' && <Settings session={session} words={words} onImported={reload} />}
          </>
        )}
      </main>
      <nav className="tabbar" aria-label="メニュー">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? 'tabbar-item active' : 'tabbar-item'}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setTab(t.id)}
          >
            <TabIcon tab={t.id} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      <UpdateToast />
    </div>
  )
}

function TabIcon({ tab }: { tab: Tab }) {
  const paths: Record<Tab, string> = {
    today: 'M5 4h14v16H5zM5 9h14M9 2v4M15 2v4M9 14l2 2 4-4',
    add: 'M12 5v14M5 12h14',
    list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
    settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  }
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d={paths[tab]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
