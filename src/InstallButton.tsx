import { useEffect, useState } from 'react'
import { Emo } from './ui'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

function isIos() {
  const ua = navigator.userAgent
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function InstallButton() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(isStandalone())
  const [helpOpen, setHelpOpen] = useState(false)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
      setHelpOpen(false)
    }
    const mq = window.matchMedia('(display-mode: standalone)')
    const onMode = () => setInstalled(isStandalone())
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    mq.addEventListener?.('change', onMode)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      mq.removeEventListener?.('change', onMode)
    }
  }, [])

  if (installed) return null

  const ios = isIos()

  const install = async () => {
    if (deferred) {
      await deferred.prompt()
      const choice = await deferred.userChoice
      if (choice.outcome === 'accepted') setDeferred(null)
      return
    }
    setHelpOpen(true)
  }

  return (
    <>
      <button type="button" className="install-btn" onClick={install}>
        📲 INSTALL
      </button>
      {helpOpen ? (
        <div className="gate" role="dialog" aria-modal="true" aria-label="Install this board" onClick={() => setHelpOpen(false)}>
          <div className="gate-card install-card" onClick={(e) => e.stopPropagation()}>
            <div className="gate-emoji">
              <Emo k="pin" />
            </div>
            <h2>PUT THIS BOARD ON YOUR SCREEN</h2>
            <p>After you install it, the board opens like an app. Your work stays the same.</p>
            {ios ? (
              <ol className="install-steps">
                <li>Tap the Share button at the bottom of Safari.</li>
                <li>Tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong>.</li>
              </ol>
            ) : (
              <ol className="install-steps">
                <li>
                  On a computer, tap the install icon in the address bar. Or open the browser menu and tap{' '}
                  <strong>Install app</strong>.
                </li>
                <li>
                  On a phone, open the browser menu and tap <strong>Install app</strong> or{' '}
                  <strong>Add to Home screen</strong>.
                </li>
              </ol>
            )}
            <button type="button" onClick={() => setHelpOpen(false)}>
              GOT IT
            </button>
          </div>
        </div>
      ) : null}
    </>
  )
}
