/**
 * Watches for a new deploy. When the built JS file on the server changes,
 * the open page calls onUpdate so it can show a reload notice.
 */
export function startUpdateWatch(onUpdate: () => void): () => void {
  if (!import.meta.env.PROD) return () => {}
  const tag = document.querySelector<HTMLScriptElement>('script[type="module"][src]')
  const mine = tag?.getAttribute('src') || ''
  if (!mine) return () => {}

  let stopped = false
  let shown = false

  const check = async () => {
    if (stopped || shown || document.visibilityState === 'hidden') return
    try {
      const res = await fetch('/api/version', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      const build = typeof data?.build === 'string' ? data.build : ''
      if (build && build !== mine) {
        shown = true
        onUpdate()
      }
    } catch {
      /* offline or server restarting: try again later */
    }
  }

  const timer = window.setInterval(check, 60_000)
  const first = window.setTimeout(check, 4000)
  const onVisible = () => {
    if (document.visibilityState === 'visible') check()
  }
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onVisible)
  window.addEventListener('online', onVisible)
  return () => {
    stopped = true
    window.clearInterval(timer)
    window.clearTimeout(first)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onVisible)
    window.removeEventListener('online', onVisible)
  }
}
