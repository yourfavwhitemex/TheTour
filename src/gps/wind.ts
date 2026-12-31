export interface Wind { mph: number; from: number; at: number }
const kept = new Map<string, Wind>()
/** Measured wind at the course from Open-Meteo. Null means unknown, and the app says so. Never older than 40 minutes. */
export async function windAt(id: string, lat: number, lon: number): Promise<Wind | null> {
  const k = kept.get(id); if (k && Date.now() - k.at < 12 * 60000) return k
  try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=mph`, { signal: AbortSignal.timeout(9000) }), c = (await r.json()).current; if (typeof c?.wind_speed_10m !== 'number') throw 0; const w = { mph: Math.round(c.wind_speed_10m), from: c.wind_direction_10m, at: Date.now() }; kept.set(id, w); return w } catch { return k && Date.now() - k.at < 40 * 60000 ? k : null }
}
export const compass = (d: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8]
