import type { Bag, CourseFix, Shot } from '../gps/clubs'
/** Every synced row carries these. `version` drives conflict detection. */
export interface Base { id: string; trip_id: string; version?: number; updated_at?: string; updated_by?: string | null; deleted?: boolean }

export interface TripSettings {
  allowance: number            // default handicap allowance, percent
  scoring: 'keeper' | 'group' | 'own'   // who may enter scores: the group's scorekeeper, anyone in the group, or only yourself
  banker_id: string | null     // who physically holds the cash
  allow_self_join: boolean
  sample?: boolean
  trash_talk?: boolean         // missing means on
  extras?: boolean             // putts, water and cart path taps on the scorecard; missing means on
  finished_at?: string | null  // set when the trip is wrapped up
}
export interface Trip extends Base {
  name: string; destination: string; start_date: string; end_date: string
  cover: string | null; join_code: string; invite_token: string; settings: TripSettings
}
export interface Player extends Base {
  name: string; nickname: string; avatar: string
  handicap_index: number | null; hcp_locked: boolean
  role: 'admin' | 'player'; active: boolean; sort: number
}
export interface Hole { par: number; si: number }
export interface Tee { id: string; name: string; rating: number; slope: number; yards: number[] }
export interface Course extends Base { name: string; location: string; holes: Hole[]; tees: Tee[]; photo: string | null; note: string }
export interface Round extends Base {
  course_id: string; name: string; date: string; seq: number; allowance: number
  status: 'open' | 'locked'; status_reason: string
}
export interface Group extends Base { round_id: string; no: number; tee_time: string; scorekeeper_id?: string | null }
export interface RoundPlayer extends Base {
  round_id: string; player_id: string; group_no: number; tee_id: string
  locked_index: number | null; approved_by: string | null; dispute: string
}
export interface Score extends Base { round_id: string; player_id: string; hole: number; gross: number | null; picked_up: boolean
  putts?: number | null; water?: number | null; path?: number | null; scored_at?: string | null }

export type CompType = 'net_tournament' | 'closest_pin' | 'hardest_hole'
export interface CompConfig {
  basis: 'net' | 'gross'
  payouts: number[]                               // percentages by place
  holes: number[] | null                          // limit to these holes; null = every hole the game would pick
  pin_holes?: Record<string, number[]>            // closest to the pin: round id -> the holes picked, any par. A round left out uses its par 3s
  unclaimed: 'rollover' | 'refund' | 'split'
  tie: 'split' | 'first'
  hole_prizes: Record<string, number>             // `${round_id}:${hole}` -> cents
}
export interface Competition extends Base {
  type: CompType; name: string; description: string; buyin_cents: number
  scope: 'trip' | 'round'                         // one pot for the trip, or a pot per round
  round_ids: string[]; config: CompConfig; locked: boolean; sort: number
}
export interface Entry extends Base { comp_id: string; scope: string; player_id: string; active: boolean; paid_cents: number }
export interface CtpMark extends Base {
  comp_id: string; round_id: string; hole: number; player_id: string
  inches: number | null; on_green: boolean; photo_id: string | null; marked_at: string
  club?: string | null; yards?: number | null; note?: string; how?: 'photo' | 'putter' | 'steps' | 'tape' | null
}
export interface Result extends Base { comp_id: string; scope: string; payouts: Record<string, number>; pool_cents: number; is_final: boolean; note: string }
export interface Payment extends Base { kind: 'payout' | 'settle'; comp_id: string | null; scope: string | null; from_id: string | null; to_id: string | null; amount_cents: number; note: string; is_void: boolean; at: string }
export interface Expense extends Base { title: string; category: string; paid_by: string; amount_cents: number; split: string[]; at: string; is_void: boolean }
export interface Photo extends Base { data: string }
/** A finished trip, frozen. Never edited: finishing again adds a new one. */
export interface Archive extends Base { saved_at: string; summary: any }
export interface Audit extends Base { at: string; by_name: string; entity: string; entity_id: string; action: string; before: any; after: any }

export interface Tables {
  trips: Trip; players: Player; courses: Course; rounds: Round; groups: Group; round_players: RoundPlayer
  scores: Score; competitions: Competition; entries: Entry; ctp_marks: CtpMark; results: Result
  payments: Payment; expenses: Expense; photos: Photo; audit_log: Audit; archives: Archive
  shots: Shot; bags: Bag; maps: CourseFix
}
export type TableName = keyof Tables
/** Everything the calculation engine needs, already filtered to one trip. */
export interface TripData {
  trip: Trip; players: Player[]; courses: Course[]; rounds: Round[]; groups: Group[]; round_players: RoundPlayer[]
  scores: Score[]; competitions: Competition[]; entries: Entry[]; ctp_marks: CtpMark[]; results: Result[]
  payments: Payment[]; expenses: Expense[]; audit_log: Audit[]
}
