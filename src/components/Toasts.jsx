import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const ToastContext = createContext(null)
export const useToast = () => useContext(ToastContext)

const SHOW_MS = 3500      // how long a message stays (3 to 4 seconds)
const LEAVE_MS = 1000     // how long it lingers after the mouse moves away
const FADE_MS = 300
const MAX_VISIBLE = 3

const ICON = { success: '✓', error: '!', info: 'i' }

function Toast({ id, kind, message, onDone }) {
  const [leaving, setLeaving] = useState(false)
  const timer = useRef(null)

  const startTimer = (ms) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setLeaving(true), ms)
  }
  const hold = () => { clearTimeout(timer.current); setLeaving(false) } // mouse or keyboard focus is on it

  useEffect(() => { startTimer(SHOW_MS); return () => clearTimeout(timer.current) }, [])
  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => onDone(id), FADE_MS)
    return () => clearTimeout(t)
  }, [leaving, id, onDone])

  return (
    <div
      className={`toast toast-${kind} ${leaving ? 'leaving' : ''}`}
      role={kind === 'error' ? 'alert' : 'status'}
      onMouseEnter={hold}
      onMouseLeave={() => startTimer(LEAVE_MS)}
      onFocus={hold}
      onBlur={() => startTimer(LEAVE_MS)}
    >
      <span className="toast-icon" aria-hidden="true">{ICON[kind]}</span>
      <span className="toast-text">{message}</span>
      <button className="toast-close" aria-label="Dismiss message" onClick={() => setLeaving(true)}>×</button>
    </div>
  )
}

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const nextId = useRef(1)

  const remove = useCallback((id) => setItems((l) => l.filter((t) => t.id !== id)), [])
  const push = useCallback((kind, message) => {
    setItems((list) => {
      // The same message again replaces the old one (so it restarts) instead of stacking up
      const rest = list.filter((t) => !(t.kind === kind && t.message === message))
      return [...rest, { id: nextId.current++, kind, message }].slice(-MAX_VISIBLE)
    })
  }, [])

  const api = useMemo(() => ({
    success: (m) => push('success', m),
    error: (m) => push('error', m),
    info: (m) => push('info', m),
  }), [push])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts">
        {items.map((t) => <Toast key={t.id} {...t} onDone={remove} />)}
      </div>
    </ToastContext.Provider>
  )
}
