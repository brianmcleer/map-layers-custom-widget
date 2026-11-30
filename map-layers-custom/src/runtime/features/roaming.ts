/*
  roaming.ts  -  copies a signed-in user's favorites and saved views to the user data
  store and back, so they follow the user to another computer or browser.

  Off unless the builder turns on "roamUserData". Does nothing for anonymous users, in
  the builder's design mode, or on a portal without the store: in each case the widget
  keeps using this browser's storage exactly as before. The rules for which copy wins
  are in lib/user-data.ts.

  The store is a hosted table found by typeKeyword (USER_DATA_TAG), the same way the
  Beacon sink is found. Requests go through esri/request so the app's sign-in applies.
  Nothing here can throw into the widget; every path is try/catch and reports to the
  beacon once.
*/
import { getAppStore } from 'jimu-core'
import { loadArcGISJSAPIModules } from 'jimu-arcgis'
import { MAX_PAYLOAD, USER_DATA_TAG, decodePayload, encodePayload, readLocal, reconcile, rowAttributes, rowWhere, writeLocal, type Stamped, type UserDataKind } from '../lib/user-data'
import { reloadFavorites, subscribeFavorites } from '../lib/favorites'

/** layer-views.tsx fires this when the user saves or deletes a view (from: 'local') and listens for from: 'remote'. */
export const VIEWS_EVENT = 'exb-maplayers-views-changed'
const STORE_CACHE_KEY = 'exb-user-data-store-url'
const PUSH_DELAY_MS = 1500

interface RoamState {
  request: any
  url: string | null
  user: string
  appId: string
  oidField: string
  rows: { [kind: string]: number | null }
  timers: { [kind: string]: any }
  off: Array<() => void>
  applying: boolean
  reported: Set<string>
  stopped: boolean
}

const storage = (): Storage | null => {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null } catch (e) { return null }
}

const report = (w: any, roam: RoamState, where: string, error: any): void => {
  if (roam.reported.has(where)) return
  roam.reported.add(where)
  try { w.beacon?.error(error, where) } catch (e) { /* noop */ }
}

/** The kinds this widget has switched on. */
const kindsFor = (w: any): UserDataKind[] => {
  const config: any = w.props.config || {}
  const kinds: UserDataKind[] = []
  if (config.enableFavorites) kinds.push('favorites')
  if (config.enableLayerViews) kinds.push('views')
  return kinds
}

/** Finds the store table once per browser session: an item tagged USER_DATA_TAG on the app's portal. */
async function resolveStore (request: any, portal: string): Promise<string | null> {
  try {
    const cached = window.sessionStorage?.getItem(STORE_CACHE_KEY)
    if (cached) return cached === 'none' ? null : cached
  } catch (e) { /* private browsing */ }
  let url: string | null = null
  const res = await request(`${portal}/sharing/rest/search`, { query: { f: 'json', num: 1, q: `typekeywords:"${USER_DATA_TAG}"` }, responseType: 'json', timeout: 15000 })
  const item = res?.data?.results?.[0]
  if (item?.url) url = String(item.url).replace(/\/+$/, '') + '/0'
  try { window.sessionStorage?.setItem(STORE_CACHE_KEY, url || 'none') } catch (e) { /* private browsing */ }
  return url
}

/** Puts data into this browser's storage and tells the list and the saved views menu. */
function applyLocal (w: any, roam: RoamState, kind: UserDataKind, data: Stamped): void {
  roam.applying = true
  try {
    writeLocal(storage(), kind, w.props.id, data)
    if (kind === 'favorites') reloadFavorites(w.props.id)
    else window.dispatchEvent(new CustomEvent(VIEWS_EVENT, { detail: { widgetId: w.props.id, from: 'remote' } }))
  } finally {
    roam.applying = false
  }
}

async function push (w: any, roam: RoamState, kind: UserDataKind): Promise<void> {
  if (!roam.url) return
  try {
    const local = readLocal(storage(), kind, w.props.id)
    if (local.t === 0) local.t = Date.now()
    if (encodePayload(local).length > MAX_PAYLOAD) { report(w, roam, 'roam-too-big', new Error(`${kind} too large to store`)); return }
    const attributes = rowAttributes(roam.appId, w.props.id, roam.user, kind, local)
    const send = async (oid: number | null): Promise<any> => {
      const edit = oid != null ? { updates: JSON.stringify([{ attributes: { ...attributes, [roam.oidField]: oid } }]) } : { adds: JSON.stringify([{ attributes }]) }
      const res = await roam.request(`${roam.url}/applyEdits`, { method: 'post', query: { f: 'json', rollbackOnFailure: true, ...edit }, responseType: 'json', timeout: 20000 })
      return res?.data
    }
    const oid = roam.rows[kind] ?? null
    let data = await send(oid)
    // The row was removed since this page read it: store it again as a new row.
    if (oid != null && !data?.updateResults?.[0]?.success) {
      roam.rows[kind] = null
      data = await send(null)
    }
    const added = data?.addResults?.[0]
    if (added?.success && added.objectId != null) roam.rows[kind] = Number(added.objectId)
    else if (oid == null && !added?.success) report(w, roam, 'roam-push', new Error(added?.error?.description || data?.error?.message || 'store refused the row'))
  } catch (e) {
    report(w, roam, 'roam-push', e)
  }
}

function schedulePush (w: any, roam: RoamState, kind: UserDataKind): void {
  if (roam.stopped || !roam.url) return
  if (roam.timers[kind]) clearTimeout(roam.timers[kind])
  roam.timers[kind] = setTimeout(() => { roam.timers[kind] = null; push(w, roam, kind) }, PUSH_DELAY_MS)
}

async function pull (w: any, roam: RoamState): Promise<void> {
  const res = await roam.request(`${roam.url}/query`, {
    method: 'post',
    query: { f: 'json', where: rowWhere(roam.appId, w.props.id, roam.user), outFields: '*', orderByFields: 'updated_at DESC' },
    responseType: 'json',
    timeout: 20000
  })
  const data: any = res?.data
  if (!data || data.error) throw new Error(data?.error?.message || 'store did not answer')
  const features: any[] = Array.isArray(data.features) ? data.features : []
  if (data.objectIdFieldName) roam.oidField = String(data.objectIdFieldName)
  else if (features[0]?.attributes) {
    const name = Object.keys(features[0].attributes).find((k) => k.toLowerCase() === 'objectid')
    if (name) roam.oidField = name
  }
  const now = Date.now()
  kindsFor(w).forEach((kind) => {
    // Newest first, so a stray older row for the same kind is ignored.
    const row = features.find((f: any) => f?.attributes?.kind === kind)
    const oid = row?.attributes?.[roam.oidField]
    roam.rows[kind] = oid != null ? Number(oid) : null
    const outcome = reconcile(kind, readLocal(storage(), kind, w.props.id), decodePayload(row?.attributes?.payload), now)
    if (outcome.writeLocal) applyLocal(w, roam, kind, outcome.data)
    if (outcome.pushRemote) schedulePush(w, roam, kind)
  })
}

/** Called once when the widget mounts. */
export async function startRoaming (w: any): Promise<void> {
  const config: any = w.props.config || {}
  if (!config.roamUserData || !config.useMapWidget || w._roam) return
  if (kindsFor(w).length === 0) return
  let state: any = null
  try { state = getAppStore().getState() } catch (e) { return }
  // The builder is not a user: nothing is copied while an app is being edited.
  if (state?.appRuntimeInfo?.appMode === 'DESIGN') return
  const user: string = state?.user?.username || ''
  const portal: string = String(state?.portalUrl || '').replace(/\/+$/, '')
  if (!user || !portal) return

  const roam: RoamState = {
    request: null, url: null, user, appId: String(state?.appId ?? ''), oidField: 'objectid',
    rows: {}, timers: {}, off: [], applying: false, reported: new Set<string>(), stopped: false
  }
  w._roam = roam
  try {
    const mods = await loadArcGISJSAPIModules(['esri/request'])
    roam.request = mods[0]
    if (roam.stopped) return
    roam.url = await resolveStore(roam.request, portal)
    if (!roam.url || roam.stopped) return
    await pull(w, roam)
    if (roam.stopped) return
    // From here on, a change in this browser is sent to the store a moment later.
    roam.off.push(subscribeFavorites((widgetId: string) => {
      if (widgetId === w.props.id && !roam.applying && kindsFor(w).includes('favorites')) schedulePush(w, roam, 'favorites')
    }))
    const onViews = (event: any) => {
      const detail = event?.detail
      if (detail?.widgetId === w.props.id && detail.from === 'local' && kindsFor(w).includes('views')) schedulePush(w, roam, 'views')
    }
    window.addEventListener(VIEWS_EVENT, onViews)
    roam.off.push(() => { window.removeEventListener(VIEWS_EVENT, onViews) })
  } catch (e) {
    report(w, roam, 'roam-start', e)
  }
}

/** Called when the widget unmounts. A change still waiting to be sent goes now. */
export function stopRoaming (w: any): void {
  const roam: RoamState | null = w._roam
  if (!roam) return
  roam.off.forEach((off) => { try { off() } catch (e) { /* noop */ } })
  roam.off = []
  Object.keys(roam.timers).forEach((kind) => {
    if (!roam.timers[kind]) return
    clearTimeout(roam.timers[kind])
    roam.timers[kind] = null
    push(w, roam, kind as UserDataKind)
  })
  roam.stopped = true
  w._roam = null
}
