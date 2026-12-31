import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { character, characters, onCharacters, sheet, type SheetName } from '../data/characters'
import type { Player } from '../engine/types'
import { fmtMoney, parseMoney } from '../engine/money'
import { sound } from './fx'
import { photo, useStore } from '../store/store'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')
export const src = (v: string | null | undefined) => !v ? null : v.startsWith('photo:') ? photo(v.slice(6)) : v
export const first = (p?: Player) => p ? p.nickname || p.name : 'Someone'
export type Pose = 'idle' | 'pump' | 'cheer' | 'shock' | 'sad' | 'walk' | 'swing'
const REACT = ['pump', 'cheer', 'shock', 'sad'], DPR = () => Math.max(1, Math.round((typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) * 2) / 2)
export const useCharacters = () => useSyncExternalStore(onCharacters, characters)
/** One of the game's own sprites, drawn at a whole number of screen pixels per art pixel so it stays crisp. `height` is the target for the 192px standing art. */
export function Sprite({ id, pose = 'idle', height, className, play = true }: { id: string; pose?: Pose; height: number; className?: string; play?: boolean }) {
  useCharacters(); const c = character(id), want: SheetName = pose === 'idle' ? 'front' : pose === 'walk' ? 'walk' : pose === 'swing' ? 'swing' : 'react', has = c?.sheets.includes(want), s: SheetName = has ? want : 'front'
  const d = DPR(), k = Math.max(1, Math.round((height * d) / (s === 'walk' ? 46 : 174) - .12)) / d
  const [fw, fh, cols, rows, foot] = s === 'front' ? [128, 192, 1, 1, 8] : s === 'walk' ? [47, 53, 4, 4, 4] : s === 'swing' ? [224, 224, 6, 1, 22] : [224, 224, 4, 1, 22], col = s === 'react' ? REACT.indexOf(pose) : 0
  return <span aria-hidden className={cx('px block flex-none overflow-hidden', className)} style={{ width: (s === 'react' || s === 'swing' ? 128 : fw) * k, height: (fh - foot - (s === 'react' || s === 'swing' ? 18 : 0)) * k }}>
    <span className={cx('block', play && (s === 'walk' ? 'step4' : s === 'swing' ? 'step6' : ''))} style={{ width: fw * k, height: fh * k, marginLeft: s === 'react' || s === 'swing' ? -48 * k : 0, marginTop: s === 'react' || s === 'swing' ? -18 * k : 0, backgroundImage: `url(${sheet(id, s)})`, backgroundSize: `${fw * cols * k}px ${fh * rows * k}px`, backgroundPosition: `${-col * fw * k}px ${s === 'walk' ? -fh * k : 0}px`, ['--w' as any]: `${-fw * cols * k}px` }} /></span>
}
/** The game's portrait crop (rvPortrait in game.js: head and shoulders of the front sprite, centred on x = 64), at whole pixels. */
export function Avatar({ p, size = 44, full, cheer, pose, className }: { p?: Pick<Player, 'avatar' | 'name'>; size?: number; full?: boolean; cheer?: boolean; pose?: Pose; className?: string }) {
  useStore(); useCharacters(); const a = p?.avatar ?? 'mystery', isPhoto = a.startsWith('photo:'), pic = isPhoto ? photo(a.slice(6)) : null, ch = !isPhoto && character(a)
  if (full && ch) return <span className={cx('block', className)}><Sprite id={a} height={size} pose={pose ?? (cheer ? 'cheer' : 'idle')} /></span>
  const d = DPR(), n = Math.max(1, Math.round((size * d) / 68)), k = n / d, win = size / k
  return <span className={cx('relative inline-block flex-none overflow-hidden rounded-full bg-[#8CC8FF] ring-2 ring-forest', className)} style={{ width: size, height: size }}>
    {pic ? <img alt="" className="h-full w-full object-cover" src={pic} /> : ch ? <span aria-hidden className="px absolute inset-0" style={{ backgroundImage: `url(${sheet(a, 'front')})`, backgroundSize: `${128 * k}px ${192 * k}px`, backgroundPosition: `${-Math.round(64 - win / 2) * k}px ${-Math.max(0, 8 - Math.max(0, Math.round((win - 62) / 3))) * k}px`, backgroundRepeat: 'no-repeat' }} />
      : <><img alt="" src="art/item/ball.webp" className="h-full w-full" /><span aria-hidden className="sport absolute inset-0 grid place-items-center leading-none text-pine" style={{ fontSize: size * .44 }}>{(p?.name ?? '?').trim()[0]?.toUpperCase()}</span></>}</span>
}
export const Money = ({ c, sign, className }: { c: number; sign?: boolean; className?: string }) => <span className={cx('num', sign && c > 0 && 'text-up', sign && c < 0 && 'text-down', className)}>{fmtMoney(c, sign)}</span>
export const Status = ({ final, className }: { final: boolean; className?: string }) => final
  ? <span className={cx('tag bg-win text-white', className)}><Icon n="lock" s={13} />Final</span>
  : <span className={cx('tag border-2 border-dashed border-brass bg-paper text-brass', className)}>Provisional</span>
export function Plate({ title, right, children, className, pad }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return <section className={className}>{title && <div className="mb-2 flex min-h-[30px] items-end justify-between gap-3"><h2 className="text-[23px]">{title}</h2>{right}</div>}<div className={cx('plate', pad && 'p-4')}>{children}</div></section>
}
export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const b = ref.current?.querySelector<HTMLElement>('[aria-selected=true]'); if (b && ref.current) ref.current.scrollLeft = b.offsetLeft - 60 }, [value])
  return <div ref={ref} role="tablist" aria-label={label} className="rail relative -mx-4 px-4 py-1">{options.map(([v, l]) => <button key={v} role="tab" aria-selected={v === value} onClick={() => onChange(v)}
    className={cx('sport min-h-[44px] rounded-[10px] px-3.5 text-[17px] leading-none', v === value ? 'pick' : 'off')}>{l}</button>)}</div>
}
export function Toggle({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="row w-full text-left disabled:opacity-60"><span className="flex-1"><span className="block font-semibold">{label}</span>{hint && <span className="block text-[15px] text-smoke">{hint}</span>}</span>
    <span className={cx('relative h-8 w-[54px] flex-none rounded-full transition-colors', on ? 'bg-win' : 'bg-smoke/50')}><span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white transition-all', on ? 'left-[26px]' : 'left-1')} /></span></button>
}
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) { const id = useId(); return <div className="mb-3.5"><label className="lbl" htmlFor={id}>{label}</label>{children(id)}{hint && <p className="mt-1 text-[14px] text-smoke">{hint}</p>}</div> }
export const Text = ({ label, value, onChange, hint, ...rest }: { label: string; value: string; onChange: (v: string) => void; hint?: ReactNode } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) =>
  <Field label={label} hint={hint}>{id => <input id={id} className="field" value={value} onChange={e => onChange(e.target.value)} {...rest} />}</Field>
export const Select = ({ label, value, onChange, options, hint, disabled }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; hint?: ReactNode; disabled?: boolean }) =>
  <Field label={label} hint={hint}>{id => <select id={id} className="field" value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
/** Keeps what you type until it is a real amount. */
export function MoneyInput({ label, cents, onChange, disabled, hint }: { label: string; cents: number; onChange: (c: number) => void; disabled?: boolean; hint?: ReactNode }) {
  const [t, setT] = useState(cents ? String(cents / 100) : ''), bad = t !== '' && parseMoney(t) == null
  return <Field label={label} hint={bad ? <span className="text-down">Enter an amount like 20 or 12.50</span> : hint}>{id => <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-smoke">$</span><input id={id} inputMode="decimal" disabled={disabled} className="field !pl-7" value={t} onChange={e => { setT(e.target.value); const c = e.target.value === '' ? 0 : parseMoney(e.target.value); if (c != null) onChange(c) }} /></div>}</Field>
}
export function Sheet({ title, onClose, children, foot }: { title: ReactNode; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose
  useEffect(() => {
    sound('open'); const was = document.activeElement as HTMLElement | null; ref.current?.focus(); document.body.style.overflow = 'hidden'
    const k = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('[role=dialog]'); if (all[all.length - 1] !== ref.current) return
      if (e.key === 'Escape') close.current()
      if (e.key === 'Tab' && ref.current) { const f = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select,textarea,a')]; if (!f.length) return; const i = f.indexOf(document.activeElement as HTMLElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus() } }
    }
    addEventListener('keydown', k); return () => { removeEventListener('keydown', k); if (document.querySelectorAll('[role=dialog]').length <= 1) document.body.style.overflow = ''; was?.focus?.() }
  }, [])
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-pine/70 sm:items-center" onPointerDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <div ref={ref} role="dialog" aria-modal="true" tabIndex={-1} className="rise flex max-h-[92dvh] w-full max-w-[560px] flex-col sheet rounded-t-[22px] outline-none sm:rounded-[22px]">
      <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3"><h2 className="text-[24px]">{title}</h2><button className="-mr-2 grid h-12 w-12 flex-none place-items-center" aria-label="Close" onClick={onClose}><Icon n="x" /></button></div>
      <div className="overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
      {foot && <div className="flex gap-3 border-t-2 border-sand px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 [&>*]:flex-1">{foot}</div>}
    </div></div>
}
export interface Ask { title: string; body: ReactNode; yes: string; red?: boolean; reason?: string; go: (reason: string) => void }
export function Confirm({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const [r, setR] = useState('')
  return <Sheet title={ask.title} onClose={onClose} foot={<><button className="btn pale" onClick={onClose}>Cancel</button><button className={cx('btn', ask.red && 'red')} disabled={!!ask.reason && !r.trim()} onClick={() => { ask.go(r.trim()); onClose() }}>{ask.yes}</button></>}>
    <div className="mb-3 text-[17px]">{ask.body}</div>{ask.reason && <Text label={ask.reason} value={r} onChange={setR} />}</Sheet>
}
export const Empty = ({ children, art = 'ball' }: { children: ReactNode; art?: string }) => <div className="flex items-center gap-4 px-4 py-5"><img alt="" src={`art/item/${art}.webp`} className="px h-11 w-11 object-contain" /><p className="flex-1 text-smoke">{children}</p></div>
const P: Record<string, ReactNode> = {
  home: <><path d="M3 11 12 4l9 7" /><path d="M6 9.5V20h12V9.5" /><path d="M10 20v-6h4v6" /></>, card: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 9h16M10 9v12M15 9v12" /></>, board: <><path d="M4 21V10h5v11M9 21V4h6v17M15 21v-8h5v8" /></>, cash: <><circle cx="12" cy="12" r="9" /><path d="M15 8.6c-.6-1-1.700-1.500-3-1.500-1.700 0-3 .8-3 2.300 0 3.300 6 1.700 6 5 0 1.500-1.300 2.400-3 2.400-1.500 0-2.700-.6-3.200-1.700M12 5.400v13.200" /></>, more: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
  bag: <><path d="M8 9h8l1 12H7z" /><path d="M9.500 9V4M12 9V3M14.500 9V5" /><path d="M10 14h4" /></>, pin: <><path d="M12 21c4.500-5 7-8.400 7-11.500a7 7 0 0 0-14 0C5 12.600 7.500 16 12 21z" /><circle cx="12" cy="9.500" r="2.300" /></>,
  x: <path d="M5 5l14 14M19 5 5 19" />, left: <path d="M15 4 7 12l8 8" />, right: <path d="m9 4 8 8-8 8" />, lock: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V7.500a4 4 0 0 1 8 0V11" /></>, bell: <><path d="M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4" /></>, flag: <><path d="M6 21V3l12 4.500L6 12" /></>, check: <path d="m4 12.500 5.500 5.500L20 6.500" />, cloud: <path d="M7 18a4.500 4.500 0 0 1-.4-9A6 6 0 0 1 18 10.500 3.800 3.800 0 0 1 17.500 18z" />, off: <><path d="M7 18a4.500 4.500 0 0 1-.4-9A6 6 0 0 1 18 10.500 3.800 3.800 0 0 1 17.500 18z" /><path d="M4 3l17 18" /></>, cam: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.500" /></>, share: <><path d="M12 15V3M7.500 7 12 3l4.500 4" /><path d="M5 12v8h14v-8" /></>, pen: <path d="M4 20l1-4L16.500 4.500l3 3L8 19z" />, grip: <path d="M5 9h14M5 15h14" />, plus: <path d="M12 4v16M4 12h16" />,
}
export const Icon = ({ n, s = 24 }: { n: string; s?: number }) => <svg aria-hidden width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="flex-none">{P[n]}</svg>
export const day = (d: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', o)
export const time = (t: string) => { const [h, m] = t.split(':').map(Number); return t ? `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : 'No time' }
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const ago = (iso: string | number) => { const m = Math.round((Date.now() - +new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }

/** A trip's cover. Trips without a course photo show the logo over the page's own Arizona background. */
export const LOGO = 'logo'
export const Cover = ({ v, className, logo }: { v: string | null | undefined; className?: string; logo?: string }) => { const s = v && v !== LOGO && !v.includes('key.webp') ? src(v) : null; return s ? <img alt="" className={cx('object-cover object-[50%_10%]', className)} src={s} /> : <span className={cx('grid place-items-center overflow-hidden', className)}><img alt="GOLFFELLAS: The Invitational" src="art/ui/logo.webp" width={960} height={551} className={cx('h-auto', logo ?? 'max-h-full w-full object-contain')} /></span> }
/** A closest to the pin photo. Tap it to see it big. */
export function Proof({ id, className }: { id: string | null | undefined; className?: string }) {
  const [big, setBig] = useState(false), s = photo(id); if (!id) return null
  return <><button type="button" aria-label="See the photo" onClick={() => setBig(true)} className={cx('flex-none overflow-hidden rounded-xl border-2 border-[#8FD0FF] bg-pine', className ?? 'h-14 w-14')}>{s ? <img alt="" src={s} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center"><Icon n="cam" s={22} /></span>}</button>
    {big && <Sheet title="Closest to the pin" onClose={() => setBig(false)}>{s ? <img alt="Ball and hole, with the distance" className="w-full rounded-xl" src={s} /> : <p>Loading the photo. It needs signal the first time.</p>}</Sheet>}</>
}

let played = false
/** The layered logo builds itself once each time the app is opened. Skipped on the very first visit, when its pieces would still be downloading. */
export function LogoIntro() {
  const [go] = useState(() => !played && !!navigator.serviceWorker?.controller && !matchMedia('(prefers-reduced-motion: reduce)').matches), [on, setOn] = useState(false)
  useEffect(() => { played = true; if (!go) return; let live = true; const l = Array.from({ length: 11 }, (_, i) => { const m = new Image(); m.src = `art/logo/${i + 1}.webp`; return m.decode() }); void Promise.all(l).then(() => live && setOn(true)).catch(() => live && setOn(false)); return () => { live = false } }, [])
  return on ? <div role="img" aria-label="GOLFFELLAS: The Invitational" className="reveal w-full max-w-[440px]">{[0, .15, .15, .3, .3, .45, .65, .8, 1, 1.2, 1.2].map((d, i) => <img key={i} alt="" src={`art/logo/${i + 1}.webp`} style={{ animationDelay: d + 's' }} />)}</div>
    : <img alt="GOLFFELLAS: The Invitational" src="art/ui/logo.webp" width={960} height={551} className="h-auto w-full max-w-[440px]" />
}
