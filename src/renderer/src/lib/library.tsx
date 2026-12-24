import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react'
import type { EntrySource, EntryStatus, LibraryEntry, MalSnapshot, Media } from '@shared/types'
import { mediaKey, totalUnitsFor } from './format'
import type { MalPlanChoice, MalPlanRow } from './mal'
import { clearStoredLibrary, loadLibrary, saveLibrary } from './storage'

export interface EntryPatch {
  status?: EntryStatus
  score?: number | null
  progress?: number
  favorite?: boolean
  notes?: string
  rewatchCount?: number
}

export interface IncrementResult {
  entry: LibraryEntry
  completedNow: boolean
  startedNow: boolean
  alreadyFinished: boolean
}

interface LibraryContextValue {
  entries: LibraryEntry[]
  getEntry: (key: string) => LibraryEntry | undefined
  addEntry: (media: Media, patch?: EntryPatch) => LibraryEntry
  updateEntry: (key: string, patch: EntryPatch) => LibraryEntry | null
  removeEntry: (key: string) => void
  incrementProgress: (key: string) => IncrementResult | null
  applyMalPlan: (rows: MalPlanRow[], choices: Record<string, MalPlanChoice>) => void
  resetLibrary: () => void
}

const LibraryContext = createContext<LibraryContextValue | null>(null)

function clampScore(score: number | null | undefined): number | null {
  if (typeof score !== 'number' || !Number.isFinite(score)) return null
  return Math.min(10, Math.max(0, Math.round(score * 10) / 10))
}

function clampProgress(media: Media, progress: number | undefined): number {
  const total = totalUnitsFor(media)
  const value = typeof progress === 'number' && Number.isFinite(progress) ? Math.floor(progress) : 0
  return Math.max(0, total ? Math.min(total, value) : value)
}

function sourceList(sources: EntrySource[] | undefined): EntrySource[] {
  return sources && sources.length > 0 ? Array.from(new Set(sources)) : ['anilist']
}

function mergeSources(sources: EntrySource[] | undefined, extra: EntrySource[]): EntrySource[] {
  return Array.from(new Set([...sourceList(sources), ...extra]))
}

function snapshotOf(row: MalPlanRow): MalSnapshot {
  return {
    malId: row.item.malId,
    status: row.item.status,
    score: row.item.score,
    progress: row.item.progress,
    updatedAt: row.item.updatedAt
  }
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<LibraryEntry[]>(() => loadLibrary())

  useEffect(() => {
    saveLibrary(entries)
  }, [entries])

  const getEntry = useCallback(
    (key: string) => entries.find((entry) => entry.key === key),
    [entries]
  )

  const addEntry = useCallback(
    (media: Media, patch: EntryPatch = {}): LibraryEntry => {
      const key = mediaKey(media)
      const existing = entries.find((entry) => entry.key === key)
      const now = Date.now()
      const base: LibraryEntry =
        existing ??
        ({
          key,
          media,
          status: 'CURRENT',
          score: null,
          progress: 0,
          favorite: false,
          notes: '',
          rewatchCount: 0,
          updatedAt: now,
          sources: ['anilist'],
          malSnapshot: null
        } satisfies LibraryEntry)

      const merged: LibraryEntry = {
        ...base,
        media,
        status: patch.status ?? base.status,
        score: patch.score !== undefined ? clampScore(patch.score) : base.score,
        progress: patch.progress !== undefined ? clampProgress(media, patch.progress) : base.progress,
        favorite: patch.favorite ?? base.favorite,
        notes: patch.notes !== undefined ? patch.notes.slice(0, 4000) : base.notes,
        rewatchCount: patch.rewatchCount !== undefined ? Math.max(0, Math.floor(patch.rewatchCount)) : base.rewatchCount,
        updatedAt: now,
        sources: existing ? mergeSources(existing.sources, ['anilist']) : ['anilist'],
        malSnapshot: existing?.malSnapshot ?? null
      }

      setEntries((prev) =>
        prev.some((entry) => entry.key === key)
          ? prev.map((entry) => (entry.key === key ? merged : entry))
          : [merged, ...prev]
      )
      return merged
    },
    [entries]
  )

  const updateEntry = useCallback(
    (key: string, patch: EntryPatch): LibraryEntry | null => {
      const existing = entries.find((entry) => entry.key === key)
      if (!existing) return null
      const updated: LibraryEntry = {
        ...existing,
        status: patch.status ?? existing.status,
        score: patch.score !== undefined ? clampScore(patch.score) : existing.score,
        progress: patch.progress !== undefined ? clampProgress(existing.media, patch.progress) : existing.progress,
        favorite: patch.favorite ?? existing.favorite,
        notes: patch.notes !== undefined ? patch.notes.slice(0, 4000) : existing.notes,
        rewatchCount: patch.rewatchCount !== undefined ? Math.max(0, Math.floor(patch.rewatchCount)) : existing.rewatchCount,
        updatedAt: Date.now()
      }
      setEntries((prev) => prev.map((entry) => (entry.key === key ? updated : entry)))
      return updated
    },
    [entries]
  )

  const removeEntry = useCallback((key: string): void => {
    setEntries((prev) => prev.filter((entry) => entry.key !== key))
  }, [])

  const incrementProgress = useCallback(
    (key: string): IncrementResult | null => {
      const existing = entries.find((entry) => entry.key === key)
      if (!existing) return null

      const total = totalUnitsFor(existing.media)
      if (total !== null && existing.progress >= total) {
        return { entry: existing, completedNow: false, startedNow: false, alreadyFinished: true }
      }

      const nextProgress = existing.progress + 1
      let nextStatus = existing.status
      let startedNow = false
      let completedNow = false

      if (nextStatus === 'PLANNING') {
        nextStatus = 'CURRENT'
        startedNow = true
      }
      if (total !== null && nextProgress >= total && nextStatus !== 'COMPLETED') {
        nextStatus = 'COMPLETED'
        completedNow = true
      }

      const updated: LibraryEntry = {
        ...existing,
        progress: nextProgress,
        status: nextStatus,
        updatedAt: Date.now()
      }
      setEntries((prev) => prev.map((entry) => (entry.key === key ? updated : entry)))
      return { entry: updated, completedNow, startedNow, alreadyFinished: false }
    },
    [entries]
  )

  const applyMalPlan = useCallback(
    (rows: MalPlanRow[], choices: Record<string, MalPlanChoice>): void => {
      const now = Date.now()
      setEntries((prev) => {
        const next = new Map(prev.map((entry) => [entry.key, entry]))
        for (const row of rows) {
          const incomingSources: EntrySource[] = row.enriched ? ['mal', 'anilist'] : ['mal']
          const existing = next.get(row.key) ?? row.existing

          if (row.kind === 'new' && !existing) {
            next.set(row.key, {
              key: row.key,
              media: row.media,
              status: row.item.status,
              score: row.item.score,
              progress: clampProgress(row.media, row.item.progress),
              favorite: false,
              notes: '',
              rewatchCount: row.item.isRepeating ? 1 : 0,
              updatedAt: row.item.updatedAt ?? now,
              sources: incomingSources,
              malSnapshot: snapshotOf(row)
            })
            continue
          }
          if (!existing) continue

          const sources = mergeSources(existing.sources, incomingSources)
          if (row.kind === 'conflict' && choices[row.key] === 'mal') {
            next.set(row.key, {
              ...existing,
              media: row.enriched ? row.media : existing.media,
              status: row.item.status,
              score: row.item.score,
              progress: clampProgress(row.enriched ? row.media : existing.media, row.item.progress),
              updatedAt: row.item.updatedAt ?? now,
              sources,
              malSnapshot: snapshotOf(row)
            })
          } else {
            // "same" or "Keep mine": common fields stay exactly as they are.
            next.set(row.key, {
              ...existing,
              sources,
              malSnapshot: snapshotOf(row)
            })
          }
        }
        return Array.from(next.values()).sort((a, b) => b.updatedAt - a.updatedAt)
      })
    },
    []
  )

  const resetLibrary = useCallback((): void => {
    clearStoredLibrary()
    setEntries([])
  }, [])

  const value = useMemo<LibraryContextValue>(
    () => ({
      entries,
      getEntry,
      addEntry,
      updateEntry,
      removeEntry,
      incrementProgress,
      applyMalPlan,
      resetLibrary
    }),
    [entries, getEntry, addEntry, updateEntry, removeEntry, incrementProgress, applyMalPlan, resetLibrary]
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary(): LibraryContextValue {
  const context = useContext(LibraryContext)
  if (!context) throw new Error('useLibrary must be used inside LibraryProvider')
  return context
}
