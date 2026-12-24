import type { EntrySource, LibraryEntry, MalSnapshot, Media, PreviewSession } from '@shared/types'
import { LIBRARY_STATUSES, mediaKey } from './format'

const LIBRARY_KEY = 'otalk.library.v1'
const SESSION_KEY = 'otalk.preview.session.v1'

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be full or blocked; the app keeps working in memory.
  }
}

export function loadPreviewSession(): PreviewSession | null {
  if (typeof window === 'undefined') return null
  const raw = readJson(SESSION_KEY) as Partial<PreviewSession> | null
  if (!raw || raw.mode !== 'preview' || typeof raw.displayName !== 'string' || !raw.displayName.trim()) return null
  return {
    mode: 'preview',
    displayName: raw.displayName.trim().slice(0, 40),
    joinedAt: typeof raw.joinedAt === 'number' ? raw.joinedAt : Date.now()
  }
}

export function savePreviewSession(session: PreviewSession): void {
  writeJson(SESSION_KEY, session)
}

export function clearPreviewSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY)
  } catch {
    // ignore
  }
}

function isEntryStatus(value: unknown): value is LibraryEntry['status'] {
  return typeof value === 'string' && (LIBRARY_STATUSES as string[]).includes(value)
}

function parseSources(raw: unknown): EntrySource[] {
  const allowed: EntrySource[] = ['anilist', 'mal']
  const list = Array.isArray(raw) ? raw.filter((value): value is EntrySource => allowed.includes(value as EntrySource)) : []
  const unique = Array.from(new Set(list))
  return unique.length > 0 ? unique : ['anilist']
}

function parseMalSnapshot(raw: unknown): MalSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const snap = raw as Partial<MalSnapshot>
  if (typeof snap.malId !== 'number' || !Number.isFinite(snap.malId) || !isEntryStatus(snap.status)) return null
  return {
    malId: Math.trunc(snap.malId),
    status: snap.status,
    score: typeof snap.score === 'number' && Number.isFinite(snap.score) ? Math.min(10, Math.max(0, snap.score)) : null,
    progress: typeof snap.progress === 'number' && Number.isFinite(snap.progress) ? Math.max(0, Math.floor(snap.progress)) : 0,
    updatedAt: typeof snap.updatedAt === 'number' && Number.isFinite(snap.updatedAt) ? snap.updatedAt : null
  }
}

function parseEntry(raw: unknown): LibraryEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<LibraryEntry>
  const m = item.media as Partial<Media> | undefined
  if (!m || typeof m.id !== 'number' || (m.type !== 'ANIME' && m.type !== 'MANGA')) return null
  if (!m.title || typeof m.title !== 'object') return null

  const media: Media = {
    ...(m as Media),
    title: {
      romaji: typeof m.title.romaji === 'string' ? m.title.romaji : null,
      english: typeof m.title.english === 'string' ? m.title.english : null,
      native: typeof m.title.native === 'string' ? m.title.native : null,
      userPreferred: typeof m.title.userPreferred === 'string' ? m.title.userPreferred : null
    },
    genres: Array.isArray(m.genres) ? m.genres.filter((genre): genre is string => typeof genre === 'string') : [],
    tags: Array.isArray(m.tags) ? m.tags : [],
    studios: Array.isArray(m.studios) ? m.studios : [],
    coverImage: m.coverImage ?? null,
    bannerImage: typeof m.bannerImage === 'string' ? m.bannerImage : null
  }

  const score =
    typeof item.score === 'number' && Number.isFinite(item.score)
      ? Math.min(10, Math.max(0, Math.round(item.score * 10) / 10))
      : null
  const total = media.type === 'ANIME' ? media.episodes : media.chapters
  const rawProgress = typeof item.progress === 'number' && Number.isFinite(item.progress) ? Math.floor(item.progress) : 0
  const progress = Math.max(0, total ? Math.min(total, rawProgress) : rawProgress)

  return {
    key: mediaKey(media),
    media,
    status: isEntryStatus(item.status) ? item.status : 'CURRENT',
    score,
    progress,
    favorite: Boolean(item.favorite),
    notes: typeof item.notes === 'string' ? item.notes.slice(0, 4000) : '',
    rewatchCount:
      typeof item.rewatchCount === 'number' && Number.isFinite(item.rewatchCount)
        ? Math.max(0, Math.floor(item.rewatchCount))
        : 0,
    updatedAt: typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
    sources: parseSources(item.sources),
    malSnapshot: parseMalSnapshot(item.malSnapshot)
  }
}

export function loadLibrary(): LibraryEntry[] {
  if (typeof window === 'undefined') return []
  const raw = readJson(LIBRARY_KEY)
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const entries: LibraryEntry[] = []
  for (const item of raw) {
    const parsed = parseEntry(item)
    if (parsed && !seen.has(parsed.key)) {
      seen.add(parsed.key)
      entries.push(parsed)
    }
  }
  return entries
}

export function saveLibrary(entries: LibraryEntry[]): void {
  writeJson(LIBRARY_KEY, entries)
}

export function clearStoredLibrary(): void {
  try {
    window.localStorage.removeItem(LIBRARY_KEY)
  } catch {
    // ignore
  }
}
