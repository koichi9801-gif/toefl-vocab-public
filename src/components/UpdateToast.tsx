import { useRegisterSW } from 'virtual:pwa-register/react'

/** 新しい版の Service Worker が来たら知らせ、押したときだけ更新（リロード）する */
export default function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null
  return (
    <div className="update-toast" role="status">
      <span>新しいバージョンがあります</span>
      <button className="link" onClick={() => setNeedRefresh(false)}>
        あとで
      </button>
      <button className="primary" onClick={() => updateServiceWorker(true)}>
        更新
      </button>
    </div>
  )
}
