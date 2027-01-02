import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './board.css'
import './sections.css'
import './image-fix.css'
import './install.css'
import './notifications.css'
import './social.css'
import './features.css'
import './interactions.css'
import './skins.css'
import './skins-curious.css'
import './skins-ronin.css'
import './skins-ronin-home.css'
import './skins-ronin-social.css'
import './skins-ronin-more.css'
import './skins-ronin-round.css'
import './skins-ember.css'
import './skins-ember-empty.css'
import './skins-ember-emo.css'
import './u52.css'
import './bot.css'
import './update.css'
import './duplicates.css'
import './confirm.css'
import './ai.css'
import './markdown.css'
import './npc.css'
import './roles.css'
import './notif-click'
import { applySkin, readSkin } from './skins'

// Apply the saved skin before the first paint.
applySkin(readSkin())

// Register the service worker so the board can be installed to the home screen / desktop.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* install stays optional; the board works without it */
    })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
