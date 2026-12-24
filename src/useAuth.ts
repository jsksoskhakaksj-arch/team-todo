import { useCallback, useEffect, useState } from 'react'

export interface GoogleUser {
  uid: string
  email: string
  name: string
  picture: string
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: any) => void
          renderButton: (el: HTMLElement, opts: any) => void
          prompt: (cb?: (n: any) => void) => void
          disableAutoSelect: () => void
        }
      }
    }
  }
}

const LS_UID = 'todo-user-id'
const LS_GUID = 'todo-google-uid'
const LS_GEMAIL = 'todo-google-email'
const LS_GNAME = 'todo-google-name'
const LS_GPIC = 'todo-google-picture'

export function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]')
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('load failed')))
      return
    }
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('load failed'))
    document.head.appendChild(s)
  })
}

function readGoogleUser(): GoogleUser | null {
  const uid = localStorage.getItem(LS_GUID)
  if (!uid) return null
  return {
    uid,
    email: localStorage.getItem(LS_GEMAIL) || '',
    name: localStorage.getItem(LS_GNAME) || '',
    picture: localStorage.getItem(LS_GPIC) || '',
  }
}

export function useAuth() {
  const [clientId, setClientId] = useState('')
  const [configured, setConfigured] = useState(false)
  const [googleUser, setGoogleUser] = useState<GoogleUser | null>(() => readGoogleUser())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch('/api/auth/config')
      .then((r) => r.json())
      .then((d) => {
        setClientId(d.clientId || '')
        setConfigured(Boolean(d.clientId))
      })
      .catch(() => {})
  }, [])

  const handleCredential = useCallback(async (credential: string): Promise<{ userId: string; changed: boolean }> => {
    setBusy(true)
    try {
      const currentUserId = localStorage.getItem(LS_UID) || ''
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ idToken: credential, currentUserId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'auth failed')
      localStorage.setItem(LS_GUID, data.googleUid)
      localStorage.setItem(LS_GEMAIL, data.email || '')
      localStorage.setItem(LS_GNAME, data.name || '')
      localStorage.setItem(LS_GPIC, data.picture || '')
      const prev = localStorage.getItem(LS_UID)
      localStorage.setItem(LS_UID, data.userId)
      setGoogleUser({ uid: data.googleUid, email: data.email || '', name: data.name || '', picture: data.picture || '' })
      return { userId: data.userId, changed: Boolean(prev && prev !== data.userId) }
    } finally {
      setBusy(false)
    }
  }, [])

  const signOut = useCallback(() => {
    localStorage.removeItem(LS_GUID)
    localStorage.removeItem(LS_GEMAIL)
    localStorage.removeItem(LS_GNAME)
    localStorage.removeItem(LS_GPIC)
    setGoogleUser(null)
    try { window.google?.accounts?.id?.disableAutoSelect?.() } catch {}
  }, [])

  return { clientId, configured, googleUser, busy, handleCredential, signOut }
}