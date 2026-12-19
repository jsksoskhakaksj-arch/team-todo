/**
 * Phone push alerts: the browser subscription is sent to the server, so
 * messages, posts and homework arrive even when the app is closed.
 */

export function pushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    typeof Notification !== 'undefined'
  )
}

export function isIOS() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in document)
}

export function isStandalone() {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return Boolean(nav.standalone) || window.matchMedia('(display-mode: standalone)').matches
}

/** True on iPhone/iPad in Safari before the app is added to the home screen. */
export function needsIOSInstall() {
  return isIOS() && !isStandalone()
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** The service worker may still be starting on the first page load. */
async function getSwReg(timeoutMs = 6000): Promise<ServiceWorkerRegistration | undefined> {
  const existing = await navigator.serviceWorker.getRegistration()
  if (existing) return existing
  return await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), timeoutMs)),
  ])
}

/** Create (or reuse) the push subscription and save it on the server. */
export async function subscribePush(boardId: string, userId: string, name: string): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  try {
    const reg = await getSwReg()
    if (!reg || !reg.pushManager) return false
    const res = await fetch('/api/push/key')
    if (!res.ok) return false
    const data = await res.json()
    if (!data || typeof data.key !== 'string' || !data.key) return false
    let sub = await reg.pushManager.getSubscription()
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(data.key),
      })
    }
    const saved = await fetch(`/api/push/subscribe?b=${encodeURIComponent(boardId)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId, name, subscription: sub.toJSON() }),
    })
    return saved.ok
  } catch {
    return false
  }
}

/** Stop phone push alerts when the person turns notifications off. */
export async function unsubscribePush(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  try {
    const reg = await getSwReg(2500)
    const sub = reg ? await reg.pushManager?.getSubscription() : null
    if (!sub) return
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {})
    await sub.unsubscribe().catch(() => {})
  } catch {
    /* ignore: nothing to remove */
  }
}
