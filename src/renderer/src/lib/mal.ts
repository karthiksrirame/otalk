import type {
  EntryStatus,
  LibraryEntry,
  MalImportItem,
  Media,
  MediaFormat,
  MediaType
} from '@shared/types'
import { entryStatusLabel, mediaKey, totalUnitsFor } from './format'

export type MalPlanChoice = 'local' | 'mal'

export interface MalPlanRow {
  key: string
  item: MalImportItem
  media: Media
  enriched: boolean
  existing: LibraryEntry | null
  kind: 'new' | 'same' | 'conflict'
  differences: string[]
}

export interface MalPlan {
  rows: MalPlanRow[]
  counts: { new: number; same: number; conflict: number }
}

export function malLookupKey(type: MediaType, malId: number): string {
  return `${type}:${malId}`
}

function https(url: string | null): string | null {
  if (!url) return null
  const trimmed = url.trim()
  if (!trimmed) return null
  return trimmed.replace(/^http:\/\//i, 'https://')
}

function mapStatusNumber(raw: string, type: MediaType): { status: EntryStatus; label: string } {
  const code = Number(raw)
  if (code === 2) return { status: 'COMPLETED', label: 'Completed' }
  if (code === 3) return { status: 'PAUSED', label: 'On Hold' }
  if (code === 4) return { status: 'DROPPED', label: 'Dropped' }
  if (code === 5) return { status: 'PLANNING', label: type === 'ANIME' ? 'Plan to Watch' : 'Plan to Read' }
  if (code === 6) return { status: 'PLANNING', label: 'Plan to Read' }
  return { status: 'CURRENT', label: type === 'ANIME' ? 'Watching' : 'Reading' }
}

const FORMAT_MAP: Record<string, MediaFormat> = {
  tv: 'TV',
  tvseries: 'TV',
  tvshort: 'TV_SHORT',
  movie: 'MOVIE',
  film: 'MOVIE',
  ova: 'OVA',
  ona: 'ONA',
  special: 'SPECIAL',
  tvspecial: 'SPECIAL',
  music: 'MUSIC',
  musicvideo: 'MUSIC',
  manga: 'MANGA',
  manhwa: 'MANGA',
  manhua: 'MANGA',
  novel: 'NOVEL',
  lightnovel: 'NOVEL',
  oneshot: 'ONE_SHOT'
}

function mapFormat(raw: string): MediaFormat | null {
  const key = raw.toLowerCase().replace(/[^a-z]/g, '')
  return FORMAT_MAP[key] ?? null
}

/** Build a local fallback card for a MAL row that AniList has no match for. */
export function malFallbackMedia(item: MalImportItem): Media {
  const total = item.totalUnits
  const fallbackId = -Math.abs(item.malId)
  return {
    id: fallbackId,
    idMal: item.malId,
    type: item.type,
    format: item.format ?? mapFormat(item.type === 'ANIME' ? 'TV' : 'Manga') ?? (item.type === 'ANIME' ? 'TV' : 'MANGA'),
    status: null,
    season: null,
    seasonYear: null,
    startDate: null,
    endDate: null,
    episodes: item.type === 'ANIME' ? total : null,
    chapters: item.type === 'MANGA' ? total : null,
    volumes: null,
    duration: null,
    source: null,
    countryOfOrigin: null,
    title: { romaji: item.title, english: item.title, native: null, userPreferred: item.title },
    coverImage: {
      extraLarge: https(item.coverUrl),
      large: https(item.coverUrl),
      medium: https(item.coverUrl),
      color: null
    },
    bannerImage: null,
    averageScore: null,
    meanScore: null,
    popularity: null,
    favourites: null,
    trending: null,
    genres: [],
    tags: [],
    description: `Imported from MyAnimeList. AniList had no catalog match for MAL #${item.malId}, so this row keeps the MAL details on this PC.`,
    siteUrl: `https://myanimelist.net/${item.type === 'ANIME' ? 'anime' : 'manga'}/${item.malId}`,
    studios: [],
    nextAiringEpisode: null
  }
}

/** Pick the enriched AniList card when available, otherwise the MAL fallback. */
export function mediaForMalItem(item: MalImportItem, lookup: Map<string, Media>): { media: Media; enriched: boolean } {
  const found = lookup.get(malLookupKey(item.type, item.malId))
  if (found) return { media: found, enriched: true }
  return { media: malFallbackMedia(item), enriched: false }
}

function scoreEqual(a: number | null, b: number | null): boolean {
  if (a === null && b === null) return true
  if (a === null || b === null) return false
  return Math.abs(a - b) < 0.05
}

function describeScore(score: number | null): string {
  return score === null ? 'Unscored' : score.toFixed(1)
}

/**
 * Plan a MAL import against the current shelf. Nothing is written here:
 * equal rows refresh their MAL snapshot, new rows are added, differing rows
 * become explicit conflicts for the review UI.
 */
export function buildMalPlan(items: MalImportItem[], lookup: Map<string, Media>, entries: LibraryEntry[]): MalPlan {
  const rows: MalPlanRow[] = []
  const counts = { new: 0, same: 0, conflict: 0 }
  const byKey = new Map(entries.map((entry) => [entry.key, entry]))

  for (const item of items) {
    const { media, enriched } = mediaForMalItem(item, lookup)
    const computedKey = mediaKey(media)
    const existing =
      byKey.get(computedKey) ??
      entries.find((entry) => entry.media.type === item.type && entry.media.idMal === item.malId) ??
      null
    const key = existing?.key ?? computedKey

    if (!existing) {
      rows.push({ key, item, media, enriched, existing: null, kind: 'new', differences: [] })
      counts.new += 1
      continue
    }

    const differences: string[] = []
    if (existing.status !== item.status) {
      differences.push(
        `Status: shelf has ${entryStatusLabel(existing.status, item.type)}, MAL has ${entryStatusLabel(item.status, item.type)}`
      )
    }
    if (!scoreEqual(existing.score, item.score)) {
      differences.push(`Score: shelf has ${describeScore(existing.score)}, MAL has ${describeScore(item.score)}`)
    }
    const total = totalUnitsFor(existing.media)
    const incomingProgress = total !== null ? Math.min(total, item.progress) : item.progress
    if (existing.progress !== incomingProgress) {
      differences.push(`Progress: shelf has ${existing.progress}, MAL has ${incomingProgress}`)
    }

    const kind: MalPlanRow['kind'] = differences.length > 0 ? 'conflict' : 'same'
    rows.push({ key, item, media, enriched, existing, kind, differences })
    counts[kind] += 1
  }

  return { rows, counts }
}

function textOf(parent: Element, tag: string): string {
  const el = parent.getElementsByTagName(tag)[0]
  return el?.textContent?.trim() ?? ''
}

function parseCount(raw: string): number | null {
  if (!raw) return null
  const value = Number(raw)
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : null
}

function parseUpdated(raw: string): number | null {
  if (!raw) return null
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) return null
  return value > 1e11 ? Math.floor(value) : Math.floor(value * 1000)
}

function malUrl(kind: 'anime' | 'manga', id: number): string {
  return `https://myanimelist.net/${kind}/${id}`
}

/**
 * Parse a MAL XML export (`<myanimelist><anime>…</anime><manga>…</manga>`).
 * Works offline and for private lists; throws a friendly Error if the file
 * is not a valid MAL export.
 */
export function parseMalXml(xmlText: string): MalImportItem[] {
  if (typeof DOMParser === 'undefined') throw new Error('XML parsing is not available in this window.')
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('That file is not valid MAL XML. Export it from MyAnimeList → Anime List → Export.')
  }
  const root = doc.documentElement
  if (!root || root.nodeName.toLowerCase() !== 'myanimelist') {
    throw new Error('That XML is not a MyAnimeList export (missing <myanimelist> root).')
  }

  const items: MalImportItem[] = []
  const seen = new Set<string>()

  for (const node of Array.from(root.getElementsByTagName('anime'))) {
    const malId = parseCount(textOf(node, 'series_animedb_id'))
    const title = textOf(node, 'series_title')
    if (!malId || !title) continue
    const key = `ANIME:${malId}`
    if (seen.has(key)) continue
    seen.add(key)
    const statusRaw = textOf(node, 'my_status')
    const mapped = mapStatusNumber(statusRaw, 'ANIME')
    const scoreRaw = Number(textOf(node, 'my_score'))
    const score = Number.isFinite(scoreRaw) && scoreRaw > 0 ? Math.min(10, Math.round(scoreRaw * 10) / 10) : null
    const formatRaw = textOf(node, 'series_type')
    const format = mapFormat(formatRaw) ?? (formatRaw.toLowerCase() === 'tv' ? 'TV' : null)
    items.push({
      malId,
      type: 'ANIME',
      title,
      status: mapped.status,
      rawStatus: mapped.label,
      score,
      progress: parseCount(textOf(node, 'my_watched_episodes')) ?? 0,
      totalUnits: parseCount(textOf(node, 'series_episodes')),
      coverUrl: https(textOf(node, 'series_image')),
      format,
      updatedAt: parseUpdated(textOf(node, 'my_last_updated')),
      isRepeating: textOf(node, 'my_rewatching') === '1'
    })
  }

  for (const node of Array.from(root.getElementsByTagName('manga'))) {
    const malId = parseCount(textOf(node, 'manga_mangadb_id'))
    const title = textOf(node, 'manga_title') || textOf(node, 'manga_title_english')
    if (!malId || !title) continue
    const key = `MANGA:${malId}`
    if (seen.has(key)) continue
    seen.add(key)
    const statusRaw = textOf(node, 'my_status')
    const mapped = mapStatusNumber(statusRaw, 'MANGA')
    const scoreRaw = Number(textOf(node, 'my_score'))
    const score = Number.isFinite(scoreRaw) && scoreRaw > 0 ? Math.min(10, Math.round(scoreRaw * 10) / 10) : null
    const format = mapFormat(textOf(node, 'manga_type') || textOf(node, 'series_type')) ?? 'MANGA'
    const chapters = parseCount(textOf(node, 'manga_chapters'))
    items.push({
      malId,
      type: 'MANGA',
      title,
      status: mapped.status,
      rawStatus: mapped.label,
      score,
      progress: parseCount(textOf(node, 'my_read_chapters')) ?? 0,
      totalUnits: chapters,
      coverUrl: https(textOf(node, 'manga_image') || textOf(node, 'series_image')),
      format,
      updatedAt: parseUpdated(textOf(node, 'my_last_updated')),
      isRepeating: textOf(node, 'my_rereadingg') === '1' || textOf(node, 'my_rereading') === '1'
    })
  }

  if (items.length === 0) {
    throw new Error('No anime or manga entries were found in that MAL export.')
  }
  return items
}

// Re-exported for convenience in tests/harness snippets.
export { malUrl }
