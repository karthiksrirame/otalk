import { useMemo, useState } from 'react'
import { Check, Compass, Heart, Library as LibraryIcon, Plus, Trash2, Upload } from 'lucide-react'
import type { EntryStatus, Media, MediaType } from '@shared/types'
import type { PageId } from '../lib/navigation'
import { useLibrary } from '../lib/library'
import { useToast } from '../components/Toast'
import { SegmentedControl } from '../components/SelectPill'
import { MalImportModal } from '../components/MalImportModal'
import { SourceBadges } from '../components/SourceBadges'
import { LIBRARY_TABS } from '../lib/constants'
import {
  LIBRARY_STATUSES,
  STATUS_TONES,
  accentColor,
  coverUrl,
  entryStatusLabel,
  mediaMeta,
  progressLabel,
  progressPercent,
  titleOf,
  totalUnitsFor,
  unitName
} from '../lib/format'

type KindTab = 'ALL' | MediaType
type StatusTab = 'ALL' | EntryStatus

const NEUTRAL_STATUS_LABELS: Record<EntryStatus, string> = {
  CURRENT: 'In progress',
  PLANNING: 'Planning',
  COMPLETED: 'Completed',
  REPEATING: 'Repeating',
  PAUSED: 'Paused',
  DROPPED: 'Dropped'
}

export function Library({ onNavigate, onOpenMedia }: { onNavigate: (page: PageId) => void; onOpenMedia: (media: Media) => void }) {
  const { entries, incrementProgress, removeEntry } = useLibrary()
  const { notify } = useToast()
  const [kindTab, setKindTab] = useState<KindTab>('ALL')
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL')
  const [malOpen, setMalOpen] = useState(false)

  const kindEntries = useMemo(
    () => (kindTab === 'ALL' ? entries : entries.filter((entry) => entry.media.type === kindTab)),
    [entries, kindTab]
  )

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: kindEntries.length }
    for (const status of LIBRARY_STATUSES) counts[status] = 0
    for (const entry of kindEntries) counts[entry.status] = (counts[entry.status] ?? 0) + 1
    return counts
  }, [kindEntries])

  const filtered = useMemo(
    () =>
      kindEntries
        .filter((entry) => statusTab === 'ALL' || entry.status === statusTab)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [kindEntries, statusTab]
  )

  function statusLabel(status: StatusTab): string {
    if (status === 'ALL') return 'All'
    if (kindTab === 'ANIME') return entryStatusLabel(status, 'ANIME')
    if (kindTab === 'MANGA') return entryStatusLabel(status, 'MANGA')
    return NEUTRAL_STATUS_LABELS[status]
  }

  function handleKindChange(next: KindTab): void {
    setKindTab(next)
  }

  function handlePlus(entry: (typeof entries)[number]): void {
    const result = incrementProgress(entry.key)
    if (!result) return
    const name = titleOf(entry.media)
    if (result.alreadyFinished) {
      notify('Already marked as finished.', 'info')
      return
    }
    if (result.completedNow) {
      notify(`Completed ${name}!`)
    } else if (result.startedNow) {
      notify(`Started ${name} · +1 ${unitName(entry.media.type)}`)
    } else {
      notify(`+1 ${unitName(entry.media.type)} · ${name}`)
    }
  }

  function handleRemove(entry: (typeof entries)[number]): void {
    removeEntry(entry.key)
    notify(`Removed ${titleOf(entry.media)} from your library`, 'info')
  }

  return (
    <div className="animate-rise mx-auto w-full max-w-[1120px] px-8 pb-12 pt-14">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Your shelf</div>
          <h1 className="mt-2 text-[34px] font-bold leading-[1.05] tracking-[-0.04em] text-paper">Library</h1>
          <p className="mt-2 max-w-[620px] text-[13.5px] leading-relaxed text-muted">
            Every anime and manga you&apos;re tracking, on one shelf. Bring in your MyAnimeList list, merge it with your
            AniList log, and keep the result on this PC for now.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setMalOpen(true)} className="btn btn-soft h-10 px-4 text-[12.5px]">
            <Upload size={14} />
            Import from MAL
          </button>
          <button type="button" onClick={() => onNavigate('discover')} className="btn btn-primary h-10 px-4 text-[13px]">
            <Compass size={15} />
            Find titles
          </button>
        </div>
      </header>

      {entries.length > 0 && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <SegmentedControl size="sm" value={kindTab} onChange={handleKindChange} options={LIBRARY_TABS} />
            <span className="mx-1 hidden h-4 w-px bg-line sm:block" />
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', ...LIBRARY_STATUSES] as StatusTab[]).map((status) => {
                const active = statusTab === status
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusTab(status)}
                    className={`chip h-8 px-3 text-[11.5px] ${active ? 'chip-active' : ''}`}
                  >
                    {statusLabel(status)}
                    <span className={`text-[10px] font-bold ${active ? 'text-void/55' : 'text-muted/50'}`}>
                      {statusCounts[status] ?? 0}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="mt-5 flex flex-col items-center justify-center rounded-[24px] border border-line bg-ink px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-lilac/20 bg-lilac/[0.08] text-lilac">
                <LibraryIcon size={22} />
              </span>
              <h3 className="mt-4 text-[17px] font-bold tracking-[-0.02em] text-paper">Nothing under these filters.</h3>
              <p className="mt-1.5 max-w-[400px] text-[13px] leading-relaxed text-muted">
                Your shelf still has {entries.length} {entries.length === 1 ? 'title' : 'titles'} — they just don&apos;t fit
                this slice.
              </p>
              <button
                type="button"
                onClick={() => {
                  setKindTab('ALL')
                  setStatusTab('ALL')
                }}
                className="btn btn-primary mt-5 h-9 px-4 text-[12.5px]"
              >
                Show everything
              </button>
            </div>
          ) : (
            <div className="mt-5 overflow-hidden rounded-[24px] border border-line bg-ink">
              <div className="hidden grid-cols-[minmax(0,1fr)_108px_160px_52px_34px] items-center gap-2.5 border-b border-line/70 px-4 py-2.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted/60 sm:grid">
                <span className="pl-[56px]">Title</span>
                <span>Status</span>
                <span>Progress</span>
                <span className="text-right">Score</span>
                <span />
              </div>

              <div className="divide-y divide-line/60">
                {filtered.map((entry) => {
                  const title = titleOf(entry.media)
                  const total = totalUnitsFor(entry.media)
                  const atEnd = entry.status === 'COMPLETED' || (total !== null && entry.progress >= total)
                  const cover = coverUrl(entry.media, 'medium')
                  return (
                    <div
                      key={entry.key}
                      className="group relative grid grid-cols-[minmax(0,1fr)_108px_160px_52px_34px] items-center gap-2.5 px-4 py-3 transition-colors hover:bg-panel/50"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenMedia(entry.media)}
                        aria-label={`Open details for ${title}`}
                        className="absolute inset-0 z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-lilac"
                      />

                      <div className="pointer-events-none flex min-w-0 items-center gap-3">
                        <div
                          className="relative h-[62px] w-[44px] shrink-0 overflow-hidden rounded-[10px] border border-white/10 bg-panel-2"
                          style={{ backgroundColor: accentColor(entry.media) }}
                        >
                          {cover ? (
                            <img
                              src={cover}
                              alt=""
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[18px] font-black text-white/20">
                              {title.slice(0, 1)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3 className="truncate text-[13.5px] font-semibold text-paper transition-colors group-hover:text-lilac">
                              {title}
                            </h3>
                            {entry.favorite && <Heart size={11} className="shrink-0 fill-coral text-coral" />}
                          </div>
                          <div className="mt-1 flex min-w-0 items-center gap-2">
                            <p className="min-w-0 truncate text-[11.5px] text-muted/80">{mediaMeta(entry.media) || '—'}</p>
                            <SourceBadges sources={entry.sources} />
                          </div>
                        </div>
                      </div>

                      <div className="relative z-20 flex">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${STATUS_TONES[entry.status].pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${STATUS_TONES[entry.status].dot}`} />
                          {entryStatusLabel(entry.status, entry.media.type)}
                        </span>
                      </div>

                      <div className="relative z-20 flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[10.5px] font-semibold text-muted">{progressLabel(entry)}</div>
                          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.07]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-lilac to-mint"
                              style={{ width: `${progressPercent(entry)}%` }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePlus(entry)}
                          disabled={atEnd}
                          title={atEnd ? 'Finished — open the log to change it' : `Add one ${unitName(entry.media.type)}`}
                          aria-label={`Add one ${unitName(entry.media.type)} to ${title}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-panel-2 text-muted transition-colors hover:border-lilac/40 hover:bg-lilac hover:text-void disabled:opacity-35 disabled:hover:border-line disabled:hover:bg-panel-2 disabled:hover:text-muted"
                        >
                          {atEnd ? <Check size={14} strokeWidth={2.8} /> : <Plus size={15} strokeWidth={2.5} />}
                        </button>
                      </div>

                      <div className="relative z-10 text-right text-[13px] font-bold text-gold">
                        {entry.score !== null ? entry.score.toFixed(1) : <span className="text-muted/35">—</span>}
                      </div>

                      <div className="relative z-20 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemove(entry)}
                          aria-label={`Remove ${title} from library`}
                          title="Remove from library"
                          className="flex h-8 w-8 items-center justify-center rounded-xl text-muted/55 transition-colors hover:bg-coral/10 hover:text-coral"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          <p className="mt-4 text-center text-[11px] text-muted/60">
            {entries.length} {entries.length === 1 ? 'title' : 'titles'} on this mixed shelf · AniList + MyAnimeList ·
            saved locally until cloud sync is connected
          </p>
        </>
      )}

      {entries.length === 0 && (
        <div className="relative mt-6 overflow-hidden rounded-[28px] border border-line bg-ink px-6 py-14 text-center">
          <div className="grain pointer-events-none absolute inset-0 opacity-70" />
          <div className="relative mx-auto flex max-w-[440px] flex-col items-center">
            <div className="relative h-[92px] w-[104px]">
              <div className="absolute left-0 top-2 h-[74px] w-[54px] -rotate-[9deg] rounded-xl border border-black/15 bg-gradient-to-br from-mint to-[#62cfae] shadow-lg" />
              <div className="absolute right-0 top-0 h-[80px] w-[58px] rotate-[8deg] rounded-xl border border-black/15 bg-gradient-to-br from-lilac to-[#b39cff] shadow-lg" />
              <div className="absolute bottom-0 left-1/2 flex h-[52px] w-[52px] -translate-x-1/2 items-center justify-center rounded-2xl border border-line bg-ink text-paper shadow-xl">
                <LibraryIcon size={23} />
              </div>
            </div>
            <h2 className="mt-5 text-[24px] font-bold leading-tight tracking-[-0.035em] text-paper">
              Your shelf is waiting.
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
              Search AniList and add your first anime or manga, or bring your MyAnimeList list in from the button above.
              Everything you track lands here — status, score, progress, notes and favourites.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="btn btn-primary mt-5 h-10 px-5 text-[13px]"
            >
              <Compass size={15} />
              Open Discover
            </button>
            <button type="button" onClick={() => setMalOpen(true)} className="btn btn-ghost mt-2.5 h-9 px-4 text-[12px]">
              <Upload size={13} />
              Import from MyAnimeList instead
            </button>
            <p className="mt-4 text-[11px] text-muted/55">
              Preview shelf · saved on this PC until Supabase is connected
            </p>
          </div>
        </div>
      )}
      {malOpen && <MalImportModal onClose={() => setMalOpen(false)} />}
    </div>
  )
}
