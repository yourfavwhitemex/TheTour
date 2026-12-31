import { describe, expect, it } from 'vitest'
import { fromPhoto, margin, tilt, tooClose, type Dot } from '../src/engine/measure'
/** A phone held 5 ft up, `back` inches from the line, turned `yaw` degrees, looking down at the grass. */
const shoot = (back: number, yaw: number, high = 60) => ([x, z]: [number, number]): Dot => { const a = yaw * Math.PI / 180, dn = Math.atan2(high, back), X = x * Math.cos(a) - z * Math.sin(a), Z = x * Math.sin(a) + z * Math.cos(a) + back, up = Math.cos(dn) * Z + Math.sin(dn) * high, y = Math.sin(dn) * Z - Math.cos(dn) * high; return [800 + 1200 * X / up, 600 - 1200 * y / up] }
const try_ = (feet: number, back: number, yaw: number) => { const n = feet * 12, cam = shoot(back, yaw), d = ([[-n / 2, 0], [n / 2, 0], [-17.5, -2], [17.5, -2]] as [number, number][]).map(cam); return { off: Math.abs(fromPhoto(d, 35) - n) / n, tilt: tilt(d) } }
describe('measuring from a photo', () => {
  it('is within a few percent from the side, even a bit crooked', () => { for (const feet of [4, 8, 15, 25]) for (const yaw of [0, 5, 10]) expect(try_(feet, Math.max(72, feet * 10), yaw).off, `${feet} ft, ${yaw}°`).toBeLessThan(.06) })
  it('knows when the putter is not on the line', () => { expect(tilt([[0, 0], [100, 0], [20, 5], [60, 8]])).toBeLessThan(12); expect(tilt([[0, 0], [100, 0], [20, 5], [40, 40]])).toBeGreaterThan(12); expect(tilt([[0, 0], [100, 0], [60, 5], [20, 5]])).toBeLessThan(1) })
  it('says when two shots are too close to call', () => {
    const m = (player_id: string, inches: number, how?: any) => ({ player_id, inches, how }) as any
    expect(tooClose([m('a', 100, 'photo'), m('b', 104, 'photo')]).length).toBe(2); expect(tooClose([m('a', 100, 'photo'), m('b', 130, 'photo')])).toEqual([]); expect(tooClose([m('a', 100, 'tape'), m('b', 101, 'tape')])).toEqual([]); expect(tooClose([m('a', 100, 'tape'), m('b', 112, 'steps')]).length).toBe(2); expect(margin(m('a', 200, 'photo'))).toBe(12)
  })
})
