/**
 * Tapping a phone push notification asks the open app to show that board page.
 * The service worker sends { t: 'open-notif', url }; the app listens to hash changes.
 */
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    const data = event.data
    if (!data || data.t !== 'open-notif' || typeof data.url !== 'string') return
    try {
      const url = new URL(data.url, location.origin)
      if (url.origin !== location.origin) return
      if (url.search !== location.search) {
        location.href = url.href
        return
      }
      if (url.hash && location.hash !== url.hash) location.hash = url.hash
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      /* ignore bad notification links */
    }
  })
}

export {}
