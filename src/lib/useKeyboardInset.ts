import { useEffect } from 'react'

/**
 * ソフトウェアキーボードが画面下を覆っている高さを CSS 変数 --kb-inset に入れる。
 * iOS Safari はキーボードが出ても position: fixed の基準（レイアウトビューポート）が縮まないので、
 * visualViewport から見えている範囲の下端を計算する。
 */
export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      root.style.setProperty('--kb-inset', `${Math.round(inset)}px`)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      root.style.removeProperty('--kb-inset')
    }
  }, [])
}
