/** World Tour's own lighting engine (light.js) and scenery (env.js), loaded as they are from the game so the two always look alike. */
export interface Light { MAT: Record<string, { lit: Float32Array; sp: Float32Array }>; OF: string[]; S: { key: string }; FL: { left: number }; sun(az: number, el: number, soft: number): void; gloss(yaw: number, down: number, wet: number): boolean; sky(l: [HTMLCanvasElement, number, string][], key: string, o: object): void; figLight(o: object): void; figure(img: CanvasImageSource, sx: number, sy: number, w: number, h: number): HTMLCanvasElement | null; water(g: Uint32Array, G: any, t: number, o: object): void; shadow(x: CanvasRenderingContext2D, q: XY, tip: XY, side: XY, kind: string, a: number): void; contact(x: CanvasRenderingContext2D, p: XY & { s: number }, r: number, a: number): void; thin(i: HTMLCanvasElement): HTMLCanvasElement | null; grade(x: CanvasRenderingContext2D, w: number, h: number, id: string, night: number): void; dust(x: CanvasRenderingContext2D, w: number, h: number, dt: number, o: object): void; glints(x: CanvasRenderingContext2D, G: any, w: number, o: object): void; reflect(x: CanvasRenderingContext2D, w: number, h: number, G: any, list: any[], t: number, chop: number, mask: any, dirty: boolean): void; buf(): any; grow(g: any, n: number): void }
interface XY { x: number; y: number }
export interface Env { tree(k: string, season?: string): HTMLCanvasElement; SCENE: Record<string, HTMLCanvasElement>; loadScene(): Promise<void> }
let L: Light | null = null, E: Env | null = null, going: Promise<void> | null = null
export const light = () => L
export const env = () => E
const tag = (src: string) => new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => no(new Error(src)); document.head.append(s) })
export const loadEngine = () => going ??= (async () => { await Promise.all([tag('gps/lib/light.js'), tag('gps/lib/env.js')]); const w = window as any; L = w.LIGHT; E = w.ENV; await E!.loadScene() })().catch(e => { going = null; console.warn('art', e) })
/** Smaller copies, so art drawn tiny stays clean instead of sparkling. */
const mips = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
export function mip(i: HTMLCanvasElement, px: number): HTMLCanvasElement { while (i.height > px * 1.8 && i.height > 8) { let h = mips.get(i); if (!h) { h = document.createElement('canvas'); h.width = Math.max(1, i.width >> 1); h.height = Math.max(1, i.height >> 1); const x = h.getContext('2d')!; x.imageSmoothingEnabled = true; x.drawImage(i, 0, 0, h.width, h.height); mips.set(i, h) } i = h } return i }
/** Night copies, darkened once and kept: canvas filters are too slow to run on every tree. */
const dark = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
export function dim(i: HTMLCanvasElement): HTMLCanvasElement { let d = dark.get(i); if (!d) { d = document.createElement('canvas'); d.width = i.width; d.height = i.height; const x = d.getContext('2d')!; x.drawImage(i, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(10,12,38,.6)'; x.fillRect(0, 0, d.width, d.height); dark.set(i, d) } return d }
/** The course's one sun stands at compass 249 degrees, as in the game. */
export const SUN_AT = 249
