import bundled from './characters.json'
import { loadAll, write } from '../store/db'
/** The real Golffellas. Only names and art: game ratings never come near golf handicaps. */
export type SheetName = 'front' | 'react' | 'walk' | 'swing'
export interface Character { id: string; name: string; sheets: string[] }
const REPO = 'https://raw.githubusercontent.com/yourfavwhitemex/Golffellas-WorldTour/main/'
const live = new Map<string, string>()                       // art that arrived after this version of the app was built
let list: Character[] = [...bundled]; const subs = new Set<() => void>()
export const characters = () => list
export const onCharacters = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const character = (id: string | null | undefined) => list.find(c => c.id === id)
export const isCharacter = (a: string) => a !== 'mystery' && !a.startsWith('photo:')
export const sheet = (id: string, s: SheetName) => live.get(`${s}/${id}`) ?? `characters/${s}/${id}.webp`
interface Saved { id: string; name: string; art: Record<string, Blob> }
const add = (s: Saved) => {
  if (list.some(c => c.id === s.id)) return
  for (const [k, b] of Object.entries(s.art)) live.set(`${k}/${s.id}`, URL.createObjectURL(b))
  list = [...list, { id: s.id, name: s.name, sheets: Object.keys(s.art) }]; subs.forEach(f => f())
}
/** Golfers added to the game's roster show up here on their own, and stay on the phone for the course. */
export async function refreshCharacters(): Promise<void> {
  for (const [k, v] of await loadAll<Saved>('meta')) if (k.startsWith('char:')) add(v)
  if ((window as any).claude || !navigator.onLine) return    // inside Claude the page may not reach GitHub
  try {
    const [roster, atlas] = await Promise.all(['data/roster.json', 'sprites/atlas.json'].map(f => fetch(REPO + f).then(r => r.ok ? r.json() : Promise.reject())))
    for (const { name } of roster.golfers as { name: string }[]) {
      const a = atlas.sprites?.[name]; if (!a?.file || list.some(c => c.name === name)) continue
      const id = String(a.file).replace(/^.*\//, '').replace(/\.png$/, ''), art: Record<string, Blob> = {}
      if (!/^[a-z0-9-]+$/.test(id) || list.some(c => c.id === id)) continue   // Chop is still Big Jesse in the game
      await Promise.all(Object.entries({ front: a.full ?? `front/${id}.png`, react: `react/${id}.png`, walk: `walk/${id}.png`, swing: `frontswing/${id}-swing.png` }).map(async ([k, f]) => { const r = await fetch(REPO + 'sprites/' + f); if (r.ok) art[k] = await r.blob() }))
      if (!art.front) continue
      const s = { id, name, art }; await write([['meta', 'char:' + id, s]]).catch(() => {}); add(s)
    }
  } catch { /* no signal: the characters already here keep working */ }
}
