import type {
  CountryCode,
  MediaFormat,
  MediaSeason,
  MediaSort,
  MediaSource,
  MediaStatus,
  MediaType
} from '@shared/types'

export const GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Crime',
  'Drama',
  'Ecchi',
  'Fantasy',
  'Horror',
  'Mahou Shoujo',
  'Mecha',
  'Music',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller'
]

export const ANIME_FORMATS: Array<{ value: MediaFormat; label: string }> = [
  { value: 'TV', label: 'TV' },
  { value: 'TV_SHORT', label: 'TV Short' },
  { value: 'MOVIE', label: 'Movie' },
  { value: 'SPECIAL', label: 'Special' },
  { value: 'OVA', label: 'OVA' },
  { value: 'ONA', label: 'ONA' },
  { value: 'MUSIC', label: 'Music' }
]

export const MANGA_FORMATS: Array<{ value: MediaFormat; label: string }> = [
  { value: 'MANGA', label: 'Manga' },
  { value: 'NOVEL', label: 'Novel' },
  { value: 'ONE_SHOT', label: 'One-shot' }
]

export const FORMAT_PLURAL_LABELS: Record<MediaType, string> = {
  ANIME: 'shows',
  MANGA: 'titles'
}

export const STATUS_OPTIONS: Array<{ value: MediaStatus; label: string }> = [
  { value: 'RELEASING', label: 'Releasing' },
  { value: 'FINISHED', label: 'Finished' },
  { value: 'NOT_YET_RELEASED', label: 'Upcoming' },
  { value: 'HIATUS', label: 'On hiatus' },
  { value: 'CANCELLED', label: 'Cancelled' }
]

export const SEASON_OPTIONS: Array<{ value: MediaSeason; label: string }> = [
  { value: 'WINTER', label: 'Winter' },
  { value: 'SPRING', label: 'Spring' },
  { value: 'SUMMER', label: 'Summer' },
  { value: 'FALL', label: 'Fall' }
]

export const SOURCE_OPTIONS: Array<{ value: MediaSource; label: string }> = [
  { value: 'ORIGINAL', label: 'Original' },
  { value: 'MANGA', label: 'Manga' },
  { value: 'LIGHT_NOVEL', label: 'Light novel' },
  { value: 'NOVEL', label: 'Novel' },
  { value: 'WEB_NOVEL', label: 'Web novel' },
  { value: 'VISUAL_NOVEL', label: 'Visual novel' },
  { value: 'VIDEO_GAME', label: 'Video game' },
  { value: 'ANIME', label: 'Anime' },
  { value: 'LIVE_ACTION', label: 'Live action' },
  { value: 'GAME', label: 'Game' },
  { value: 'DOUJINSHI', label: 'Doujinshi' },
  { value: 'COMIC', label: 'Comic' },
  { value: 'MULTIMEDIA_PROJECT', label: 'Multimedia project' },
  { value: 'PICTURE_BOOK', label: 'Picture book' },
  { value: 'OTHER', label: 'Other' }
]

export const COUNTRY_OPTIONS: Array<{ value: CountryCode; label: string }> = [
  { value: 'JP', label: 'Japan' },
  { value: 'KR', label: 'South Korea · Manhwa' },
  { value: 'CN', label: 'China · Manhua' },
  { value: 'TW', label: 'Taiwan' },
  { value: 'US', label: 'United States' }
]

export function yearOptions(): Array<{ value: string; label: string }> {
  const current = new Date().getFullYear()
  const years: Array<{ value: string; label: string }> = []
  for (let year = current + 1; year >= 1950; year--) {
    years.push({ value: String(year), label: String(year) })
  }
  return years
}

export const LIBRARY_TABS: Array<{ value: 'ALL' | MediaType; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'ANIME', label: 'Anime' },
  { value: 'MANGA', label: 'Manga' }
]

export interface SortOption {
  value: 'AUTO' | MediaSort
  label: string
}

export function sortOptions(type: MediaType, hasQuery: boolean): SortOption[] {
  return [
    { value: 'AUTO', label: hasQuery ? 'Best match' : 'Popular right now' },
    { value: 'POPULARITY_DESC', label: 'All-time popular' },
    { value: 'SCORE_DESC', label: 'Highest score' },
    { value: 'TRENDING_DESC', label: 'Trending now' },
    { value: 'FAVOURITES_DESC', label: 'Most favourited' },
    { value: 'START_DATE_DESC', label: 'Newest first' },
    { value: 'TITLE_ROMAJI', label: 'Title A–Z' },
    ...(type === 'ANIME'
      ? [{ value: 'EPISODES_DESC' as MediaSort, label: 'Most episodes' }]
      : [
          { value: 'CHAPTERS_DESC' as MediaSort, label: 'Most chapters' },
          { value: 'VOLUMES_DESC' as MediaSort, label: 'Most volumes' }
        ])
  ]
}
