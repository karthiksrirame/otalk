import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Check,
  Globe,
  Hash,
  LoaderCircle,
  Lock,
  LogOut,
  MessageCircle,
  Phone,
  PhoneCall,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Wifi,
  X
} from 'lucide-react'
import type { ChatMessage, Media, RelayMember } from '@shared/types'
import type { PageId } from '../lib/navigation'
import { useRelay } from '../lib/relay'
import { useCall } from '../lib/call'
import { useToast } from '../components/Toast'
import { ShareCardView } from '../components/ShareCardView'
import { initials } from '../lib/format'

function clockTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(timestamp)
  } catch {
    return ''
  }
}

function roomKeyOfMessage(message: ChatMessage, myId: string): string | null {
  if (!message.to) return 'clubhouse'
  // DM copies on the recipient side point at myId; the room is the other member.
  return message.to === myId ? message.from.id : message.to
}

export function Messages({ onNavigate, onOpenMedia }: { onNavigate: (page: PageId) => void; onOpenMedia: (media: Media) => void }) {
  const relay = useRelay()
  const call = useCall()
  const { notify } = useToast()

  const [target, setTarget] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [unread, setUnread] = useState<Record<string, number>>({})
  const [joinInput, setJoinInput] = useState(() => relay.savedServer || 'ws://localhost:47800')
  const [hostPort, setHostPort] = useState('47800')

  const targetRef = useRef<string | null>(target)
  targetRef.current = target
  const scrollRef = useRef<HTMLDivElement>(null)
  const onlineSinceRef = useRef(0)
  const seenRef = useRef<Set<string>>(new Set())
  const lastTypingSentRef = useRef(0)

  const { phase, myId, members, messages, typing } = relay

  // Reset unread tracking whenever a fresh relay session starts.
  useEffect(() => {
    if (phase === 'online') {
      onlineSinceRef.current = Date.now()
      seenRef.current = new Set()
      setUnread({})
      setTarget(null)
      setDraft('')
    }
  }, [phase])

  useEffect(() => {
    if (phase !== 'online') return
    for (const message of messages) {
      if (seenRef.current.has(message.id)) continue
      seenRef.current.add(message.id)
      // History replayed on welcome predates this online session.
      if (message.at < onlineSinceRef.current - 1000) continue
      if (message.from.id === myId) continue
      const room = roomKeyOfMessage(message, myId)
      if (!room || room === (targetRef.current ?? 'clubhouse')) continue
      setUnread((prev) => ({ ...prev, [room]: (prev[room] ?? 0) + 1 }))
    }
  }, [messages, phase, myId])

  const others = useMemo(() => members.filter((member) => member.id !== myId), [members, myId])
  const myName = members.find((member) => member.id === myId)?.name ?? 'You'
  const targetMember = target ? members.find((member) => member.id === target) ?? null : null
  const targetOnline = target === null || Boolean(targetMember)

  const thread = useMemo(() => {
    const scoped =
      target === null
        ? messages.filter((message) => message.to === null)
        : messages.filter(
            (message) =>
              (message.from.id === target && message.to === myId) ||
              (message.from.id === myId && message.to === target)
          )
    return [...scoped].sort((a, b) => a.at - b.at)
  }, [messages, target, myId])

  const peerName =
    target === null
      ? 'Clubhouse'
      : targetMember?.name ??
        thread.find((message) => message.from.id === target)?.from.name ??
        members.find((member) => member.id === target)?.name ??
        'Member'

  const activeTyping = useMemo(() => {
    return Object.entries(typing)
      .filter(([id, info]) => {
        if (id === myId) return false
        if (target === null) return info.to === null
        return info.to === myId
      })
      .map(([, info]) => info.name)
  }, [typing, myId, target])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [thread.length, activeTyping.length, target])

  function selectRoom(next: string | null): void {
    setTarget(next)
    setDraft('')
    lastTypingSentRef.current = 0
    const key = next ?? 'clubhouse'
    setUnread((prev) => {
      if (!prev[key]) return prev
      const copy = { ...prev }
      delete copy[key]
      return copy
    })
  }

  function handleDraft(value: string): void {
    setDraft(value)
    if (!targetOnline) return
    const now = Date.now()
    if (value.trim() && now - lastTypingSentRef.current > 1400) {
      lastTypingSentRef.current = now
      relay.sendTyping(target)
    }
  }

  function handleSubmit(event: FormEvent): void {
    event.preventDefault()
    if (!targetOnline) return
    const text = draft.trim()
    if (!text) return
    const sent = relay.sendText(text, target)
    if (!sent) {
      notify('Not connected to the clubhouse relay.', 'error')
      return
    }
    setDraft('')
    lastTypingSentRef.current = 0
  }

  function startPeerCall(member: RelayMember): void {
    if (call.phase !== 'idle') {
      notify('Finish the current call first.', 'info')
      return
    }
    call.startCall(member)
  }

  // ---------------------------------------------------------------- connecting
  if (phase === 'connecting') {
    return (
      <div className="animate-rise mx-auto flex h-full w-full max-w-[1120px] flex-col items-center justify-center px-8 pb-12 pt-14 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-[24px] border border-lilac/25 bg-lilac/[0.08] text-lilac">
          <LoaderCircle size={28} className="animate-spin" />
        </span>
        <div className="eyebrow mt-6">Connect</div>
        <h1 className="mt-2 text-[30px] font-bold leading-tight tracking-[-0.035em] text-paper">Knocking on the clubhouse door…</h1>
        <p className="mt-2 max-w-[440px] text-[13px] leading-relaxed text-muted">
          {relay.serverUrl
            ? `Reaching ${relay.serverUrl.replace(/\/$/, '')} and trading the invite key.`
            : 'Opening the relay on this PC and lighting the porch.'}
        </p>
      </div>
    )
  }

  // ---------------------------------------------------------------- connect view
  if (phase !== 'online') {
    const saved = relay.relayInfo?.running && relay.relayInfo.port ? `ws://localhost:${relay.relayInfo.port}` : null
    const shareAddress =
      relay.relayInfo?.addresses.find((address) => !address.includes('localhost') && !address.includes('127.0.0.1')) ??
      (relay.relayInfo?.port ? `ws://localhost:${relay.relayInfo.port}` : null)

    const hostCard = (
      <section className="flex flex-col rounded-[28px] border border-line bg-ink p-6">
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-lilac/20 bg-lilac/[0.08] text-lilac">
            <Wifi size={19} />
          </span>
          <span className="rounded-full border border-mint/20 bg-mint/[0.07] px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-[0.13em] text-mint">
            Free · no account
          </span>
        </div>
        <h2 className="mt-4 text-[21px] font-bold leading-tight tracking-[-0.03em] text-paper">Host the clubhouse.</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          Start a tiny relay inside Otalk on this PC. Everyone on your Wi-Fi can join, or forward port 47800 and invite
          friends anywhere. You stay in charge of the room.
        </p>

        <div className="mt-4 space-y-2">
          <div className="flex items-start gap-2 text-[11.5px] leading-relaxed text-paper/75">
            <Check size={13} className="mt-0.5 shrink-0 text-mint" />
            <span>Clubhouse chat, 1:1 text threads, media / episode / review cards.</span>
          </div>
          <div className="flex items-start gap-2 text-[11.5px] leading-relaxed text-paper/75">
            <Check size={13} className="mt-0.5 shrink-0 text-mint" />
            <span>Voice calls ring instantly over WebRTC using free STUN first.</span>
          </div>
          <div className="flex items-start gap-2 text-[11.5px] leading-relaxed text-paper/75">
            <Lock size={13} className="mt-0.5 shrink-0 text-lilac" />
            <span>
              Invite key <span className="font-bold text-paper">OTALK-2026</span> is required to enter; messages are kept
              in relay memory while it runs.
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-end gap-2">
          <div className="w-[116px]">
            <label htmlFor="relay-host-port" className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.13em] text-muted/70">
              Port
            </label>
            <input
              id="relay-host-port"
              type="text"
              inputMode="numeric"
              value={hostPort}
              onChange={(event) => setHostPort(event.target.value.replace(/\D+/g, '').slice(0, 5))}
              className="field h-[42px] px-3 text-[13px] font-semibold"
            />
          </div>
          <button type="button" onClick={() => void relay.host(Number(hostPort) || 47800)} className="btn btn-primary h-[42px] flex-1 text-[12.5px]">
            <Wifi size={14} />
            Host &amp; open clubhouse
          </button>
        </div>

        {saved && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel/60 px-3 py-2">
            <span className="text-[11px] leading-relaxed text-muted">
              Relay already running on this PC at <span className="font-semibold text-paper/85">{saved.replace(/^ws:\/\//, '')}</span>.
            </span>
            <button type="button" onClick={() => void relay.join(saved)} className="btn btn-ghost h-8 px-3 text-[11.5px]">
              Join it
            </button>
          </div>
        )}
        {shareAddress && relay.relayInfo?.running && (
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Share this address with friends: <span className="font-semibold text-paper/85">{shareAddress}</span>
          </p>
        )}
      </section>
    )

    const joinCard = (
      <section className="flex flex-col rounded-[28px] border border-line bg-ink p-6">
        <div className="flex items-start justify-between gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-mint/20 bg-mint/[0.07] text-mint">
            <Globe size={19} />
          </span>
          <span className="rounded-full border border-line bg-panel px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-[0.13em] text-muted">
            Guest
          </span>
        </div>
        <h2 className="mt-4 text-[21px] font-bold leading-tight tracking-[-0.03em] text-paper">Join a clubhouse.</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          Got an address from the host? Paste it here. Use their LAN address (like{' '}
          <span className="font-semibold text-paper/80">192.168.1.20:47800</span>) when you&apos;re on the same network, or
          test locally with <span className="font-semibold text-paper/80">localhost:47800</span>.
        </p>

        <label htmlFor="relay-join-url" className="mb-1.5 mt-5 block text-[10px] font-bold uppercase tracking-[0.13em] text-muted/70">
          Clubhouse address
        </label>
        <div className="flex gap-2">
          <input
            id="relay-join-url"
            type="text"
            value={joinInput}
            onChange={(event) => setJoinInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void relay.join(joinInput)
              }
            }}
            placeholder="192.168.1.20:47800"
            autoComplete="off"
            spellCheck={false}
            className="field h-[42px] min-w-0 flex-1 text-[13px]"
          />
          <button type="button" onClick={() => void relay.join(joinInput)} className="btn btn-primary h-[42px] shrink-0 px-4 text-[12.5px]">
            Join
          </button>
        </div>
        <div className="mt-3 rounded-xl border border-line/80 bg-panel/50 px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.13em] text-lilac">
            <ShieldCheck size={12} />
            Invite key sent automatically
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Otalk knocks with <span className="font-bold text-paper/85">OTALK-2026</span>. Only this app&apos;s guest list
            can open the door.
          </p>
        </div>

        <div className="mt-auto pt-5">
          <button type="button" onClick={() => onNavigate('settings')} className="btn btn-ghost h-9 w-full text-[12px]">
            <Server size={13} />
            How connections work
          </button>
        </div>
      </section>
    )

    return (
      <div className="animate-rise mx-auto w-full max-w-[1120px] px-8 pb-12 pt-14">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="eyebrow">Connect</div>
            <h1 className="mt-2 text-[34px] font-bold leading-[1.05] tracking-[-0.04em] text-paper">Messages</h1>
            <p className="mt-2 max-w-[600px] text-[13.5px] leading-relaxed text-muted">
              Private text chat with your people, right beside the shelf. Host a clubhouse on this PC or join one — no
              account, no monthly bill.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-mint/25 bg-mint/[0.07] px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-mint">
            <Sparkles size={12} />
            Clubhouse relay · live
          </span>
        </header>

        {relay.error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-2xl border border-coral/25 bg-coral/[0.08] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#ffb1a6]"
          >
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1">{relay.error}</span>
            <button
              type="button"
              onClick={relay.clearError}
              aria-label="Dismiss error"
              className="shrink-0 rounded-lg p-0.5 text-[#ffb1a6]/70 hover:bg-white/5 hover:text-[#ffb1a6]"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-5">
          {hostCard}
          {joinCard}
        </div>

        <p className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[11px] leading-relaxed text-muted/60">
          <Lock size={11} />
          <span>
            Self-hosted relay (LAN or port-forwarded host). Cloud Supabase chat stays off until the Supabase project
            exists — this works without it.
          </span>
        </p>
      </div>
    )
  }

  // ---------------------------------------------------------------- online view
  const dmTyping = target && targetMember && typing[targetMember.id]?.to === myId
  const canSend = targetOnline

  return (
    <div className="animate-rise mx-auto flex h-[calc(100vh-14px)] w-full max-w-[1120px] flex-col px-8 pb-4 pt-12">
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Connect</div>
          <h1 className="mt-1.5 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-paper">Messages</h1>
          <p className="mt-1.5 max-w-[620px] text-[12.5px] leading-relaxed text-muted">
            You&apos;re in the clubhouse as <span className="font-semibold text-paper/85">{myName}</span>. Share a title
            from any detail page, or just talk.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-mint/25 bg-mint/[0.07] px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.13em] text-mint">
            <span className="h-1.5 w-1.5 rounded-full bg-mint" />
            Relay live
          </span>
          <button
            type="button"
            onClick={() => {
              void relay.disconnect()
              notify('Left the clubhouse.', 'info')
            }}
            className="btn btn-ghost h-9 px-3.5 text-[12px] hover:border-coral/30 hover:text-coral"
          >
            <LogOut size={13} />
            {relay.hosted ? 'Stop hosting' : 'Leave'}
          </button>
        </div>
      </header>

      <div className="mt-4 grid min-h-0 flex-1 grid-cols-[254px_minmax(0,1fr)] gap-4">
        {/* Rooms + people */}
        <aside className="flex min-h-0 flex-col overflow-hidden rounded-[26px] border border-line bg-ink">
          <div className="flex items-center gap-3 border-b border-line/70 px-4 py-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-lilac to-[#ff9c8a] text-[11px] font-extrabold text-void">
              {initials(myName)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-bold text-paper">{myName}</div>
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-mint/90">
                <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                Online · {members.length} in the clubhouse
              </div>
            </div>
          </div>

          <div className="soft-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-3">
            <div className="px-2 pb-1.5 text-[9.5px] font-bold uppercase tracking-[0.18em] text-muted/55">Room</div>
            <button
              type="button"
              onClick={() => selectRoom(null)}
              aria-current={target === null}
              className={`flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                target === null
                  ? 'border-lilac/30 bg-lilac/[0.11] text-paper'
                  : 'border-transparent text-muted hover:bg-white/[0.035] hover:text-paper'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  target === null ? 'bg-lilac text-void' : 'bg-panel-2 text-muted'
                }`}
              >
                <Hash size={15} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-bold">Clubhouse</span>
                <span className="block truncate text-[10.5px] text-muted/70">Everyone online</span>
              </span>
              {(unread.clubhouse ?? 0) > 0 && (
                <span className="rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-extrabold text-void">{unread.clubhouse}</span>
              )}
            </button>

            <div className="flex items-center justify-between px-2 pb-1.5 pt-4 text-[9.5px] font-bold uppercase tracking-[0.18em] text-muted/55">
              <span>People</span>
              <span className="rounded-full bg-panel-2 px-1.5 py-0.5 text-[9px] tracking-normal text-muted/75">{others.length}</span>
            </div>

            {others.length === 0 ? (
              <div className="mx-1 rounded-2xl border border-dashed border-line/80 px-3 py-4 text-[11.5px] leading-relaxed text-muted/70">
                No one else is here yet. Share your clubhouse address and invite key{' '}
                <span className="font-bold text-paper/75">OTALK-2026</span>.
              </div>
            ) : (
              <div className="space-y-1">
                {others.map((member) => {
                  const active = target === member.id
                  const count = unread[member.id] ?? 0
                  const isTyping = typing[member.id]?.to === myId
                  return (
                    <div
                      key={member.id}
                      className={`group flex items-center gap-1 rounded-2xl border pr-1.5 transition-colors ${
                        active
                          ? 'border-lilac/30 bg-lilac/[0.11]'
                          : 'border-transparent hover:bg-white/[0.035]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectRoom(member.id)}
                        aria-label={`Message ${member.name}`}
                        aria-current={active}
                        className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-mint to-[#62cfae] text-[10px] font-extrabold text-void">
                          {initials(member.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[12.5px] font-bold ${active ? 'text-paper' : 'text-paper/85'}`}>
                            {member.name}
                          </span>
                          <span className={`block truncate text-[10.5px] ${isTyping ? 'font-semibold text-lilac' : 'text-muted/65'}`}>
                            {isTyping ? 'typing…' : 'Online'}
                          </span>
                        </span>
                        {count > 0 && (
                          <span className="rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-extrabold text-void">{count}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => startPeerCall(member)}
                        disabled={call.phase !== 'idle'}
                        aria-label={`Call ${member.name}`}
                        title={call.phase === 'idle' ? `Call ${member.name}` : 'Finish the current call first'}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-muted/70 transition-colors hover:bg-mint/10 hover:text-mint disabled:opacity-30"
                      >
                        <Phone size={14} />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="border-t border-line/70 px-4 py-3 text-[10.5px] leading-relaxed text-muted/55">
            <div className="flex items-center gap-1.5 font-semibold text-muted/75">
              <ShieldCheck size={12} className="text-mint/70" />
              Invite-only · key OTALK-2026
            </div>
          </div>
        </aside>

        {/* Thread */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-[26px] border border-line bg-ink">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line/70 px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              {target === null ? (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-lilac to-[#ff9c8a] text-void">
                  <Hash size={18} strokeWidth={2.4} />
                </span>
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-mint to-[#62cfae] text-[12px] font-extrabold text-void">
                  {initials(peerName)}
                </span>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-[15px] font-bold tracking-[-0.015em] text-paper">{peerName}</h2>
                  {target !== null && (
                    <span className="shrink-0 rounded-full border border-line bg-panel px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-muted/75">
                      Private thread
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-medium text-muted/70">
                  {target === null ? (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                      {members.length} {members.length === 1 ? 'person' : 'people'} in the clubhouse
                    </>
                  ) : targetOnline ? (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                      Online · 1:1 text &amp; voice
                    </>
                  ) : (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-muted/50" />
                      Offline · thread stays in relay memory
                    </>
                  )}
                </div>
              </div>
            </div>
            {target !== null && targetMember && (
              <button
                type="button"
                onClick={() => startPeerCall(targetMember)}
                disabled={call.phase !== 'idle'}
                className="btn btn-soft h-9 shrink-0 px-3.5 text-[12px] disabled:opacity-40"
                title={call.phase === 'idle' ? `Call ${targetMember.name}` : 'Finish the current call first'}
              >
                <PhoneCall size={14} />
                Call
              </button>
            )}
          </div>

          <div ref={scrollRef} className="soft-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {thread.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-lilac/20 bg-lilac/[0.08] text-lilac">
                  <MessageCircle size={21} />
                </span>
                <h3 className="mt-3 text-[15px] font-bold tracking-[-0.015em] text-paper">
                  {target === null ? 'The clubhouse is quiet.' : `Say hi to ${peerName}.`}
                </h3>
                <p className="mt-1 max-w-[320px] text-[12px] leading-relaxed text-muted">
                  {target === null
                    ? 'Type below, or open any title and use Share to send it here.'
                    : 'This is the start of your private thread. Open a title and use Share to send it straight to them.'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {thread.map((message) => {
                  const own = message.from.id === myId
                  const avatar = initials(message.from.name)
                  const hasCard = Boolean(message.card)
                  const bubbleClass = hasCard
                    ? own
                      ? 'rounded-br-md border-lilac/25 bg-lilac/[0.12] text-paper'
                      : 'rounded-bl-md border-line bg-panel-2 text-paper/90'
                    : own
                      ? 'rounded-br-md border-lilac bg-lilac text-void'
                      : 'rounded-bl-md border-line bg-panel-2 text-paper/90'
                  return (
                    <div key={message.id} className={`flex items-end gap-2 ${own ? 'justify-end' : ''}`}>
                      {!own && (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-mint to-[#62cfae] text-[9px] font-extrabold text-void">
                          {avatar}
                        </span>
                      )}
                      <div className={`min-w-0 max-w-[78%] ${own ? 'flex flex-col items-end' : ''}`}>
                        {!own && target === null && (
                          <div className="mb-1 px-1 text-[10px] font-bold text-muted/70">{message.from.name}</div>
                        )}
                        <div className={`max-w-full rounded-2xl border px-3.5 py-2.5 ${bubbleClass}`}>
                          {message.text && (
                            <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">{message.text}</p>
                          )}
                          {message.card && (
                            <div className={message.text ? 'mt-2 w-[272px] max-w-full' : 'w-[272px] max-w-full'}>
                              <ShareCardView card={message.card} onOpenMedia={onOpenMedia} />
                            </div>
                          )}
                        </div>
                        <div className={`mt-1 px-1 text-[9.5px] font-semibold text-muted/45 ${own ? 'text-right' : ''}`}>
                          {clockTime(message.at)}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Typing + error + composer */}
          <div className="shrink-0 border-t border-line/70 px-4 pb-4 pt-2.5">
            <div className="flex h-5 items-center gap-1.5 px-1 text-[10.5px] font-medium text-muted/70">
              {activeTyping.length > 0 && (
                <>
                  <span className="flex items-center gap-1">
                    <span className="h-1 w-1 animate-pulse rounded-full bg-lilac" />
                    <span className="h-1 w-1 animate-pulse rounded-full bg-lilac [animation-delay:150ms]" />
                    <span className="h-1 w-1 animate-pulse rounded-full bg-lilac [animation-delay:300ms]" />
                  </span>
                  <span>
                    {activeTyping.length === 1 ? `${activeTyping[0]} is typing…` : `${activeTyping.slice(0, 2).join(', ')} are typing…`}
                  </span>
                </>
              )}
              {dmTyping && activeTyping.length === 0 && <span>{peerName} is typing…</span>}
            </div>

            {relay.error && (
              <div
                role="alert"
                className="mb-2 flex items-start gap-2 rounded-xl border border-coral/25 bg-coral/[0.08] px-3 py-2 text-[11.5px] leading-relaxed text-[#ffb1a6]"
              >
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                <span className="min-w-0 flex-1">{relay.error}</span>
                <button type="button" onClick={relay.clearError} aria-label="Dismiss relay error" className="shrink-0 p-0.5 text-[#ffb1a6]/70 hover:text-[#ffb1a6]">
                  <X size={13} />
                </button>
              </div>
            )}

            {!canSend && (
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-line bg-panel/60 px-3 py-2 text-[11.5px] leading-relaxed text-muted">
                <AlertTriangle size={13} className="shrink-0 text-gold/80" />
                {peerName} went offline. The thread stays here — send when they rejoin.
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={draft}
                onChange={(event) => handleDraft(event.target.value)}
                maxLength={2000}
                disabled={!canSend}
                placeholder={target === null ? 'Message the clubhouse…' : `Message ${peerName}…`}
                aria-label={target === null ? 'Message the clubhouse' : `Message ${peerName}`}
                autoComplete="off"
                spellCheck={false}
                className="field h-[44px] min-w-0 flex-1 rounded-2xl text-[13.5px] disabled:opacity-45"
              />
              <button
                type="submit"
                disabled={!canSend || !draft.trim()}
                aria-label="Send message"
                className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-2xl bg-lilac text-void transition-colors hover:bg-[#d9ccff] disabled:bg-panel-2 disabled:text-muted/40"
              >
                <Send size={17} />
              </button>
            </form>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[10px] leading-relaxed text-muted/45">
              <Lock size={10} />
              Stays on your clubhouse relay · no bots, no ads, invite key required
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
