export type MediaType = 'ANIME' | 'MANGA'

export type MediaFormat =
  | 'TV'
  | 'TV_SHORT'
  | 'MOVIE'
  | 'SPECIAL'
  | 'OVA'
  | 'ONA'
  | 'MUSIC'
  | 'MANGA'
  | 'NOVEL'
  | 'ONE_SHOT'

export type MediaStatus =
  | 'FINISHED'
  | 'RELEASING'
  | 'NOT_YET_RELEASED'
  | 'CANCELLED'
  | 'HIATUS'

export type MediaSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL'

export type MediaSource =
  | 'ORIGINAL'
  | 'MANGA'
  | 'LIGHT_NOVEL'
  | 'VISUAL_NOVEL'
  | 'VIDEO_GAME'
  | 'OTHER'
  | 'NOVEL'
  | 'DOUJINSHI'
  | 'ANIME'
  | 'WEB_NOVEL'
  | 'LIVE_ACTION'
  | 'GAME'
  | 'COMIC'
  | 'MULTIMEDIA_PROJECT'
  | 'PICTURE_BOOK'

export type MediaSort =
  | 'SEARCH_MATCH'
  | 'POPULARITY_DESC'
  | 'SCORE_DESC'
  | 'TRENDING_DESC'
  | 'FAVOURITES_DESC'
  | 'START_DATE_DESC'
  | 'TITLE_ROMAJI'
  | 'EPISODES_DESC'
  | 'CHAPTERS_DESC'
  | 'VOLUMES_DESC'

export type CountryCode = 'JP' | 'KR' | 'CN' | 'TW' | 'US'

export interface MediaTitle {
  romaji: string | null
  english: string | null
  native: string | null
  userPreferred: string | null
}

export interface MediaCover {
  extraLarge: string | null
  large: string | null
  medium: string | null
  color: string | null
}

export interface MediaDate {
  year: number | null
  month: number | null
  day: number | null
}

export interface MediaTag {
  id: number
  name: string
  rank: number | null
  isMediaSpoiler: boolean | null
}

export interface MediaStudio {
  id: number
  name: string
}

export interface AiringEpisode {
  episode: number
  timeUntilAiring: number
}

export interface Media {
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
  countryOfOrigin: CountryCode | string | null
  title: MediaTitle
  coverImage: MediaCover | null
  bannerImage: string | null
  averageScore: number | null
  meanScore: number | null
  popularity: number | null
  favourites: number | null
  trending: number | null
  genres: string[]
  tags: MediaTag[]
  description: string | null
  siteUrl: string | null
  studios: MediaStudio[]
  nextAiringEpisode: AiringEpisode | null
}

export interface SearchInput {
  type: MediaType
  query?: string
  format?: MediaFormat | null
  genre?: string | null
  year?: number | null
  season?: MediaSeason | null
  status?: MediaStatus | null
  source?: MediaSource | null
  country?: CountryCode | null
  sort?: MediaSort
  page?: number
  perPage?: number
}

export interface PageInfo {
  total: number | null
  currentPage: number
  lastPage: number | null
  hasNextPage: boolean
  perPage: number
}

export interface SearchResult {
  media: Media[]
  pageInfo: PageInfo
}

export type EntryStatus =
  | 'CURRENT'
  | 'PLANNING'
  | 'COMPLETED'
  | 'REPEATING'
  | 'PAUSED'
  | 'DROPPED'

export type EntrySource = 'anilist' | 'mal'

export interface MalSnapshot {
  malId: number
  status: EntryStatus
  score: number | null
  progress: number
  updatedAt: number | null
}

export interface LibraryEntry {
  /** Stable key: `${media.type}:${media.id}` */
  key: string
  media: Media
  status: EntryStatus
  score: number | null
  progress: number
  favorite: boolean
  notes: string
  rewatchCount: number
  updatedAt: number
  /** Where this row came from / syncs to. Common fields write to every source. */
  sources?: EntrySource[]
  /** Last MAL values seen at import, kept for conflict UI and audit. */
  malSnapshot?: MalSnapshot | null
}

export interface MalImportItem {
  malId: number
  type: MediaType
  title: string
  status: EntryStatus
  rawStatus: string
  score: number | null
  progress: number
  totalUnits: number | null
  coverUrl: string | null
  format: MediaFormat | null
  updatedAt: number | null
  isRepeating: boolean
}

export interface MalFetchSuccess {
  ok: true
  username: string
  items: MalImportItem[]
}

export interface MalFetchFailure {
  ok: false
  error: {
    code: 'BAD_USERNAME' | 'NOT_FOUND' | 'RATE_LIMITED' | 'NETWORK' | 'API'
    message: string
  }
}

export type MalFetchResponse = MalFetchSuccess | MalFetchFailure

export type MalLookupResponse = { ok: true; data: Media[] } | SearchFailure

export interface RelayMember {
  id: string
  name: string
}

export type ChatMessageKind = 'text' | 'media' | 'episode' | 'review'

export interface ShareCard {
  kind: 'media' | 'episode' | 'review'
  media: Media
  episode?: number | null
  score?: number | null
  note?: string | null
}

export interface ChatMessage {
  id: string
  from: RelayMember
  /** null = clubhouse room; otherwise the recipient member id (DM). */
  to: string | null
  kind: ChatMessageKind
  text: string
  card: ShareCard | null
  at: number
}

export type CallSignalKind = 'offer' | 'answer' | 'ice' | 'decline' | 'end'

export interface CallSignal {
  callId: string
  kind: CallSignalKind
  sdp?: { type: 'offer' | 'answer'; sdp: string }
  candidate?: {
    candidate: string
    sdpMid?: string | null
    sdpMLineIndex?: number | null
    usernameFragment?: string | null
  }
}

export interface TurnStatus {
  running: boolean
  port: number | null
  username: string
  password: string
  /** TURN URIs (UDP) for this PC's embedded relay, one per LAN/Wi-Fi IPv4 address. */
  urls: string[]
  error?: string
}

export interface RelayStatus {
  running: boolean
  port: number | null
  addresses: string[]
  inviteKey: string
  clients: number
  error?: string
  /** Embedded TURN media relay; present once the clubhouse host starts it. */
  turn?: TurnStatus
}

export interface PreviewSession {
  mode: 'preview'
  displayName: string
  joinedAt: number
}

export interface DesktopApi {
  platform: string
  versions: {
    electron: string
    chrome: string
    node: string
  }
  anilist: {
    search(input: SearchInput): Promise<SearchResponse | SearchFailure>
    byMal(ids: number[], type: MediaType): Promise<MalLookupResponse>
  }
  mal: {
    fetchList(username: string): Promise<MalFetchResponse>
  }
  relay: {
    status(): Promise<RelayStatus>
    start(port?: number): Promise<RelayStatus>
    stop(): Promise<RelayStatus>
  }
}

export interface SearchResponse {
  ok: true
  data: SearchResult
}

export interface SearchFailure {
  ok: false
  error: {
    code: 'RATE_LIMITED' | 'NETWORK' | 'API' | 'BAD_REQUEST'
    message: string
  }
}
