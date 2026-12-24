import type { EntryStatus, MalFetchResponse, MalImportItem, MediaFormat, MediaType } from '../shared/types'

const MAL_WEB = 'https://myanimelist.net'
const PAGE_SIZE = 300
const MAX_PAGES = 40
const MIN_GAP_MS = 350

let lastRequestAt = 0
let chain: Promise<void> = Promise.resolve()

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Serialize list reads so we stay a polite, low-rate client of MyAnimeList. */
function politely<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = lastRequestAt + MIN_GAP_MS - Date.now()
    if (wait > 0) await sleep(wait)
    lastRequestAt = Date.now()
    return task()
  })
  chain = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

function fail(code: 'BAD_USERNAME' | 'NOT_FOUND' | 'RATE_LIMITED' | 'NETWORK' | 'API', message: string): MalFetchResponse {
  return { ok: false, error: { code, message } }
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return null
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function mapStatus(raw: unknown, type: MediaType): { status: EntryStatus; label: string } {
  if (typeof raw === 'string') {
    const text = raw.toLowerCase().replace(/[_-]+/g, ' ').trim()
    if (text.includes('plan') || text.includes('want')) return { status: 'PLANNING', label: raw }
    if (text.includes('hold') || text.includes('pause')) return { status: 'PAUSED', label: raw }
    if (text.includes('drop')) return { status: 'DROPPED', label: raw }
    if (text.includes('complete') || text.includes('finish')) return { status: 'COMPLETED', label: raw }
    if (text.includes('watch') || text.includes('read') || text.includes('current')) {
      return { status: 'CURRENT', label: raw }
    }
  }
  const code = num(raw)
  if (code === 2) return { status: 'COMPLETED', label: 'Completed' }
  if (code === 3) return { status: 'PAUSED', label: 'On Hold' }
  if (code === 4) return { status: 'DROPPED', label: 'Dropped' }
  if (code === 5) return { status: 'PLANNING', label: type === 'ANIME' ? 'Plan to Watch' : 'Plan to Read' }
  if (code === 6) return { status: 'PLANNING', label: type === 'ANIME' ? 'Plan to Watch' : 'Plan to Read' }
  return { status: 'CURRENT', label: type === 'ANIME' ? 'Watching' : 'Reading' }
}

function mapFormat(raw: unknown): MediaFormat | null {
  const text = str(raw)?.toLowerCase().replace(/[^a-z]/g, '') ?? ''
  if (!text) return null
  if (text === 'tv' || text === 'tvseries') return 'TV'
  if (text === 'tvshort') return 'TV_SHORT'
  if (text === 'movie' || text === 'film') return 'MOVIE'
  if (text === 'special' || text === 'tvspecial') return 'SPECIAL'
  if (text === 'ova') return 'OVA'
  if (text === 'ona') return 'ONA'
  if (text === 'music' || text === 'musicvideo') return 'MUSIC'
  if (text === 'novel' || text === 'lightnovel') return 'NOVEL'
  if (text === 'oneshot') return 'ONE_SHOT'
  if (text === 'manga' || text === 'manhwa' || text === 'manhua' || text === 'doujin' || text === 'doujinshi') return 'MANGA'
  return null
}

/** MAL sends unix seconds; convert to ms and reject nonsense. */
function parseUnix(value: unknown): number | null {
  const seconds = num(value)
  if (seconds === null || seconds <= 0) return null
  return seconds * 1000
}

function upgradeCover(url: string | null): string | null {
  if (!url) return null
  return url.replace('/r/192x272/', '/r/460x650/')
}

/**
 * MyAnimeList's own public list feed (the JSON its list pages load).
 * Anime rows carry anime_id / anime_title / num_watched_episodes / anime_num_episodes;
 * manga rows carry manga_id / manga_title / num_read_chapters / manga_num_chapters.
 * Both use status 1 current, 2 completed, 3 on hold, 4 dropped, 6 planned; score 0 = unscored.
 */
function normalizeMalRow(raw: unknown, type: MediaType): MalImportItem | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const malId = num(type === 'ANIME' ? (item.anime_id ?? item.mal_id) : (item.manga_id ?? item.mal_id))
  if (!malId || !Number.isInteger(malId) || malId <= 0) return null

  const title =
    (type === 'ANIME' ? str(item.anime_title) || str(item.anime_title_eng) : str(item.manga_title) || str(item.manga_english)) ||
    str(item.title)
  if (!title) return null

  const { status, label } = mapStatus(item.status, type)
  const rawScore = num(item.score)
  const score = rawScore !== null && rawScore > 0 ? Math.min(10, Math.round(rawScore * 10) / 10) : null
  const progressRaw = num(item.num_watched_episodes ?? item.num_read_chapters ?? item.watched_episodes ?? item.read_chapters)
  const totalRaw = num(item.anime_num_episodes ?? item.manga_num_chapters ?? item.episodes ?? item.chapters)
  const coverRaw = str(item.anime_image_path ?? item.manga_image_path ?? item.image_url)

  return {
    malId,
    type,
    title,
    status,
    rawStatus: label,
    score,
    progress: Math.max(0, Math.floor(progressRaw ?? 0)),
    totalUnits: totalRaw && totalRaw > 0 ? Math.floor(totalRaw) : null,
    coverUrl: upgradeCover(coverRaw),
    format: mapFormat(item.anime_media_type_string ?? item.manga_media_type_string ?? item.type),
    updatedAt: parseUnix(item.updated_at),
    isRepeating: Boolean(num(item.is_rewatching ?? item.is_rereading))
  }
}

interface MalPage {
  ok: boolean
  notFound?: boolean
  rateLimited?: boolean
  network?: boolean
  message?: string
  data: unknown[]
}

async function fetchMalJsonPage(kind: 'animelist' | 'mangalist', username: string, offset: number): Promise<MalPage> {
  const url = `${MAL_WEB}/${kind}/${encodeURIComponent(username)}/load.json?status=7&offset=${offset}`
  let response: Response
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Otalk/0.1 (Windows desktop; MAL list importer)'
      },
      signal: AbortSignal.timeout(15_000)
    })
  } catch {
    return { ok: false, network: true, data: [] }
  }
  if (response.status === 429) return { ok: false, rateLimited: true, data: [] }
  const text = await response.text()
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    if (response.status === 404) return { ok: false, notFound: true, data: [] }
    if (!response.ok) return { ok: false, message: `MyAnimeList answered HTTP ${response.status}.`, data: [] }
    return { ok: false, message: 'MyAnimeList sent an unexpected response.', data: [] }
  }
  if (Array.isArray(body)) {
    if (response.ok) return { ok: true, data: body }
    return { ok: false, message: `MyAnimeList answered HTTP ${response.status}.`, data: [] }
  }
  // Unknown user, private list or a list with nothing in it: MAL answers HTTP 400 / 404
  // with {"errors":[{"message":"invalid request"}]}.
  const errors = (body as { errors?: unknown } | null)?.errors
  if (Array.isArray(errors) && errors.length > 0) {
    const status = (body as { status?: unknown } | null)?.status
    if (!response.ok || status === 400 || response.status === 400) return { ok: false, notFound: true, data: [] }
  }
  if (response.status === 404) return { ok: false, notFound: true, data: [] }
  if (!response.ok) return { ok: false, message: `MyAnimeList answered HTTP ${response.status}.`, data: [] }
  return { ok: false, message: 'MyAnimeList sent an unexpected response.', data: [] }
}

async function fetchList(kind: 'animelist' | 'mangalist', username: string, type: MediaType): Promise<MalImportItem[] | MalFetchResponse> {
  const items: MalImportItem[] = []
  let offset = 0
  for (let page = 0; page < MAX_PAGES; page++) {
    let result = await politely(() => fetchMalJsonPage(kind, username, offset))
    if (result.rateLimited) {
      await sleep(1500)
      result = await politely(() => fetchMalJsonPage(kind, username, offset))
    }
    if (result.notFound) {
      return fail(
        'NOT_FOUND',
        `MAL user "${username}" was not found, or their list is private. Check the username, or use the MAL XML export below.`
      )
    }
    if (result.rateLimited) {
      return fail('RATE_LIMITED', 'MyAnimeList is limiting list reads right now. Wait a few seconds and try again.')
    }
    if (!result.ok) {
      if (result.network) {
        return fail(
          'NETWORK',
          "Couldn't reach MyAnimeList for the public list. Check your connection and try again — or use the MAL XML export below."
        )
      }
      return fail('API', result.message || 'MyAnimeList could not load that list.')
    }
    for (const raw of result.data) {
      const parsed = normalizeMalRow(raw, type)
      if (parsed) items.push(parsed)
    }
    if (result.data.length < PAGE_SIZE) break
    offset += result.data.length
  }
  return items
}

/**
 * Pull a public MAL list straight from MyAnimeList's own list feed (no API key or OAuth needed).
 * This replaced Jikan, which is blocked on some networks. Private lists still need the XML export flow.
 */
export async function fetchMalList(username: unknown): Promise<MalFetchResponse> {
  const clean = typeof username === 'string' ? username.trim() : ''
  if (!/^[A-Za-z0-9_-]{2,32}$/.test(clean)) {
    return fail('BAD_USERNAME', 'Use your MAL username (letters, numbers, dashes, underscores).')
  }

  const anime = await fetchList('animelist', clean, 'ANIME')
  if (!Array.isArray(anime)) return anime
  const manga = await fetchList('mangalist', clean, 'MANGA')
  if (!Array.isArray(manga)) return manga

  return { ok: true, username: clean, items: [...anime, ...manga] }
}
