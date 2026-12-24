import { useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Cable,
  Check,
  KeyRound,
  LogOut,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  type LucideIcon
} from 'lucide-react'
import type { AppUser } from '../lib/useAuth'
import { useLibrary } from '../lib/library'
import { useRelay } from '../lib/relay'
import { useCall } from '../lib/call'
import { useToast } from '../components/Toast'
import { MalImportModal } from '../components/MalImportModal'
import { isSupabaseConfigured } from '../lib/supabase'
import { formatJoined, initials } from '../lib/format'

function ConnectionRow({
  mark,
  markClass,
  title,
  description,
  status,
  statusTone
}: {
  mark: ReactNode
  markClass: string
  title: string
  description: string
  status: string
  statusTone: 'live' | 'planned' | 'action' | 'connected'
}) {
  const toneClass =
    statusTone === 'live' || statusTone === 'connected'
      ? 'border-mint/25 bg-mint/[0.08] text-mint'
      : statusTone === 'action'
        ? 'border-gold/25 bg-gold/[0.08] text-gold'
        : 'border-line bg-panel-2 text-muted'
  return (
    <div className="flex items-start gap-3.5 py-3.5 first:pt-0 last:pb-0">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[15px] font-extrabold ${markClass}`}
      >
        {mark}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[13.5px] font-bold text-paper">{title}</h3>
          <span
            className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] ${toneClass}`}
          >
            {status}
          </span>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  )
}

function SectionCard({
  icon: Icon,
  title,
  subtitle,
  children
}: {
  icon: LucideIcon
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-[26px] border border-line bg-ink p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-lilac/15 bg-lilac/[0.07] text-lilac">
          <Icon size={16} />
        </span>
        <div>
          <h2 className="text-[16px] font-bold tracking-[-0.02em] text-paper">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

export function Settings({ user, onSignOut }: { user: AppUser; onSignOut: () => Promise<void> | void }) {
  const { entries, resetLibrary } = useLibrary()
  const relay = useRelay()
  const call = useCall()
  const { notify } = useToast()
  const [confirmReset, setConfirmReset] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [malOpen, setMalOpen] = useState(false)

  const liveRelay = relay.phase === 'online'
  const relayLabel = liveRelay ? (relay.hosted ? 'Hosting' : 'Joined') : 'Start in Messages'

  const versions = window.otalk?.versions
  const supabaseConnected = isSupabaseConfigured && user.mode === 'supabase'

  function handleReset(): void {
    if (entries.length === 0) return
    resetLibrary()
    setConfirmReset(false)
    notify('Local library cleared', 'info')
  }

  async function handleSignOut(): Promise<void> {
    setSigningOut(true)
    try {
      await onSignOut()
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="animate-rise mx-auto w-full max-w-[1120px] px-8 pb-12 pt-14">
      <header>
        <div className="eyebrow">Settings</div>
        <h1 className="mt-2 text-[34px] font-bold leading-[1.05] tracking-[-0.04em] text-paper">The control room.</h1>
        <p className="mt-2 max-w-[620px] text-[13.5px] leading-relaxed text-muted">
          Your identity, connected services, and the data sitting on this PC.
        </p>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] items-start gap-5">
        <div className="space-y-5">
          {/* Profile */}
          <section className="grain relative overflow-hidden rounded-[26px] border border-line bg-ink p-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-lilac/20 opacity-40 blur-3xl"
            />
            <div className="relative flex items-center gap-4">
              <span className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[20px] bg-gradient-to-br from-lilac to-[#ff9c8a] text-[19px] font-extrabold text-void shadow-[0_18px_40px_-16px_rgba(201,184,255,0.65)]">
                {initials(user.name)}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-[21px] font-bold leading-tight tracking-[-0.025em] text-paper">
                  {user.name}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.13em] ${
                      user.mode === 'preview'
                        ? 'border-gold/25 bg-gold/[0.08] text-gold'
                        : 'border-mint/25 bg-mint/[0.08] text-mint'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${user.mode === 'preview' ? 'bg-gold' : 'bg-mint'}`}
                    />
                    {user.mode === 'preview' ? 'Local preview identity' : 'Invited member'}
                  </span>
                </div>
                <p className="mt-2 text-[11.5px] text-muted">
                  {user.email ? `${user.email} · ` : ''}Joined {formatJoined(user.joinedAt)}
                </p>
              </div>
            </div>
            <p className="relative mt-4 text-[12px] leading-relaxed text-muted">
              {user.mode === 'preview'
                ? 'This preview name and session live only on this PC. Once Supabase is connected, your profile follows your invited account across devices.'
                : 'You are signed in through Supabase Auth. Profile editing and avatars are not live yet.'}
            </p>
          </section>

          {/* Connections */}
          <section className="rounded-[26px] border border-line bg-ink p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-lilac/15 bg-lilac/[0.07] text-lilac">
                <Cable size={16} />
              </span>
              <div>
                <h2 className="text-[16px] font-bold tracking-[-0.02em] text-paper">Connections</h2>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                  Where your lists live — and how the social side reaches you.
                </p>
              </div>
            </div>

            <div className="mt-5 divide-y divide-line/60">
              <ConnectionRow
                mark="A"
                markClass="bg-lilac text-void"
                title="AniList"
                description="Live now: catalog, rich search and matching MAL titles to AniList metadata. Account sign-in, OAuth and two-way write-back still need AniList app credentials."
                status="Search live"
                statusTone="live"
              />
              <ConnectionRow
                mark="M"
                markClass="bg-[#7aa2ff] text-void"
                title="MyAnimeList"
                description="Live now: import your public list by MAL username (straight from MyAnimeList) or offline MAL XML export, with source badges and per-title conflict review. Automatic write-back needs a MAL API client ID/secret."
                status="Import live"
                statusTone="live"
              />
              <ConnectionRow
                mark={<Sparkles size={16} />}
                markClass="bg-mint/15 text-mint"
                title="Clubhouse relay"
                description={
                  liveRelay
                    ? `Connected as ${relay.hosted ? 'host' : 'guest'}${relay.serverUrl ? ` at ${relay.serverUrl.replace(/^ws:\/\//, '').replace(/\/$/, '')}` : ''}. Private text, shared titles and 1:1 voice signaling run through this self-hosted relay (invite key OTALK-2026).`
                    : 'Not connected. Host the clubhouse on this PC or join a friend’s relay from Messages. Private text, shared titles and 1:1 voice calls use it — no cloud account needed.'
                }
                status={relayLabel}
                statusTone={liveRelay ? 'live' : 'action'}
              />
              <ConnectionRow
                mark="S"
                markClass="bg-mint text-void"
                title="Supabase backend"
                description={
                  supabaseConnected
                    ? `Connected. Signed in as ${user.email ?? 'your invited account'}. Cloud sync, Realtime chat and cloud call signaling still need the app’s .env and Edge Functions deployed.`
                    : 'Not configured yet. Accounts, cloud sync, Realtime chat and cloud call signaling all need a Supabase project URL and publishable key in .env.'
                }
                status={supabaseConnected ? 'Connected' : 'Setup needed'}
                statusTone={supabaseConnected ? 'connected' : 'action'}
              />
              <ConnectionRow
                mark="V"
                markClass="bg-gold/15 text-gold"
                title="Voice media path"
                description="Free Google STUN plus an embedded TURN relay (UDP 3478) that starts with the clubhouse host. Strict or carrier NATs are covered while the host is reachable; beyond LAN, forward TCP 47800 plus UDP 3478 and UDP 49200–49299, or run the relay on a VPS."
                status={call.phase === 'idle' ? 'STUN live' : 'In call'}
                statusTone="live"
              />
              {user.mode === 'preview' && (
                <ConnectionRow
                  mark={<KeyRound size={17} />}
                  markClass="bg-gold/15 text-gold"
                  title="Preview invite key"
                  description="OTALK-2026 unlocks this local preview build. Real single-use invites and guest-list checks arrive with the Supabase backend."
                  status="Preview"
                  statusTone="planned"
                />
              )}
            </div>
          </section>
        </div>

        <div className="space-y-5">
          {/* Data & privacy */}
          <section className="rounded-[26px] border border-line bg-ink p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint/20 bg-mint/[0.07] text-mint">
                <ShieldCheck size={16} />
              </span>
              <div>
                <h2 className="text-[16px] font-bold tracking-[-0.02em] text-paper">Data &amp; privacy</h2>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                  What stays on this PC, and what leaves it.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <button type="button" onClick={() => setMalOpen(true)} className="btn btn-soft h-10 w-full text-[12.5px]">
                <Upload size={14} />
                Import from MyAnimeList
              </button>
            </div>

            <div className="mt-5 space-y-3">
              <div className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-paper/80">
                <Check size={14} className="mt-0.5 shrink-0 text-mint" />
                <span>
                  <span className="font-bold text-paper">Your shelf is local.</span>{' '}
                  {entries.length === 0
                    ? 'No titles are stored yet.'
                    : `${entries.length} ${entries.length === 1 ? 'title is' : 'titles are'} saved in this PC's app storage, not on a server.`}
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-paper/80">
                <Check size={14} className="mt-0.5 shrink-0 text-mint" />
                <span>
                  <span className="font-bold text-paper">Search talks only to AniList.</span> Requests are queued
                  politely so rate limits are respected. MAL import reads your public list straight from
                  MyAnimeList, or an XML export you choose.
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-paper/80">
                <Check size={14} className="mt-0.5 shrink-0 text-mint" />
                <span>
                  <span className="font-bold text-paper">Chat &amp; call signaling stay on your relay.</span> Messages and
                  call setup pass through the clubhouse relay you host or join; voice audio goes peer-to-peer over WebRTC
                  and the microphone opens only while a call is starting or live.
                </span>
              </div>
              <div className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-paper/80">
                <Check size={14} className="mt-0.5 shrink-0 text-mint" />
                <span>
                  <span className="font-bold text-paper">No trackers, no ads.</span> No analytics SDKs or third-party
                  pixels are bundled in this build.
                </span>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-line bg-panel/60 p-3.5">
              {confirmReset ? (
                <div>
                  <div className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-[#ffb1a6]">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    <span>
                      Remove all {entries.length} {entries.length === 1 ? 'title' : 'titles'} from your local shelf?
                      This can&apos;t be undone.
                    </span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="btn btn-soft h-9 flex-1 px-3 text-[12px]"
                    >
                      Keep my shelf
                    </button>
                    <button type="button" onClick={handleReset} className="btn btn-danger h-9 flex-1 px-3 text-[12px]">
                      <Trash2 size={13} />
                      Yes, clear it
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[12.5px] font-bold text-paper">Reset local library</div>
                    <div className="mt-0.5 text-[11.5px] text-muted">
                      Clears your shelf on this PC. Your sign-in stays.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    disabled={entries.length === 0}
                    className="btn btn-ghost h-9 px-3.5 text-[12px] hover:border-coral/30 hover:text-coral"
                  >
                    <Trash2 size={13} />
                    {entries.length === 0 ? 'Nothing to clear' : 'Reset…'}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Session */}
          <section className="rounded-[26px] border border-line bg-ink p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-[16px] font-bold tracking-[-0.02em] text-paper">Session</h2>
                <p className="mt-1 max-w-[360px] text-[12px] leading-relaxed text-muted">
                  {user.mode === 'preview'
                    ? 'Signing out returns to the invite gate. Your local shelf stays saved on this PC.'
                    : 'Signing out ends this session on this PC. Your synced data stays safe in Supabase.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="btn btn-danger h-10 px-4 text-[12.5px]"
              >
                <LogOut size={14} />
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </section>

          {/* About */}
          <section className="rounded-[26px] border border-line bg-ink p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-bold tracking-[-0.02em] text-paper">About this build</h2>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted/60">
                <Sparkles size={11} className="text-gold/70" />
                Beta 0.1.0 · Windows
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 text-[12px]">
              <div>
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.15em] text-muted/60">App</dt>
                <dd className="mt-0.5 font-semibold text-paper/85">Otalk 0.1.0</dd>
              </div>
              <div>
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.15em] text-muted/60">Mode</dt>
                <dd className="mt-0.5 font-semibold text-paper/85">
                  {user.mode === 'preview' ? 'Local preview' : 'Supabase invite-only'}
                </dd>
              </div>
              <div>
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.15em] text-muted/60">Electron</dt>
                <dd className="mt-0.5 font-semibold text-paper/85">{versions?.electron ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.15em] text-muted/60">Chromium</dt>
                <dd className="mt-0.5 font-semibold text-paper/85">{versions?.chrome ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.15em] text-muted/60">Node</dt>
                <dd className="mt-0.5 font-semibold text-paper/85">{versions?.node ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-[9.5px] font-bold uppercase tracking-[0.15em] text-muted/60">Catalog</dt>
                <dd className="mt-0.5 font-semibold text-paper/85">AniList GraphQL + MAL import</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
      {malOpen && <MalImportModal onClose={() => setMalOpen(false)} />}
    </div>
  )
}
