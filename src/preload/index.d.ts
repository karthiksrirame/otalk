import type { DesktopApi } from '../shared/types'

declare global {
  interface Window {
    otalk: DesktopApi
  }
}

export {}
