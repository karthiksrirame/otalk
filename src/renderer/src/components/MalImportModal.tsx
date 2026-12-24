import { useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  FileText,
  Globe,
  History,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  Upload,
  X
} from 'lucide-react'
import type { MalImportItem, Media, MediaType } from '@shared/types'
import { useLibrary } from '../lib/library'
import {
  buildMalPlan,
  malLookupKey,
  parseMalXml,
  type MalPlan,
  type MalPlanChoice
} from '../lib/mal'
import { coverUrl, mediaMeta, titleOf } from '../lib/format'
import { useToast } from './Toast'

interface MalImportModalProps {
  onClose: () => void
}

type Stage = 'source' | 'loading' | 'review'

const BADGE = 'rounded-full border px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em]'

export function MalImportModal({ onClose }: MalImportModalProps) {
  const { entries, applyMalPlan } = useLibrary()
  const { notify } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)

  const [stage, setStage] = useState<Stage>('source')
  const [username, setUsername] = useState('')
  const [loadingLabel, setLoadingLabel] = useState('Reading your MAL list…')
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<MalPlan | null>(null)
  const [choices, setChoices] = useState<Record<string, MalPlanChoice>>({})
  const [enrichFailed, setEnrichFailed] = useState(false)
  const [sourceItems, setSourceItems] = useState(0)
  const [applied, setApplied] = useState(false)

  async function resolveAndPlan(items: MalImportItem[]): Promise<void> {
    if (items.length === 0) {
      setError('That MAL list is empty — nothing to import yet.')
      setStage('source')
      return
    }
    setLoadingLabel(`Enriching ${items.length} ${items.length === 1 ? 'title' : 'titles'} with AniList…`)
    const lookup = new Map<string, Media>()
    let failed = false
    for (const type of ['ANIME', 'MANGA'] as MediaType[]) {
      const ids = Array.from(
        new Set(items.filter((item) => item.type === type).map((item) => item.malId))
      )
      for (let i = 0; i < ids.length; i += 50) {
        const result = await window.otalk.anilist.byMal(ids.slice(i, i + 50), type)
        if (!result.ok) {
          failed = true
          continue
        }
        for (const media of result.data) {
          if (media.idMal) lookup.set(malLookupKey(media.type, media.idMal), media)
        }
      }
    }
    const nextPlan = buildMalPlan(items, lookup, entries)
    const defaults: Record<string, MalPlanChoice> = {}
    for (const row of nextPlan.rows) {
      if (row.kind === 'conflict' && row.existing) defaults[row.key] = 'local'
    }
    setSourceItems(items.length)
    setEnrichFailed(failed)
    setChoices(defaults)
    setPlan(nextPlan)
    setStage('review')
  }

  async function handleFetch(): Promise<void> {
    const clean = username.trim()
    if (!clean) {
      setError('Type your MyAnimeList username first.')
      return
    }
    setError(null)
    setStage('loading')
    setLoadingLabel(`Fetching ${clean}'s public MAL lists from MyAnimeList…`)
    try {
      const result = await window.otalk.mal.fetchList(clean)
      if (!result.ok) {
        setError(result.error.message)
        setStage('source')
        return
      }
      await resolveAndPlan(result.items)
    } catch {
      setError('The MAL import stopped unexpectedly. Try the XML export instead.')
      setStage('source')
    }
  }

  async function handleXmlFile(file: File | null): Promise<void> {
    if (!file) return
    setError(null)
    setStage('loading')
    setLoadingLabel('Reading your MAL XML export…')
    try {
      const xml = await file.text()
      const items = parseMalXml(xml)
      await resolveAndPlan(items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that MAL XML file.')
      setStage('source')
    }
  }

  function setChoice(key: string, choice: MalPlanChoice): void {
    setChoices((prev) => ({ ...prev, [key]: choice }))
  }

  function handleApply(): void {
    if (!plan) return
    applyMalPlan(plan.rows, choices)
    const added = plan.counts.new
    const usedMal = plan.rows.filter((row) => row.kind === 'conflict' && choices[row.key] === 'mal').length
    const kept = plan.counts.conflict - usedMal
    const bits = [`${added} added`]
    if (usedMal > 0) bits.push(`${usedMal} updated from MAL`)
    if (kept > 0) bits.push(`${kept} kept as yours`)
    notify(`MAL import applied · ${bits.join(' · ')}`)
    setApplied(true)
  }

  const conflicts = plan?.rows.filter((row) => row.kind === 'conflict') ?? []
  const fresh = plan?.rows.filter((row) => row.kind === 'new') ?? []
  const malChoices = plan?.rows.filter((row) => row.kind === 'conflict' && choices[row.key] === 'mal').length ?? 0

  return (
    <div
      className="animate-fade fixed inset-0 z-[85] flex items-center justify-center bg-black/75 px-6 pb-6 pt-12 backdrop-blur-[6px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && stage !== 'loading') onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mal-import-title"
        className="animate-modal-in flex max-h-[calc(100vh-76px)] w-full max-w-[720px] flex-col overflow-hidden rounded-[28px] border border-line bg-ink shadow-[0_46px_120px_-24px_rgba(0,0,0,0.95)]"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line/70 px-6 py-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#4b6fd8] text-[16px] font-extrabold text-white">
              M
            </span>
            <div>
              <div className="eyebrow">One mixed shelf</div>
              <h2 id="mal-import-title" className="mt-0.5 text-[21px] font-bold leading-tight tracking-[-0.03em] text-paper">
                Import from MyAnimeList
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                Anime and manga land beside your AniList rows. Matching titles merge; never silently overwritten.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={stage === 'loading'}
            aria-label="Close MAL import"
            className="icon-btn shrink-0 border border-line bg-panel text-muted hover:border-lilac/30 hover:text-paper"
          >
            <X size={17} />
          </button>
        </header>

        <div className="soft-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {stage === 'source' && (
            <div className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-coral/25 bg-coral/[0.08] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#ffb1a6]"
                >
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <section className="rounded-[22px] border border-line bg-panel/60 p-4">
                <div className="flex items-center gap-2 text-[13px] font-bold text-paper">
                  <Globe size={15} className="text-lilac" />
                  Public list · username
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  Enter your MAL username to pull your public anime and manga lists straight from MyAnimeList. No MAL
                  password or API key is needed. Private lists should use the XML export below.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={username}
                    onChange={(event) => setUsername(event.target.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void handleFetch()
                    }}
                    placeholder="MAL username"
                    aria-label="MyAnimeList username"
                    autoComplete="off"
                    spellCheck={false}
                    className="field h-[42px] min-w-0 flex-1 text-[13.5px]"
                  />
                  <button type="button" onClick={() => void handleFetch()} className="btn btn-primary h-[42px] shrink-0 px-4 text-[12.5px]">
                    <RefreshCw size={14} />
                    Fetch list
                  </button>
                </div>
              </section>

              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-line/70" />
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted/60">or offline export</span>
                <span className="h-px flex-1 bg-line/70" />
              </div>

              <section className="rounded-[22px] border border-line bg-panel/60 p-4">
                <div className="flex items-center gap-2 text-[13px] font-bold text-paper">
                  <FileText size={15} className="text-mint" />
                  MAL XML export · works offline
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  On MyAnimeList open <span className="font-semibold text-paper/85">Profile → Anime List (or Manga List) → Export</span>,
                  download the XML, then choose it here. This includes private lists and needs no network.
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xml,text/xml,application/xml"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null
                    event.target.value = ''
                    void handleXmlFile(file)
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="btn btn-soft mt-3 h-10 w-full text-[12.5px]"
                >
                  <Upload size={14} />
                  Choose MAL XML file
                </button>
              </section>

              <div className="flex items-start gap-2.5 rounded-2xl border border-gold/20 bg-gold/[0.05] px-3.5 py-3 text-[11.5px] leading-relaxed text-paper/75">
                <ShieldAlert size={14} className="mt-0.5 shrink-0 text-gold" />
                <span>
                  <span className="font-bold text-paper">Write-back needs credentials.</span> Import and conflict review work
                  now. Pushing edits back to MAL automatically needs a MAL API client ID/secret, which isn&apos;t in this
                  build — so edits stay on this PC.
                </span>
              </div>
            </div>
          )}

          {stage === 'loading' && (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-lilac/20 bg-lilac/[0.08] text-lilac">
                <LoaderCircle size={24} className="animate-spin" />
              </span>
              <div className="mt-4 text-[14px] font-bold text-paper">{loadingLabel}</div>
              <p className="mt-1.5 max-w-[360px] text-[12px] leading-relaxed text-muted">
                AniList lookups are queued politely so rate limits are respected. Large lists can take a few seconds.
              </p>
            </div>
          )}

          {stage === 'review' && plan && !applied && (
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-mint/20 bg-mint/[0.06] px-3.5 py-3">
                  <div className="text-[22px] font-extrabold leading-none text-mint">{plan.counts.new}</div>
                  <div className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">New to add</div>
                </div>
                <div className={`rounded-2xl border px-3.5 py-3 ${conflicts.length > 0 ? 'border-gold/25 bg-gold/[0.06]' : 'border-line bg-panel/60'}`}>
                  <div className={`text-[22px] font-extrabold leading-none ${conflicts.length > 0 ? 'text-gold' : 'text-paper'}`}>
                    {plan.counts.conflict}
                  </div>
                  <div className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Conflicts to decide</div>
                </div>
                <div className="rounded-2xl border border-line bg-panel/60 px-3.5 py-3">
                  <div className="text-[22px] font-extrabold leading-none text-paper/80">{plan.counts.same}</div>
                  <div className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Already matching</div>
                </div>
              </div>

              <p className="text-[12px] leading-relaxed text-muted">
                <span className="font-semibold text-paper/85">{sourceItems} MAL {sourceItems === 1 ? 'row' : 'rows'}</span>{' '}
                read. Matching AniList cards enrich titles, covers and metadata. Nothing changes on your shelf until you
                apply.
              </p>

              {enrichFailed && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-gold/20 bg-gold/[0.05] px-3.5 py-3 text-[11.5px] leading-relaxed text-paper/75">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-gold" />
                  <span>AniList couldn&apos;t enrich every lookup, so some rows will use clean MAL cards (marked &ldquo;MAL only&rdquo;).</span>
                </div>
              )}

              {conflicts.length > 0 && (
                <section>
                  <h3 className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.14em] text-gold">
                    <ShieldAlert size={14} />
                    Conflicts · choose per title
                  </h3>
                  <div className="mt-2.5 space-y-2.5">
                    {conflicts.map((row) => {
                      const active = choices[row.key] ?? 'local'
                      const cover = coverUrl(row.media, 'medium')
                      return (
                        <div key={row.key} className="rounded-[20px] border border-line bg-panel/70 p-3.5">
                          <div className="flex items-start gap-3">
                            <div className="h-[58px] w-[42px] shrink-0 overflow-hidden rounded-lg border border-line bg-panel-2">
                              {cover ? (
                                <img src={cover} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[16px] font-black text-white/20">
                                  {row.item.title.slice(0, 1)}
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13.5px] font-bold text-paper">{titleOf(row.existing?.media ?? row.media)}</div>
                              <div className="mt-0.5 text-[11px] text-muted">
                                {row.item.type === 'ANIME' ? 'Anime' : 'Manga'}
                                {row.existing?.media ? ` · ${mediaMeta(row.existing.media)}` : ''}
                              </div>
                              <ul className="mt-1.5 space-y-0.5">
                                {row.differences.map((diff) => (
                                  <li key={diff} className="text-[11.5px] leading-relaxed text-paper/75">
                                    · {diff}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setChoice(row.key, 'local')}
                              aria-pressed={active === 'local'}
                              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl border text-[12px] font-bold transition-colors ${
                                active === 'local'
                                  ? 'border-lilac/45 bg-lilac/15 text-lilac'
                                  : 'border-line bg-panel-2/60 text-muted hover:border-lilac/25 hover:text-paper'
                              }`}
                            >
                              {active === 'local' && <Check size={13} />}
                              Keep mine
                            </button>
                            <button
                              type="button"
                              onClick={() => setChoice(row.key, 'mal')}
                              aria-pressed={active === 'mal'}
                              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl border text-[12px] font-bold transition-colors ${
                                active === 'mal'
                                  ? 'border-mint/45 bg-mint/15 text-mint'
                                  : 'border-line bg-panel-2/60 text-muted hover:border-mint/25 hover:text-paper'
                              }`}
                            >
                              {active === 'mal' && <Check size={13} />}
                              Use MAL
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {fresh.length > 0 && (
                <section>
                  <h3 className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.14em] text-lilac">
                    <History size={14} />
                    New rows
                  </h3>
                  <div className="mt-2.5 max-h-[210px] space-y-1.5 overflow-y-auto pr-1">
                    {fresh.map((row) => (
                      <div key={row.key} className="flex items-center gap-2.5 rounded-xl border border-line/70 bg-panel/40 px-3 py-2">
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-paper">{row.item.title}</span>
                        <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.08em] text-muted/65">
                          {row.item.type === 'ANIME' ? 'Anime' : 'Manga'}
                        </span>
                        {row.enriched ? (
                          <span className={`${BADGE} shrink-0 border-lilac/20 bg-lilac/10 text-lilac`}>AniList matched</span>
                        ) : (
                          <span className={`${BADGE} shrink-0 border-gold/20 bg-gold/10 text-gold`}>MAL only</span>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {conflicts.length === 0 && fresh.length === 0 && (
                <div className="rounded-2xl border border-mint/20 bg-mint/[0.06] px-4 py-4 text-[12.5px] text-paper/80">
                  Everything already matches your shelf. Applying only refreshes the MAL snapshot.
                </div>
              )}
            </div>
          )}

          {stage === 'review' && plan && applied && (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-mint/25 bg-mint/10 text-mint">
                <Check size={26} strokeWidth={2.6} />
              </span>
              <h3 className="mt-4 text-[20px] font-bold tracking-[-0.02em] text-paper">Shelf updated.</h3>
              <p className="mt-1.5 max-w-[380px] text-[12.5px] leading-relaxed text-muted">
                MAL rows now sit alongside your AniList rows. Source badges on each entry show where it lives, and your
                choices above were respected.
              </p>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-line/70 px-6 py-4">
          {stage === 'review' && plan && !applied ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setPlan(null)
                  setChoices({})
                  setError(null)
                  setStage('source')
                }}
                className="btn btn-ghost h-10 px-4 text-[12.5px]"
              >
                <ArrowLeft size={14} />
                Choose another source
              </button>
              <button type="button" onClick={handleApply} className="btn btn-primary h-10 px-5 text-[13px]">
                <Check size={15} />
                Apply {plan.counts.new} new · {malChoices} from MAL
              </button>
            </>
          ) : applied ? (
            <>
              <span className="text-[11.5px] text-muted">Your shelf is saved on this PC.</span>
              <button type="button" onClick={onClose} className="btn btn-primary h-10 px-5 text-[13px]">
                Back to library
              </button>
            </>
          ) : (
            <>
              <span className="text-[11.5px] text-muted">AniList + MyAnimeList · one mixed library</span>
              <button type="button" onClick={onClose} disabled={stage === 'loading'} className="btn btn-soft h-10 px-4 text-[12.5px]">
                Close
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}
