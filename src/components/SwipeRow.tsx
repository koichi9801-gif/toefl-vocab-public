import { useRef, useState, type PointerEvent, type ReactNode } from 'react'

const THRESHOLD = 90 // これ以上左に引いて離すと onSwipe

interface Props {
  children: ReactNode
  /** 左スワイプが確定したとき。確認ダイアログなどを出し、終わったら行は元に戻る */
  onSwipe: () => unknown | Promise<unknown>
  actionLabel?: string
  /** 編集中などスワイプさせたくないとき */
  disabled?: boolean
}

interface Drag {
  id: number
  x: number
  y: number
  axis: 'x' | 'y' | null
}

/** タッチ操作で左にスワイプできる行（マウスでは反応しない） */
export default function SwipeRow({ children, onSwipe, actionLabel = '削除', disabled = false }: Props) {
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<Drag | null>(null)
  const swiped = useRef(false) // スワイプした指を離したときのクリックを無視する

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.pointerType === 'mouse') return
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null }
    swiped.current = false
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const ddx = e.clientX - d.x
    const ddy = e.clientY - d.y
    if (!d.axis) {
      if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return
      // 縦方向が優勢ならスクロールに任せる
      d.axis = Math.abs(ddx) > Math.abs(ddy) ? 'x' : 'y'
      if (d.axis === 'x') {
        e.currentTarget.setPointerCapture(e.pointerId)
        swiped.current = true
        setDragging(true)
      }
    }
    if (d.axis === 'x') setDx(Math.min(0, ddx))
  }

  function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (d.axis !== 'x') return
    setDragging(false)
    if (e.type === 'pointerup' && e.clientX - d.x <= -THRESHOLD) {
      // 開いた状態を描画してから確認を出す（confirm は描画を止めるため）
      setDx(-THRESHOLD)
      setTimeout(async () => {
        try {
          await onSwipe()
        } finally {
          setDx(0)
        }
      }, 60)
    } else {
      setDx(0)
    }
  }

  return (
    <div className="swipe-row">
      <div className="swipe-action" aria-hidden="true">
        {actionLabel}
      </div>
      <div
        className={dragging ? 'swipe-content dragging' : 'swipe-content'}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.stopPropagation()
            e.preventDefault()
            swiped.current = false
          }
        }}
      >
        {children}
      </div>
    </div>
  )
}
