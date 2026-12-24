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
import type { RelayMember, RelayStatus } from '@shared/types'
import { useRelay, type RelayCallEvent } from './relay'
import { useToast } from '../components/Toast'

export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active'

interface CallContextValue {
  phase: CallPhase
  peer: RelayMember | null
  callId: string | null
  muted: boolean
  startedAt: number | null
  error: string | null
  /** True when the live call's ICE pair is bounced through the TURN relay. */
  viaRelay: boolean
  startCall: (member: RelayMember) => void
  acceptCall: () => void
  declineCall: () => void
  endCall: () => void
  toggleMute: () => void
  clearCallError: () => void
}

const CallContext = createContext<CallContextValue | null>(null)

const RING_TIMEOUT_MS = 45_000
const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
]

/**
 * ICE servers for a call: free STUN first, plus the host's embedded TURN relay when it is running.
 * TURN candidates are built from the relay host this PC joined (works for LAN IP, DNS name or a
 * port-forwarded public IP) and from the LAN addresses the host advertised.
 */
function iceServersFor(relayInfo: RelayStatus | null, serverUrl: string | null): RTCIceServer[] {
  const servers: RTCIceServer[] = [...STUN_SERVERS]
  const turn = relayInfo?.turn
  if (!turn?.running || !turn.port || turn.urls.length === 0) return servers
  const urls = new Set<string>()
  if (serverUrl) {
    try {
      const host = new URL(serverUrl).hostname.replace(/^\[|\]$/g, '')
      // Chromium never talks to a loopback TURN server; local hosts use the LAN addresses below.
      if (host !== 'localhost' && host !== '127.0.0.1' && host !== '::1') {
        const authority = host.includes(':') ? `[${host}]` : host
        urls.add(`turn:${authority}:${turn.port}?transport=udp`)
      }
    } catch {
      // fall through to the host's advertised addresses
    }
  }
  for (const url of turn.urls) urls.add(url)
  servers.push({ urls: [...urls], username: turn.username, credential: turn.password })
  return servers
}

function micErrorMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Microphone permission was blocked. Allow microphone access for Otalk in Windows Settings → Privacy & security → Microphone, then try again.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was found. Plug one in or check Windows sound settings.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The microphone is busy in another app. Close it and try again.'
  }
  return 'Could not open the microphone for this call.'
}

export function CallProvider({ children }: { children: ReactNode }) {
  const { sendCall, onCallEvent, members, relayInfo, serverUrl } = useRelay()
  const { notify } = useToast()

  const [phase, setPhase] = useState<CallPhase>('idle')
  const [peer, setPeer] = useState<RelayMember | null>(null)
  const [callId, setCallId] = useState<string | null>(null)
  const [muted, setMuted] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [viaRelay, setViaRelay] = useState(false)

  const activeRef = useRef<{ callId: string; peer: RelayMember } | null>(null)
  const phaseRef = useRef<CallPhase>('idle')
  const mutedRef = useRef(false)
  const peerRef = useRef<RelayMember | null>(null)
  const startedAtRef = useRef<number | null>(null)
  const incomingRef = useRef<{ from: RelayMember; callId: string; sdp: RTCSessionDescriptionInit } | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null)
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([])
  const ringTimerRef = useRef<number | null>(null)
  const routeTimersRef = useRef<number[]>([])
  const mountedRef = useRef(true)

  phaseRef.current = phase
  mutedRef.current = muted
  peerRef.current = peer
  startedAtRef.current = startedAt

  const clearRingTimer = useCallback(() => {
    if (ringTimerRef.current !== null) {
      window.clearTimeout(ringTimerRef.current)
      ringTimerRef.current = null
    }
  }, [])

  const teardownMedia = useCallback(() => {
    clearRingTimer()
    routeTimersRef.current.forEach((timer) => window.clearTimeout(timer))
    routeTimersRef.current = []
    pendingIceRef.current = []
    incomingRef.current = null
    setViaRelay(false)
    const pc = pcRef.current
    pcRef.current = null
    if (pc) {
      pc.onicecandidate = null
      pc.ontrack = null
      pc.onconnectionstatechange = null
      try {
        pc.close()
      } catch {
        // ignore
      }
    }
    const stream = localStreamRef.current
    localStreamRef.current = null
    if (stream) {
      for (const track of stream.getTracks()) track.stop()
    }
    const audio = remoteAudioRef.current
    remoteAudioRef.current = null
    if (audio) {
      try {
        audio.pause()
        audio.srcObject = null
        audio.remove()
      } catch {
        // ignore
      }
    }
  }, [clearRingTimer])

  const finishCall = useCallback(
    (message?: string, tone: 'info' | 'error' | 'success' = 'info') => {
      teardownMedia()
      activeRef.current = null
      phaseRef.current = 'idle'
      peerRef.current = null
      startedAtRef.current = null
      if (mountedRef.current) {
        setPhase('idle')
        setPeer(null)
        setCallId(null)
        setStartedAt(null)
        setMuted(false)
      }
      if (message) notify(message, tone)
    },
    [notify, teardownMedia]
  )

  const failCall = useCallback(
    (message: string) => {
      if (mountedRef.current) setError(message)
      notify(message, 'error')
    },
    [notify]
  )

  const createPeer = useCallback(
    (callIdValue: string, target: RelayMember, stream: MediaStream): RTCPeerConnection => {
      const pc = new RTCPeerConnection({ iceServers: iceServersFor(relayInfo, serverUrl), iceCandidatePoolSize: 2 })
      for (const track of stream.getTracks()) pc.addTrack(track, stream)

      pc.onicecandidate = (event) => {
        if (!event.candidate) return
        const active = activeRef.current
        if (!active || active.callId !== callIdValue) return
        const json = event.candidate.toJSON()
        sendCall(target.id, {
          callId: callIdValue,
          kind: 'ice',
          candidate: {
            candidate: json.candidate ?? '',
            sdpMid: json.sdpMid ?? null,
            sdpMLineIndex: json.sdpMLineIndex ?? null,
            usernameFragment: json.usernameFragment ?? null
          }
        })
      }

      pc.ontrack = (event) => {
        let audio = remoteAudioRef.current
        if (!audio) {
          audio = new Audio()
          audio.autoplay = true
          audio.setAttribute('data-otalk-call-audio', 'true')
          remoteAudioRef.current = audio
        }
        const streamIn = event.streams[0] ?? new MediaStream([event.track])
        audio.srcObject = streamIn
        void audio.play().catch(() => undefined)
      }

      pc.onconnectionstatechange = () => {
        const active = activeRef.current
        if (!active || active.callId !== callIdValue || pcRef.current !== pc) return
        if (pc.connectionState === 'connected') {
          clearRingTimer()
          // Inspect the nominated candidate pair to tell the caller whether audio is direct or relayed via TURN.
          // The stats report can lag the connected event by a moment, so check again shortly after.
          const readRoute = (): void => {
            void pc
              .getStats()
              .then((report) => {
                if (pcRef.current !== pc || !mountedRef.current) return
                let nominated = 0
                let relayed = 0
                report.forEach((stat) => {
                  const pair = stat as RTCStats & {
                    state?: string
                    nominated?: boolean
                    localCandidateId?: string
                    remoteCandidateId?: string
                  }
                  if (pair.type !== 'candidate-pair' || pair.state !== 'succeeded' || !pair.nominated) return
                  const local = pair.localCandidateId
                    ? (report.get(pair.localCandidateId) as { candidateType?: string } | undefined)
                    : undefined
                  const remote = pair.remoteCandidateId
                    ? (report.get(pair.remoteCandidateId) as { candidateType?: string } | undefined)
                    : undefined
                  nominated += 1
                  if (local?.candidateType === 'relay' || remote?.candidateType === 'relay') relayed += 1
                })
                if (nominated > 0) setViaRelay(relayed === nominated)
              })
              .catch(() => undefined)
          }
          readRoute()
          routeTimersRef.current.forEach((timer) => window.clearTimeout(timer))
          routeTimersRef.current = [window.setTimeout(readRoute, 1200), window.setTimeout(readRoute, 3200)]
          if (phaseRef.current !== 'active') {
            phaseRef.current = 'active'
            if (mountedRef.current) {
              setPhase('active')
              setError(null)
            }
          }
          if (!startedAtRef.current) {
            const now = Date.now()
            startedAtRef.current = now
            if (mountedRef.current) setStartedAt(now)
          }
        } else if (pc.connectionState === 'failed') {
          sendCall(target.id, { callId: callIdValue, kind: 'end' })
          finishCall('The call could not connect. STUN or the TURN relay may be blocked on this network.', 'error')
        }
      }

      return pc
    },
    [clearRingTimer, finishCall, relayInfo, sendCall, serverUrl]
  )

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current
    pendingIceRef.current = []
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(candidate)
      } catch {
        // A late candidate can be safely ignored; ICE will keep trying others.
      }
    }
  }, [])

  const startCall = useCallback(
    async (target: RelayMember) => {
      if (activeRef.current || phaseRef.current !== 'idle') {
        notify('Finish the current call first.', 'info')
        return
      }
      if (!target || !target.id) return
      setError(null)
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false
        })
      } catch (err) {
        failCall(micErrorMessage(err))
        return
      }
      if (activeRef.current || phaseRef.current !== 'idle') {
        for (const track of stream.getTracks()) track.stop()
        return
      }
      const newCallId = crypto.randomUUID()
      const cleanPeer: RelayMember = { id: target.id, name: target.name }
      localStreamRef.current = stream
      activeRef.current = { callId: newCallId, peer: cleanPeer }
      phaseRef.current = 'outgoing'
      peerRef.current = cleanPeer
      setPeer(cleanPeer)
      setCallId(newCallId)
      setPhase('outgoing')
      setMuted(false)
      setStartedAt(null)
      startedAtRef.current = null

      const pc = createPeer(newCallId, cleanPeer, stream)
      pcRef.current = pc
      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        const sdp = pc.localDescription?.sdp ?? offer.sdp ?? ''
        if (!sendCall(cleanPeer.id, { callId: newCallId, kind: 'offer', sdp: { type: 'offer', sdp } })) {
          finishCall('Lost connection to the clubhouse before the call could start.', 'error')
          return
        }
      } catch {
        sendCall(cleanPeer.id, { callId: newCallId, kind: 'end' })
        finishCall('Could not prepare the call audio.', 'error')
        return
      }

      clearRingTimer()
      ringTimerRef.current = window.setTimeout(() => {
        const active = activeRef.current
        if (!active || active.callId !== newCallId) return
        if (phaseRef.current === 'outgoing' || phaseRef.current === 'connecting') {
          sendCall(active.peer.id, { callId: newCallId, kind: 'end' })
          finishCall(`No answer from ${active.peer.name}.`, 'info')
        }
      }, RING_TIMEOUT_MS)
    },
    [clearRingTimer, createPeer, failCall, finishCall, notify, sendCall]
  )

  const acceptCall = useCallback(async () => {
    const incoming = incomingRef.current
    const active = activeRef.current
    if (!incoming || !active || active.callId !== incoming.callId || phaseRef.current !== 'incoming') return
    setError(null)
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      })
    } catch (err) {
      sendCall(incoming.from.id, { callId: incoming.callId, kind: 'decline' })
      finishCall()
      failCall(micErrorMessage(err))
      return
    }
    if (!incomingRef.current || activeRef.current?.callId !== incoming.callId) {
      for (const track of stream.getTracks()) track.stop()
      return
    }
    clearRingTimer()
    localStreamRef.current = stream
    phaseRef.current = 'connecting'
    setPhase('connecting')
    const pc = createPeer(incoming.callId, incoming.from, stream)
    pcRef.current = pc
    try {
      await pc.setRemoteDescription(incoming.sdp)
      await flushPendingIce(pc)
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      const sdp = pc.localDescription?.sdp ?? answer.sdp ?? ''
      if (!sendCall(incoming.from.id, { callId: incoming.callId, kind: 'answer', sdp: { type: 'answer', sdp } })) {
        finishCall('Lost connection to the clubhouse before the call could connect.', 'error')
      }
    } catch {
      sendCall(incoming.from.id, { callId: incoming.callId, kind: 'end' })
      finishCall()
      failCall('Could not answer the call.')
    }
  }, [clearRingTimer, createPeer, failCall, finishCall, flushPendingIce, sendCall])

  const declineCall = useCallback(() => {
    const active = activeRef.current
    if (!active) return
    if (phaseRef.current === 'incoming') {
      sendCall(active.peer.id, { callId: active.callId, kind: 'decline' })
      finishCall()
      return
    }
    sendCall(active.peer.id, { callId: active.callId, kind: 'end' })
    finishCall()
  }, [finishCall, sendCall])

  const endCall = useCallback(() => {
    const active = activeRef.current
    if (!active) return
    sendCall(active.peer.id, { callId: active.callId, kind: 'end' })
    finishCall()
  }, [finishCall, sendCall])

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current
    if (!stream) return
    const next = !mutedRef.current
    for (const track of stream.getAudioTracks()) track.enabled = !next
    mutedRef.current = next
    setMuted(next)
  }, [])

  const clearCallError = useCallback(() => setError(null), [])

  const handleSignalRef = useRef<(event: RelayCallEvent) => void>(() => undefined)
  handleSignalRef.current = (event: RelayCallEvent) => {
    if (event.kind === 'failed') {
      const active = activeRef.current
      if (active && event.callId === active.callId) {
        sendCall(active.peer.id, { callId: active.callId, kind: 'end' })
        finishCall(`${active.peer.name} is offline right now.`, 'error')
      }
      return
    }
    const { from, call } = event
    if (call.kind === 'offer') {
      const active = activeRef.current
      if (active) {
        if (active.callId !== call.callId) sendCall(from.id, { callId: call.callId, kind: 'decline' })
        return
      }
      if (!call.sdp || !call.callId) return
      const incoming = { from: { id: from.id, name: from.name }, callId: call.callId, sdp: { type: 'offer' as const, sdp: call.sdp.sdp } }
      incomingRef.current = incoming
      activeRef.current = { callId: call.callId, peer: incoming.from }
      phaseRef.current = 'incoming'
      peerRef.current = incoming.from
      setError(null)
      setPeer(incoming.from)
      setCallId(call.callId)
      setPhase('incoming')
      setMuted(false)
      setStartedAt(null)
      startedAtRef.current = null
      clearRingTimer()
      ringTimerRef.current = window.setTimeout(() => {
        const still = incomingRef.current
        if (!still || still.callId !== call.callId || activeRef.current?.callId !== call.callId) return
        sendCall(incoming.from.id, { callId: call.callId, kind: 'decline' })
        finishCall(`Missed call from ${incoming.from.name}.`, 'info')
      }, RING_TIMEOUT_MS)
      return
    }

    const active = activeRef.current
    if (!active || active.callId !== call.callId) {
      // A stale decline/end/ICE from a finished call: nothing to do.
      return
    }

    if (call.kind === 'answer') {
      const pc = pcRef.current
      if (!pc || (phaseRef.current !== 'outgoing' && phaseRef.current !== 'connecting')) return
      if (!call.sdp) return
      setPhase('connecting')
      pc.setRemoteDescription({ type: 'answer', sdp: call.sdp.sdp })
        .then(() => flushPendingIce(pc))
        .catch(() => {
          sendCall(active.peer.id, { callId: active.callId, kind: 'end' })
          finishCall('Could not establish the call audio.', 'error')
        })
      return
    }

    if (call.kind === 'ice') {
      if (!call.candidate) return
      const pc = pcRef.current
      const candidate: RTCIceCandidateInit = {
        candidate: call.candidate.candidate,
        sdpMid: call.candidate.sdpMid ?? null,
        sdpMLineIndex: call.candidate.sdpMLineIndex ?? null,
        usernameFragment: call.candidate.usernameFragment ?? null
      }
      if (!pc) {
        // Caller trickles candidates while this side is still ringing; keep
        // them until the callee accepts and a peer connection exists.
        if (incomingRef.current?.callId === call.callId) pendingIceRef.current.push(candidate)
        return
      }
      if (pc.remoteDescription) {
        void pc.addIceCandidate(candidate).catch(() => undefined)
      } else {
        pendingIceRef.current.push(candidate)
      }
      return
    }

    if (call.kind === 'decline') {
      finishCall(`${active.peer.name} declined the call.`, 'info')
      return
    }
    if (call.kind === 'end') {
      if (phaseRef.current === 'incoming') {
        finishCall(`${active.peer.name} cancelled the call.`, 'info')
      } else if (phaseRef.current === 'active') {
        finishCall(`${active.peer.name} ended the call.`, 'info')
      } else {
        finishCall(`${active.peer.name} ended the call.`, 'info')
      }
    }
  }

  useEffect(() => {
    const unsubscribe = onCallEvent((event) => handleSignalRef.current(event))
    return unsubscribe
  }, [onCallEvent])

  // If the peer disappears from the relay while a call is live, hang up cleanly.
  useEffect(() => {
    const active = activeRef.current
    if (!active) return
    if (members.some((member) => member.id === active.peer.id)) return
    sendCall(active.peer.id, { callId: active.callId, kind: 'end' })
    finishCall(`${active.peer.name} left the clubhouse.`, 'info')
  }, [members, finishCall, sendCall])

  // Leaving the shell (sign out / close) must release the mic and hang up.
  const cleanupRef = useRef<() => void>(() => undefined)
  cleanupRef.current = () => {
    if (activeRef.current) {
      const active = activeRef.current
      sendCall(active.peer.id, { callId: active.callId, kind: 'end' })
    }
    teardownMedia()
    activeRef.current = null
    phaseRef.current = 'idle'
  }
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      cleanupRef.current()
    }
  }, [])

  const value = useMemo<CallContextValue>(
    () => ({
      phase,
      peer,
      callId,
      muted,
      startedAt,
      error,
      viaRelay,
      startCall: (member) => void startCall(member),
      acceptCall: () => void acceptCall(),
      declineCall,
      endCall,
      toggleMute,
      clearCallError
    }),
    [phase, peer, callId, muted, startedAt, error, viaRelay, startCall, acceptCall, declineCall, endCall, toggleMute, clearCallError]
  )

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>
}

export function useCall(): CallContextValue {
  const context = useContext(CallContext)
  if (!context) throw new Error('useCall must be used inside CallProvider')
  return context
}
