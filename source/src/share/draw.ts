/** Draws share images on a canvas: 1080x1920 for stories, 1080x1080 for the group chat. Characters are the game's own sprites at whole-number scale. */
import { character, isCharacter, sheet, type SheetName } from '../data/characters'
import { photo } from '../store/store'

export type Format = '9:16' | '1:1'
export interface Who { name: string; avatar: string }
export interface Tile { label: string; who?: Who; name: string; value: string; money?: boolean; tone?: 'up' | 'down' }
export type Spec = { sample: boolean; trip: string; when: string } & (
  | { kind: 'recap'; title: string; course: string; winner: { who: Who[]; text: string }; tiles: Tile[]; quote: string | null; provisional: boolean }
  | { kind: 'podium'; places: { rank: number; who: Who; score: string; cents: string }[] }
  | { kind: 'report'; who: Who; rank: string; score: string; good: boolean; tiles: Tile[]; badges: { icon: string; name: string }[] }
  | { kind: 'badge'; icon: string; name: string; who: Who[]; proof: string }
  | { kind: 'line'; who: Who; pose: 'pump' | 'cheer' | 'shock' | 'sad' | 'idle'; text: string }
  | { kind: 'board'; title: string; status: string; rows: { rank: string; who: Who; sub: string; score: string; cents: string }[] })

const cache = new Map<string, Promise<ImageBitmap | null>>()
const img = (url: string) => { let p = cache.get(url); if (!p) { p = fetch(url).then(r => r.blob()).then(b => createImageBitmap(b)).catch(() => null); cache.set(url, p) } return p }
const SPORT = '"Lilita One"', NUM = '"Barlow Condensed"', BODY = 'Barlow'
type C = CanvasRenderingContext2D
const rr = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r) }
function plate(c: C, x: number, y: number, w: number, h: number, o: { gold?: boolean; r?: number; flat?: boolean } = {}) {
  const r = o.r ?? 30; c.fillStyle = 'rgba(6,20,30,.5)'; rr(c, x, y + 10, w, h, r); c.fill(); c.fillStyle = '#0A1A3A'; rr(c, x - 5, y - 5, w + 10, h + 10, r + 5); c.fill()
  c.fillStyle = o.gold ? '#FFCF4A' : '#8FD0FF'; rr(c, x, y, w, h, r); c.fill(); const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#1B52A2'); g.addColorStop(.45, '#123E7E'); g.addColorStop(1, '#0B2A5C'); c.fillStyle = g; rr(c, x + 6, y + 6, w - 12, h - 12, r - 5); c.fill()
}
interface T { size: number; font?: string; weight?: number; color?: string; align?: CanvasTextAlign; max?: number; outline?: number; italic?: boolean; min?: number }
const setFont = (c: C, o: T, s = o.size) => { c.font = `${o.italic ? 'italic ' : ''}${o.weight ?? 400} ${s}px ${o.font ?? SPORT}, sans-serif` }
function text(c: C, s: string, x: number, y: number, o: T): number {
  let z = o.size; setFont(c, o, z); while (o.max && c.measureText(s).width > o.max && z > (o.min ?? 18)) setFont(c, o, z -= 1)
  if (o.max && c.measureText(s).width > o.max) { while (s.length > 2 && c.measureText(s + '…').width > o.max) s = s.slice(0, -1); s += '…' }
  c.textAlign = o.align ?? 'left'; c.textBaseline = 'alphabetic'; if (o.outline) { c.lineJoin = 'round'; c.strokeStyle = '#0A1A3A'; c.lineWidth = o.outline; c.strokeText(s, x, y + o.outline * .2) } c.fillStyle = o.color ?? '#fff'; c.fillText(s, x, y); return z
}
function wrap(c: C, s: string, o: T, w: number, lines: number): { rows: string[]; size: number } {
  for (let z = o.size; ; z -= 2) { setFont(c, o, z); const rows: string[] = []; let row = ''; for (const word of s.split(' ')) { const t = row ? row + ' ' + word : word; if (row && c.measureText(t).width > w) { rows.push(row); row = word } else row = t } rows.push(row); if (rows.length <= lines || z <= (o.min ?? 26)) return { rows, size: z } }
}
/** Returns the drawn height. `foot` is the ground line. */
async function sprite(c: C, w: Who, pose: 'idle' | 'pump' | 'cheer' | 'shock' | 'sad', cx: number, foot: number, k: number) {
  if (!isCharacter(w.avatar) || !character(w.avatar)) return portrait(c, w, cx, foot - 92 * k, 84 * k)
  const has = character(w.avatar)!.sheets.includes('react') && pose !== 'idle', s: SheetName = has ? 'react' : 'front', b = await img(sheet(w.avatar, s)); if (!b) return
  c.imageSmoothingEnabled = false; c.fillStyle = 'rgba(8,20,24,.35)'; c.beginPath(); c.ellipse(cx, foot, 44 * k, 7 * k, 0, 0, 7); c.fill()
  if (has) c.drawImage(b, ['pump', 'cheer', 'shock', 'sad'].indexOf(pose) * 224, 0, 224, 224, Math.round(cx - 112 * k), Math.round(foot - 202 * k), 224 * k, 224 * k); else c.drawImage(b, 0, 0, 128, 192, Math.round(cx - 64 * k), Math.round(foot - 184 * k), 128 * k, 192 * k)
}
async function portrait(c: C, w: Who, cx: number, cy: number, d: number) {
  c.save(); c.beginPath(); c.arc(cx, cy, d / 2 + 5, 0, 7); c.fillStyle = '#0A1A3A'; c.fill(); c.beginPath(); c.arc(cx, cy, d / 2, 0, 7); c.fillStyle = '#8CC8FF'; c.fill(); c.clip()
  const pic = w.avatar.startsWith('photo:') ? photo(w.avatar.slice(6)) : null, b = await img(pic ?? (character(w.avatar) ? sheet(w.avatar, 'front') : 'art/item/ball.webp'))
  if (b) { if (pic || !character(w.avatar)) { c.imageSmoothingEnabled = true; const s = Math.min(b.width, b.height); c.drawImage(b, (b.width - s) / 2, (b.height - s) / 2, s, s, cx - d / 2, cy - d / 2, d, d); if (!pic) text(c, w.name[0]?.toUpperCase() ?? '?', cx, cy + d * .17, { size: d * .5, color: '#0A1F45', align: 'center' }) }
    else { c.imageSmoothingEnabled = false; const k = Math.max(1, Math.round(d / 68)), a = Math.ceil(d / k); c.drawImage(b, Math.round(64 - a / 2), Math.max(0, 8 - Math.max(0, Math.round((a - 62) / 3))), a, a, Math.round(cx - (a * k) / 2), Math.round(cy - d / 2), a * k, a * k) } }
  c.restore()
}
async function medal(c: C, key: string, cx: number, cy: number, r: number) { const b = await img(`art/badge/${key}.webp`); if (b) { c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(b, cx - r - 6, cy - r - 6, r * 2 + 12, r * 2 + 12) } }
const names = (w: Who[]) => w.length > 3 ? `${w.length} players` : w.map(x => x.name).join(w.length === 2 ? ' and ' : ', ')

async function tile(c: C, t: Tile, x: number, y: number, w: number, h: number) {
  plate(c, x, y, w, h, { r: 24 }); const d = Math.min(96, h - 44), tx = x + (t.who ? d + 40 : 28), max = x + w - tx - 20
  if (t.who) await portrait(c, t.who, x + 22 + d / 2, y + h / 2, d)
  const mid = y + h / 2; text(c, t.label, tx, mid - 32, { size: 26, font: BODY, weight: 600, color: '#C6DBF7', max }); text(c, t.name, tx, mid + 9, { size: 38, max }); text(c, t.value, tx, mid + 50, { size: 36, font: NUM, weight: 700, color: t.tone === 'up' ? '#7DF08F' : t.tone === 'down' ? '#FFA596' : '#FFD84A', max })
}
async function quote(c: C, s: string, x: number, y: number, w: number, h: number, size = 46) { plate(c, x, y, w, h, { gold: true }); const o = { size, font: SPORT, min: 28 }, r = wrap(c, s, o, w - 90, Math.max(1, Math.floor((h - 40) / 46))); const lh = r.size * 1.18, y0 = y + h / 2 - (r.rows.length * lh) / 2 + r.size * .88; r.rows.forEach((t, i) => text(c, t, x + w / 2, y0 + i * lh, { size: r.size, align: 'center', max: w - 60 })) }

export async function render(s: Spec, f: Format, money = true): Promise<Blob> {
  await Promise.all([`40px ${SPORT}`, `700 40px ${NUM}`, `600 40px ${BODY}`].map(x => document.fonts.load(x).catch(() => [])))
  const W = 1080, H = f === '9:16' ? 1920 : 1080, tall = f === '9:16', cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d')!
  const stage = s.kind === 'podium' ? await img('art/ui/podium.webp') : null, cut = tall ? 0 : 580, bg = stage ?? await img(tall ? 'art/ui/az-tall.webp' : 'art/ui/az-wide.webp'); c.fillStyle = '#4a3b8c'; c.fillRect(0, 0, W, H)
  if (bg) { c.imageSmoothingEnabled = false; const k = Math.max(W / bg.width, H / bg.height); c.drawImage(bg, (W - bg.width * k) / 2, stage ? -cut : 0, bg.width * k, bg.height * k) }
  const logo = await img('art/ui/logo.webp'), lw = tall ? 440 : 232, lh = logo ? (lw * logo.height) / logo.width : 0
  if (logo) { c.imageSmoothingEnabled = true; tall ? c.drawImage(logo, (W - lw) / 2, 24, lw, lh) : c.drawImage(logo, 40, 12, lw, lh) }
  const M = 54, w = W - M * 2, foot = H - (tall ? 118 : 40)
  const head = (a: string, b: string) => { if (tall) { text(c, a.toUpperCase(), W / 2, 356, { size: 96, italic: true, align: 'center', outline: 20, max: w }); text(c, b, W / 2, 414, { size: 40, font: BODY, weight: 600, align: 'center', outline: 10, max: w }) } else { text(c, a.toUpperCase(), W - 48, 88, { size: 62, italic: true, align: 'right', outline: 16, max: 600 }); text(c, b, W - 48, 130, { size: 30, font: BODY, weight: 600, align: 'right', outline: 8, max: 600 }) } }
  if (s.kind === 'recap') {
    head(`${s.title} recap`, s.course); const tiles = s.tiles.filter(t => money || !t.money), win = s.winner.who
    if (tall) {
      const top = 460, h = 500; plate(c, M, top, w, h, { gold: true }); c.save(); rr(c, M + 6, top + 6, w - 12, h - 12, 24); c.clip(); const art = await img('art/game/tour.webp'); if (art) { c.globalAlpha = .28; c.imageSmoothingEnabled = false; const k = Math.max(w / art.width, h / art.height); c.drawImage(art, M, top, art.width * k, art.height * k); c.globalAlpha = 1 } c.restore()
      const n = Math.min(3, win.length); for (let i = 0; i < n; i++) await sprite(c, win[i], 'cheer', M + w - 220 - (n - 1 - i) * 180, top + h - 26, 2)
      text(c, n > 1 ? 'Winners' : 'Winner', M + 44, top + 92, { size: 46, color: '#FFD84A' }); const nm = wrap(c, names(win), { size: 92, min: 54 }, n > 1 ? 400 : 480, 2); nm.rows.forEach((r, i) => text(c, r, M + 44, top + 206 + i * nm.size, { size: nm.size, outline: 14, max: n > 1 ? 420 : 520 })); text(c, s.winner.text, M + 44, top + 230 + nm.rows.length * nm.size, { size: 84, font: NUM, weight: 700, color: '#FFD84A', outline: 10 }); if (s.provisional) text(c, 'Provisional', M + 44, top + h - 34, { size: 30, font: BODY, weight: 600, color: '#C6DBF7' })
      const y0 = 1002, th = 186, tw = (w - 28) / 2; for (let i = 0; i < Math.min(6, tiles.length); i++) await tile(c, tiles[i], M + (i % 2) * (tw + 28), y0 + Math.floor(i / 2) * (th + 26), tw, th)
      const qy = y0 + Math.ceil(Math.min(6, tiles.length) / 2) * (th + 26); if (s.quote && foot - qy > 100) await quote(c, s.quote, M, qy, w, Math.min(200, foot - qy - 12))
    } else {
      const top = 172, lwid = 356, q = s.quote ? 130 : 0, h = foot - top - 20 - (q ? q + 24 : 0); plate(c, 44, top, lwid, h, { gold: true }); text(c, win.length > 1 ? 'Winners' : 'Winner', 44 + lwid / 2, top + 56, { size: 34, color: '#FFD84A', align: 'center' }); text(c, names(win), 44 + lwid / 2, top + 116, { size: 58, align: 'center', max: lwid - 40, outline: 10 }); text(c, s.winner.text, 44 + lwid / 2, top + 172, { size: 50, font: NUM, weight: 700, color: '#FFD84A', align: 'center' }); await sprite(c, win[0], 'cheer', 44 + lwid / 2, top + h - 26, 2)
      const x0 = 44 + lwid + 24, tw = (W - 44 - x0 - 20) / 2, rows = Math.ceil(Math.min(6, tiles.length) / 2), th = (h - (rows - 1) * 22) / rows; for (let i = 0; i < Math.min(6, tiles.length); i++) await tile(c, { ...tiles[i], who: undefined }, x0 + (i % 2) * (tw + 20), top + Math.floor(i / 2) * (th + 22), tw, th)
      if (s.quote) await quote(c, s.quote, 44, top + h + 26, W - 88, q, 36)
    }
  } else if (s.kind === 'podium') {
    head('Trip champion', s.trip); const three = s.places.slice(0, 3), spots = [[543, 1206], [198, 1274], [885, 1309]]
    for (let i = three.length - 1; i >= 0; i--) { const p = three[i]; await sprite(c, p.who, p.rank === 1 ? 'cheer' : p.rank === 2 ? 'pump' : 'idle', spots[i][0], spots[i][1] - cut, i === 0 && tall ? 3 : 2); if (p.rank !== i + 1) text(c, 'Tied', spots[i][0], 1488 - cut, { size: 40, align: 'center', outline: 10 }) }
    if (tall) { plate(c, M, 1530, w, 250, { gold: true }); three.forEach((p, i) => { const y = 1600 + i * 72; text(c, `${p.rank}`, M + 40, y, { size: 48, color: '#FFD84A' }); text(c, p.who.name, M + 100, y, { size: 48, max: 420 }); text(c, p.score, M + 690, y, { size: 50, font: NUM, weight: 700, align: 'right' }); if (money && p.cents) text(c, p.cents, M + w - 36, y, { size: 50, font: NUM, weight: 700, align: 'right', color: p.cents.startsWith('-') ? '#FFA596' : '#7DF08F' }) }) }
    else three.forEach((p, i) => { text(c, p.who.name, spots[i][0], 980, { size: 42, align: 'center', outline: 12, max: 320 }); text(c, p.score, spots[i][0], 1032, { size: 46, font: NUM, weight: 700, align: 'center', outline: 8, color: '#FFD84A' }) })
  } else if (s.kind === 'report') {
    head('Report card', s.trip); const tiles = s.tiles.filter(t => money || !t.money), top = tall ? 460 : 172, h = tall ? 500 : foot - top - 20, pw = tall ? w : 372, px = tall ? M : 44; plate(c, px, top, pw, h, { gold: true })
    if (tall) { await sprite(c, s.who, s.good ? 'cheer' : 'idle', M + w - 220, top + h - 26, 2); text(c, s.who.name, M + 44, top + 130, { size: 92, outline: 14, max: 540 }); text(c, s.rank, M + 44, top + 240, { size: 90, font: NUM, weight: 700, color: '#FFD84A' }); text(c, s.score, M + 44, top + 316, { size: 56, font: NUM, weight: 700, max: 500 }); for (const [i, b] of s.badges.slice(0, 4).entries()) await medal(c, b.icon, M + 92 + i * 122, top + 410, 50) }
    else { text(c, s.who.name, px + pw / 2, top + 76, { size: 56, align: 'center', outline: 10, max: pw - 40 }); text(c, `${s.rank}, ${s.score}`, px + pw / 2, top + 134, { size: 42, font: NUM, weight: 700, color: '#FFD84A', align: 'center', max: pw - 40 }); await sprite(c, s.who, s.good ? 'cheer' : 'idle', px + pw / 2, top + h - (s.badges.length ? 130 : 30), 2); const a = s.badges.slice(0, 3); for (const [i, b] of a.entries()) await medal(c, b.icon, px + pw / 2 + (i - (a.length - 1) / 2) * 104, top + h - 66, 42) }
    const x0 = tall ? M : px + pw + 24, tw = ((tall ? W - M : W - 44) - x0 - 22) / 2, n = Math.min(tall ? 10 : 10, tiles.length), rows = Math.ceil(n / 2), y0 = tall ? 1002 : top, th = ((tall ? foot - 20 : top + h) - y0 - (rows - 1) * 20) / rows
    for (let i = 0; i < n; i++) { const t = tiles[i], x = x0 + (i % 2) * (tw + 22), y = y0 + Math.floor(i / 2) * (th + 20); plate(c, x, y, tw, th, { r: 22 }); text(c, t.label, x + 26, y + th / 2 - 14, { size: tall ? 28 : 24, font: BODY, weight: 600, color: '#C6DBF7', max: tw - 50 }); text(c, t.value, x + 26, y + th / 2 + (tall ? 42 : 34), { size: tall ? 52 : 42, font: NUM, weight: 700, max: tw - 50, color: t.tone === 'up' ? '#7DF08F' : t.tone === 'down' ? '#FFA596' : '#fff' }) }
  } else if (s.kind === 'badge' || s.kind === 'line') {
    const who = s.kind === 'badge' ? s.who : [s.who]; if (s.kind === 'badge') head(s.name, s.trip); else if (tall) text(c, s.trip, W / 2, 330, { size: 44, font: BODY, weight: 600, align: 'center', outline: 10, max: w }); else text(c, s.trip, W - 48, 88, { size: 36, font: BODY, weight: 600, align: 'right', outline: 10, max: 600 })
    const ground = tall ? 1440 : 800, n = Math.min(3, who.length), k = n > 1 ? 2 : tall ? 4 : 3, pose = s.kind === 'line' ? s.pose : 'cheer'; for (let i = 0; i < n; i++) await sprite(c, who[i], pose, W / 2 + (i - (n - 1) / 2) * 330 + (s.kind === 'badge' && !tall && n === 1 ? 200 : 0), ground, k)
    if (s.kind === 'badge') await (tall ? medal(c, s.icon, W / 2, 560, 110) : medal(c, s.icon, n > 1 ? 150 : 270, n > 1 ? 280 : 480, n > 1 ? 80 : 150))
    if (s.kind === 'badge') { const y = ground + 44, h = tall ? 230 : 180; plate(c, M, y, w, h, { gold: true }); text(c, names(who), W / 2, y + (tall ? 104 : 82), { size: tall ? 80 : 64, align: 'center', max: w - 80, outline: 10 }); text(c, s.proof, W / 2, y + (tall ? 176 : 142), { size: tall ? 44 : 38, font: BODY, weight: 600, align: 'center', color: '#FFD84A', max: w - 80 }) } else await quote(c, s.text, M, ground + 44, w, tall ? 300 : 190, tall ? 68 : 52)
  } else {
    head(s.title, s.status); const top = tall ? 460 : 164, rows = s.rows.slice(0, 12), h = foot - top - 20, rh = h / Math.max(rows.length, tall ? 8 : 6); plate(c, tall ? M : 44, top, tall ? w : W - 88, rh * rows.length)
    const x0 = tall ? M : 44, ww = tall ? w : W - 88; for (let i = 0; i < rows.length; i++) { const r = rows[i], y = top + i * rh, m = y + rh / 2; if (i) { c.fillStyle = '#3B78C2'; c.fillRect(x0 + 8, y - 1, ww - 16, 2) } const d = Math.min(84, rh - 14), sm = !tall
      text(c, r.rank, x0 + 62, m + (sm ? 13 : 16), { size: sm ? 38 : 46, font: NUM, weight: 700, align: 'center' }); await portrait(c, r.who, x0 + 118 + d / 2, m, d); if (sm) { text(c, r.who.name, x0 + 140 + d, m + 12, { size: 34, max: 270 }); text(c, r.sub, x0 + 640, m + 10, { size: 25, font: BODY, weight: 600, color: '#C6DBF7', align: 'right', max: 260 }) } else { text(c, r.who.name, x0 + 148 + d, m - 2, { size: 42, max: 400 }); text(c, r.sub, x0 + 148 + d, m + 36, { size: 27, font: BODY, weight: 600, color: '#C6DBF7', max: 430 }) }
      if (money && r.cents) text(c, r.cents, x0 + ww - 170, m + 14, { size: sm ? 34 : 42, font: NUM, weight: 700, color: '#7DF08F', align: 'right' }); text(c, r.score, x0 + ww - 36, m + (sm ? 15 : 18), { size: sm ? 44 : 58, font: NUM, weight: 700, align: 'right', color: r.score.startsWith('−') ? '#FFA596' : '#fff' }) }
  }
  if (tall) text(c, s.sample ? 'SAMPLE, made-up scores' : s.when, W / 2, H - 62, { size: s.sample ? 44 : 34, font: s.sample ? SPORT : BODY, weight: s.sample ? 400 : 600, align: 'center', outline: 10, color: s.sample ? '#FFD84A' : '#fff', max: w })
  else if (s.sample) text(c, 'SAMPLE, made-up scores', W / 2, H - 10, { size: 26, align: 'center', outline: 8, color: '#FFD84A' })
  return new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error('no image')), 'image/png'))
}
