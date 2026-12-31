import type { CtpMark } from './types'
export type How = 'photo' | 'putter' | 'steps' | 'tape'
export type Dot = [number, number]
export const PUTTER = 35
const len = (a: Dot, b: Dot) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** Ball to hole in inches, from a photo taken side on with a putter lying between them. Dots are in picture pixels: ball, hole, putter end, putter end. */
export const fromPhoto = ([ball, hole, a, b]: Dot[], putter: number) => Math.round(len(ball, hole) / len(a, b) * putter)
/** How far the putter is from lying along the line, in degrees. Over about 12 the answer drifts. */
export const tilt = ([ball, hole, a, b]: Dot[]) => { const t = Math.abs(Math.atan2(hole[1] - ball[1], hole[0] - ball[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])) % Math.PI; return Math.min(t, Math.PI - t) * 180 / Math.PI }
/** How far off each way of measuring can be, in inches. */
export const margin = (m: Pick<CtpMark, 'how' | 'inches'>) => { const n = m.inches ?? 0; return m.how === 'photo' ? Math.max(3, Math.round(n * .06)) : m.how === 'putter' ? 6 : m.how === 'steps' ? 18 : 1 }
/** The leader and anyone he can't be told apart from. Empty when it is clear. `marks` is closest first. */
export const tooClose = (marks: CtpMark[]) => { const a = marks[0], l = marks.slice(1).filter(b => b.inches! - a.inches! <= Math.max(margin(a), margin(b)) && (a.how ?? 'tape') + (b.how ?? 'tape') !== 'tapetape'); return l.length ? [a, ...l] : [] }
