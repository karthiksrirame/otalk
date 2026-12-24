import type {
  AiringEpisode,
  CountryCode,
  MalLookupResponse,
  Media,
  MediaDate,
  MediaFormat,
  MediaSeason,
  MediaSort,
  MediaSource,
  MediaStatus,
  MediaStudio,
  MediaTag,
  MediaType,
  PageInfo,
  SearchFailure,
  SearchInput,
  SearchResponse,
  SearchResult
} from '../shared/types'

const ENDPOINT = 'https://graphql.anilist.co'
const CACHE_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 120
const MIN_REQUEST_GAP_MS = 800

const ANIME_FORMATS: MediaFormat[] = ['TV', 'TV_SHORT', 'MOVIE', 'SPECIAL', 'OVA', 'ONA', 'MUSIC']
const MANGA_FORMATS: MediaFormat[] = ['MANGA', 'NOVEL', 'ONE_SHOT']
const STATUSES: MediaStatus[] = ['FINISHED', 'RELEASING', 'NOT_YET_RELEASED', 'CANCELLED', 'HIATUS']
const SEASONS: MediaSeason[] = ['WINTER', 'SPRING', 'SUMMER', 'FALL']
const SOURCES: MediaSource[] = [
  'ORIGINAL',
  'MANGA',
  'LIGHT_NOVEL',
  'VISUAL_NOVEL',
  'VIDEO_GAME',
  'OTHER',
  'NOVEL',
  'DOUJINSHI',
  'ANIME',
  'WEB_NOVEL',
  'LIVE_ACTION',
  'GAME',
  'COMIC',
  'MULTIMEDIA_PROJECT',
  'PICTURE_BOOK'
]
const COUNTRIES: CountryCode[] = ['JP', 'KR', 'CN', 'TW', 'US']
const SORTS: MediaSort[] = [
  'SEARCH_MATCH',
  'POPULARITY_DESC',
  'SCORE_DESC',
  'TRENDING_DESC',
  'FAVOURITES_DESC',
  'START_DATE_DESC',
  'TITLE_ROMAJI',
  'EPISODES_DESC',
  'CHAPTERS_DESC',
  'VOLUMES_DESC'
]

const SEARCH_QUERY = `
  query SearchMedia(
    $page: Int
    $perPage: Int
    $search: String
    $type: MediaType
    $format: MediaFormat
    $genre: String
    $seasonYear: Int
    $season: MediaSeason
    $status: MediaStatus
    $source: MediaSource
    $countryOfOrigin: CountryCode
    $sort: [MediaSort]
    $isAdult: Boolean
  ) {
    Page(page: $page, perPage: $perPage) {
      pageInfo {
        total
        currentPage
        lastPage
        hasNextPage
        perPage
      }
      media(
        search: $search
        type: $type
        format: $format
        genre: $genre
        seasonYear: $seasonYear
        season: $season
        status: $status
        source: $source
        countryOfOrigin: $countryOfOrigin
        sort: $sort
        isAdult: $isAdult
      ) {
        id
        idMal
        type
        format
        status
        season
        seasonYear
        startDate {
          year
          month
          day
        }
        endDate {
          year
          month
          day
        }
        episodes
        chapters
        volumes
        duration
        source
        countryOfOrigin
        title {
          romaji
          english
          native
          userPreferred
        }
        coverImage {
          extraLarge
          large
          medium
          color
        }
        bannerImage
        averageScore
        meanScore
        popularity
        favourites
        trending
        genres
        tags {
          id
          name
          rank
          isMediaSpoiler
        }
        description(asHtml: false)
        siteUrl
        studios(isMain: true) {
          nodes {
            id
            name
          }
        }
        nextAiringEpisode {
          episode
          timeUntilAiring
        }
      }
    }
  }
`

interface RawMedia {
  id: number
  idMal: number | null
  type: MediaType
  format: MediaFormat | null
  status: MediaStatus | null
  season: MediaSeason | null
  seasonYear: number | null
  startDate: MediaDate | null
  endDate: MediaDate | null
  episodes: number | null
  chapters: number | null
  volumes: number | null
  duration: number | null
  source: MediaSource | null
  countryOfOrigin: string | null
  title: {
    romaji: string | null
    english: string | null
    native: string | null
    userPreferred: string | null
  } | null
  coverImage: {
    extraLarge: string | null
    large: string | null
    medium: string | null
    color: string | null
  } | null
  bannerImage: string | null
  averageScore: number | null
  meanScore: number | null
  popularity: number | null
  favourites: number | null
  trending: number | null
  genres: string[] | null
  tags: MediaTag[] | null
  description: string | null
  siteUrl: string | null
  studios: { nodes: MediaStudio[] | null } | null
  nextAiringEpisode: AiringEpisode | null
}

interface RawPage {
  pageInfo: PageInfo
  media: RawMedia[] | null
}

interface CacheEntry {
  expiresAt: number
  value: SearchResult
}

const cache = new Map<string, CacheEntry>()
const inFlight = new Map<string, Promise<SearchResponse | SearchFailure>>()

let requestChain: Promise<void> = Promise.resolve()
let lastRequestAt = 0

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = requestChain.then(async () => {
    const wait = lastRequestAt + MIN_REQUEST_GAP_MS - Date.now()
    if (wait > 0) await sleep(wait)
    lastRequestAt = Date.now()
    return task()
  })
  requestChain = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

function normalizeInput(input: SearchInput): { variables: Record<string, unknown>; key: string } | null {
  if (!input || (input.type !== 'ANIME' && input.type !== 'MANGA')) return null

  const type = input.type
  const page = Math.min(Math.max(Math.trunc(Number(input.page) || 1), 1), 200)
  const perPage = Math.min(Math.max(Math.trunc(Number(input.perPage) || 20), 1), 50)
  const query = typeof input.query === 'string' ? input.query.trim().slice(0, 120) : ''

  const format =
    input.format && (type === 'ANIME' ? ANIME_FORMATS : MANGA_FORMATS).includes(input.format)
      ? input.format
      : null
  const status = input.status && STATUSES.includes(input.status) ? input.status : null
  const genre = typeof input.genre === 'string' && input.genre.trim() ? input.genre.trim().slice(0, 60) : null
  const year =
    input.year && Number.isInteger(input.year) && input.year >= 1940 && input.year <= 2100
      ? input.year
      : null
  const season = input.season && SEASONS.includes(input.season) ? input.season : null
  const source = input.source && SOURCES.includes(input.source) ? input.source : null
  const country = input.country && COUNTRIES.includes(input.country) ? input.country : null

  let sort: MediaSort = input.sort && SORTS.includes(input.sort) ? input.sort : query ? 'SEARCH_MATCH' : 'POPULARITY_DESC'
  if (sort === 'SEARCH_MATCH' && !query) sort = 'POPULARITY_DESC'
  if (type === 'MANGA' && (sort === 'EPISODES_DESC')) sort = 'CHAPTERS_DESC'
  if (type === 'ANIME' && (sort === 'CHAPTERS_DESC' || sort === 'VOLUMES_DESC')) sort = 'POPULARITY_DESC'

  // AniList treats explicitly-null filter arguments as real filters and can return
  // an empty page, so only send keys that actually have a value.
  const variables: Record<string, unknown> = {
    page,
    perPage,
    type,
    sort: [sort],
    isAdult: false
  }
  if (query) variables.search = query
  if (format) variables.format = format
  if (genre) variables.genre = genre
  if (year) variables.seasonYear = year
  if (year && season) variables.season = season
  if (status) variables.status = status
  if (source) variables.source = source
  if (country) variables.countryOfOrigin = country

  return { variables, key: JSON.stringify(variables) }
}

function clampScore(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function mapMedia(raw: RawMedia): Media {
  return {
    id: raw.id,
    idMal: raw.idMal ?? null,
    type: raw.type,
    format: raw.format ?? null,
    status: raw.status ?? null,
    season: raw.season ?? null,
    seasonYear: raw.seasonYear ?? null,
    startDate: raw.startDate
      ? { year: raw.startDate.year ?? null, month: raw.startDate.month ?? null, day: raw.startDate.day ?? null }
      : null,
    endDate: raw.endDate
      ? { year: raw.endDate.year ?? null, month: raw.endDate.month ?? null, day: raw.endDate.day ?? null }
      : null,
    episodes: raw.episodes ?? null,
    chapters: raw.chapters ?? null,
    volumes: raw.volumes ?? null,
    duration: raw.duration ?? null,
    source: raw.source ?? null,
    countryOfOrigin: raw.countryOfOrigin ?? null,
    title: {
      romaji: raw.title?.romaji ?? null,
      english: raw.title?.english ?? null,
      native: raw.title?.native ?? null,
      userPreferred: raw.title?.userPreferred ?? raw.title?.romaji ?? raw.title?.english ?? null
    },
    coverImage: raw.coverImage
      ? {
          extraLarge: raw.coverImage.extraLarge ?? null,
          large: raw.coverImage.large ?? null,
          medium: raw.coverImage.medium ?? null,
          color: raw.coverImage.color ?? null
        }
      : null,
    bannerImage: raw.bannerImage ?? null,
    averageScore: clampScore(raw.averageScore),
    meanScore: clampScore(raw.meanScore),
    popularity: clampScore(raw.popularity),
    favourites: clampScore(raw.favourites),
    trending: clampScore(raw.trending),
    genres: Array.isArray(raw.genres) ? raw.genres.filter((g): g is string => typeof g === 'string') : [],
    tags: Array.isArray(raw.tags)
      ? raw.tags
          .filter((tag): tag is MediaTag => Boolean(tag) && typeof tag.id === 'number' && typeof tag.name === 'string')
          .map((tag) => ({
            id: tag.id,
            name: tag.name,
            rank: typeof tag.rank === 'number' ? tag.rank : null,
            isMediaSpoiler: typeof tag.isMediaSpoiler === 'boolean' ? tag.isMediaSpoiler : null
          }))
      : [],
    description: typeof raw.description === 'string' ? raw.description.replace(/\r\n/g, '\n').trim() : null,
    siteUrl: raw.siteUrl ?? null,
    studios: Array.isArray(raw.studios?.nodes)
      ? raw.studios.nodes
          .filter((studio): studio is MediaStudio => Boolean(studio) && typeof studio.id === 'number' && typeof studio.name === 'string')
          .map((studio) => ({ id: studio.id, name: studio.name }))
      : [],
    nextAiringEpisode: raw.nextAiringEpisode
      ? {
          episode: raw.nextAiringEpisode.episode,
          timeUntilAiring: raw.nextAiringEpisode.timeUntilAiring
        }
      : null
  }
}

function putCache(key: string, value: SearchResult): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value })
}

function failure(code: SearchFailure['error']['code'], message: string): SearchFailure {
  return { ok: false, error: { code, message } }
}

function retryDelayMs(response: Response): number {
  const retryAfter = response.headers.get('retry-after')
  if (retryAfter) {
    const seconds = Number(retryAfter)
    if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds * 1000)
  }
  const reset = response.headers.get('x-ratelimit-reset')
  if (reset) {
    const epoch = Number(reset)
    if (Number.isFinite(epoch) && epoch > 0) return Math.max(0, epoch * 1000 - Date.now())
  }
  return 3000
}

async function requestSearch(variables: Record<string, unknown>, allowRetry = true): Promise<SearchResponse | SearchFailure> {
  let response: Response
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'Otalk/0.1 (Windows desktop; AniList client)'
      },
      body: JSON.stringify({ query: SEARCH_QUERY, variables }),
      signal: AbortSignal.timeout(15_000)
    })
  } catch {
    return failure('NETWORK', "Couldn't reach AniList. Check your internet connection and try again.")
  }

  if (response.status === 429) {
    const wait = retryDelayMs(response)
    if (allowRetry && wait <= 6000) {
      await sleep(Math.max(wait, 1000))
      return requestSearch(variables, false)
    }
    return failure('RATE_LIMITED', `AniList asked us to slow down. Try again in about ${Math.max(1, Math.ceil(wait / 1000))}s.`)
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    return failure('API', 'AniList sent an unexpected response. Try again in a moment.')
  }

  const body = payload as {
    data?: { Page?: RawPage | null }
    errors?: Array<{ message?: string; status?: number }>
  }

  // AniList occasionally answers an empty result set with a 404 + "Not Found".
  if (response.status === 404 && (!body.data || !body.data.Page)) {
    return {
      ok: true,
      data: {
        media: [],
        pageInfo: { total: 0, currentPage: Number(variables.page) || 1, lastPage: 1, hasNextPage: false, perPage: Number(variables.perPage) || 20 }
      }
    }
  }

  if (!response.ok || body.errors?.length || !body.data?.Page) {
    const apiMessage = body.errors?.[0]?.message
    if (response.status === 400 || response.status === 404) {
      return failure('BAD_REQUEST', apiMessage ? `AniList rejected the filter: ${apiMessage}` : 'That filter combination is not supported.')
    }
    return failure('API', apiMessage || `AniList is having trouble right now (HTTP ${response.status}). Try again shortly.`)
  }

  const page = body.data.Page
  const result: SearchResult = {
    media: Array.isArray(page.media) ? page.media.map(mapMedia) : [],
    pageInfo: {
      total: page.pageInfo?.total ?? null,
      currentPage: page.pageInfo?.currentPage ?? (Number(variables.page) || 1),
      lastPage: page.pageInfo?.lastPage ?? null,
      hasNextPage: Boolean(page.pageInfo?.hasNextPage),
      perPage: page.pageInfo?.perPage ?? (Number(variables.perPage) || 20)
    }
  }

  return { ok: true, data: result }
}

/**
 * Search the AniList catalog with a small TTL cache, in-flight dedupe, and a
 * polite request queue so degraded rate limits (30 req/min) are respected.
 */
export async function searchAniList(input: SearchInput): Promise<SearchResponse | SearchFailure> {
  const normalized = normalizeInput(input)
  if (!normalized) return failure('BAD_REQUEST', 'Invalid search request.')

  const { variables, key } = normalized
  const cached = cache.get(key)
  if (cached && cached.expiresAt > Date.now()) {
    return { ok: true, data: cached.value }
  }
  if (cached) cache.delete(key)

  const pending = inFlight.get(key)
  if (pending) return pending

  const task = enqueue(() => requestSearch(variables))
    .then((result) => {
      if (result.ok) putCache(key, result.data)
      return result
    })
    .finally(() => {
      inFlight.delete(key)
    })

  inFlight.set(key, task)
  return task
}

const BY_MAL_QUERY = `
  query MediaByMal($ids: [Int], $type: MediaType) {
    Page(page: 1, perPage: 50) {
      media(idMal_in: $ids, type: $type) {
        id
        idMal
        type
        format
        status
        season
        seasonYear
        startDate { year month day }
        endDate { year month day }
        episodes
        chapters
        volumes
        duration
        source
        countryOfOrigin
        title { romaji english native userPreferred }
        coverImage { extraLarge large medium color }
        bannerImage
        averageScore
        meanScore
        popularity
        favourites
        trending
        genres
        tags { id name rank isMediaSpoiler }
        description(asHtml: false)
        siteUrl
        studios(isMain: true) { nodes { id name } }
        nextAiringEpisode { episode timeUntilAiring }
      }
    }
  }
`

/**
 * Resolve MAL IDs to AniList catalog rows so MAL imports merge into the same
 * rich cards as AniList entries. Missing IDs are simply absent in the result.
 */
export async function findAniListByMal(ids: unknown, type: unknown): Promise<MalLookupResponse> {
  if (type !== 'ANIME' && type !== 'MANGA') return failure('BAD_REQUEST', 'Invalid media type.')
  const clean = Array.isArray(ids)
    ? Array.from(new Set(ids.map((id) => Math.trunc(Number(id))).filter((id) => Number.isInteger(id) && id > 0))).slice(0, 50)
    : []
  if (clean.length === 0) return { ok: true, data: [] }

  return enqueue(async () => {
    let response: Response
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'Otalk/0.1 (Windows desktop; AniList client)'
        },
        body: JSON.stringify({ query: BY_MAL_QUERY, variables: { ids: clean, type } }),
        signal: AbortSignal.timeout(15_000)
      })
    } catch {
      return failure('NETWORK', "Couldn't reach AniList to enrich the MAL import.")
    }
    if (response.status === 429) return failure('RATE_LIMITED', 'AniList asked us to slow down. Try again shortly.')
    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      return failure('API', 'AniList sent an unexpected response.')
    }
    const body = payload as {
      data?: { Page?: { media?: RawMedia[] | null } | null }
      errors?: Array<{ message?: string }>
    }
    if (!response.ok || body.errors?.length || !body.data?.Page) {
      return failure('API', body.errors?.[0]?.message || 'AniList could not resolve the MAL IDs.')
    }
    const rows = Array.isArray(body.data.Page.media) ? body.data.Page.media.map(mapMedia) : []
    return { ok: true, data: rows }
  })
}
