import type { EntrySource } from '@shared/types'

const STYLES: Record<EntrySource, string> = {
  anilist: 'border-lilac/25 bg-lilac/10 text-lilac',
  mal: 'border-[#7aa2ff]/30 bg-[#7aa2ff]/10 text-[#9dbcff]'
}

/** Little "where this row lives" badges: AniList, MAL, or both on one mixed shelf. */
export function SourceBadges({ sources, className = '' }: { sources?: EntrySource[]; className?: string }) {
  const list: EntrySource[] = sources && sources.length > 0 ? sources : ['anilist']
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 ${className}`}>
      {list.map((source) => (
        <span
          key={source}
          title={source === 'mal' ? 'Synced with MyAnimeList' : 'Synced with AniList'}
          className={`rounded-full border px-1.5 py-[1px] text-[8.5px] font-extrabold uppercase leading-[14px] tracking-[0.08em] ${STYLES[source]}`}
        >
          {source === 'mal' ? 'MAL' : 'AniList'}
        </span>
      ))}
    </span>
  )
}
