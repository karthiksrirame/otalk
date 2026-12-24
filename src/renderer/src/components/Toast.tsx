import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { AlertTriangle, Check, Sparkles } from 'lucide-react'

type ToastTone = 'success' | 'info' | 'error'

interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

interface ToastContextValue {
  notify: (message: string, tone?: ToastTone) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

let toastCounter = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timers = useRef<Map<number, number>>(new Map())

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id))
    const timer = timers.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const notify = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = ++toastCounter
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }])
      const timer = window.setTimeout(() => dismiss(id), 3200)
      timers.current.set(id, timer)
    },
    [dismiss]
  )

  useEffect(() => {
    const map = timers.current
    return () => {
      map.forEach((timer) => window.clearTimeout(timer))
      map.clear()
    }
  }, [])

  const value = useMemo(() => ({ notify }), [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed left-1/2 top-[52px] z-[130] flex w-max max-w-[72vw] -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((toast) => {
          const toneClass =
            toast.tone === 'error'
              ? 'bg-coral text-void'
              : toast.tone === 'info'
                ? 'bg-lilac text-void'
                : 'bg-mint text-void'
          return (
            <div
              key={toast.id}
              role="status"
              className="animate-toast-in pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/10 bg-[#0b0b0d] py-2 pl-2 pr-4 text-[13px] font-medium text-paper shadow-[0_18px_50px_-12px_rgba(0,0,0,0.9)]"
            >
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${toneClass}`}>
                {toast.tone === 'error' ? (
                  <AlertTriangle size={13} strokeWidth={2.5} />
                ) : toast.tone === 'info' ? (
                  <Sparkles size={13} strokeWidth={2.5} />
                ) : (
                  <Check size={14} strokeWidth={3} />
                )}
              </span>
              <span>{toast.message}</span>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
