import {
  Compass,
  House,
  Library,
  MessageCircle,
  PhoneCall,
  Settings,
  Sparkles,
  type LucideIcon
} from 'lucide-react'
import type { AppUser } from '../lib/useAuth'
import type { PageId } from '../lib/navigation'
import { initials } from '../lib/format'
import { Wordmark } from './Logo'

interface NavItem {
  id: PageId
  label: string
  icon: LucideIcon
}

const EXPLORE_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'library', label: 'Library', icon: Library }
]

const CONNECT_ITEMS: NavItem[] = [
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'calls', label: 'Calls', icon: PhoneCall }
]

export function Sidebar({
  user,
  active,
  onNavigate,
  libraryCount
}: {
  user: AppUser
  active: PageId
  onNavigate: (page: PageId) => void
  libraryCount: number
}) {
  const renderItem = (item: NavItem) => {
    const Icon = item.icon
    const isActive = active === item.id
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onNavigate(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`group flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[13.5px] font-semibold transition-colors ${
          isActive
            ? 'bg-lilac/[0.13] text-paper shadow-[inset_0_0_0_1px_rgba(201,184,255,0.15)]'
            : 'text-muted hover:bg-white/[0.035] hover:text-paper'
        }`}
      >
        <Icon
          size={17}
          strokeWidth={isActive ? 2.2 : 1.9}
          className={isActive ? 'text-lilac' : 'text-muted transition-colors group-hover:text-paper'}
        />
        <span>{item.label}</span>
        {item.id === 'library' && libraryCount > 0 && (
          <span
            className={`ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
              isActive ? 'bg-lilac text-void' : 'bg-panel-2 text-muted'
            }`}
          >
            {libraryCount > 999 ? '999+' : libraryCount}
          </span>
        )}
        {isActive && item.id !== 'library' && (
          <span className="ml-auto h-1.5 w-1.5 rounded-full bg-lilac" />
        )}
      </button>
    )
  }

  return (
    <aside className="relative z-20 flex h-full w-[236px] shrink-0 flex-col border-r border-line bg-black">
      <div className="px-5 pb-4 pt-14">
        <button type="button" onClick={() => onNavigate('home')} className="block text-left">
          <Wordmark />
        </button>
      </div>

      <div className="mx-4 mb-5 rounded-2xl border border-line bg-gradient-to-br from-panel-2/80 to-ink p-3.5">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-40" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-mint" />
          </span>
          <span className="text-[12px] font-bold text-paper">
            {libraryCount === 0 ? 'Your shelf is open' : 'Your shelf is live'}
          </span>
        </div>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
          {libraryCount === 0
            ? 'Search AniList or import your MAL list to start your mixed shelf.'
            : `${libraryCount} ${libraryCount === 1 ? 'title' : 'titles'} on your mixed shelf · AniList + MAL.`}
        </p>
      </div>

      <nav className="soft-scrollbar flex-1 overflow-y-auto px-3">
        <div className="px-3 pb-2 text-[9.5px] font-bold uppercase tracking-[0.2em] text-muted/60">Explore</div>
        <div className="space-y-1">{EXPLORE_ITEMS.map(renderItem)}</div>

        <div className="mt-6 flex items-center gap-2 px-3 pb-2">
          <span className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-muted/60">Connect</span>
          <Sparkles size={11} className="text-gold/70" />
        </div>
        <div className="space-y-1">{CONNECT_ITEMS.map(renderItem)}</div>
      </nav>

      <div className="p-4">
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors ${
            active === 'settings'
              ? 'border-lilac/35 bg-lilac/[0.08]'
              : 'border-line bg-panel/60 hover:border-lilac/25 hover:bg-panel'
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-lilac to-[#ff9c8a] text-[12px] font-extrabold text-void">
            {initials(user.name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-bold text-paper">{user.name}</span>
            <span
              className={`mt-0.5 block truncate text-[10.5px] font-semibold ${
                user.mode === 'preview' ? 'text-gold/90' : 'text-mint/90'
              }`}
            >
              {user.mode === 'preview' ? 'Local preview' : user.email || 'Invited member'}
            </span>
          </span>
          <Settings size={15} className="shrink-0 text-muted" />
        </button>
        <div className="mt-3 text-center text-[9.5px] font-semibold uppercase tracking-[0.15em] text-muted/50">
          Otalk v0.1.0 · Windows
        </div>
      </div>
    </aside>
  )
}
