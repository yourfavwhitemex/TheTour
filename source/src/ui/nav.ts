import { useSyncExternalStore } from 'react'
const read = () => { const h = location.hash.slice(1); return /^[a-z0-9-]+$/.test(h) ? h : 'home' }
export const go = (to: string) => { if (read() === to) scrollTo(0, 0); else location.hash = to }
export const useRoute = () => useSyncExternalStore(f => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, read)
