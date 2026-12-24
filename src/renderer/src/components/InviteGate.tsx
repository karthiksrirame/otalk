import { useState, type FormEvent, type ReactNode } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Library,
  LoaderCircle,
  Lock,
  Mail,
  MessageCircle,
  PhoneCall,
  ShieldCheck
} from 'lucide-react'
import { Wordmark } from './Logo'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const PREVIEW_KEY = 'OTALK-2026'
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/

function friendlyAuthError(message: string): string {
  const text = message.toLowerCase()
  if (text.includes('signup') || text.includes('not allowed') || text.includes('user not found')) {
    return "That email isn't on the guest list yet. Ask the host for an invite."
  }
  if (text.includes('rate') || text.includes('security') || text.includes('too many')) {
    return 'Too many tries for now. Give it a minute, then try again.'
  }
  if (text.includes('expired') || text.includes('invalid') || text.includes('token')) {
    return "That code didn't match. Check it, or send a fresh one."
  }
  if (text.includes('fetch') || text.includes('network') || text.includes('failed to')) {
    return "Couldn't reach the clubhouse server. Check your connection and try again."
  }
  return "Couldn't sign you in just now. Try again in a moment."
}

function FeaturePill({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/8 bg-white/[0.035] px-3 py-1.5 text-[11.5px] font-semibold text-paper/80">
      <span className="text-lilac">{icon}</span>
      {label}
    </span>
  )
}

const POSTERS = [
  {
    bg: 'linear-gradient(160deg, #ff8f78 0%, #ff5f4a 100%)',
    glyph: '夜',
    top: 'EP 12 · 8.6',
    bottom: '01',
    rotate: '-7deg',
    delay: '0s'
  },
  {
    bg: 'linear-gradient(160deg, #dacdff 0%, #b8a1ff 100%)',
    glyph: '星',
    top: 'TRENDING',
    bottom: '02',
    rotate: '2deg',
    delay: '0.8s'
  },
  {
    bg: 'linear-gradient(160deg, #a9f4de 0%, #6fd9b9 100%)',
    glyph: '夢',
    top: 'ONE ROOM',
    bottom: '03',
    rotate: '9deg',
    delay: '1.6s'
  }
]

function PosterFan() {
  return (
    <div className="relative z-10 flex h-[150px] w-[306px] shrink-0 items-end">
      {POSTERS.map((poster, index) => (
        <div
          key={poster.glyph}
          className="h-[148px] w-[98px] shrink-0"
          style={{ transform: `rotate(${poster.rotate})`, marginLeft: index === 0 ? 0 : -24, zIndex: index + 1 }}
        >
          <div
            className="poster-shadow animate-float relative h-full w-full rounded-[15px] border border-black/15 p-3"
            style={{ background: poster.bg, animationDelay: poster.delay }}
          >
            <div className="text-[8px] font-extrabold uppercase tracking-[0.16em] text-black/60">{poster.top}</div>
            <div
              className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[54px] font-bold leading-none text-black/80"
              style={{ fontFamily: '"Yu Gothic UI", "Meiryo", "Nirmala UI", sans-serif' }}
            >
              {poster.glyph}
            </div>
            <div className="absolute bottom-2.5 right-3 text-[8px] font-extrabold tracking-[0.14em] text-black/55">
              {poster.bottom}
            </div>
            <div className="absolute bottom-2.5 left-3 h-[3px] w-5 rounded-full bg-black/30" />
          </div>
        </div>
      ))}
    </div>
  )
}

function ErrorNote({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-2xl border border-coral/25 bg-coral/[0.08] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#ffb1a6]"
    >
      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  )
}

export function InviteGate({ onPreviewEnter }: { onPreviewEnter: (name: string) => void }) {
  const supabaseMode = Boolean(isSupabaseConfigured && supabase)

  // Local preview mode
  const [name, setName] = useState('')
  const [previewKey, setPreviewKey] = useState('')
  const [previewError, setPreviewError] = useState<string | null>(null)

  // Supabase email-OTP mode
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  function handlePreviewSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const cleanName = name.trim()
    if (cleanName.length < 2) {
      setPreviewError('Give the club a name to call you — at least 2 letters.')
      return
    }
    if (previewKey.trim().toUpperCase() !== PREVIEW_KEY) {
      setPreviewError("That key isn't on the list. Check the preview key above and try again.")
      return
    }
    setPreviewError(null)
    onPreviewEnter(cleanName)
  }

  async function sendCode(isResend = false): Promise<void> {
    if (!supabase) return
    const cleanEmail = email.trim()
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setAuthError('Enter a valid email address first.')
      return
    }
    setBusy(true)
    setAuthError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { shouldCreateUser: false }
    })
    setBusy(false)
    if (error) {
      setAuthError(friendlyAuthError(error.message))
      return
    }
    setCode('')
    setStep('code')
    setNotice(
      isResend
        ? `Sent another code to ${cleanEmail}. Give it a few seconds to land.`
        : `If ${cleanEmail} is on the guest list, a 6-digit code is on its way.`
    )
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!supabase) return
    const token = code.replace(/\s+/g, '')
    if (!/^\d{6}$/.test(token)) {
      setAuthError('Enter the 6-digit code from your email.')
      return
    }
    setBusy(true)
    setAuthError(null)
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' })
    setBusy(false)
    if (error) {
      setAuthError(friendlyAuthError(error.message))
    }
  }

  function resetToEmail(): void {
    setStep('email')
    setCode('')
    setAuthError(null)
    setNotice(null)
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-void text-paper">
      <div className="app-drag absolute inset-x-0 top-0 z-50 h-[42px]" aria-hidden="true" />
      <div className="grid h-full grid-cols-[1.14fr_0.86fr]">
        {/* Editorial side */}
        <section className="grain relative flex min-w-0 flex-col overflow-hidden border-r border-line px-12 pb-9 pt-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 top-16 select-none text-[300px] font-black leading-none tracking-[-0.08em] text-white/[0.032]"
            style={{ fontFamily: '"Yu Gothic UI", "Meiryo", "Nirmala UI", sans-serif' }}
          >
            仲間
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-coral/10 blur-3xl"
          />

          <div className="relative z-10">
            <Wordmark />
          </div>

          <div className="relative z-10 flex flex-1 flex-col justify-center py-5">
            <div className="eyebrow flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-coral" />
              Invite-only anime clubhouse
            </div>
            <h1 className="text-balance mt-4 max-w-[560px] text-[54px] font-bold leading-[0.96] tracking-[-0.045em]">
              Your lists.
              <br />
              Your people.
              <br />
              <span className="text-lilac">One room.</span>
            </h1>
            <p className="mt-5 max-w-[470px] text-[15px] leading-relaxed text-muted">
              Track anime and manga across AniList and MyAnimeList — then text, share, and call the people who get it.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <FeaturePill icon={<Library size={13} />} label="AniList + MAL, mixed" />
              <FeaturePill icon={<MessageCircle size={13} />} label="Private chat" />
              <FeaturePill icon={<PhoneCall size={13} />} label="Voice calls" />
            </div>
          </div>

          <PosterFan />
        </section>

        {/* Entry side */}
        <section className="relative flex items-center justify-center overflow-y-auto bg-black px-10 pb-10 pt-16">
          <div className="w-full max-w-[384px]">
            {supabaseMode ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-mint/25 bg-mint/[0.07] px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.15em] text-mint">
                <Lock size={12} />
                Invite-only · members only
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border border-gold/25 bg-gold/[0.07] px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.15em] text-gold">
                <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                Local preview build
              </div>
            )}

            <h2 className="mt-4 text-[36px] font-bold leading-none tracking-[-0.04em]">
              {supabaseMode ? 'Welcome back.' : 'Step inside.'}
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-muted">
              {supabaseMode
                ? "Sign in with the email that received your invite. We'll send a six-digit code — no password to remember."
                : 'Search AniList live and build your shelf right now. In this preview, everything stays on this PC.'}
            </p>

            {supabaseMode ? (
              step === 'email' ? (
                <form
                  className="mt-7 space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void sendCode(false)
                  }}
                >
                  <div>
                    <label htmlFor="gate-email" className="mb-1.5 block text-[12px] font-semibold text-paper/80">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                      />
                      <input
                        id="gate-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoFocus
                        className="field pl-10"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    </div>
                  </div>
                  {authError && <ErrorNote message={authError} />}
                  <button
                    type="submit"
                    disabled={busy}
                    className="btn btn-primary h-12 w-full rounded-2xl text-[14px]"
                  >
                    {busy ? (
                      <>
                        <LoaderCircle size={16} className="animate-spin" />
                        Sending code…
                      </>
                    ) : (
                      <>
                        Send sign-in code
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                  <p className="flex items-start gap-2 pt-1 text-[12px] leading-relaxed text-muted">
                    <ShieldCheck size={14} className="mt-0.5 shrink-0 text-mint/80" />
                    Only invited emails can sign in. New here? Ask the host for an invite.
                  </p>
                </form>
              ) : (
                <form className="mt-7 space-y-4" onSubmit={(event) => void verifyCode(event)}>
                  <div className="rounded-2xl border border-lilac/20 bg-lilac/[0.06] px-3.5 py-3 text-[12.5px] leading-relaxed text-paper/80">
                    {notice}
                  </div>
                  <div>
                    <label htmlFor="gate-code" className="mb-1.5 block text-[12px] font-semibold text-paper/80">
                      6-digit code
                    </label>
                    <input
                      id="gate-code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      maxLength={7}
                      className="field text-center text-[20px] font-bold tracking-[0.36em] placeholder:tracking-[0.3em]"
                      placeholder="······"
                      value={code}
                      onChange={(event) => setCode(event.target.value.replace(/[^\d\s]/g, ''))}
                    />
                  </div>
                  {authError && <ErrorNote message={authError} />}
                  <button
                    type="submit"
                    disabled={busy}
                    className="btn btn-primary h-12 w-full rounded-2xl text-[14px]"
                  >
                    {busy ? (
                      <>
                        <LoaderCircle size={16} className="animate-spin" />
                        Checking…
                      </>
                    ) : (
                      <>
                        Verify &amp; enter
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={resetToEmail}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted transition-colors hover:text-paper disabled:opacity-50"
                    >
                      <ArrowLeft size={13} />
                      Different email
                    </button>
                    <button
                      type="button"
                      onClick={() => void sendCode(true)}
                      disabled={busy}
                      className="text-[12px] font-semibold text-lilac transition-colors hover:text-white disabled:opacity-50"
                    >
                      Resend code
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form className="mt-7 space-y-4" onSubmit={handlePreviewSubmit} noValidate>
                <div>
                  <label htmlFor="gate-name" className="mb-1.5 block text-[12px] font-semibold text-paper/80">
                    What should the club call you?
                  </label>
                  <input
                    id="gate-name"
                    autoFocus
                    autoComplete="off"
                    maxLength={40}
                    className="field"
                    placeholder="e.g. Karthik"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value)
                      if (previewError) setPreviewError(null)
                    }}
                  />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="gate-key" className="block text-[12px] font-semibold text-paper/80">
                      Invite key
                    </label>
                    <span className="text-[10.5px] text-muted">
                      Preview key:{' '}
                      <code className="rounded-md bg-panel-2 px-1.5 py-0.5 font-mono text-[10.5px] tracking-wide text-gold">
                        {PREVIEW_KEY}
                      </code>
                    </span>
                  </div>
                  <div className="relative">
                    <KeyRound
                      size={16}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                    />
                    <input
                      id="gate-key"
                      autoComplete="off"
                      spellCheck={false}
                      className="field pl-10 tracking-[0.06em]"
                      placeholder="OTALK-••••"
                      value={previewKey}
                      onChange={(event) => {
                        setPreviewKey(event.target.value)
                        if (previewError) setPreviewError(null)
                      }}
                    />
                  </div>
                </div>
                {previewError && <ErrorNote message={previewError} />}
                <button type="submit" className="btn btn-primary h-12 w-full rounded-2xl text-[14px]">
                  Enter the clubhouse
                  <ArrowRight size={16} />
                </button>
                <p className="flex items-start gap-2 pt-1 text-[12px] leading-relaxed text-muted">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-mint/80" />
                  Preview mode keeps your library in this PC&apos;s app storage. Supabase sync and AniList / MAL
                  sign-in arrive once the backend is connected.
                </p>
              </form>
            )}

            <div className="mt-8 flex items-center justify-between border-t border-line/70 pt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted/70">
              <span>Otalk 0.1.0</span>
              <span>Windows preview</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
