import { go } from '../ui/nav'
/** Which round and hole the GPS screen should open on. */
export const want: { round: string | null; hole: number | null } = { round: null, hole: null }
export function openGps(round: string, hole?: number) { want.round = round; want.hole = hole ?? null; go('gps') }
