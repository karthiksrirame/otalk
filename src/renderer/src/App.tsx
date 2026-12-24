import { useCallback, useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { Media } from '@shared/types'
import { useAuth, type AppUser } from './lib/useAuth'
import { LibraryProvider, useLibrary } from './lib/library'
import { RelayProvider } from './lib/relay'
import { CallProvider } from './lib/call'
import type { PageId } from './lib/navigation'
import { CallOverlay } from './components/CallOverlay'
import { InviteGate } from './components/InviteGate'
import { LogoMark } from './components/Logo'
import { MediaDetailModal } from './components/MediaDetailModal'
import { Sidebar } from './components/Sidebar'
import { Home } from './pages/Home'
import { Discover } from './pages/Discover'
import { Library } from './pages/Library'
import { Messages } from './pages/Messages'
import { Calls } from './pages/Calls'
import { Settings } from './pages/Settings'

function BootSplash() {
  return (
    <div className="grain relative flex h-full w-full flex-col items-center justify-center bg-void text-paper">
      <div className="app-drag absolute inset-x-0 top-0 h-[42px]" aria-hidden="true" />
      <div className="animate-float">
        <LogoMark size={54} />
      </div>
      <div className="mt-4 text-[15px] font-extrabold tracking-[0.1em] text-paper">OTALK</div>
      <div className="mt-2 flex items-center gap-2 text-[12px] font-medium text-muted">
        <LoaderCircle size={13} className="animate-spin" />
        Opening the clubhouse…
      </div>
    </div>
  )
}

function Shell({ user, onSignOut }: { user: AppUser; onSignOut: () => Promise<void> | void }) {
  const { entries } = useLibrary()
  const [page, setPage] = useState<PageId>('home')
  const [selectedMedia, setSelectedMedia] = useState<Media | null>(null)
  const mainRef = useRef<HTMLElement>(null)

  const navigate = useCallback((next: PageId) => {
    setSelectedMedia(null)
    setPage(next)
  }, [])

  const openMedia = useCallback((media: Media) => {
    setSelectedMedia(media)
  }, [])

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 })
  }, [page])

  return (
    <div className="flex h-full w-full overflow-hidden bg-void text-paper">
      {/* Invisible drag strip for the frameless-feeling window. Sits above pages, below native window controls. */}
      <div className="app-drag fixed inset-x-0 top-0 z-[90] h-[42px]" aria-hidden="true" />

      <Sidebar user={user} active={page} onNavigate={navigate} libraryCount={entries.length} />

      <main ref={mainRef} className="soft-scrollbar relative min-w-0 flex-1 overflow-y-auto">
        <div key={page} className="min-h-full">
          {page === 'home' && <Home user={user} onNavigate={navigate} onOpenMedia={openMedia} />}
          {page === 'discover' && <Discover onOpenMedia={openMedia} />}
          {page === 'library' && <Library onNavigate={navigate} onOpenMedia={openMedia} />}
          {page === 'messages' && <Messages onNavigate={navigate} onOpenMedia={openMedia} />}
          {page === 'calls' && <Calls onNavigate={navigate} />}
          {page === 'settings' && <Settings user={user} onSignOut={onSignOut} />}
        </div>
      </main>

      <CallOverlay />
      <MediaDetailModal media={selectedMedia} onClose={() => setSelectedMedia(null)} />
    </div>
  )
}

export default function App() {
  const { ready, user, previewSignIn, signOut } = useAuth()

  if (!ready) return <BootSplash />
  if (!user) return <InviteGate onPreviewEnter={previewSignIn} />

  return (
    <LibraryProvider>
      <RelayProvider userName={user.name}>
        <CallProvider>
          <Shell user={user} onSignOut={signOut} />
        </CallProvider>
      </RelayProvider>
    </LibraryProvider>
  )
}
