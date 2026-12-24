import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ExternalLink,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Send,
  Share2,
  Star,
  Trash2,
  X
} from 'lucide-react'
import type { EntryStatus, Media, ShareCard } from '@shared/types'
import { useLibrary } from '../lib/library'
import { useRelay } from '../lib/relay'
import { useToast } from './Toast'
import { ShareCardView } from './ShareCardView'
import { SourceBadges } from './SourceBadges'
import {
  accentColor,
  airingInfo,
  altTitleOf,
  compactNumber,
  countryLabel,
  coverUrl,
  entryStatusLabel,
  entryStatusOptions,
  formatLabel,
  mediaKey,
  mediaStatusLabel,
  mediaYear,
  sanitizeDescription,
  scoreOutOfTen,
  seasonLabel,
  sourceLabel,
  titleOf,
  totalUnitsFor,
  unitName
} from '../lib/format'

interface MediaDetailModalProps {
  media: Media | null
  onClose: () => void
}

export function MediaDetailModal({ media, onClose }: MediaDetailModalProps) {
  if (!media) return null
  return <DetailInner key={mediaKey(media)} media={media} onClose={onClose} />
}

function DetailInner({ media, onClose }: { media: Media; onClose: () => void }) {
  const { getEntry, addEntry, updateEntry, removeEntry } = useLibrary()
  const relay = useRelay()
  const { notify } = useToast()

  const key = mediaKey(media)
  const entry = getEntry(key)

  const [status, setStatus] = useState<EntryStatus>(entry?.status ?? 'CURRENT')
  const [score, setScore] = useState(entry?.score != null ? String(entry.score) : '')
  const [progress, setProgress] = useState(String(entry?.progress ?? 0))
  const [favorite, setFavorite] = useState(entry?.favorite ?? false)
  const [notes, setNotes] = useState(entry?.notes ?? '')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [coverFailed, setCoverFailed] = useState(false)

  const [shareOpen, setShareOpen] = useState(false)
  const [shareKind, setShareKind] = useState<'media' | 'episode' | 'review'>('media')
  const [shareEpisode, setShareEpisode] = useState('1')
  const [shareScore, setShareScore] = useState('')
  const [shareNote, setShareNote] = useState('')
  const [shareTarget, setShareTarget] = useState('clubhouse')
  const [shareError, setShareError] = useState<string | null>(null)

  const modalRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  const title = titleOf(media)
  const altTitle = altTitleOf(media)
  const total = totalUnitsFor(media)
  const unit = unitName(media.type)
  const units = unitName(media.type, true)
  const year = mediaYear(media)
  const cover = coverUrl(media, 'extraLarge')
  const color = accentColor(media)
  const description = sanitizeDescription(media.description)
  const facts = useMemo(() => {
    const rows: Array<{ label: string; value: string }> = []
    rows.push({ label: 'Airing status', value: mediaStatusLabel(media.status) })
    if (media.type === 'ANIME') {
      if (media.episodes) rows.push({ label: 'Episodes', value: String(media.episodes) })
      if (media.duration) rows.push({ label: 'Runtime', value: `${media.duration} min` })
    } else {
      if (media.chapters) rows.push({ label: 'Chapters', value: String(media.chapters) })
      if (media.volumes) rows.push({ label: 'Volumes', value: String(media.volumes) })
    }
    if (media.studios.length > 0) {
      rows.push({ label: 'Studio', value: media.studios.slice(0, 2).map((studio) => studio.name).join(', ') })
    }
    if (media.source) rows.push({ label: 'Source', value: sourceLabel(media.source) })
    if (media.countryOfOrigin) rows.push({ label: 'Origin', value: countryLabel(media.countryOfOrigin) })
    const airing = airingInfo(media)
    if (airing) rows.push({ label: 'Next up', value: airing })
    return rows
  }, [media])

  useEffect(() => {
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const visibleTags = useMemo(
    () =>
      media.tags
        .filter((tag) => !tag.isMediaSpoiler)
        .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
        .slice(0, 8),
    [media.tags]
  )

  function stepProgress(delta: number): void {
    const current = Number.parseInt(progress || '0', 10)
    const base = Number.isFinite(current) ? current : 0
    let next = Math.max(0, base + delta)
    if (total !== null) next = Math.min(total, next)
    setProgress(String(next))
    if (delta > 0) {
      if (status === 'PLANNING' && next > 0) setStatus('CURRENT')
      if (total !== null && next >= total && status !== 'COMPLETED') setStatus('COMPLETED')
    }
    if (fieldError) setFieldError(null)
  }

  function handleProgressInput(value: string): void {
    const digits = value.replace(/\D+/g, '').slice(0, 5)
    setProgress(digits)
    if (fieldError) setFieldError(null)
  }

  function handleScoreInput(value: string): void {
    const normalized = value.replace(',', '.').replace(/[^\d.]/g, '')
    if (normalized === '' || /^\d{0,2}(\.\d{0,2})?$/.test(normalized)) {
      setScore(normalized)
      if (fieldError) setFieldError(null)
    }
  }

  function handleSave(): void {
    let parsedScore: number | null = null
    if (score.trim() !== '') {
      const value = Number(score)
      if (!Number.isFinite(value) || value < 0 || value > 10) {
        setFieldError('Score has to be between 0 and 10.')
        return
      }
      parsedScore = Math.round(value * 10) / 10
    }

    const rawProgress = progress.trim() === '' ? 0 : Number(progress)
    if (!Number.isFinite(rawProgress) || rawProgress < 0) {
      setFieldError('Progress has to be 0 or more.')
      return
    }
    let cleanProgress = Math.floor(rawProgress)
    if (total !== null && cleanProgress > total) {
      cleanProgress = total
      setProgress(String(cleanProgress))
    }

    const patch = {
      status,
      score: parsedScore,
      progress: cleanProgress,
      favorite,
      notes: notes.trim()
    }

    if (entry) {
      updateEntry(key, patch)
      notify('Changes saved to your log')
    } else {
      addEntry(media, patch)
      notify(`Added to your library · ${entryStatusLabel(status, media.type)}`)
    }
    setFieldError(null)
    setConfirmRemove(false)
  }

  function handleRemove(): void {
    if (!entry) return
    if (!confirmRemove) {
      setConfirmRemove(true)
      return
    }
    removeEntry(key)
    setConfirmRemove(false)
    notify(`Removed ${title} from your library`, 'info')
  }

  // ---- Share sheet (title / episode / review → clubhouse or a DM) ----------
  const chatMembers = relay.members.filter((member) => member.id !== relay.myId)
  const kindLabel = media.type === 'ANIME' ? 'Episode' : 'Chapter'

  const parsedShareEpisode = (() => {
    const value = Math.trunc(Number(shareEpisode))
    if (!Number.isFinite(value) || value < 1) return null
    if (total !== null && value > total) return null
    return value
  })()

  const parsedShareScore = (() => {
    if (shareScore.trim() === '') return null
    const value = Number(shareScore)
    if (!Number.isFinite(value) || value < 0 || value > 10) return undefined
    return Math.round(value * 10) / 10
  })()

  const sharePreview: ShareCard = {
    kind: shareKind,
    media,
    episode: shareKind === 'episode' ? parsedShareEpisode : null,
    score: shareKind === 'review' && typeof parsedShareScore === 'number' ? parsedShareScore : null,
    note: shareNote.trim() || null
  }

  function toggleShare(): void {
    if (shareOpen) {
      setShareOpen(false)
      setShareError(null)
      return
    }
    setShareKind('media')
    setShareEpisode(entry && entry.progress > 0 ? String(entry.progress) : '1')
    const validLiveScore = score.trim() !== '' && Number.isFinite(Number(score)) && Number(score) >= 0 && Number(score) <= 10
    setShareScore(entry?.score != null ? String(entry.score) : validLiveScore ? score.trim() : '')
    setShareNote('')
    setShareTarget('clubhouse')
    setShareError(null)
    setShareOpen(true)
  }

  function handleSendShare(): void {
    if (relay.phase !== 'online') {
      setShareError('Connect to the clubhouse in Messages first, then share from here.')
      return
    }
    let to: string | null = null
    let targetName = 'the clubhouse'
    if (shareTarget !== 'clubhouse') {
      const member = chatMembers.find((candidate) => candidate.id === shareTarget)
      if (!member) {
        setShareError('That friend just went offline. Pick someone online or send it to the clubhouse.')
        return
      }
      to = member.id
      targetName = member.name
    }

    let episode: number | null = null
    if (shareKind === 'episode') {
      if (parsedShareEpisode === null) {
        setShareError(
          total !== null
            ? `Pick a ${unit} between 1 and ${total}.`
            : `Pick a valid ${unit} number (1 or more).`
        )
        return
      }
      episode = parsedShareEpisode
    }

    let reviewScore: number | null = null
    if (shareKind === 'review') {
      if (parsedShareScore === undefined) {
        setShareError('Review score has to be between 0 and 10.')
        return
      }
      reviewScore = parsedShareScore
      if (reviewScore === null && !shareNote.trim()) {
        setShareError('Add a score, a few words, or both for your review.')
        return
      }
    }

    const card: ShareCard = {
      kind: shareKind,
      media,
      episode,
      score: reviewScore,
      note: shareNote.trim().slice(0, 600) || null
    }
    const sent = relay.sendCard(card, to)
    if (!sent) {
      setShareError('Not connected to the clubhouse relay. Reconnect in Messages and try again.')
      return
    }
    notify(
      shareKind === 'review'
        ? `Review sent to ${targetName}`
        : shareKind === 'episode'
          ? `${kindLabel} ${episode} sent to ${targetName}`
          : `“${title}” sent to ${targetName}`
    )
    setShareOpen(false)
    setShareError(null)
  }

  return (
    <div
      className="animate-fade fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-black/70 px-6 pb-5 pt-11 backdrop-blur-[6px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="media-modal-title"
        className="animate-modal-in relative flex max-h-[calc(100vh-68px)] w-full max-w-[980px] flex-col overflow-hidden rounded-[28px] border border-line bg-ink shadow-[0_46px_120px_-24px_rgba(0,0,0,0.95)]"
      >
        {/* Banner */}
        <div className="relative h-[112px] shrink-0 overflow-hidden" style={{ backgroundColor: color }}>
          {media.bannerImage && (
            <img
              src={media.bannerImage}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none h-full w-full object-cover opacity-80"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          )}
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: `linear-gradient(120deg, ${color}55 0%, rgba(7,7,8,0.55) 46%, #070708 100%)` }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-transparent" />

          <div className="absolute bottom-4 left-6 right-16">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] font-bold uppercase tracking-[0.15em] text-lilac">
              <span>{formatLabel(media.format)}</span>
              {year && (
                <>
                  <span className="text-muted/50">·</span>
                  <span className="text-paper/70">
                    {media.type === 'ANIME' && media.season ? `${seasonLabel(media.season)} ${year}` : year}
                  </span>
                </>
              )}
              <span className="text-muted/50">·</span>
              <span className="text-paper/60">{mediaStatusLabel(media.status)}</span>
              {media.countryOfOrigin && media.countryOfOrigin !== 'JP' && (
                <>
                  <span className="text-muted/50">·</span>
                  <span className="text-paper/60">{countryLabel(media.countryOfOrigin)}</span>
                </>
              )}
            </div>
            <h2
              id="media-modal-title"
              className="mt-2 line-clamp-2 max-w-[700px] text-[29px] font-bold leading-[1.04] tracking-[-0.035em] text-paper"
            >
              {title}
            </h2>
          </div>

          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="icon-btn absolute right-4 top-4 border border-white/10 bg-black/45 text-paper backdrop-blur-md hover:bg-black/70 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="soft-scrollbar grid min-h-0 flex-1 grid-cols-[164px_minmax(0,1fr)_284px] gap-6 overflow-y-auto px-5 pb-5 pt-4">
          {/* Left: cover + facts */}
          <div className="min-w-0">
            <div
              className="poster-shadow relative aspect-[2/3] overflow-hidden rounded-2xl border border-line"
              style={{ backgroundColor: color }}
            >
              {cover && !coverFailed ? (
                <img
                  src={cover}
                  alt={`Cover for ${title}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                  onError={() => setCoverFailed(true)}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-panel-2 to-void">
                  <span className="text-[62px] font-black text-white/15">{title.slice(0, 1)}</span>
                </div>
              )}
            </div>

            <dl className="mt-4 space-y-2.5">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted/65">{fact.label}</dt>
                  <dd className="mt-0.5 text-[12px] font-semibold leading-snug text-paper/85">{fact.value}</dd>
                </div>
              ))}
            </dl>

            {media.siteUrl && (
              <a
                href={media.siteUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-ghost mt-4 h-8 w-full px-3 text-[11.5px]"
              >
                View on {media.siteUrl.includes('myanimelist.net') ? 'MyAnimeList' : 'AniList'}
                <ExternalLink size={12} />
              </a>
            )}
          </div>

          {/* Middle: synopsis */}
          <div className="min-w-0">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-line bg-panel/70 px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted/70">
                  <Star size={10} className="fill-gold text-gold" />
                  Score
                </div>
                <div className="mt-1 text-[18px] font-bold leading-none text-paper">
                  {scoreOutOfTen(media.averageScore)}
                  {media.averageScore != null && <span className="ml-1 text-[10px] font-semibold text-muted">/ 10</span>}
                </div>
              </div>
              <div className="rounded-xl border border-line bg-panel/70 px-3 py-2.5">
                <div className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted/70">Members</div>
                <div className="mt-1 text-[18px] font-bold leading-none text-paper">{compactNumber(media.popularity)}</div>
              </div>
              <div className="rounded-xl border border-line bg-panel/70 px-3 py-2.5">
                <div className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted/70">Favourites</div>
                <div className="mt-1 text-[18px] font-bold leading-none text-paper">{compactNumber(media.favourites)}</div>
              </div>
            </div>

            {altTitle && <p className="mt-4 text-[12px] font-semibold text-lilac/80">{altTitle}</p>}

            <div className="mt-2">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted/65">Synopsis</h3>
              <p className="mt-2 whitespace-pre-line text-[13px] leading-[1.72] text-paper/78">
                {description || 'No synopsis has been added for this title yet.'}
              </p>
            </div>

            {media.genres.length > 0 && (
              <div className="mt-5">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted/65">Genres</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {media.genres.map((genre) => (
                    <span
                      key={genre}
                      className="rounded-full border border-lilac/15 bg-lilac/[0.07] px-2.5 py-1 text-[11px] font-semibold text-lilac/90"
                    >
                      {genre}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {visibleTags.length > 0 && (
              <div className="mt-4">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted/65">Themes</h3>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
                  {visibleTags.map((tag) => (
                    <span key={tag.id} className="text-[11.5px] font-medium text-muted">
                      {tag.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: tracker */}
          <div className="h-fit rounded-2xl border border-line bg-panel p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-bold text-paper">Your log</h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em] ${
                  entry ? 'bg-mint/10 text-mint' : 'bg-white/[0.04] text-muted/70'
                }`}
              >
                {entry ? 'In library' : 'Not added'}
              </span>
            </div>

            {entry && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-panel-2/50 px-2.5 py-1.5">
                <span className="text-[9.5px] font-bold uppercase tracking-[0.11em] text-muted/60">Sources</span>
                <SourceBadges sources={entry.sources} />
              </div>
            )}

            {/* Share sheet: send the title, a specific episode/chapter, or a review into chat */}
            <div className="mt-3 border-t border-line/70 pt-3">
              <button
                type="button"
                onClick={toggleShare}
                aria-expanded={shareOpen}
                className="btn btn-soft h-9 w-full rounded-xl px-3 text-[12.5px]"
              >
                <Share2 size={14} />
                {shareOpen ? 'Close share sheet' : 'Share / Send to chat'}
              </button>

              {shareOpen && (
                <div className="mt-2.5 rounded-2xl border border-line bg-panel-2/55 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-paper">
                      <MessageCircle size={13} className="text-lilac" />
                      Send to chat
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.1em] ${
                        relay.phase === 'online' ? 'text-mint' : 'text-gold'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${relay.phase === 'online' ? 'bg-mint' : 'bg-gold'}`} />
                      {relay.phase === 'online' ? 'Relay live' : 'Relay offline'}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl border border-line bg-ink/70 p-1" role="group" aria-label="What to share">
                    {(
                      [
                        ['media', 'Title'],
                        ['episode', kindLabel],
                        ['review', 'Review']
                      ] as Array<[typeof shareKind, string]>
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => {
                          setShareKind(value)
                          setShareError(null)
                          if (value === 'review' && !shareScore) {
                            const valid = score.trim() !== '' && Number.isFinite(Number(score)) && Number(score) >= 0 && Number(score) <= 10
                            if (valid) setShareScore(score.trim())
                          }
                        }}
                        aria-pressed={shareKind === value}
                        className={`h-7 rounded-lg text-[11px] font-bold transition-colors ${
                          shareKind === value ? 'bg-lilac text-void' : 'text-muted hover:text-paper'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {shareKind === 'episode' && (
                    <div className="mt-2.5">
                      <label htmlFor="share-episode" className="mb-1 block text-[10px] font-bold uppercase tracking-[0.11em] text-muted/70">
                        {kindLabel} number {total !== null ? `· 1–${total}` : ''}
                      </label>
                      <input
                        id="share-episode"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={shareEpisode}
                        onChange={(event) => {
                          setShareEpisode(event.target.value.replace(/\D+/g, '').slice(0, 5))
                          if (shareError) setShareError(null)
                        }}
                        placeholder="12"
                        className="field h-[36px] px-3 text-[13px] font-semibold"
                      />
                    </div>
                  )}

                  {shareKind === 'review' && (
                    <div className="mt-2.5">
                      <label htmlFor="share-score" className="mb-1 block text-[10px] font-bold uppercase tracking-[0.11em] text-muted/70">
                        Score · optional
                      </label>
                      <input
                        id="share-score"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={shareScore}
                        onChange={(event) => {
                          const raw = event.target.value.replace(',', '.').replace(/[^\d.]/g, '')
                          setShareScore(raw.slice(0, 4))
                          if (shareError) setShareError(null)
                        }}
                        placeholder="8.5"
                        className="field h-[36px] px-3 text-[13px] font-semibold"
                      />
                    </div>
                  )}

                  <div className="mt-2.5">
                    <label htmlFor="share-note" className="mb-1 block text-[10px] font-bold uppercase tracking-[0.11em] text-muted/70">
                      {shareKind === 'review' ? 'Your take' : 'Add a note · optional'}
                    </label>
                    <textarea
                      id="share-note"
                      rows={2}
                      maxLength={600}
                      value={shareNote}
                      onChange={(event) => {
                        setShareNote(event.target.value)
                        if (shareError) setShareError(null)
                      }}
                      placeholder={
                        shareKind === 'review'
                          ? 'No spoilers — just what worked for you…'
                          : shareKind === 'episode'
                            ? `Why ${kindLabel.toLowerCase()} ${shareEpisode || '…'} is worth it…`
                            : 'One line to go with it…'
                      }
                      className="field min-h-[58px] resize-none px-3 py-2 text-[12px] leading-relaxed"
                    />
                    {shareKind === 'review' && (
                      <div className="mt-0.5 text-right text-[9.5px] font-medium text-muted/45">{shareNote.length} / 600</div>
                    )}
                  </div>

                  <div className="mt-2">
                    <div className="mb-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted/55">Preview</div>
                    <ShareCardView card={sharePreview} />
                  </div>

                  <div className="mt-2.5">
                    <label htmlFor="share-target" className="mb-1 block text-[10px] font-bold uppercase tracking-[0.11em] text-muted/70">
                      Send to
                    </label>
                    <div className="relative">
                      <select
                        id="share-target"
                        value={shareTarget}
                        onChange={(event) => {
                          setShareTarget(event.target.value)
                          if (shareError) setShareError(null)
                        }}
                        disabled={relay.phase !== 'online'}
                        className="field h-[36px] cursor-pointer appearance-none pr-8 text-[12px] font-semibold disabled:opacity-50"
                      >
                        <option value="clubhouse">Clubhouse · everyone online</option>
                        {chatMembers.map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.name} · private thread
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
                    </div>
                  </div>

                  {shareError && (
                    <div role="alert" className="mt-2 flex items-start gap-1.5 rounded-xl border border-coral/25 bg-coral/[0.08] px-2.5 py-2 text-[11px] leading-relaxed text-[#ffb1a6]">
                      <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                      <span>{shareError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleSendShare}
                    disabled={relay.phase !== 'online'}
                    className="btn btn-primary mt-2.5 h-9 w-full rounded-xl text-[12.5px] disabled:opacity-45"
                  >
                    <Send size={13} />
                    {relay.phase === 'online'
                      ? shareTarget === 'clubhouse'
                        ? `Send to clubhouse`
                        : `Send to ${chatMembers.find((member) => member.id === shareTarget)?.name ?? 'member'}`
                      : 'Connect in Messages to send'}
                  </button>
                  {relay.phase !== 'online' && (
                    <p className="mt-1.5 text-center text-[10px] leading-relaxed text-muted/55">
                      The share sheet is ready — it sends once you host or join a clubhouse relay.
                    </p>
                  )}
                </div>
              )}
            </div>
            <div className="mt-3">
              <label htmlFor="log-status" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted/75">
                Status
              </label>
              <div className="relative">
                <select
                  id="log-status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value as EntryStatus)}
                  className="field h-[38px] cursor-pointer appearance-none pr-9 text-[13.5px] font-semibold"
                >
                  {entryStatusOptions(media.type).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={15}
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted"
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-[92px_minmax(0,1fr)] gap-3">
              <div>
                <label htmlFor="log-score" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted/75">
                  Score
                </label>
                <input
                  id="log-score"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={score}
                  onChange={(event) => handleScoreInput(event.target.value)}
                  placeholder="—"
                  className="field h-[38px] px-3 text-center text-[14px] font-bold"
                />
              </div>
              <div>
                <label htmlFor="log-progress" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted/75">
                  {media.type === 'ANIME' ? 'Episodes watched' : 'Chapters read'}
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => stepProgress(-1)}
                    aria-label={`Remove one ${unit}`}
                    className="flex h-[38px] w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-panel-2 text-muted transition-colors hover:border-lilac/30 hover:text-paper"
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    id="log-progress"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={progress}
                    onChange={(event) => handleProgressInput(event.target.value)}
                    onBlur={() => {
                      if (progress.trim() === '') setProgress('0')
                    }}
                    className="field h-[38px] min-w-0 px-2 text-center text-[14px] font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => stepProgress(1)}
                    aria-label={`Add one ${unit}`}
                    className="flex h-[38px] w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-panel-2 text-muted transition-colors hover:border-lilac/30 hover:text-paper"
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>
            </div>
            <p className="mt-1.5 text-right text-[10.5px] font-medium text-muted/65">
              {total !== null ? `${progress || 0} of ${total} ${units}` : `${progress || 0} ${units} logged`}
            </p>

            <button
              type="button"
              onClick={() => setFavorite((value) => !value)}
              aria-pressed={favorite}
              className={`mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-xl border text-[12.5px] font-semibold transition-colors ${
                favorite
                  ? 'border-coral/35 bg-coral/10 text-coral'
                  : 'border-line bg-panel-2/60 text-muted hover:border-coral/25 hover:text-paper'
              }`}
            >
              <Heart size={15} className={favorite ? 'fill-coral text-coral' : ''} />
              {favorite ? 'In your favourites' : 'Add to favourites'}
            </button>

            <div className="mt-3">
              <label htmlFor="log-notes" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-muted/75">
                Notes
              </label>
              <textarea
                id="log-notes"
                rows={2}
                maxLength={800}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Episode 7 wrecked me…"
                className="field text-[13px]"
              />
            </div>

            {fieldError && (
              <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-coral/25 bg-coral/[0.08] px-3 py-2 text-[11.5px] leading-relaxed text-[#ffb1a6]">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                <span>{fieldError}</span>
              </div>
            )}

            <button type="button" onClick={handleSave} className="btn btn-primary mt-3 h-10 w-full rounded-xl text-[13.5px]">
              {entry ? (
                <>
                  <Check size={16} strokeWidth={2.6} />
                  Save changes
                </>
              ) : (
                <>
                  <Plus size={16} strokeWidth={2.6} />
                  Add to {entryStatusLabel(status, media.type)}
                </>
              )}
            </button>

            {entry &&
              (confirmRemove ? (
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(false)}
                    className="btn btn-soft h-8 flex-1 px-3 text-[12px]"
                  >
                    Keep it
                  </button>
                  <button type="button" onClick={handleRemove} className="btn btn-danger h-8 flex-1 px-3 text-[12px]">
                    <Trash2 size={13} />
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRemove}
                  className="btn btn-ghost mt-2 h-8 w-full px-3 text-[12px] hover:border-coral/30 hover:text-coral"
                >
                  <Trash2 size={13} />
                  Remove from library
                </button>
              ))}

          </div>
        </div>
      </div>
    </div>
  )
}
