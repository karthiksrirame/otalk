export type PageId = 'home' | 'discover' | 'library' | 'messages' | 'calls' | 'settings'

export const PAGE_TITLES: Record<PageId, string> = {
  home: 'Home',
  discover: 'Discover',
  library: 'Library',
  messages: 'Messages',
  calls: 'Calls',
  settings: 'Settings'
}
