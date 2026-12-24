import type {
  EntryStatus,
  LibraryEntry,
  Media,
  MediaFormat,
  MediaSeason,
  MediaSource,
  MediaStatus,
  MediaType
} from '@shared/types'

export const LIBRARY_STATUSES: EntryStatus[] = [
  'CURRENT',
  'PLANNING',
  'COMPLETED',
  'REPEATING',
  'PAUSED',
  'DROPPED'
]

const STATUS_LABELS: Record<MediaType, Record<EntryStatus, string>> = {
  ANIME: {
    CURRENT: 'Watching',
    PLANNING: 'Planning',
    COMPLETED: 'Completed',
    REPEATING: 'Rewatching',
    PAUSED: 'Paused',
    DROPPED: 'Dropped'
  },
  MANGA: {
    CURRENT: 'Reading',
    PLANNING: 'Planning',
    COMPLETED: 'Completed',
    REPEATING: 'Rereading',
    PAUSED: 'Paused',
    DROPPED: 'Dropped'
  }
}

export const STATUS_TONES: Record<EntryStatus, { pill: string; dot: string }> = {
  CURRENT: { pill: 'bg-lilac/15 text-lilac border-lilac/25', dot: 'bg-lilac' },
  PLANNING: { pill: 'bg-sky/10 text-sky border-sky/25', dot: 'bg-sky' },
  COMPLETED: { pill: 'bg-mint/10 text-mint border-mint/25', dot: 'bg-mint' },
  REPEATING: { pill: 'bg-gold/10 text-gold border-gold/25', dot: 'bg-gold' },
  PAUSED: { pill: 'bg-[#ffb86b]/10 text-[#ffb86b] border-[#ffb86b]/25', dot: 'bg-[#ffb86b]' },
  DROPPED: { pill: 'bg-coral/10 text-coral border-coral/25', dot: 'bg-coral' }
}

export function entryStatusLabel(status: EntryStatus, type: MediaType): string {
  return STATUS_LABELS[type][status]
}

export function entryStatusOptions(type: MediaType): Array<{ value: EntryStatus; label: string }> {
  return LIBRARY_STATUSES.map((status) => ({ value: status, label: entryStatusLabel(status, type) }))
}

export function mediaKey(media: Pick<Media, 'id' | 'type'>): string {
  return `${media.type}:${media.id}`
}

export function titleOf(media: Media): string {
  return (
    media.title.english?.trim() ||
    media.title.userPreferred?.trim() ||
    media.title.romaji?.trim() ||
    media.title.native?.trim() ||
    'Untitled'
  )
}

export function altTitleOf(media: Media): string | null {
  const main = titleOf(media)
  const candidates = [media.title.romaji, media.title.native, media.title.userPreferred]
  for (const candidate of candidates) {
    const value = candidate?.trim()
    if (value && value.toLowerCase() !== main.toLowerCase()) return value
  }
  return null
}

export function coverUrl(media: Media, size: 'large' | 'medium' | 'extraLarge' = 'large'): string | null {
  const cover = media.coverImage
  if (!cover) return null
  if (size === 'extraLarge') return cover.extraLarge || cover.large || cover.medium
  if (size === 'medium') return cover.medium || cover.large || cover.extraLarge
  return cover.large || cover.extraLarge || cover.medium
}

export function accentColor(media: Media): string {
  return media.coverImage?.color || '#17171b'
}

const FORMAT_LABELS: Record<MediaFormat, string> = {
  TV: 'TV Series',
  TV_SHORT: 'TV Short',
  MOVIE: 'Movie',
  SPECIAL: 'Special',
  OVA: 'OVA',
  ONA: 'ONA',
  MUSIC: 'Music Video',
  MANGA: 'Manga',
  NOVEL: 'Novel',
  ONE_SHOT: 'One-shot'
}

const FORMAT_SHORT: Record<MediaFormat, string> = {
  TV: 'TV',
  TV_SHORT: 'TV Short',
  MOVIE: 'Movie',
  SPECIAL: 'Special',
  OVA: 'OVA',
  ONA: 'ONA',
  MUSIC: 'Music',
  MANGA: 'Manga',
  NOVEL: 'Novel',
  ONE_SHOT: 'One-shot'
}

export function formatLabel(format: MediaFormat | null): string {
  return format ? FORMAT_LABELS[format] : 'Unknown format'
}

export function formatShort(format: MediaFormat | null): string {
  return format ? FORMAT_SHORT[format] : '—'
}

const MEDIA_STATUS_LABELS: Record<MediaStatus, string> = {
  FINISHED: 'Finished',
  RELEASING: 'Releasing',
  NOT_YET_RELEASED: 'Upcoming',
  CANCELLED: 'Cancelled',
  HIATUS: 'On hiatus'
}

export function mediaStatusLabel(status: MediaStatus | null): string {
  return status ? MEDIA_STATUS_LABELS[status] : 'Unknown'
}

const SEASON_LABELS: Record<MediaSeason, string> = {
  WINTER: 'Winter',
  SPRING: 'Spring',
  SUMMER: 'Summer',
  FALL: 'Fall'
}

export function seasonLabel(season: MediaSeason | null): string {
  return season ? SEASON_LABELS[season] : ''
}

const SOURCE_LABELS: Record<MediaSource, string> = {
  ORIGINAL: 'Original',
  MANGA: 'Manga',
  LIGHT_NOVEL: 'Light novel',
  VISUAL_NOVEL: 'Visual novel',
  VIDEO_GAME: 'Video game',
  OTHER: 'Other',
  NOVEL: 'Novel',
  DOUJINSHI: 'Doujinshi',
  ANIME: 'Anime',
  WEB_NOVEL: 'Web novel',
  LIVE_ACTION: 'Live action',
  GAME: 'Game',
  COMIC: 'Comic',
  MULTIMEDIA_PROJECT: 'Multimedia project',
  PICTURE_BOOK: 'Picture book'
}

export function sourceLabel(source: MediaSource | null): string {
  return source ? SOURCE_LABELS[source] : 'Unknown'
}

const COUNTRY_LABELS: Record<string, string> = {
  JP: 'Japan',
  KR: 'South Korea',
  CN: 'China',
  TW: 'Taiwan',
  US: 'United States'
}

export function countryLabel(code: string | null): string {
  if (!code) return 'Unknown'
  return COUNTRY_LABELS[code] ?? code
}

export function mediaYear(media: Media): number | null {
  return media.seasonYear ?? media.startDate?.year ?? null
}

export function mediaMeta(media: Media): string {
  const bits: string[] = []
  if (media.format) bits.push(formatShort(media.format))
  const year = media.seasonYear ?? media.startDate?.year
  if (year) bits.push(String(year))
  if (media.type === 'ANIME') {
    if (media.episodes) bits.push(`${media.episodes} eps`)
  } else if (media.chapters) {
    bits.push(`${media.chapters} ch`)
  } else if (media.volumes) {
    bits.push(`${media.volumes} vols`)
  }
  return bits.join(' · ')
}

export function compactNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export function scoreOutOfTen(score: number | null | undefined): string {
  if (typeof score !== 'number' || !Number.isFinite(score)) return '—'
  return (score / 10).toFixed(1)
}

export function totalUnitsFor(media: Media): number | null {
  return media.type === 'ANIME' ? media.episodes : media.chapters
}

export function unitName(type: MediaType, plural = false): string {
  if (type === 'ANIME') return plural ? 'episodes' : 'episode'
  return plural ? 'chapters' : 'chapter'
}

export function unitShort(type: MediaType): string {
  return type === 'ANIME' ? 'ep' : 'ch'
}

export function progressLabel(entry: LibraryEntry): string {
  const total = totalUnitsFor(entry.media)
  return `${entry.progress} / ${total ?? '—'} ${unitShort(entry.media.type)}`
}

export function progressPercent(entry: LibraryEntry): number {
  const total = totalUnitsFor(entry.media)
  if (!total || total <= 0) return entry.progress > 0 ? 100 : 0
  return Math.min(100, Math.round((entry.progress / total) * 100))
}

export function scoreText(score: number | null): string {
  return typeof score === 'number' && Number.isFinite(score) ? score.toFixed(1) : '—'
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'N'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function sanitizeDescription(text: string | null): string {
  if (!text) return ''
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function airingInfo(media: Media): string | null {
  const next = media.nextAiringEpisode
  if (!next) return null
  return `Ep ${next.episode} airing soon`
}

export function formatJoined(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(timestamp)
  } catch {
    return ''
  }
}
