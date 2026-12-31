import { cfg, sb } from '../store/remote'
import type { Hole, Tee } from '../engine/types'
export interface Found { name: string; location: string; holes: Hole[]; tees: Tee[]; note: string }
export const searchReady = () => !!sb && !!(cfg as any).courseSearch
/** golfcourseapi.com shape -> ours. Tees without 18 full holes are dropped. */
export function mapCourse(c: any): Found | null {
  const male = (c.tees?.male ?? []).filter((t: any) => t.holes?.length === 18), list = male.length ? male : (c.tees?.female ?? []).filter((t: any) => t.holes?.length === 18)
  if (!list.length) return null
  const same = c.club_name === c.course_name || !c.course_name
  return { name: same ? c.club_name : `${c.club_name}, ${c.course_name}`, location: [c.location?.city, c.location?.state].filter(Boolean).join(', '), note: 'From course search. Check it against the real card.',
    holes: list[0].holes.map((h: any) => ({ par: h.par, si: h.handicap ?? 0 })), tees: list.map((t: any, i: number) => ({ id: 't' + i, name: t.tee_name, rating: t.course_rating, slope: t.slope_rating, yards: t.holes.map((h: any) => h.yardage ?? 0) })) }
}
/** The provider key stays in the Supabase function, never in the app. */
export async function searchCourses(q: string): Promise<Found[]> {
  const { data, error } = await sb!.functions.invoke('course-search', { body: { q } })
  if (error) throw new Error('Course search isn’t answering. Check your signal, or enter the course by hand.')
  return (data?.courses ?? []).map(mapCourse).filter((c: Found | null): c is Found => !!c).slice(0, 20)
}
