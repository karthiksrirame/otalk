import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Check,
  Play,
  Plus,
  RefreshCw,
  Star
} from 'lucide-react'
import type { Media, MediaType } from '@shared/types'
import type { AppUser } from '../lib/useAuth'
import type { PageId } from '../lib/navigation'
import { useLibrary } from '../lib/library'
import { useToast } from '../components/Toast'
import { MediaCard, MediaCardSkeleton } from '../components/MediaCard'
import { SegmentedControl } from '../components/SelectPill'
import {
  accentColor,
  compactNumber,
  coverUrl,
  entryStatusLabel,
  mediaKey,
  mediaMeta,
  progressLabel,
  progressPercent,
  titleOf,
  unitName
} from '../lib/format'

interface HomeProps {
  user: AppUser
  onNavigate: (page: PageId) => void
  onOpenMedia: (media: Media) => void
}

export function Home({ user, onNavigate, onOpenMedia }: HomeProps) {
  const { entries, addEntry, getEntry, incrementProgress } = useLibrary()
  const { notify } = useToast()

  const [trendKind, setTrendKind] = useState<MediaType>('ANIME')
  const [trending, setTrending] = useState<Media[]>([])
  const [trendState, setTrendState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [trendError, setTrendError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    let active = true
    setTrendState('loading')
    setTrendError(null)

    const api = window.otalk?.anilist
    if (!api) {
      setTrendState('error')
      setTrendError('The catalog bridge is not available in this window.')
      return
    }

    api
      .search({ type: trendKind, sort: 'TRENDING_DESC', perPage: 12 })
      .then((result) => {
        if (!active) return
        if (result.ok) {
          setTrending(result.data.media)
          setTrendState('ready')
        } else {
          setTrendError(result.error.message)
          setTrendState('error')
        }
      })
      .catch(() => {
        if (!active) return
        setTrendError("Couldn't load trending titles right now.")
        setTrendState('error')
      })

    return () => {
      active = false
    }
  }, [trendKind, reloadTick])

  const hour = new Date().getHours()
  const greeting =
    hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const subline =
    hour < 5
      ? 'The clubhouse is quiet. One more episode never hurt anyone, right?'
      : hour < 12
        ? 'Fresh coffee, fresh episode. Here is where your log stands.'
        : hour < 17
          ? 'A quiet afternoon is a perfect excuse to clear a queue.'
          : 'The night is young and your watchlist is long. Pick up where you left off.'

  const derived = useMemo(() => {
    const current = entries.filter((entry) => entry.status === 'CURRENT')
    const completed = entries.filter((entry) => entry.status === 'COMPLETED')
    const progressTotal = entries.reduce((sum, entry) => sum + entry.progress, 0)
    const scored = entries.filter((entry): entry is typeof entry & { score: number } => entry.score !== null)
    const mean = scored.length
      ? (scored.reduce((sum, entry) => sum + entry.score, 0) / scored.length).toFixed(1)
      : '—'
    const upNext = [...current].sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null
    return { current, completed, progressTotal, mean, upNext }
  }, [entries])

  const { current, completed, progressTotal, mean, upNext } = derived

  function quickAdd(media: Media): void {
    const key = mediaKey(media)
    if (getEntry(key)) {
      onOpenMedia(media)
      return
    }
    addEntry(media, { status: 'CURRENT' })
    notify(`Added ${titleOf(media)} to your library`)
  }

  function handleHeroPlusOne(): void {
    if (!upNext) return
    const result = incrementProgress(upNext.key)
    if (!result) return
    const name = titleOf(upNext.media)
    if (result.alreadyFinished) {
      notify('All caught up on this one.', 'info')
      return
    }
    if (result.completedNow) {
      notify(`Completed ${name}!`)
    } else if (result.startedNow) {
      notify(`Started ${name} · +1 ${unitName(upNext.media.type)}`)
    } else {
      notify(`+1 ${unitName(upNext.media.type)} · ${name}`)
    }
  }

  const upNextTotal = upNext ? upNext.media.type === 'ANIME' ? upNext.media.episodes : upNext.media.chapters : null
  const heroCaughtUp = Boolean(upNext && upNextTotal !== null && upNext.progress >= upNextTotal)

  return (
    <div className="animate-rise mx-auto w-full max-w-[1120px] px-8 pb-12 pt-14">
      <header>
        <div className="eyebrow">Your room</div>
        <h1 className="mt-2 text-[34px] font-bold leading-[1.05] tracking-[-0.04em] text-paper">
          {greeting}, {user.name}.
        </h1>
        <p className="mt-2 max-w-[620px] text-[13.5px] leading-relaxed text-muted">{subline}</p>
      </header>

      <section className="mt-6 grid grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] gap-5">
        {/* Up next hero */}
        {upNext ? (
          <div className="grain relative flex min-h-[218px] items-center gap-5 overflow-hidden rounded-[28px] border border-line bg-ink p-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full opacity-40 blur-3xl"
              style={{ backgroundColor: accentColor(upNext.media) }}
            />
            <div className="relative z-10 min-w-0 flex-1">
              <div className="eyebrow flex items-center gap-1.5">
                <Play size={11} className="fill-lilac" />
                Up next
              </div>
              <button
                type="button"
                onClick={() => onOpenMedia(upNext.media)}
                className="mt-2.5 block max-w-full text-left"
              >
                <h2 className="line-clamp-2 text-[25px] font-bold leading-[1.08] tracking-[-0.035em] text-paper transition-colors hover:text-lilac">
                  {titleOf(upNext.media)}
                </h2>
              </button>
              <p className="mt-1.5 truncate text-[12px] font-medium text-muted">
                {mediaMeta(upNext.media)} · {entryStatusLabel(upNext.status, upNext.media.type)}
              </p>

              <div className="mt-4 max-w-[320px]">
                <div className="flex items-center justify-between text-[11px] font-semibold text-muted">
                  <span>{progressLabel(upNext)}</span>
                  <span>{progressPercent(upNext)}%</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-lilac to-mint transition-[width] duration-500"
                    style={{ width: `${progressPercent(upNext)}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleHeroPlusOne}
                  disabled={heroCaughtUp}
                  className="btn btn-primary h-9 px-4 text-[12.5px]"
                >
                  {heroCaughtUp ? (
                    <>
                      <Check size={14} strokeWidth={2.6} />
                      All caught up
                    </>
                  ) : (
                    <>
                      <Plus size={15} strokeWidth={2.6} />
                      +1 {unitName(upNext.media.type)}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMedia(upNext.media)}
                  className="btn btn-soft h-9 px-4 text-[12.5px]"
                >
                  Open log
                </button>
              </div>
            </div>

            <div className="relative z-10 hidden shrink-0 sm:block">
              <div
                className="poster-shadow w-[118px] rotate-[2.5deg] overflow-hidden rounded-[16px] border border-white/10 bg-panel-2"
                style={{ backgroundColor: accentColor(upNext.media) }}
              >
                <div className="aspect-[2/3] w-full">
                  {coverUrl(upNext.media, 'large') ? (
                    <img
                      src={coverUrl(upNext.media, 'large') ?? ''}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[44px] font-black text-white/15">
                      {titleOf(upNext.media).slice(0, 1)}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grain relative flex min-h-[218px] items-center justify-between gap-5 overflow-hidden rounded-[28px] border border-line bg-ink p-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-coral/20 opacity-50 blur-3xl"
            />
            <div className="relative z-10 min-w-0 flex-1">
              <div className="eyebrow">Your room</div>
              <h2 className="mt-2 max-w-[360px] text-[25px] font-bold leading-[1.1] tracking-[-0.035em] text-paper">
                Your shelf is a blank page. Let&apos;s fix that.
              </h2>
              <p className="mt-2 max-w-[380px] text-[12.5px] leading-relaxed text-muted">
                Search AniList&apos;s whole catalog or grab a trending title. Anything you start lands right here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="btn btn-primary mt-4 h-9 px-4 text-[12.5px]"
              >
                Find your next watch
                <ArrowUpRight size={15} />
              </button>
            </div>
            <div className="relative z-10 hidden h-[130px] w-[112px] shrink-0 sm:block">
              <div className="absolute right-0 top-0 flex h-[104px] w-[78px] rotate-[8deg] items-center justify-center rounded-2xl border border-black/20 bg-gradient-to-br from-lilac to-[#b39cff] text-void shadow-xl">
                <Play size={28} className="fill-void" />
              </div>
              <div className="absolute bottom-0 left-0 flex h-[94px] w-[72px] -rotate-[8deg] items-center justify-center rounded-2xl border border-black/20 bg-gradient-to-br from-mint to-[#62cfae] text-void shadow-xl">
                <BookOpen size={26} />
              </div>
            </div>
          </div>
        )}

        {/* Stats */}
        <div className="flex flex-col rounded-[26px] border border-line bg-ink p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-bold text-paper">Your log</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">
              <Star size={9} className="text-gold" />
              {entries.length} {entries.length === 1 ? 'title' : 'titles'}
            </span>
          </div>
          <div className="mt-3.5 grid flex-1 grid-cols-2 gap-3">
            <div className="rounded-2xl border border-line/70 bg-panel/60 px-3.5 py-3">
              <div className="text-[26px] font-bold leading-none tracking-[-0.03em] text-lilac">{current.length}</div>
              <div className="mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted/75">In progress</div>
            </div>
            <div className="rounded-2xl border border-line/70 bg-panel/60 px-3.5 py-3">
              <div className="text-[26px] font-bold leading-none tracking-[-0.03em] text-mint">{completed.length}</div>
              <div className="mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted/75">Completed</div>
            </div>
            <div className="rounded-2xl border border-line/70 bg-panel/60 px-3.5 py-3">
              <div className="text-[26px] font-bold leading-none tracking-[-0.03em] text-paper">
                {compactNumber(progressTotal)}
              </div>
              <div className="mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted/75">Eps &amp; ch logged</div>
            </div>
            <div className="rounded-2xl border border-line/70 bg-panel/60 px-3.5 py-3">
              <div className="text-[26px] font-bold leading-none tracking-[-0.03em] text-gold">{mean}</div>
              <div className="mt-1.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-muted/75">Mean score</div>
            </div>
          </div>
        </div>
      </section>

      {/* Trending */}
      <section className="mt-9">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="eyebrow">Trending tonight</div>
            <h2 className="mt-1.5 text-[23px] font-bold leading-tight tracking-[-0.035em] text-paper">
              {trendKind === 'ANIME' ? "What everyone's watching" : "What everyone's reading"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <SegmentedControl
              size="sm"
              value={trendKind}
              onChange={setTrendKind}
              options={[
                { value: 'ANIME', label: 'Anime' },
                { value: 'MANGA', label: 'Manga' }
              ]}
            />
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="btn btn-ghost h-8 px-3 text-[12px]"
            >
              Discover
              <ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        <div className="mt-5">
          {trendState === 'loading' && (
            <div className="grid gap-x-4 gap-y-6 [grid-template-columns:repeat(auto-fill,minmax(148px,1fr))]">
              {Array.from({ length: 12 }).map((_, index) => (
                <MediaCardSkeleton key={index} />
              ))}
            </div>
          )}

          {trendState === 'error' && (
            <div className="flex flex-col items-center justify-center rounded-[24px] border border-line bg-ink px-6 py-10 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-coral/25 bg-coral/10 text-coral">
                <AlertTriangle size={20} />
              </span>
              <p className="mt-3 max-w-[420px] text-[13px] leading-relaxed text-muted">{trendError}</p>
              <button
                type="button"
                onClick={() => setReloadTick((tick) => tick + 1)}
                className="btn btn-soft mt-4 h-9 px-4 text-[12.5px]"
              >
                <RefreshCw size={13} />
                Try again
              </button>
            </div>
          )}

          {trendState === 'ready' && trending.length === 0 && (
            <div className="rounded-[24px] border border-line bg-ink px-6 py-10 text-center text-[13px] text-muted">
              Nothing is trending in this aisle right now. Check Discover instead.
            </div>
          )}

          {trendState === 'ready' && trending.length > 0 && (
            <div className="grid gap-x-4 gap-y-6 [grid-template-columns:repeat(auto-fill,minmax(148px,1fr))]">
              {trending.map((media, index) => (
                <MediaCard
                  key={`${media.type}:${media.id}`}
                  media={media}
                  index={index}
                  inLibrary={Boolean(getEntry(mediaKey(media)))}
                  onOpen={() => onOpenMedia(media)}
                  onQuickAdd={() => quickAdd(media)}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
