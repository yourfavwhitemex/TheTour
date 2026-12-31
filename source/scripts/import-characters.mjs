// Copies the real Golffellas characters into the app, byte for byte. Never edits, resizes or recolours them.
//   node scripts/import-characters.mjs ../Golffellas-WorldTour ../Golffellas
// Reads data/roster.json for who exists and sprites/atlas.json for where their art is.
// Game ratings, play styles and special abilities are deliberately not read into the app.
import { readFileSync, existsSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs'
import { join, basename } from 'node:path'
const repos = process.argv.slice(2); if (!repos.length) { console.error('Give the path to Golffellas-WorldTour'); process.exit(1) }
const out = new URL('../public/characters/', import.meta.url).pathname, list = [], seen = new Set()
rmSync(out, { recursive: true, force: true })
for (const repo of repos) {
  const roster = JSON.parse(readFileSync(join(repo, 'data/roster.json'), 'utf8')), atlas = JSON.parse(readFileSync(join(repo, 'sprites/atlas.json'), 'utf8')).sprites
  for (const { name } of roster.golfers) {
    const a = atlas[name]; if (!a || seen.has(name)) continue                  // World Tour comes first, so its art wins
    const id = basename(a.file, '.png'), files = { front: a.full ?? `front/${id}.png`, react: `react/${id}.png`, walk: `walk/${id}.png`, swing: `frontswing/${id}-swing.png` }, sheets = []
    for (const [k, f] of Object.entries(files)) { const src = join(repo, 'sprites', f); if (!existsSync(src)) continue; mkdirSync(join(out, k), { recursive: true }); copyFileSync(src, join(out, k, id + '.png')); sheets.push(k) }
    if (!sheets.includes('front')) continue
    seen.add(name); list.push({ id, name: name === 'Big Jesse' ? 'Chop' : name, sheets })
  }
}
writeFileSync(new URL('../src/data/characters.json', import.meta.url), JSON.stringify(list, null, 1) + '\n')
console.log(`${list.length} characters: ${list.map(c => c.name).join(', ')}`)
