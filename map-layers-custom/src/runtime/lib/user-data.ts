/*
  user-data.ts  -  favorites and saved views that follow a signed-in user.

  The data still lives in localStorage first (favorites.ts, layer-views.tsx), so the
  widget works the same signed out, offline, or on a portal without the store. When the
  builder turns roaming on and the user is signed in, features/roaming.ts copies each
  kind to one row of a hosted table and back. This file holds the rules for that copy.
  Pure, no Experience Builder imports: tests/user-data.test.cjs runs it in plain Node.

  One row per user, app, widget and kind. The table is found the way the Beacon sink is:
  a portal item with the typeKeyword below. user_data_store_setup.py creates it with
  ownership-based access control on, so a user can read and change only their own rows.

  Which copy wins: each copy carries the time it last changed, and the newer one wins
  whole. The one exception is a browser that already had data before roaming was turned
  on (no time recorded): its data is merged with the stored row instead of replaced, so
  nobody loses the stars and views they already had.
*/

export const USER_DATA_TAG = 'exb-user-data-store'
export const WIDGET_NAME = 'map-layers-custom'
/** Longest payload sent. The table's payload field is this long; a bigger one is not sent. */
export const MAX_PAYLOAD = 100000

export type UserDataKind = 'favorites' | 'views'

export interface Stamped {
  /** When this copy last changed, in milliseconds. 0 means "from before roaming, time unknown". */
  t: number
  value: any[]
}

export interface StorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export const dataKey = (kind: UserDataKind, widgetId: string): string => `exb-maplayers-${kind}::${widgetId}`
export const stampKey = (kind: UserDataKind, widgetId: string): string => `${dataKey(kind, widgetId)}::t`

/** Records that this browser's copy just changed. Called by favorites.ts and layer-views.tsx. */
export function touchLocal (storage: StorageLike | null | undefined, kind: UserDataKind, widgetId: string, now: number): void {
  try { if (storage) storage.setItem(stampKey(kind, widgetId), String(now)) } catch (e) { /* private browsing */ }
}

export function readLocal (storage: StorageLike | null | undefined, kind: UserDataKind, widgetId: string): Stamped {
  let value: any[] = []
  let t = 0
  try {
    if (storage) {
      const raw = storage.getItem(dataKey(kind, widgetId))
      const parsed = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed)) value = parsed
      const n = Number(storage.getItem(stampKey(kind, widgetId)))
      if (isFinite(n) && n > 0) t = n
    }
  } catch (e) { value = []; t = 0 }
  return { t, value }
}

export function writeLocal (storage: StorageLike | null | undefined, kind: UserDataKind, widgetId: string, data: Stamped): void {
  try {
    if (!storage) return
    storage.setItem(dataKey(kind, widgetId), JSON.stringify(data.value))
    storage.setItem(stampKey(kind, widgetId), String(data.t))
  } catch (e) { /* private browsing: this page keeps what it has */ }
}

export function encodePayload (data: Stamped): string {
  return JSON.stringify({ v: 1, t: data.t, value: data.value })
}

/** The stored row's payload back as data, or null when it is missing or not ours. */
export function decodePayload (text: any): Stamped | null {
  if (typeof text !== 'string' || !text) return null
  try {
    const o = JSON.parse(text)
    if (!o || o.v !== 1 || !Array.isArray(o.value)) return null
    const t = Number(o.t)
    return { t: isFinite(t) && t > 0 ? t : 0, value: o.value }
  } catch (e) { return null }
}

/** Favorites are layer ids: the two lists joined, no repeats. Views are joined by their id. */
export function mergeValues (kind: UserDataKind, local: any[], remote: any[]): any[] {
  if (kind === 'favorites') {
    const seen = new Set<string>()
    const out: string[] = []
    ;[...remote, ...local].forEach((x: any) => { const id = String(x); if (!seen.has(id)) { seen.add(id); out.push(id) } })
    return out
  }
  const seen = new Set<string>()
  const out: any[] = []
  ;[...remote, ...local].forEach((v: any) => {
    if (!v || v.id == null) return
    const id = String(v.id)
    if (!seen.has(id)) { seen.add(id); out.push(v) }
  })
  return out
}

export interface Reconciled {
  /** The data both copies should end up with. */
  data: Stamped
  /** This browser's copy has to be replaced with data. */
  writeLocal: boolean
  /** The stored row has to be replaced with data. */
  pushRemote: boolean
}

/** Decides what a page load does with this browser's copy and the stored row. */
export function reconcile (kind: UserDataKind, local: Stamped, remote: Stamped | null, now: number): Reconciled {
  const localHas = local.value.length > 0
  if (!remote) {
    // Nothing stored yet. Send what this browser has, if anything.
    return { data: { t: local.t || now, value: local.value }, writeLocal: local.t === 0 && localHas, pushRemote: localHas }
  }
  if (local.t === 0) {
    if (!localHas) return { data: remote, writeLocal: true, pushRemote: false }
    const merged = mergeValues(kind, local.value, remote.value)
    return { data: { t: now, value: merged }, writeLocal: true, pushRemote: merged.length !== remote.value.length }
  }
  if (remote.t > local.t) return { data: remote, writeLocal: true, pushRemote: false }
  if (local.t > remote.t) return { data: local, writeLocal: false, pushRemote: true }
  return { data: local, writeLocal: false, pushRemote: false }
}

const sqlText = (s: string): string => String(s ?? '').replace(/'/g, "''")

/** The rows that belong to this user, app and widget. */
export function rowWhere (appId: string, widgetId: string, owner: string): string {
  return `owner_name = '${sqlText(owner)}' AND app_id = '${sqlText(appId)}' AND widget_id = '${sqlText(widgetId)}'`
}

export function rowAttributes (appId: string, widgetId: string, owner: string, kind: UserDataKind, data: Stamped): { [field: string]: any } {
  return {
    owner_name: owner,
    app_id: appId,
    widget_id: widgetId,
    widget_name: WIDGET_NAME,
    kind,
    payload: encodePayload(data),
    updated_at: data.t
  }
}
