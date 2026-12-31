import { useRef, useState } from 'react'
import { fmtFeet } from '../engine/money'
import { fromPhoto, tilt, type Dot } from '../engine/measure'
import { cx } from '../ui/kit'

const STEPS = ['Tap the ball', 'Tap the hole', 'Tap one end of the putter', 'Tap the other end of the putter'], TINT = ['#FFFFFF', '#FF4B3E', '#FFD84A', '#FFD84A']
/** Tap four spots on the photo; drag any of them to fine-tune. A magnifier shows what's under your finger. */
export function PhotoMeasure({ img, putter, dots, onDots }: { img: HTMLImageElement; putter: number; dots: Dot[]; onDots: (d: Dot[]) => void }) {
  const box = useRef<HTMLDivElement>(null), [hold, setHold] = useState<number | null>(null), W = img.naturalWidth, H = img.naturalHeight
  const at = (e: React.PointerEvent): Dot => { const r = box.current!.getBoundingClientRect(); return [Math.min(W, Math.max(0, (e.clientX - r.left) / r.width * W)), Math.min(H, Math.max(0, (e.clientY - r.top) / r.height * H))] }
  const down = (e: React.PointerEvent) => { e.preventDefault(); const p = at(e), r = box.current!.getBoundingClientRect(), near = dots.map((d, i) => ({ i, d: Math.hypot(d[0] - p[0], d[1] - p[1]) * r.width / W })).sort((a, b) => a.d - b.d)[0]; try { box.current!.setPointerCapture(e.pointerId) } catch { /* fine without */ }
    if (near && near.d < (dots.length === 4 ? 44 : 20)) setHold(near.i); else if (dots.length < 4) { setHold(dots.length); onDots([...dots, p]) } }
  const move = (e: React.PointerEvent) => { if (hold != null) onDots(dots.map((d, i) => i === hold ? at(e) : d)) }
  const h = hold != null ? dots[hold] : null, Z = 130, k = 3 * (box.current?.clientWidth ?? 340) / W, line = (a: number, b: number, c: string) => dots[a] && dots[b] && <><line x1={dots[a][0]} y1={dots[a][1]} x2={dots[b][0]} y2={dots[b][1]} stroke="#0A1A3A" strokeWidth={W / 70} strokeLinecap="round" /><line x1={dots[a][0]} y1={dots[a][1]} x2={dots[b][0]} y2={dots[b][1]} stroke={c} strokeWidth={W / 150} strokeLinecap="round" /></>
  return <div className="mb-3">
    <div className="mb-2 flex min-h-[44px] items-center justify-between gap-2"><b className="text-[18px] font-semibold" aria-live="polite">{dots.length < 4 ? `${dots.length + 1} of 4. ${STEPS[dots.length]}` : 'Drag a dot to fix it'}</b>{dots.length > 0 && <button type="button" className="link !min-h-0" onClick={() => onDots(dots.slice(0, -1))}>Undo</button>}</div>
    <div ref={box} data-measure className="relative touch-none select-none overflow-hidden rounded-xl border-2 border-[#8FD0FF]" onPointerDown={down} onPointerMove={move} onPointerUp={() => setHold(null)} onPointerCancel={() => setHold(null)}>
      <img alt="Your photo of the ball and the hole" src={img.src} draggable={false} className="block w-full" />
      <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 h-full w-full">{line(0, 1, '#fff')}{line(2, 3, '#FFD84A')}{dots.map((d, i) => <g key={i}><circle cx={d[0]} cy={d[1]} r={W / 34} fill="none" stroke="#0A1A3A" strokeWidth={W / 60} /><circle cx={d[0]} cy={d[1]} r={W / 34} fill="none" stroke={TINT[i]} strokeWidth={W / 120} /></g>)}</svg>
      {h && <div className="pointer-events-none absolute top-2 overflow-hidden rounded-full border-4 border-white shadow-[0_0_0_3px_#0A1A3A]" style={{ width: Z, height: Z, [h[0] > W / 2 ? 'left' : 'right']: 8, backgroundColor: '#0A1A3A', backgroundImage: `url(${img.src})`, backgroundRepeat: 'no-repeat', backgroundSize: `${W * k}px ${H * k}px`, backgroundPosition: `${Z / 2 - 4 - h[0] * k}px ${Z / 2 - 4 - h[1] * k}px` }}><span className="absolute inset-x-0 top-1/2 h-px bg-[#FF4B3E]" /><span className="absolute inset-y-0 left-1/2 w-px bg-[#FF4B3E]" /></div>}
    </div>
    {dots.length === 4 && tilt(dots) > 12 && <p className="mt-2 text-down">The putter isn’t lined up with the ball and the hole, so this will be off. Lay it along the line and take another.</p>}
    {dots.length === 4 && <p className="sr-only" data-inches>{fromPhoto(dots, putter)}</p>}
  </div>
}
/** The photo everyone sees: the line and the distance drawn on it. */
export function stamp(img: HTMLImageElement, dots: Dot[] | null, inches: number, who: string): string {
  const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'), W = c.width = Math.round(img.naturalWidth * k), H = c.height = Math.round(img.naturalHeight * k), x = c.getContext('2d')!; x.drawImage(img, 0, 0, W, H); const u = W / 100; x.lineCap = 'round'; x.lineJoin = 'round'
  if (dots?.length === 4) { const [b, h] = dots.map(d => [d[0] * k, d[1] * k]); for (const [w, s] of [[1.9, '#0A1A3A'], [.8, '#fff']] as const) { x.lineWidth = w * u; x.strokeStyle = s; x.beginPath(); x.moveTo(b[0], b[1]); x.lineTo(h[0], h[1]); x.stroke(); for (const p of [b, h]) { x.beginPath(); x.arc(p[0], p[1], 2.6 * u, 0, 7); x.stroke() } } }
  const t = `${who}  ${fmtFeet(inches)}`; x.font = `${6.5 * u}px "Lilita One", sans-serif`; const w = x.measureText(t).width + 6 * u; x.fillStyle = 'rgba(10,31,69,.94)'; x.strokeStyle = '#FFD84A'; x.lineWidth = .7 * u; x.beginPath(); x.roundRect(3 * u, H - 14 * u, w, 11 * u, 3 * u); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, 6 * u, H - 8.3 * u)
  let q = .8, s = c.toDataURL('image/jpeg', q); while (s.length > 380000 && q > .3) s = c.toDataURL('image/jpeg', q -= .12); return s
}
const Step = ({ l, onClick }: { l: string; onClick: () => void }) => <button type="button" aria-label={l === '+' ? 'One more' : 'One less'} className="btn pm" onClick={onClick}>{l === '+' ? '+' : '−'}</button>
/** Whole ones on the big buttons, the leftover bit in quarters. */
export function Count({ unit, n, set, parts }: { unit: string; n: number; set: (n: number) => void; parts: [number, string][] }) {
  const w = Math.floor(n + 1e-6), f = n - w
  return <div className="mb-3"><div className="mb-3 flex items-center justify-center gap-5"><Step l="-" onClick={() => set(Math.max(0, n - 1))} /><span className="min-w-[120px] text-center leading-none"><span className="num block text-[60px] text-[#FFD84A]">{w}</span><span className="text-[15px]">{unit}</span></span><Step l="+" onClick={() => set(Math.min(60, n + 1))} /></div>
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${parts.length},1fr)` }}>{parts.map(([v, l]) => <button key={l} type="button" aria-pressed={Math.abs(f - v) < .01} onClick={() => set(w + v)} className={cx('sport min-h-[48px] rounded-xl text-[17px]', Math.abs(f - v) < .01 ? 'pick' : 'off')}>{l}</button>)}</div></div>
}
