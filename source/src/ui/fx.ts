/** Sounds and pixel effects, the same ones GOLFFELLAS World Tour uses. One canvas on top of everything that never takes a tap. */
import type { Kind } from '../engine/story'
export const fxOn = { sound: true, effects: true }
const calm = () => !fxOn.effects || matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------- sounds ----------
/** name: file, volume, speed */
const SFX = { tap: ['hap-select', .22, 1.25], tab: ['k-door', .4, 1.1], open: ['hap-start', .22, 1], up: ['tap', .8, 1.08], down: ['tap', .8, .86], on: ['k-pickup', .35, 1.2], off: ['sp-off', .45, 1], good: ['hap-check', .3, 1], bad: ['k-bump', .5, 1], dot: ['k-pickup', .4, 1], measured: ['k-count', .45, 1.2],
  track: ['sp-arm', .4, 1.2], land: ['hap-land', .5, 1], cup: ['hap-drop', .55, 1], birdie: ['hap-score', .5, 1], win: ['hap-win', .55, 1], shine: ['hap-shine', .45, 1], medal: ['k-medal', .5, 1], hot: ['k-boost', .5, 1], crash: ['k-crash', .6, .9], sad: ['sp-tilt', .45, 1], path: ['k-path', .5, 1], opening: ['opening', .5, 1] } as const
export type Sound = keyof typeof SFX
let ctx: AudioContext | null = null, fanfare: 'later' | 'ready' | 'done' = 'later', hush = 0, soft: ReturnType<typeof setTimeout> | undefined; const buf = new Map<string, Promise<AudioBuffer | null>>(), lastAt = new Map<string, number>()
const load = (f: string) => { let p = buf.get(f); if (!p) { p = fetch(`sfx/${f}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => ctx!.decodeAudioData(a)).catch(() => { buf.delete(f); return null }); buf.set(f, p) } return p }
export function sound(n: Sound) {
  clearTimeout(soft); if (!fxOn.sound || !ctx || ctx.state !== 'running') return
  const [f, vol, rate] = SFX[n], t = performance.now(); if (n !== 'opening' && t < hush) return; if (t - (lastAt.get(n) ?? -999) < 70) return; lastAt.set(n, t)
  void load(f).then(b => { if (!b || !ctx || performance.now() - t > (n === 'opening' ? 2500 : 400)) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(ctx.destination); s.start() })
}
/** Once each time the app is opened. Installed apps on Android may play it right away; everywhere else phones hold sound back until the first tap, so it plays then. */
const play = () => { if (fanfare !== 'ready' || ctx?.state !== 'running') return; fanfare = 'done'; try { sessionStorage.setItem('gf-open', '1') } catch { /* may play twice */ } hush = performance.now() + 700; sound('opening') }
export function opening() {
  try { if (sessionStorage.getItem('gf-open')) { fanfare = 'done'; return } } catch { /* fine */ }
  if (!fxOn.sound) { fanfare = 'done'; return }
  fanfare = 'ready'; try { ctx ??= new AudioContext(); void load('opening'); ctx.addEventListener('statechange', play); play() } catch { /* no sound here */ }
}
/** Phones only allow sound after a touch. Plain buttons get a quiet click, unless something better plays for that tap. */
let warm = false
export function listen() {
  addEventListener('click', e => {
    if (!fxOn.sound) return
    try { ctx ??= new AudioContext(); if (!warm) { warm = true; for (const [f] of Object.values(SFX)) void load(f) } if (ctx.state !== 'running') void ctx.resume(); else play() } catch { return }
    const b = (e.target as Element | null)?.closest?.('button,[role=button],label.btn') as HTMLButtonElement | null; if (!b || b.disabled) return
    const sw = b.getAttribute('role') === 'switch' ? b.getAttribute('aria-checked') === 'true' ? 'off' : 'on' : null; clearTimeout(soft); soft = setTimeout(() => sound(sw ?? (b.closest('nav') ? 'tab' : 'tap')), 0)
    if (b.classList.contains('gold') && b.classList.contains('btn')) { const r = b.getBoundingClientRect(); fx('sparkle', r.right - 16, r.top + 8, 1) }
  }, true)
  let was = location.hash; addEventListener('hashchange', () => { const a = was.slice(1).split('-')[0], b = location.hash.slice(1).split('-')[0]; was = location.hash; if (a !== b) dissolve() })
}

// ---------- effects ----------
/** file, frame width, frame height, anchor x, anchor y, frames, ms a frame. Sheets are 8 across. */
const SHEET = { confetti: ['confetti.webp', 160, 85, 78, 80, 50, 50], firework: ['firework-a.webp', 180, 190, 93, 57, 29, 80], splash: ['splash.webp', 126, 91, 66, 78, 36, 45], sparkle: ['sparkle.png', 48, 48, 24, 24, 16, 42], levelup: ['levelup.png', 64, 96, 32, 88, 20, 60], crit: ['crit.png', 96, 80, 48, 40, 11, 60], dizzy: ['dizzy.png', 48, 32, 24, 16, 16, 75], spark: ['spark.png', 112, 112, 56, 58, 13, 50], hit: ['hit.png', 64, 64, 32, 32, 8, 55] } as const
export type Fx = keyof typeof SHEET
interface Play { s: Fx; x: number; y: number; k: number; t: number; loops: number }
const imgs = new Map<Fx, HTMLImageElement>(); let cv: HTMLCanvasElement | null = null, plays: Play[] = [], raf = 0, wipe: { t: number; order: number[]; cols: number; rows: number } | null = null
function canvas() { if (!cv) { cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.dataset.fx = ''; cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100dvh;z-index:70;pointer-events:none;display:none'; document.body.append(cv) } return cv }
export function fx(s: Fx, x: number, y: number, k = 2, delay = 0, loops = 1) {
  if (calm()) return; let i = imgs.get(s); if (!i) { i = new Image(); i.src = 'fx/' + SHEET[s][0]; imgs.set(s, i) }
  plays.push({ s, x, y, k, t: performance.now() + delay, loops }); start()
}
function start() { if (raf) return; const c = canvas(), d = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * d; c.height = innerHeight * d; c.style.display = 'block'; raf = requestAnimationFrame(draw) }
function draw(now: number) {
  const c = cv!, x = c.getContext('2d')!, d = c.width / innerWidth; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, innerWidth, innerHeight); x.imageSmoothingEnabled = false
  if (wipe) { const p = (now - wipe.t) / 260, w = innerWidth / wipe.cols; if (p >= 1) wipe = null; else { x.fillStyle = '#0A1F45'; const n = wipe.order.length; for (let i = Math.floor(Math.max(0, p) * n); i < n; i++) { const q = wipe.order[i]; x.fillRect((q % wipe.cols) * w, Math.floor(q / wipe.cols) * w, w + 1, w + 1) } } }
  plays = plays.filter(p => { const [, w, h, ax, ay, n, ms] = SHEET[p.s], i = imgs.get(p.s)!; if (now < p.t) return true; if (!i.complete) { p.t = now; return true } if (!i.naturalWidth) return false; const f = Math.floor((now - p.t) / ms); if (f >= n * p.loops) return false; const g = f % n; x.drawImage(i, (g % 8) * w, Math.floor(g / 8) * h, w, h, Math.round(p.x - ax * p.k), Math.round(p.y - ay * p.k), w * p.k, h * p.k); return true })
  if (plays.length || wipe) raf = requestAnimationFrame(draw); else { raf = 0; c.style.display = 'none' }
}
/** Changing pages: big navy pixels drop away in a scattered order. Quick, and taps go straight through it. */
export function dissolve() { if (calm()) return; const cols = 9, rows = Math.ceil(innerHeight / (innerWidth / cols)), order = Array.from({ length: cols * rows }, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[order[i], order[j]] = [order[j], order[i]] } wipe = { t: performance.now(), order, cols, rows }; start() }

// ---------- moments ----------
/** What a moment sounds like. */
export function hear(k: Kind) { sound(k === 'ace' || k === 'lead' || k === 'round_in' ? 'win' : k === 'eagle' ? 'shine' : ['birdie', 'first_blood', 'bounce'].includes(k) ? 'birdie' : k.startsWith('pin_') ? 'cup' : k === 'hardest' || k === 'paid' ? 'medal' : k === 'hot' || k === 'climb' ? 'hot' : k === 'path' ? 'path' : ['blowup', 'check_on', 'giveback', 'pickup'].includes(k) ? 'crash' : 'sad') }
/** What it looks like. `at` is the golfer on screen, if he is there. */
export function show(k: Kind, at?: DOMRect | null) {
  const W = innerWidth, H = innerHeight, x = at ? at.left + at.width / 2 : W / 2, head = at ? at.top + at.height * .14 : H * .3, feet = at ? at.bottom : H * .8
  if (k === 'ace') { fx('firework', W * .28, H * .3, 1.5); fx('firework', W * .74, H * .22, 1.5, 450); fx('firework', W * .5, H * .4, 1.5, 900) }
  if (['ace', 'eagle', 'lead', 'round_in'].includes(k)) { fx('confetti', W * .24, H * .62, 2); fx('confetti', W * .76, H * .54, 2, 160); if (k !== 'eagle') fx('confetti', W * .5, H * .42, 2, 340) }
  if (!at) return
  if (['birdie', 'first_blood', 'bounce', 'eagle', 'hot', 'climb'].includes(k)) fx('levelup', x, feet, 1.5)
  if (['birdie', 'first_blood', 'bounce'].includes(k)) { fx('sparkle', x - 34, head + 8, 1, 120); fx('sparkle', x + 36, head + 26, 1, 320) }
  if (k.startsWith('pin_') || k === 'hardest') fx('spark', x, head + 30, 1.3)
  if (['blowup', 'check_on', 'giveback', 'pickup'].includes(k)) fx('crit', x, head + 34, 1.4)
  if (['blowup', 'check_on', 'cold', 'three_putt', 'four_putt', 'path', 'tumble'].includes(k)) fx('dizzy', x, head - 4, 1.4, 350, 1)
  if (k === 'water') fx('splash', x + 10, feet - 14, 1.5)
}
