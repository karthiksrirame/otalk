import { useEffect, useState } from 'react'
import { Check, Plus, Star } from 'lucide-react'
import type { Media } from '@shared/types'
import { accentColor, coverUrl, formatShort, mediaMeta, scoreOutOfTen, titleOf } from '../lib/format'

interface MediaCardProps {
  media: Media
  inLibrary: boolean
  onOpen: () => void
  onQuickAdd: () => void
  index?: number
}

export function MediaCard({ media, inLibrary, onOpen, onQuickAdd, index = 0 }: MediaCardProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const cover = coverUrl(media, 'large')
  const color = accentColor(media)
  const title = titleOf(media)
  const meta = mediaMeta(media)

  useEffect(() => {
    setImgFailed(false)
  }, [media.id])

  return (
    <article
      className="group animate-rise min-w-0"
      style={{ animationDelay: `${Math.min(index, 18) * 22}ms` }}
    >
      <div
        className="poster-shadow relative aspect-[2/3] overflow-hidden rounded-[18px] border border-white/[0.06] transition-colors duration-300 group-hover:border-lilac/25"
        style={{ backgroundColor: color }}
      >
        {cover && !imgFailed ? (
          <img
            src={cover}
            alt=""
            draggable={false}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="pointer-events-none h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.045]"
          />
        ) : (
          <div className="pointer-events-none flex h-full w-full items-center justify-center bg-gradient-to-br from-panel-2 to-void">
            <span className="text-[52px] font-black text-white/15">{title.slice(0, 1)}</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />

        {media.format && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full border border-white/10 bg-black/55 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-paper backdrop-blur-md">
            {formatShort(media.format)}
          </span>
        )}

        {media.averageScore != null && (
          <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/55 px-2 py-0.5 text-[10px] font-bold text-paper backdrop-blur-md">
            <Star size={9.5} className="fill-gold text-gold" />
            {scoreOutOfTen(media.averageScore)}
          </span>
        )}

        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open details for ${title}`}
          className="absolute inset-0 z-10 rounded-[18px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lilac focus-visible:ring-offset-2 focus-visible:ring-offset-void"
        />

        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onQuickAdd()
          }}
          title={inLibrary ? 'In your library — open to edit' : 'Add to library'}
          aria-label={inLibrary ? `${title} is in your library` : `Add ${title} to library`}
          className={`absolute bottom-2.5 right-2.5 z-20 flex h-9 w-9 items-center justify-center rounded-full border shadow-[0_8px_22px_-6px_rgba(0,0,0,0.8)] transition-all duration-200 ${
            inLibrary
              ? 'border-mint/60 bg-mint text-void'
              : 'border-lilac/60 bg-lilac text-void opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
          } hover:scale-105 active:scale-95`}
        >
          {inLibrary ? <Check size={17} strokeWidth={2.8} /> : <Plus size={18} strokeWidth={2.6} />}
        </button>
      </div>

      <button type="button" onClick={onOpen} className="mt-2.5 block w-full text-left">
        <h3 className="line-clamp-2 text-[13.5px] font-semibold leading-snug text-paper transition-colors duration-200 group-hover:text-lilac">
          {title}
        </h3>
        <p className="mt-1 truncate text-[11.5px] text-muted/85">{meta || '—'}</p>
      </button>
    </article>
  )
}

export function MediaCardSkeleton() {
  return (
    <div className="min-w-0">
      <div className="skeleton aspect-[2/3] rounded-[18px]" />
      <div className="skeleton mt-3 h-3.5 w-11/12 rounded-full" />
      <div className="skeleton mt-2 h-3 w-1/2 rounded-full" />
    </div>
  )
}
