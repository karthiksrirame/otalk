import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  Compass,
  LoaderCircle,
  RefreshCw,
  Search,
  Tv,
  X
} from 'lucide-react'
import type {
  CountryCode,
  Media,
  MediaFormat,
  MediaSeason,
  MediaSort,
  MediaSource,
  MediaStatus,
  MediaType,
  PageInfo
} from '@shared/types'
import { MediaCard, MediaCardSkeleton } from '../components/MediaCard'
import { SegmentedControl, SelectPill } from '../components/SelectPill'
import { useLibrary } from '../lib/library'
import { useToast } from '../components/Toast'
import {
  ANIME_FORMATS,
  COUNTRY_OPTIONS,
  GENRES,
  MANGA_FORMATS,
  SEASON_OPTIONS,
  SOURCE_OPTIONS,
  STATUS_OPTIONS,
  sortOptions,
  yearOptions
} from '../lib/constants'
import { mediaKey, titleOf } from '../lib/format'

type SortValue = 'AUTO' | MediaSort
type Phase = 'loading' | 'ready' | 'error'

const PER_PAGE = 24

interface DiscoverProps {
  onOpenMedia: (media: Media) => void
}

export function Discover({ onOpenMedia }: DiscoverProps) {
  const { getEntry, addEntry } = useLibrary()
  const { notify } = useToast()

  const [kind, setKind] = useState<MediaType>('ANIME')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [format, setFormat] = useState<MediaFormat | null>(null)
  const [genre, setGenre] = useState('')
  const [year, setYear] = useState('')
  const [season, setSeason] = useState('')
  const [status, setStatus] = useState('')
  const [source, setSource] = useState('')
  const [country, setCountry] = useState('')
  const [sort, setSort] = useState<SortValue>('AUTO')

  const [results, setResults] = useState<Media[]>([])
  const [pageInfo, setPageInfo] = useState<PageInfo | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [error, setError] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null)
  const [retryTick, setRetryTick] = useState(0)

  const seqRef = useRef(0)

  const yearSelectOptions = useMemo(() => [{ value: '', label: 'Any year' }, ...yearOptions()], [])
  const genreSelectOptions = useMemo(
    () => [{ value: '', label: 'Any genre' }, ...GENRES.map((value) => ({ value, label: value }))],
    []
  )
  const formatOptions = kind === 'ANIME' ? ANIME_FORMATS : MANGA_FORMATS
  const sortSelectOptions = useMemo(
    () => sortOptions(kind, debouncedQuery.length > 0).map((option) => ({ value: option.value, label: option.label })),
    [kind, debouncedQuery]
  )

  const hasQuery = debouncedQuery.length > 0
  const activeFilterCount = [format, genre, year, season, status, source, country].filter(Boolean).length

  // Debounce typing before hitting AniList.
  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed === debouncedQuery) return
    const timer = window.setTimeout(
      () => {
        setDebouncedQuery(trimmed)
      },
      trimmed === '' ? 0 : 420
    )
    return () => window.clearTimeout(timer)
  }, [query, debouncedQuery])

  function buildInput(page: number) {
    return {
      type: kind,
      query: debouncedQuery || undefined,
      format,
      genre: genre || null,
      year: year ? Number(year) : null,
      season: kind === 'ANIME' && year && season ? (season as MediaSeason) : null,
      status: status ? (status as MediaStatus) : null,
      source: source ? (source as MediaSource) : null,
      country: kind === 'MANGA' && country ? (country as CountryCode) : null,
      sort: sort === 'AUTO' ? undefined : sort,
      page,
      perPage: PER_PAGE
    }
  }

  // Reload from page 1 whenever a filter, the query, or the sort changes.
  useEffect(() => {
    const seq = ++seqRef.current
    let cancelled = false

    setPhase('loading')
    setError(null)
    setLoadingMore(false)
    setLoadMoreError(null)

    const api = window.otalk?.anilist
    if (!api) {
      setPhase('error')
      setError('The catalog bridge is not available in this window.')
      return
    }

    api
      .search(buildInput(1))
      .then((response) => {
        if (cancelled || seq !== seqRef.current) return
        if (response.ok) {
          setResults(response.data.media)
          setPageInfo(response.data.pageInfo)
          setPhase('ready')
        } else {
          setResults([])
          setPageInfo(null)
          setError(response.error.message)
          setPhase('error')
        }
      })
      .catch(() => {
        if (cancelled || seq !== seqRef.current) return
        setResults([])
        setPageInfo(null)
        setError("Couldn't reach the catalog just now. Check your connection and try again.")
        setPhase('error')
      })

    return () => {
      cancelled = true
    }
    // buildInput reads the state listed below; it is intentionally recreated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, debouncedQuery, format, genre, year, season, status, source, country, sort, retryTick])

  async function loadMore(): Promise<void> {
    if (phase !== 'ready' || loadingMore || !pageInfo?.hasNextPage) return
    const api = window.otalk?.anilist
    if (!api) return
    const seq = seqRef.current
    const nextPage = (pageInfo.currentPage || 1) + 1

    setLoadingMore(true)
    setLoadMoreError(null)
    try {
      const response = await api.search(buildInput(nextPage))
      if (seq !== seqRef.current) return
      if (response.ok) {
        setResults((prev) => {
          const seen = new Set(prev.map((item) => mediaKey(item)))
          const fresh = response.data.media.filter((item) => !seen.has(mediaKey(item)))
          return [...prev, ...fresh]
        })
        setPageInfo(response.data.pageInfo)
      } else {
        setLoadMoreError(response.error.message)
      }
    } catch {
      if (seq === seqRef.current) setLoadMoreError("Couldn't load the next page. Try again.")
    } finally {
      if (seq === seqRef.current) setLoadingMore(false)
    }
  }

  function changeKind(next: MediaType): void {
    if (next === kind) return
    setKind(next)
    setFormat(null)
    setYear('')
    setSeason('')
    setCountry('')
    setSort('AUTO')
  }

  function clearFilters(): void {
    setFormat(null)
    setGenre('')
    setYear('')
    setSeason('')
    setStatus('')
    setSource('')
    setCountry('')
    setSort('AUTO')
    setLoadMoreError(null)
  }

  function clearQuery(): void {
    setQuery('')
    setDebouncedQuery('')
  }

  function resetEverything(): void {
    clearFilters()
    clearQuery()
  }

  function quickAdd(media: Media): void {
    const key = mediaKey(media)
    if (getEntry(key)) {
      onOpenMedia(media)
      return
    }
    addEntry(media, { status: 'CURRENT' })
    notify(`Added ${titleOf(media)} to your library`)
  }

  const totalLabel = (() => {
    if (!pageInfo || pageInfo.total === null) return null
    const formatted = new Intl.NumberFormat('en').format(pageInfo.total)
    return `${formatted} ${pageInfo.total === 1 ? 'title' : 'titles'}`
  })()

  const emptyBecauseFilters = activeFilterCount > 0 || hasQuery

  return (
    <div className="animate-rise mx-auto w-full max-w-[1120px] px-8 pb-12 pt-14">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <div className="eyebrow">Discover</div>
          <h1 className="mt-2 text-[34px] font-bold leading-[1.05] tracking-[-0.04em] text-paper">
            Find your next obsession.
          </h1>
          <p className="mt-2 max-w-[560px] text-[13.5px] leading-relaxed text-muted">
            Anime, manga, novels and one-shots from AniList — with the formats, filters and sort orders to cut straight
            to the good stuff.
          </p>
        </div>
        <SegmentedControl
          value={kind}
          onChange={changeKind}
          options={[
            {
              value: 'ANIME',
              label: (
                <>
                  <Tv size={13} />
                  Anime
                </>
              )
            },
            {
              value: 'MANGA',
              label: (
                <>
                  <BookOpen size={13} />
                  Manga
                </>
              )
            }
          ]}
        />
      </header>

      {/* Search */}
      <div className="relative mt-6">
        <Search size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="text"
          aria-label={kind === 'ANIME' ? 'Search anime' : 'Search manga'}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setDebouncedQuery(query.trim())
            if (event.key === 'Escape' && query) clearQuery()
          }}
          placeholder={kind === 'ANIME' ? 'Search anime — try “frieren” or “space opera”…' : 'Search manga, novels and one-shots…'}
          className="field h-[52px] rounded-[18px] pl-12 pr-24 text-[15px] shadow-[0_20px_50px_-30px_rgba(0,0,0,0.9)]"
        />
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
          {phase === 'loading' && <LoaderCircle size={16} className="animate-spin text-lilac" />}
          {query && (
            <button
              type="button"
              onClick={clearQuery}
              aria-label="Clear search"
              className="icon-btn h-8 w-8 rounded-full"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Format chips */}
      <div className="hide-scrollbar mt-4 flex items-center gap-2 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setFormat(null)}
          className={`chip ${format === null ? 'chip-active' : ''}`}
        >
          All formats
        </button>
        {formatOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setFormat(format === option.value ? null : option.value)}
            className={`chip ${format === option.value ? 'chip-active' : ''}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* Filter row */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <SelectPill
          label="Sort results by"
          value={sort}
          onChange={(value) => setSort(value as SortValue)}
          options={sortSelectOptions}
        />
        <SelectPill label="Filter by genre" value={genre} onChange={setGenre} options={genreSelectOptions} />
        <SelectPill
          label="Filter by year"
          value={year}
          onChange={(value) => {
            setYear(value)
            if (!value) setSeason('')
          }}
          options={yearSelectOptions}
        />
        {kind === 'ANIME' && (
          <SelectPill
            label="Filter by season"
            value={season}
            onChange={setSeason}
            disabled={!year}
            title={!year ? 'Pick a year first' : undefined}
            options={[{ value: '', label: 'Any season' }, ...SEASON_OPTIONS]}
          />
        )}
        <SelectPill
          label="Filter by airing status"
          value={status}
          onChange={setStatus}
          options={[{ value: '', label: 'Any status' }, ...STATUS_OPTIONS]}
        />
        <SelectPill
          label="Filter by source"
          value={source}
          onChange={setSource}
          options={[{ value: '', label: 'Any source' }, ...SOURCE_OPTIONS]}
        />
        {kind === 'MANGA' && (
          <SelectPill
            label="Filter by region"
            value={country}
            onChange={setCountry}
            options={[{ value: '', label: 'Any region' }, ...COUNTRY_OPTIONS]}
          />
        )}
        {activeFilterCount > 0 && (
          <button type="button" onClick={clearFilters} className="btn btn-ghost h-[34px] px-3 text-[12px]">
            <X size={12} />
            Clear {activeFilterCount} {activeFilterCount === 1 ? 'filter' : 'filters'}
          </button>
        )}
      </div>

      {/* Results heading */}
      <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-[20px] font-bold tracking-[-0.03em] text-paper">
            {hasQuery ? `Results for “${debouncedQuery}”` : kind === 'ANIME' ? 'Browse anime' : 'Browse manga'}
          </h2>
          <p className="mt-1 text-[12px] text-muted">
            {phase === 'ready' && totalLabel
              ? `${totalLabel}${activeFilterCount > 0 ? ' match your filters' : hasQuery ? '' : kind === 'ANIME' ? ' in the catalog' : ' in the catalog'}`
              : phase === 'loading'
                ? 'Asking AniList…'
                : phase === 'error'
                  ? 'The catalog did not answer.'
                  : 'No matches.'}
          </p>
        </div>
        {phase === 'ready' && results.length > 0 && (
          <span className="text-[11.5px] font-semibold text-muted/70">
            Showing {results.length}
            {pageInfo?.total ? ` of ${new Intl.NumberFormat('en').format(pageInfo.total)}` : ''}
          </span>
        )}
      </div>

      {/* Results area */}
      <div className="mt-5">
        {phase === 'loading' && (
          <div className="grid gap-x-4 gap-y-7 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
            {Array.from({ length: 12 }).map((_, index) => (
              <MediaCardSkeleton key={index} />
            ))}
          </div>
        )}

        {phase === 'error' && (
          <div className="flex flex-col items-center justify-center rounded-[24px] border border-line bg-ink px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-coral/25 bg-coral/10 text-coral">
              <AlertTriangle size={22} />
            </span>
            <h3 className="mt-4 text-[17px] font-bold tracking-[-0.02em] text-paper">AniList is out of reach</h3>
            <p className="mt-1.5 max-w-[440px] text-[13px] leading-relaxed text-muted">{error}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setRetryTick((tick) => tick + 1)}
                className="btn btn-primary h-9 px-4 text-[12.5px]"
              >
                <RefreshCw size={13} />
                Try again
              </button>
              {emptyBecauseFilters && (
                <button type="button" onClick={resetEverything} className="btn btn-ghost h-9 px-4 text-[12.5px]">
                  Reset search
                </button>
              )}
            </div>
          </div>
        )}

        {phase === 'ready' && results.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-[24px] border border-line bg-ink px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-lilac/20 bg-lilac/[0.08] text-lilac">
              <Compass size={22} />
            </span>
            <h3 className="mt-4 text-[17px] font-bold tracking-[-0.02em] text-paper">Nothing in this aisle.</h3>
            <p className="mt-1.5 max-w-[430px] text-[13px] leading-relaxed text-muted">
              Try a shorter title, loosen a filter, or switch between anime and manga.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {activeFilterCount > 0 && (
                <button type="button" onClick={clearFilters} className="btn btn-soft h-9 px-4 text-[12.5px]">
                  Clear filters
                </button>
              )}
              {hasQuery && (
                <button type="button" onClick={clearQuery} className="btn btn-soft h-9 px-4 text-[12.5px]">
                  Clear search
                </button>
              )}
              <button type="button" onClick={resetEverything} className="btn btn-primary h-9 px-4 text-[12.5px]">
                Start fresh
              </button>
            </div>
          </div>
        )}

        {phase === 'ready' && results.length > 0 && (
          <>
            <div className="grid gap-x-4 gap-y-7 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
              {results.map((media, index) => (
                <MediaCard
                  key={mediaKey(media)}
                  media={media}
                  index={index}
                  inLibrary={Boolean(getEntry(mediaKey(media)))}
                  onOpen={() => onOpenMedia(media)}
                  onQuickAdd={() => quickAdd(media)}
                />
              ))}
            </div>

            <div className="mt-9 flex flex-col items-center gap-3">
              {loadMoreError && (
                <p className="flex items-center gap-2 text-[12.5px] text-[#ffb1a6]">
                  <AlertTriangle size={14} />
                  {loadMoreError}
                </p>
              )}
              {pageInfo?.hasNextPage ? (
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="btn btn-soft min-w-[190px] h-10 px-5 text-[13px]"
                >
                  {loadingMore ? (
                    <>
                      <LoaderCircle size={15} className="animate-spin" />
                      Loading more…
                    </>
                  ) : (
                    'Load more titles'
                  )}
                </button>
              ) : (
                <p className="text-[11.5px] font-medium text-muted/60">That&apos;s the whole aisle for these filters.</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
