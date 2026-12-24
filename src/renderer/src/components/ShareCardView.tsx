import { BookOpen, PlayCircle, Star } from 'lucide-react'
import type { ShareCard } from '@shared/types'
import { accentColor, coverUrl, formatShort, mediaYear, titleOf, unitName } from '../lib/format'

export function shareCardLabel(card: ShareCard): string {
  if (card.kind === 'episode') {
    return `${card.episode ? `${unitName(card.media.type, false)} ` : ''}${card.episode ?? ''}`.trim() || 'Episode'
  }
  if (card.kind === 'review') return 'Review'
  return card.media.type === 'ANIME' ? 'Anime' : 'Manga'
}

/** The compact media / episode / review card shared into chat. */
export function ShareCardView({ card, onOpenMedia }: { card: ShareCard; onOpenMedia?: (media: ShareCard['media']) => void }) {
  const { media } = card
  const title = titleOf(media)
  const cover = coverUrl(media, 'medium')
  const year = mediaYear(media)
  const unit = unitName(media.type)
  const kindLabel =
    card.kind === 'episode'
      ? card.episode
        ? `${unit.charAt(0).toUpperCase() + unit.slice(1)} ${card.episode}`
        : 'Episode'
      : card.kind === 'review'
        ? 'Review'
        : 'Shared title'
  const Icon = card.kind === 'review' ? Star : card.kind === 'episode' ? PlayCircle : BookOpen

  const inner = (
    <>
      <div className="flex items-start gap-3">
        <div
          className="h-[62px] w-[44px] shrink-0 overflow-hidden rounded-[9px] border border-white/10"
          style={{ backgroundColor: accentColor(media) }}
        >
          {cover ? (
            <img src={cover} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[15px] font-black text-white/25">
              {title.slice(0, 1)}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.13em] text-lilac">
            <Icon size={11} />
            {kindLabel}
          </div>
          <div className="mt-1 line-clamp-2 text-[12.5px] font-bold leading-snug text-paper">{title}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-medium text-muted">
            {media.format && <span>{formatShort(media.format)}</span>}
            {year && <span>{year}</span>}
            {card.kind === 'episode' && card.episode && (
              <span className="font-bold text-mint">
                {unit} {card.episode}
                {media.type === 'ANIME' && media.episodes ? ` / ${media.episodes}` : media.type === 'MANGA' && media.chapters ? ` / ${media.chapters}` : ''}
              </span>
            )}
            {card.kind === 'review' && (
              <span className="font-bold text-gold">
                {card.score !== null && card.score !== undefined ? `Scored ${card.score.toFixed(1)} / 10` : 'No score'}
              </span>
            )}
          </div>
        </div>
        {onOpenMedia && (
          <span className="mt-0.5 shrink-0 rounded-full border border-line bg-panel/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-muted/70">
            Open
          </span>
        )}
      </div>
      {card.note && (
        <div className="mt-2.5 rounded-xl border border-line/70 bg-panel/55 px-3 py-2 text-[11.5px] leading-relaxed text-paper/80">
          {card.kind === 'review' && <span className="mr-1 text-gold">“</span>}
          {card.note}
          {card.kind === 'review' && <span className="ml-1 text-gold">”</span>}
        </div>
      )}
    </>
  )

  const shell = 'block w-full rounded-2xl border border-line/80 bg-ink/80 p-2.5 text-left transition-colors'
  if (!onOpenMedia) return <div className={shell}>{inner}</div>
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onOpenMedia(media)
      }}
      title={`Open ${title}`}
      className={`${shell} hover:border-lilac/35 hover:bg-ink`}
    >
      {inner}
    </button>
  )
}
