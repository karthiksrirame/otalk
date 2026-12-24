import { useCallback, useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import type { PreviewSession } from '@shared/types'
import { isSupabaseConfigured, supabase } from './supabase'
import { clearPreviewSession, loadPreviewSession, savePreviewSession } from './storage'

export interface AppUser {
  id: string
  name: string
  email: string | null
  mode: 'preview' | 'supabase'
  joinedAt: number
}

interface AuthState {
  ready: boolean
  user: AppUser | null
  previewSignIn: (name: string) => void
  signOut: () => Promise<void>
}

export function useAuth(): AuthState {
  const previewEnabled = !isSupabaseConfigured
  const [preview, setPreview] = useState<PreviewSession | null>(() =>
    previewEnabled ? loadPreviewSession() : null
  )
  const [supaUser, setSupaUser] = useState<User | null>(null)
  const [ready, setReady] = useState(previewEnabled)

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return
    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        setSupaUser(data.session?.user ?? null)
        setReady(true)
      })
      .catch(() => {
        if (!active) return
        setSupaUser(null)
        setReady(true)
      })

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      setSupaUser(session?.user ?? null)
      setReady(true)
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  const previewSignIn = useCallback((name: string): void => {
    const displayName = name.trim().slice(0, 40)
    if (!displayName) return
    const session: PreviewSession = { mode: 'preview', displayName, joinedAt: Date.now() }
    savePreviewSession(session)
    setPreview(session)
  }, [])

  const signOut = useCallback(async (): Promise<void> => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut()
      return
    }
    clearPreviewSession()
    setPreview(null)
  }, [])

  const user = useMemo<AppUser | null>(() => {
    if (isSupabaseConfigured) {
      if (!supaUser) return null
      const meta = supaUser.user_metadata as Record<string, unknown> | undefined
      const metaName = [meta?.display_name, meta?.full_name, meta?.name].find(
        (value): value is string => typeof value === 'string' && value.trim().length > 0
      )
      const fallback = supaUser.email?.split('@')[0] || 'Member'
      const joined = supaUser.created_at ? Date.parse(supaUser.created_at) : Number.NaN
      return {
        id: supaUser.id,
        name: (metaName || fallback).trim().slice(0, 40),
        email: supaUser.email ?? null,
        mode: 'supabase',
        joinedAt: Number.isFinite(joined) ? joined : Date.now()
      }
    }
    if (!preview) return null
    return {
      id: 'preview-local',
      name: preview.displayName,
      email: null,
      mode: 'preview',
      joinedAt: preview.joinedAt
    }
  }, [preview, supaUser])

  return { ready, user, previewSignIn, signOut }
}
