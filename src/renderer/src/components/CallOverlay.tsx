import { useEffect, useState } from 'react'
import { Mic, MicOff, PhoneCall, PhoneOff } from 'lucide-react'
import { useCall } from '../lib/call'
import { initials } from '../lib/format'

function formatElapsed(startedAt: number | null): string {
  if (!startedAt) return '00:00'
  const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const base = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return hours > 0 ? `${hours}:${base}` : base
}

/** Always-on-top call card: rings, dials and shows live controls on every page. */
export function CallOverlay() {
  const { phase, peer, muted, startedAt, viaRelay, acceptCall, declineCall, endCall, toggleMute } = useCall()
  const [, setTick] = useState(0)

  useEffect(() => {
    if (phase !== 'active') return
    const timer = window.setInterval(() => setTick((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [phase])

  if (phase === 'idle' || !peer) return null

  const incoming = phase === 'incoming'
  const active = phase === 'active'
  const status = incoming
    ? 'Incoming voice call'
    : active
      ? `In call · ${formatElapsed(startedAt)}`
      : phase === 'outgoing'
        ? 'Ringing…'
        : 'Connecting audio…'

  return (
    <div
      role="dialog"
      aria-label={incoming ? `Incoming call from ${peer.name}` : `Call with ${peer.name}`}
      data-call-route={active ? (viaRelay ? 'relay' : 'direct') : undefined}
      className="animate-modal-in fixed bottom-5 right-5 z-[95] w-[344px] overflow-hidden rounded-[26px] border border-lilac/25 bg-ink shadow-[0_28px_80px_-18px_rgba(0,0,0,0.95)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-lilac/20 blur-3xl"
      />
      <div className="relative flex items-center gap-3.5 px-4 pb-3 pt-4">
        <div className="relative shrink-0">
          {incoming && <span className="absolute -inset-1.5 animate-ping rounded-2xl border border-mint/35" />}
          <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-lilac to-[#ff9c8a] text-[14px] font-extrabold text-void">
            {initials(peer.name)}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-lilac">
            <PhoneCall size={11} />
            {status}
          </div>
          <div className="mt-0.5 truncate text-[15px] font-bold tracking-[-0.01em] text-paper">{peer.name}</div>
          <div className="mt-0.5 text-[10.5px] font-semibold text-muted/75">
            {active && viaRelay ? 'Private 1:1 voice · via clubhouse TURN relay' : 'Private 1:1 voice · encrypted in transit'}
          </div>
        </div>
      </div>

      {incoming ? (
        <div className="relative grid grid-cols-2 gap-2 px-4 pb-4">
          <button
            type="button"
            onClick={declineCall}
            className="flex h-10 items-center justify-center gap-2 rounded-xl border border-coral/30 bg-coral/10 text-[12.5px] font-bold text-coral transition-colors hover:bg-coral hover:text-void"
          >
            <PhoneOff size={15} />
            Decline
          </button>
          <button
            type="button"
            onClick={acceptCall}
            className="flex h-10 items-center justify-center gap-2 rounded-xl bg-mint text-[12.5px] font-extrabold text-void transition-colors hover:bg-[#a5f0d9]"
          >
            <PhoneCall size={15} />
            Accept
          </button>
        </div>
      ) : (
        <div className="relative flex items-center gap-2 px-4 pb-4">
          <button
            type="button"
            onClick={toggleMute}
            disabled={phase === 'outgoing'}
            aria-pressed={muted}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border text-[12px] font-bold transition-colors disabled:opacity-40 ${
              muted
                ? 'border-gold/35 bg-gold/10 text-gold'
                : 'border-line bg-panel-2/70 text-paper/85 hover:border-lilac/30 hover:text-paper'
            }`}
          >
            {muted ? <MicOff size={15} /> : <Mic size={15} />}
            {muted ? 'Unmute' : 'Mute'}
          </button>
          <button
            type="button"
            onClick={endCall}
            className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-coral text-[12px] font-extrabold text-void transition-colors hover:bg-[#ff8575]"
          >
            <PhoneOff size={15} />
            {active ? 'End call' : 'Cancel'}
          </button>
        </div>
      )}
    </div>
  )
}
