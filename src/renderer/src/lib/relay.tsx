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
import type {
  CallSignal,
  ChatMessage,
  RelayMember,
  RelayStatus,
  ShareCard,
  TurnStatus
} from '@shared/types'

export type RelayPhase = 'offline' | 'connecting' | 'online' | 'error'

export type RelayCallEvent =
  | { kind: 'signal'; from: RelayMember; call: CallSignal }
  | { kind: 'failed'; to: string; callId: string; reason: string }

interface RelayContextValue {
  phase: RelayPhase
  error: string | null
  relayInfo: RelayStatus | null
  hosted: boolean
  serverUrl: string | null
  savedServer: string
  myId: string
  members: RelayMember[]
  messages: ChatMessage[]
  typing: Record<string, { name: string; at: number; to: string | null }>
  host: (port?: number) => Promise<void>
  join: (url: string) => Promise<void>
  disconnect: () => Promise<void>
  clearError: () => void
  sendText: (text: string, to: string | null) => boolean
  sendCard: (card: ShareCard, to: string | null, text?: string) => boolean
  sendTyping: (to: string | null) => void
  sendCall: (to: string, call: CallSignal) => boolean
  onCallEvent: (listener: (event: RelayCallEvent) => void) => () => void
}

const RelayContext = createContext<RelayContextValue | null>(null)

const ID_KEY = 'otalk.relay.id.v1'
const SERVER_KEY = 'otalk.relay.server.v1'
const DEFAULT_PORT = 47800
const DEFAULT_KEY = 'OTALK-2026'
const CONNECT_TIMEOUT_MS = 9000
const TYPING_TTL_MS = 3600

function loadClientId(): string {
  try {
    const raw = window.localStorage.getItem(ID_KEY)
    if (raw && /^[A-Za-z0-9_-]{8,64}$/.test(raw)) return raw
  } catch {
    // ignore storage failures
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = new Uint8Array(22)
  window.crypto.getRandomValues(bytes)
  let id = 'otk-'
  for (const byte of bytes) id += alphabet[byte % alphabet.length]
  try {
    window.localStorage.setItem(ID_KEY, id)
  } catch {
    // ignore
  }
  return id
}

function loadSavedServer(): string {
  try {
    return window.localStorage.getItem(SERVER_KEY) || ''
  } catch {
    return ''
  }
}

function saveServer(url: string): void {
  try {
    if (url) window.localStorage.setItem(SERVER_KEY, url)
    else window.localStorage.removeItem(SERVER_KEY)
  } catch {
    // ignore
  }
}

/** Accept `192.168.1.8`, `192.168.1.8:47800`, `ws://…` or `wss://…`. */
function normalizeServerUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  try {
    const withScheme = /^[a-z]+:\/\//i.test(raw) ? raw : `ws://${raw}`
    const url = new URL(withScheme)
    if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return null
    if (!url.hostname) return null
    if (!url.port) url.port = String(url.protocol === 'wss:' ? 443 : DEFAULT_PORT)
    return `${url.protocol}//${url.host}/`
  } catch {
    return null
  }
}

export function RelayProvider({ userName, children }: { userName: string; children: ReactNode }) {
  const myIdRef = useRef<string>(loadClientId())
  const wsRef = useRef<WebSocket | null>(null)
  const genRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const typingTimers = useRef<Map<string, number>>(new Map())
  const listenersRef = useRef<Set<(event: RelayCallEvent) => void>>(new Set())
  const userNameRef = useRef(userName)
  const serverUrlRef = useRef<string | null>(null)
  const inviteKeyRef = useRef(DEFAULT_KEY)
  const mountedRef = useRef(true)

  const [phase, setPhase] = useState<RelayPhase>('offline')
  const [error, setError] = useState<string | null>(null)
  const [relayInfo, setRelayInfo] = useState<RelayStatus | null>(null)
  const [serverUrl, setServerUrl] = useState<string | null>(null)
  const [savedServer, setSavedServer] = useState<string>(() => loadSavedServer())
  const [members, setMembers] = useState<RelayMember[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [typing, setTyping] = useState<Record<string, { name: string; at: number; to: string | null }>>({})
  const phaseRef = useRef<RelayPhase>('offline')
  phaseRef.current = phase

  userNameRef.current = userName

  const clearConnectTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const dispatchCall = useCallback((event: RelayCallEvent) => {
    for (const listener of listenersRef.current) {
      try {
        listener(event)
      } catch {
        // A listener error must never take down the relay socket.
      }
    }
  }, [])

  const appendMessage = useCallback((message: ChatMessage) => {
    setMessages((prev) => {
      if (prev.some((item) => item.id === message.id)) return prev
      const next = [...prev, message]
      return next.length > 600 ? next.slice(-600) : next
    })
    setTyping((prev) => {
      if (!prev[message.from.id]) return prev
      const next = { ...prev }
      delete next[message.from.id]
      return next
    })
  }, [])

  const openSocket = useCallback(
    (url: string) => {
      genRef.current += 1
      const gen = genRef.current
      const previous = wsRef.current
      wsRef.current = null
      if (previous) {
        previous.onopen = null
        previous.onmessage = null
        previous.onerror = null
        previous.onclose = null
        try {
          previous.close()
        } catch {
          // ignore
        }
      }
      clearConnectTimer()
      setMembers([])
      setMessages([])
      setTyping({})
      setError(null)
      setPhase('connecting')
      setServerUrl(url)
      serverUrlRef.current = url
      saveServer(url)
      setSavedServer(url)

      let socket: WebSocket
      try {
        socket = new WebSocket(url)
      } catch {
        setPhase('error')
        setError(`That address doesn't look like a WebSocket relay: ${url}`)
        return
      }
      wsRef.current = socket

      timerRef.current = window.setTimeout(() => {
        if (genRef.current !== gen || wsRef.current !== socket) return
        timerRef.current = null
        genRef.current += 1
        wsRef.current = null
        socket.onopen = null
        socket.onmessage = null
        socket.onerror = null
        socket.onclose = null
        try {
          socket.close()
        } catch {
          // ignore
        }
        setMembers([])
        setPhase('error')
        setError(
          `No answer from ${url.replace(/\/$/, '')}. Check that the host has started the clubhouse relay and both PCs are on the same network (or port 47800 is forwarded).`
        )
      }, CONNECT_TIMEOUT_MS)

      socket.onopen = () => {
        if (genRef.current !== gen || wsRef.current !== socket) return
        try {
          socket.send(
            JSON.stringify({
              type: 'hello',
              key: inviteKeyRef.current,
              name: userNameRef.current,
              id: myIdRef.current
            })
          )
        } catch {
          setError('Could not greet the relay.')
        }
      }

      socket.onmessage = (event) => {
        if (genRef.current !== gen || wsRef.current !== socket) return
        let payload: unknown
        try {
          payload = JSON.parse(String(event.data))
        } catch {
          return
        }
        if (!payload || typeof payload !== 'object') return
        const msg = payload as Record<string, unknown>
        switch (msg.type) {
          case 'welcome': {
            const you = msg.you as RelayMember | undefined
            if (you && typeof you.id === 'string') myIdRef.current = you.id
            setMembers(Array.isArray(msg.members) ? (msg.members as RelayMember[]) : [])
            setMessages(Array.isArray(msg.history) ? (msg.history as ChatMessage[]) : [])
            // The host shares its embedded TURN relay in the welcome so joiners can use it for calls too.
            const hostTurn = msg.turn as TurnStatus | undefined
            if (hostTurn && typeof hostTurn.running === 'boolean') {
              setRelayInfo((prev) => ({
                running: prev?.running ?? false,
                port: prev?.port ?? null,
                addresses: prev?.addresses ?? [],
                inviteKey: prev?.inviteKey ?? DEFAULT_KEY,
                clients: prev?.clients ?? 0,
                turn: hostTurn
              }))
            }
            setTyping({})
            clearConnectTimer()
            setError(null)
            setPhase('online')
            break
          }
          case 'presence':
            setMembers(Array.isArray(msg.members) ? (msg.members as RelayMember[]) : [])
            break
          case 'chat':
          case 'dm':
            if (msg.message && typeof msg.message === 'object') appendMessage(msg.message as ChatMessage)
            break
          case 'typing': {
            const from = msg.from as RelayMember | undefined
            if (!from || from.id === myIdRef.current) break
            const to = typeof msg.to === 'string' ? msg.to : null
            if (to && to !== myIdRef.current) break
            setTyping((prev) => ({ ...prev, [from.id]: { name: from.name, at: Date.now(), to } }))
            const existing = typingTimers.current.get(from.id)
            if (existing) window.clearTimeout(existing)
            const timer = window.setTimeout(() => {
              typingTimers.current.delete(from.id)
              setTyping((prev) => {
                if (!prev[from.id]) return prev
                const next = { ...prev }
                delete next[from.id]
                return next
              })
            }, TYPING_TTL_MS)
            typingTimers.current.set(from.id, timer)
            break
          }
          case 'call': {
            const from = msg.from as RelayMember | undefined
            const call = msg.call as CallSignal | undefined
            if (from && call) dispatchCall({ kind: 'signal', from, call })
            break
          }
          case 'call-failed':
            dispatchCall({
              kind: 'failed',
              to: typeof msg.to === 'string' ? msg.to : '',
              callId: typeof msg.callId === 'string' ? msg.callId : '',
              reason: typeof msg.reason === 'string' ? msg.reason : 'offline'
            })
            break
          case 'error':
            setError(typeof msg.message === 'string' ? msg.message : 'The relay refused that request.')
            break
          default:
            break
        }
      }

      socket.onerror = () => {
        if (genRef.current !== gen || wsRef.current !== socket) return
        setError(`Couldn't reach ${url.replace(/\/$/, '')}. Is the relay host online?`)
      }

      socket.onclose = () => {
        if (genRef.current !== gen || wsRef.current !== socket) return
        clearConnectTimer()
        wsRef.current = null
        const wasOnline = phaseRef.current === 'online'
        setMembers([])
        setPhase((prev) => (prev === 'connecting' ? 'error' : prev === 'online' ? 'error' : prev))
        setError((prev) => {
          if (prev) return prev
          return wasOnline
            ? 'The clubhouse relay closed. Rejoin when the host is back.'
            : 'Could not connect to that clubhouse relay.'
        })
      }
    },
    [appendMessage, clearConnectTimer, dispatchCall]
  )

  const host = useCallback(
    async (port?: number) => {
      setError(null)
      setPhase('connecting')
      try {
        const info = await window.otalk.relay.start(port ?? DEFAULT_PORT)
        if (!mountedRef.current) return
        setRelayInfo(info)
        inviteKeyRef.current = info.inviteKey || DEFAULT_KEY
        if (!info.running || !info.port) {
          setPhase('error')
          setError(
            info.error
              ? `Could not start hosting on port ${port ?? DEFAULT_PORT}: ${info.error}. Pick another port or join a host instead.`
              : `Could not start hosting on port ${port ?? DEFAULT_PORT}. Pick another port or join a host instead.`
          )
          return
        }
        openSocket(`ws://localhost:${info.port}/`)
      } catch {
        if (!mountedRef.current) return
        setPhase('error')
        setError('The relay could not start inside Otalk. Try restarting the app.')
      }
    },
    [openSocket]
  )

  const join = useCallback(
    async (input: string) => {
      const url = normalizeServerUrl(input)
      if (!url) {
        setError('Enter a relay address like 192.168.1.20:47800 or ws://localhost:47800.')
        return
      }
      inviteKeyRef.current = (relayInfo?.inviteKey || DEFAULT_KEY).trim() || DEFAULT_KEY
      openSocket(url)
    },
    [openSocket, relayInfo]
  )

  const disconnect = useCallback(async () => {
    genRef.current += 1
    clearConnectTimer()
    const socket = wsRef.current
    wsRef.current = null
    if (socket) {
      socket.onopen = null
      socket.onmessage = null
      socket.onerror = null
      socket.onclose = null
      try {
        socket.close()
      } catch {
        // ignore
      }
    }
    setPhase('offline')
    setMembers([])
    setMessages([])
    setTyping({})
    setError(null)
    setServerUrl(null)
    serverUrlRef.current = null
    try {
      const info = await window.otalk.relay.stop()
      if (mountedRef.current) setRelayInfo(info)
    } catch {
      // ignore
    }
  }, [clearConnectTimer])

  const refreshRelayInfo = useCallback(async () => {
    try {
      const info = await window.otalk.relay.status()
      if (mountedRef.current) setRelayInfo(info)
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void refreshRelayInfo()
    return () => {
      mountedRef.current = false
      genRef.current += 1
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      for (const timer of typingTimers.current.values()) window.clearTimeout(timer)
      typingTimers.current.clear()
      const socket = wsRef.current
      wsRef.current = null
      if (socket) {
        socket.onopen = null
        socket.onmessage = null
        socket.onerror = null
        socket.onclose = null
        try {
          socket.close()
        } catch {
          // ignore
        }
      }
      void window.otalk.relay.stop().catch(() => undefined)
    }
  }, [refreshRelayInfo])

  const clearError = useCallback(() => setError(null), [])

  const sendWire = useCallback((payload: unknown): boolean => {
    const socket = wsRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) return false
    try {
      socket.send(JSON.stringify(payload))
      return true
    } catch {
      return false
    }
  }, [])

  const sendText = useCallback(
    (text: string, to: string | null): boolean => {
      const clean = text.trim().slice(0, 2000)
      if (!clean) return false
      if (to) return sendWire({ type: 'dm', to, message: { kind: 'text', text: clean, card: null } })
      return sendWire({ type: 'chat', message: { kind: 'text', text: clean, card: null } })
    },
    [sendWire]
  )

  const sendCard = useCallback(
    (card: ShareCard, to: string | null, text = ''): boolean => {
      const message = { kind: card.kind, text: text.trim().slice(0, 2000), card }
      if (to) return sendWire({ type: 'dm', to, message })
      return sendWire({ type: 'chat', message })
    },
    [sendWire]
  )

  const sendTyping = useCallback(
    (to: string | null) => {
      sendWire(to ? { type: 'typing', to } : { type: 'typing' })
    },
    [sendWire]
  )

  const sendCall = useCallback(
    (to: string, call: CallSignal): boolean => sendWire({ type: 'call', to, call }),
    [sendWire]
  )

  const onCallEvent = useCallback((listener: (event: RelayCallEvent) => void): (() => void) => {
    listenersRef.current.add(listener)
    return () => {
      listenersRef.current.delete(listener)
    }
  }, [])

  const value = useMemo<RelayContextValue>(
    () => ({
      phase,
      error,
      relayInfo,
      hosted: Boolean(relayInfo?.running),
      serverUrl,
      savedServer,
      myId: myIdRef.current,
      members,
      messages,
      typing,
      host,
      join,
      disconnect,
      clearError,
      sendText,
      sendCard,
      sendTyping,
      sendCall,
      onCallEvent
    }),
    [
      phase,
      error,
      relayInfo,
      serverUrl,
      savedServer,
      members,
      messages,
      typing,
      host,
      join,
      disconnect,
      clearError,
      sendText,
      sendCard,
      sendTyping,
      sendCall,
      onCallEvent
    ]
  )

  return <RelayContext.Provider value={value}>{children}</RelayContext.Provider>
}

export function useRelay(): RelayContextValue {
  const context = useContext(RelayContext)
  if (!context) throw new Error('useRelay must be used inside RelayProvider')
  return context
}
