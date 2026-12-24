import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Mic,
  MicOff,
  MessageCircle,
  Phone,
  PhoneCall,
  PhoneOff,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  Wifi,
  X
} from 'lucide-react'
import type { PageId } from '../lib/navigation'
import { useRelay } from '../lib/relay'
import { useCall } from '../lib/call'
import { initials } from '../lib/format'

function elapsed(startedAt: number | null): string {
  if (!startedAt) return '00:00'
  const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const base = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return hours > 0 ? `${hours}:${base}` : base
}

const STEPS = [
  { number: '01', title: 'Ring', body: 'Pick someone online in the clubhouse and call. Their desktop rings with Accept / Decline on every page.' },
  { number: '02', title: 'Accept', body: 'Otalk asks Windows for the microphone once, clearly, then connects the two of you.' },
  { number: '03', title: 'Talk', body: 'Live 1:1 WebRTC audio with mute, a running timer and a clean hang-up. No accounts, no dial-in.' }
]

export function Calls({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const relay = useRelay()
  const call = useCall()
  const [, setTick] = useState(0)

  useEffect(() => {
    if (call.phase !== 'active') return
    const timer = window.setInterval(() => setTick((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [call.phase])

  const others = useMemo(() => relay.members.filter((member) => member.id !== relay.myId), [relay.members, relay.myId])
  const online = relay.phase === 'online'
  const targetOnline = call.peer ? relay.members.some((member) => member.id === call.peer?.id) : false
  const peer = call.peer
  const active = call.phase === 'active'
  const incoming = call.phase === 'incoming'
  const busy = call.phase !== 'idle'

  const header = (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="eyebrow">Connect</div>
        <h1 className="mt-2 text-[34px] font-bold leading-[1.05] tracking-[-0.04em] text-paper">Calls</h1>
        <p className="mt-2 max-w-[610px] text-[13.5px] leading-relaxed text-muted">
          1:1 voice calls, ringing straight from the clubhouse. Microphone opens only when you start or accept a call, and
          hangs up the moment you leave.
        </p>
      </div>
      <span className="inline-flex items-center gap-2 rounded-full border border-mint/25 bg-mint/[0.07] px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-mint">
        <Sparkles size={12} />
        1:1 voice · {relay.relayInfo?.turn?.running ? 'STUN + TURN' : 'Free STUN'}
      </span>
    </header>
  )

  const errorBanner = call.error ? (
    <div
      role="alert"
      className="mt-5 flex items-start gap-2.5 rounded-2xl border border-coral/25 bg-coral/[0.08] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#ffb1a6]"
    >
      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
      <span className="min-w-0 flex-1">{call.error}</span>
      <button
        type="button"
        onClick={call.clearCallError}
        aria-label="Dismiss call error"
        className="shrink-0 rounded-lg p-0.5 text-[#ffb1a6]/70 hover:bg-white/5 hover:text-[#ffb1a6]"
      >
        <X size={14} />
      </button>
    </div>
  ) : null

  const needsCard = (
    <section className="flex flex-col rounded-[28px] border border-line bg-ink p-6">
      <div className="eyebrow">How a call flows</div>
      <h2 className="mt-2 text-[22px] font-bold leading-tight tracking-[-0.03em] text-paper">Small first. Solid before fancy.</h2>

      <div className="mt-5 space-y-4">
        {STEPS.map((step) => (
          <div key={step.number} className="flex gap-3.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-lilac/20 bg-lilac/[0.08] text-[10.5px] font-extrabold tracking-[0.06em] text-lilac">
              {step.number}
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-bold text-paper">{step.title}</div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{step.body}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 border-t border-line/70 pt-5">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted/65">What powers it</div>
        <div className="mt-3 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <Wifi size={14} className="mt-0.5 shrink-0 text-mint/80" />
            <div className="text-[12px] leading-snug">
              <span className="font-bold text-paper/90">Free STUN first</span>
              <span className="text-muted"> — live in this build. Works on most home and LAN networks at zero cost.</span>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Lock size={14} className="mt-0.5 shrink-0 text-lilac/80" />
            <div className="text-[12px] leading-snug">
              <span className="font-bold text-paper/90">Clubhouse relay signaling</span>
              <span className="text-muted"> — live now. Ring, accept, decline and hang-up travel over your hosted relay, not Supabase cloud.</span>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-gold/80" />
            <div className="text-[12px] leading-snug">
              <span className="font-bold text-paper/90">Embedded TURN relay</span>
              <span className="text-muted"> — starts with the clubhouse host on UDP 3478. Strict or carrier NATs bounce audio through the host&apos;s machine; beyond your LAN, open TCP 47800 plus UDP 3478 and UDP 49200–49299.</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )

  // ---------------------------------------------------------------- offline
  if (!online) {
    return (
      <div className="animate-rise mx-auto w-full max-w-[1120px] px-8 pb-12 pt-14">
        {header}
        <div className="mt-6 grid grid-cols-[minmax(0,1.12fr)_minmax(0,0.92fr)] gap-5">
          <section className="grain relative flex min-h-[440px] flex-col items-center justify-between overflow-hidden rounded-[28px] border border-line bg-ink px-6 pb-6 pt-7">
            <div className="flex w-full items-center justify-between">
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-panel/70 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">
                <PhoneCall size={12} className="text-lilac" />
                1:1 voice ready
              </div>
              <span className="rounded-full border border-gold/25 bg-gold/[0.07] px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.14em] text-gold">
                Relay offline
              </span>
            </div>

            <div className="flex flex-1 flex-col items-center justify-center py-7 text-center">
              <div className="relative flex h-[160px] w-[160px] items-center justify-center">
                <span className="animate-ring absolute inset-0 rounded-full border border-lilac/35" />
                <span className="animate-ring absolute inset-0 rounded-full border border-lilac/25 [animation-delay:0.8s]" />
                <span className="animate-ring absolute inset-0 rounded-full border border-mint/20 [animation-delay:1.6s]" />
                <div className="absolute inset-[26px] rounded-full bg-lilac/10 blur-xl" />
                <div className="relative flex h-[96px] w-[96px] items-center justify-center rounded-full bg-gradient-to-br from-lilac to-[#aa91ff] text-void shadow-[0_28px_60px_-18px_rgba(201,184,255,0.65)]">
                  <PhoneCall size={35} strokeWidth={2.1} />
                </div>
              </div>
              <h2 className="mt-6 text-[27px] font-bold leading-tight tracking-[-0.035em] text-paper">Open the clubhouse to call.</h2>
              <p className="mt-2 max-w-[390px] text-[13px] leading-relaxed text-muted">
                Calls ring through the same self-hosted relay as messages. Host one or join a friend&apos;s clubhouse, then
                pick someone online here or in Messages.
              </p>
              <button type="button" onClick={() => onNavigate('messages')} className="btn btn-primary mt-5 h-10 px-5 text-[13px]">
                <MessageCircle size={15} />
                {relay.phase === 'connecting' ? 'Connecting…' : 'Open Messages to connect'}
                <ArrowRight size={14} />
              </button>
            </div>

            <p className="flex items-center gap-1.5 text-center text-[10.5px] leading-relaxed text-muted/60">
              <Lock size={11} />
              No microphone is opened until you start or accept a call.
            </p>
          </section>
          {needsCard}
        </div>
      </div>
    )
  }

  // ---------------------------------------------------------------- online
  return (
    <div className="animate-rise mx-auto w-full max-w-[1120px] px-8 pb-28 pt-14">
      {header}
      {errorBanner}

      <div className="mt-6 grid grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] gap-5">
        {/* People */}
        <section className="flex flex-col rounded-[28px] border border-line bg-ink p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="eyebrow">In the clubhouse</div>
              <h2 className="mt-1.5 text-[21px] font-bold leading-tight tracking-[-0.03em] text-paper">Who do you want to call?</h2>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-mint/20 bg-mint/[0.07] text-mint">
              <Users size={17} />
            </span>
          </div>

          <div className="mt-4 space-y-2">
            {others.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line/80 px-4 py-6 text-center">
                <div className="text-[13px] font-bold text-paper">It&apos;s just you right now.</div>
                <p className="mx-auto mt-1 max-w-[280px] text-[12px] leading-relaxed text-muted">
                  Invite someone to the clubhouse first. When they join, they show up here and in Messages.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('messages')}
                  className="btn btn-soft mt-4 h-9 px-4 text-[12px]"
                >
                  <MessageCircle size={14} />
                  Back to Messages
                </button>
              </div>
            ) : (
              others.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center gap-3 rounded-2xl border border-line/80 bg-panel/50 px-3 py-2.5"
                >
                  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-mint to-[#62cfae] text-[12px] font-extrabold text-void">
                    {initials(member.name)}
                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-ink bg-mint" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-bold text-paper">{member.name}</div>
                    <div className="text-[10.5px] font-medium text-muted/70">Online · ready for a call</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => call.startCall(member)}
                    disabled={busy}
                    aria-label={`Call ${member.name}`}
                    className="btn btn-primary h-9 px-3.5 text-[12px] disabled:opacity-35"
                    title={busy ? 'Finish the current call first' : `Call ${member.name}`}
                  >
                    <Phone size={14} />
                    Call
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="mt-auto border-t border-line/70 pt-4">
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="btn btn-ghost h-9 w-full text-[12px]"
            >
              <MessageCircle size={14} />
              Open Messages
            </button>
          </div>
        </section>

        {/* Call stage */}
        <section className="grain relative flex min-h-[440px] flex-col overflow-hidden rounded-[28px] border border-line bg-ink p-6">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-panel/70 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">
              <PhoneCall size={12} className="text-lilac" />
              1:1 voice
            </div>
            <span
              className={`rounded-full border px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-[0.14em] ${
                active
                  ? 'border-mint/25 bg-mint/[0.08] text-mint'
                  : incoming
                    ? 'border-lilac/30 bg-lilac/[0.1] text-lilac'
                    : 'border-line bg-panel text-muted/75'
              }`}
            >
              {active ? 'Live' : incoming ? 'Ringing' : call.phase === 'idle' ? 'Standing by' : 'Dialing'}
            </span>
          </div>

          {call.phase === 'idle' || !peer ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <div className="relative flex h-[156px] w-[156px] items-center justify-center">
                <span className="animate-ring absolute inset-0 rounded-full border border-lilac/25" />
                <span className="animate-ring absolute inset-0 rounded-full border border-lilac/15 [animation-delay:0.8s]" />
                <div className="relative flex h-[92px] w-[92px] items-center justify-center rounded-full border border-line bg-panel-2 text-lilac">
                  <PhoneCall size={33} strokeWidth={2} />
                </div>
              </div>
              <h2 className="mt-6 text-[25px] font-bold leading-tight tracking-[-0.035em] text-paper">Pick someone. Ring. Talk.</h2>
              <p className="mt-2 max-w-[340px] text-[12.5px] leading-relaxed text-muted">
                Choose a person on the left. Their desktop rings with Accept / Decline, and the microphone opens only for
                the call.
              </p>
              <div className="mt-5 flex items-center gap-2 rounded-full border border-line bg-panel/60 px-3.5 py-2 text-[11px] font-semibold text-muted">
                <Wifi size={13} className="text-mint/80" />
                {relay.relayInfo?.turn?.running ? 'Free STUN + clubhouse TURN ready' : 'Free STUN active · TURN starts with the host'}
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center py-7 text-center">
              <div className="relative flex h-[170px] w-[170px] items-center justify-center">
                {(incoming || call.phase === 'outgoing' || call.phase === 'connecting') && (
                  <>
                    <span className="animate-ring absolute inset-0 rounded-full border border-lilac/35" />
                    <span className="animate-ring absolute inset-0 rounded-full border border-lilac/25 [animation-delay:0.8s]" />
                    <span className="animate-ring absolute inset-0 rounded-full border border-mint/20 [animation-delay:1.6s]" />
                  </>
                )}
                {active && (
                  <span className="absolute inset-3 rounded-full border border-mint/25 shadow-[0_0_60px_-8px_rgba(139,232,203,0.35)]" />
                )}
                <div
                  className={`relative flex h-[102px] w-[102px] items-center justify-center rounded-full text-[26px] font-extrabold text-void shadow-[0_28px_60px_-18px_rgba(201,184,255,0.55)] ${
                    active
                      ? 'bg-gradient-to-br from-mint to-[#62cfae]'
                      : 'bg-gradient-to-br from-lilac to-[#aa91ff]'
                  }`}
                >
                  {initials(peer.name)}
                </div>
              </div>

              <div className="mt-6 text-[10.5px] font-bold uppercase tracking-[0.16em] text-lilac">
                {incoming
                  ? 'Incoming voice call'
                  : active
                    ? 'In call'
                    : call.phase === 'outgoing'
                      ? 'Ringing'
                      : 'Connecting audio'}
              </div>
              <h2 className="mt-1.5 text-[28px] font-bold leading-tight tracking-[-0.035em] text-paper">{peer.name}</h2>
              <p className="mt-2 text-[13px] font-semibold tabular-nums text-muted">
                {active
                  ? elapsed(call.startedAt)
                  : incoming
                    ? 'Wants to talk · 1:1 voice'
                    : call.phase === 'outgoing'
                      ? 'Waiting for them to pick up…'
                      : 'Securing the audio path…'}
              </p>

              {incoming ? (
                <div className="mt-6 flex w-full max-w-[320px] items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={call.declineCall}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl border border-coral/30 bg-coral/10 text-[13px] font-bold text-coral transition-colors hover:bg-coral hover:text-void"
                  >
                    <PhoneOff size={16} />
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={call.acceptCall}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-mint text-[13px] font-extrabold text-void transition-colors hover:bg-[#a5f0d9]"
                  >
                    <PhoneCall size={16} />
                    Accept
                  </button>
                </div>
              ) : (
                <div className="mt-6 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={call.toggleMute}
                    disabled={call.phase === 'outgoing'}
                    aria-pressed={call.muted}
                    className={`flex h-12 items-center justify-center gap-2 rounded-full border px-5 text-[12.5px] font-bold transition-colors disabled:opacity-35 ${
                      call.muted
                        ? 'border-gold/35 bg-gold/10 text-gold'
                        : 'border-line bg-panel-2 text-paper/85 hover:border-lilac/30 hover:text-paper'
                    }`}
                  >
                    {call.muted ? <MicOff size={17} /> : <Mic size={17} />}
                    {call.muted ? 'Unmute' : 'Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={call.endCall}
                    className="flex h-12 items-center justify-center gap-2 rounded-full bg-coral px-6 text-[12.5px] font-extrabold text-void shadow-[0_14px_34px_-12px_rgba(255,107,87,0.8)] transition-colors hover:bg-[#ff8575]"
                  >
                    <PhoneOff size={17} />
                    {active ? 'End call' : 'Cancel call'}
                  </button>
                </div>
              )}
            </div>
          )}

          <p className="flex items-center justify-center gap-1.5 text-center text-[10.5px] leading-relaxed text-muted/55">
            {active ? (
              <>
                <Volume2 size={11} />
                {call.viaRelay
                  ? "Relayed through the host's TURN server · encrypted in transit"
                  : 'Peer-to-peer audio over WebRTC · encrypted in transit'}
              </>
            ) : targetOnline || call.phase === 'idle' ? (
              <>
                <Lock size={11} />
                {relay.relayInfo?.turn?.running
                  ? 'Free STUN first · clubhouse TURN covers strict NATs'
                  : 'Free STUN active · TURN starts with the host'}
              </>
            ) : (
              <>
                <Lock size={11} />
                Waiting for the clubhouse relay
              </>
            )}
          </p>
        </section>
      </div>

      <div className="mt-5">{needsCard}</div>
    </div>
  )
}
