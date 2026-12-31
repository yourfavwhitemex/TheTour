import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-700-italic.css'
import '@fontsource/lilita-one/latin-400.css'
import './styles.css'
import { App } from './App'
import { listen, opening } from './ui/fx'
import { adoptCharacters, boot, toast } from './store/store'
import { refreshCharacters } from './data/characters'
/** Drops the saved copy of the app, never the scores, and loads it new. */
const freshStart = async () => { try { for (const k of await caches.keys()) if (k.startsWith('gf-')) await caches.delete(k); for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister() } catch { /* nothing saved */ } location.replace(`${location.pathname}?r=${Date.now()}`) }
/** Scores are already saved on the phone, so a broken screen only ever needs a reload. */
class Safety extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() { return this.state.bad ? <div className="mow grid min-h-dvh place-content-center gap-4 px-6 text-center text-cream"><h1 className="text-[28px]">This screen stopped working</h1><p>Your scores are saved on this phone.</p><button className="btn gold" onClick={() => void freshStart()}>Reload</button></div> : this.props.children }
}
listen()
createRoot(document.getElementById('root')!).render(<Safety><App /></Safety>)
boot().then(opening).catch(e => { console.error(e); toast('Could not open your saved trips. Reload to try again.', 'bad') })
/** Everything the first screen doesn't need waits until it is up: new golfers from World Tour, then the offline copy. */
const later = (f: () => void) => { const g = () => setTimeout(f, 3500); if (document.readyState === 'complete') g(); else addEventListener('load', g) }
later(() => { void refreshCharacters().then(adoptCharacters).catch(() => {}) })
if ('serviceWorker' in navigator && (!(window as any).claude && location.protocol === 'https:' || location.hostname === 'localhost')) {
  const had = !!navigator.serviceWorker.controller; let used = false; addEventListener('pointerdown', () => { used = true }, { once: true })
  // a newer app finished downloading: switch to it now if nobody has touched the screen, otherwise next time it opens
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !used) location.reload() })
  later(() => { navigator.serviceWorker.register('./sw.js').catch(() => {}) })
}
