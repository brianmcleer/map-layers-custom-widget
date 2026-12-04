/*
  layer-telemetry.ts  -  layer on/off rows, broken layer reports and the status heartbeat.

  Moved out of widget.tsx in 1.53.0, code unchanged. Each function takes the widget
  instance (w) and reads or writes its fields; the widget keeps a one-line method of the
  same name that calls in here, so callers did not change.
*/
import { beacon } from '../../shared/beacon'
import * as reactiveUtils from 'esri/core/reactiveUtils'

// ==================== Layer on/off telemetry ====================

// Watches visibility on every operational layer at every depth: map.allLayers (flattened
// across group layers) plus each layer's sublayers, walked recursively (map image, tile,
// WMS, KML). New layers and sublayers are picked up as they arrive. Each row carries the
// path, for example "Utilities > Water > Water Mains", so two "Mains" layers stay apart.
export function setupLayerTelemetry (w: any, view: any) {
    w.teardownLayerTelemetry()
    const map = view && view.map
    if (!map || !map.allLayers) return
    const keep = (h: any) => { if (h) w._layerTelHandles.push(h) }
    const watchSublayers = (coll: any) => {
        if (!coll || typeof coll.forEach !== 'function') return
        coll.forEach((sub: any) => watchOne(sub))
        if (typeof coll.on === 'function') keep(coll.on('change', (e: any) => { (e.added || []).forEach((sub: any) => watchOne(sub)) }))
    }
    const watchOne = (lyr: any) => {
        if (!lyr || typeof lyr.watch !== 'function' || w._layerTelWatched.has(lyr)) return
        if (w.telemetrySkips(lyr)) return
        w._layerTelWatched.add(lyr)
        // Broken layers: a layer whose load fails (bad URL, 403, 404, deleted item, token).
        if (lyr.declaredClass !== 'esri.layers.support.Sublayer') {
            if (lyr.loadStatus === 'failed') w.reportBrokenLayer(lyr, lyr.loadError, 'load')
            else keep(reactiveUtils.watch(() => lyr.loadStatus, (st: string) => { if (st === 'failed') w.reportBrokenLayer(lyr, lyr.loadError, 'load') }))
        }
        keep(reactiveUtils.watch(() => lyr.visible, (v: boolean) => {
            if (v && w._autoParentOn.has(lyr)) { w._autoParentOn.delete(lyr); return }
            w.recordLayerEvent(!!v, w.layerPath(lyr))
        }))
        // Sublayers exist once the service description has loaded; watch for both.
        if (lyr.sublayers) watchSublayers(lyr.sublayers)
        else if (typeof lyr.when === 'function' && lyr.declaredClass !== 'esri.layers.support.Sublayer') {
            lyr.when(() => { if (!w._unmounted && lyr.sublayers) watchSublayers(lyr.sublayers) }).catch(() => { /* failed layers have nothing to watch */ })
        }
        if (lyr.declaredClass === 'esri.layers.support.Sublayer') {
            keep(reactiveUtils.watch(() => lyr.sublayers, (coll: any) => watchSublayers(coll)))
        }
    }
    map.allLayers.forEach((l: any) => watchOne(l))
    keep(map.allLayers.on('change', (e: any) => { (e.added || []).forEach((l: any) => watchOne(l)) }))
    // A layer that loads but cannot draw (bad renderer, projection, WebGL, missing field).
    if (typeof view.on === 'function') {
        keep(view.on('layerview-create-error', (e: any) => { if (e && e.layer && !w.telemetrySkips(e.layer)) w.reportBrokenLayer(e.layer, e.error, 'draw') }))
    }
}

// One layer-broken row per layer per page load: "Group > Layer | reason". The reason is a
// short category and HTTP status, never the raw message (which can carry URLs or tokens).
export function reportBrokenLayer (w: any, lyr: any, err: any, stage: 'load' | 'draw' | 'missing') {
    if (!w.beacon || w.props.config?.reportBrokenLayers === false) return
    const path = w.layerPath(lyr)
    if (!path || w._brokenReported.has(path)) return
    w._brokenReported.add(path)
    w.beacon.action('layer-broken', `${path} | ${w.brokenReason(err, stage)}`)
}

export function brokenReason (w: any, err: any, stage: 'load' | 'draw' | 'missing'): string {
    if (stage === 'missing') return 'not in the service any more'
    const d: any = (err && err.details) || {}
    const status = Number(d.httpStatus || (d.error && d.error.code) || (d.raw && d.raw.error && d.raw.error.code) || (d.messageCode && 0) || 0)
    const name = String((err && err.name) || '')
    const pre = stage === 'draw' ? 'could not draw' : 'could not load'
    if (status === 401 || status === 403 || status === 498 || status === 499 || /not-authorized|identity-manager/i.test(name)) return `${pre}: not authorized${status ? ` (HTTP ${status})` : ''}`
    if (status === 404 || /not-found|notfound/i.test(name)) return `${pre}: not found${status ? ' (HTTP 404)' : ''}`
    if (status >= 500) return `${pre}: server error (HTTP ${status})`
    if (/timeout/i.test(name) || /timeout/i.test(String((err && err.message) || ''))) return `${pre}: timed out`
    if (status) return `${pre}: HTTP ${status}`
    if (name) return `${pre}: ${name.replace(/[^\w:.-]/g, '').slice(0, 60)}`
    return pre
}

export function teardownLayerTelemetry (w: any) {
    w._layerTelHandles.forEach((h: any) => { try { h.remove() } catch (e) { /* already gone */ } })
    w._layerTelHandles = []
    w._layerTelWatched = new WeakSet()
}

// Layers nobody clicks: basemap layers, hidden ones (listMode hide), the draw layer.
export function telemetrySkips (w: any, lyr: any): boolean {
    if (lyr.listMode === 'hide') return true
    if (typeof lyr.id === 'string' && (lyr.id.startsWith('jimu-draw') || lyr.id === 'DrawGL')) return true
    let p: any = lyr.parent
    for (let i = 0; p && i < 20; i++) {
        if (p.declaredClass === 'esri.Basemap') return true
        if (p.declaredClass === 'esri.Map' || p.declaredClass === 'esri.WebMap') return false
        if (p.listMode === 'hide-children' || p.listMode === 'hide') return false
        p = p.parent
    }
    return false
}

// "Group > Subgroup > Layer" from the layer up to the map (groups and parent sublayers).
export function layerPath (w: any, lyr: any): string {
    const names: string[] = []
    let cur: any = lyr
    for (let i = 0; cur && i < 12; i++) {
        const dc = cur.declaredClass || ''
        if (dc === 'esri.Map' || dc === 'esri.WebMap' || dc === 'esri.Basemap') break
        const t = String(cur.title ?? cur.name ?? cur.id ?? '').trim()
        if (t) names.unshift(t)
        cur = cur.parent
    }
    return names.join(' > ') || String(lyr.title ?? lyr.id ?? '')
}

// Buffers layer visibility changes for 600 ms. A handful become one row each
// (layer-on / layer-off with the title); a burst (batch action, saved view, share
// link) becomes a single layers-batch row with the counts.
export function recordLayerEvent (w: any, on: boolean, title: string) {
    if (!w.beacon || w._suppressLayerTelemetry) return
    if (w.props.config?.telemetryLayers === false) return
    w._layerEvents.push({ on, title: String(title ?? '') })
    if (w._layerEventTimer) clearTimeout(w._layerEventTimer)
    w._layerEventTimer = setTimeout(() => { w._layerEventTimer = null; w.flushLayerEvents() }, 600)
}

export function flushLayerEvents (w: any) {
    const events = w._layerEvents.splice(0, w._layerEvents.length)
    if (events.length === 0 || !w.beacon) return
    if (events.length > 5) {
        const on = events.filter(e => e.on).length
        w.beacon.action('layers-batch', `${on} on, ${events.length - on} off`)
        return
    }
    for (const e of events) w.beacon.action(e.on ? 'layer-on' : 'layer-off', e.title)
    // Layer clicks go out now, not on the beacon's 10 s batch, so the dashboard's Right now
    // feed shows them within seconds.
    try { beacon.flush() } catch (e) { /* ignore */ }
}

// ==================== Layer status heartbeat ====================

// One layers-status row per open page: once shortly after the list is ready, then on the
// health check interval (default 5 minutes), only while the page is visible. Detail:
//   "on 7 | down 0 | broken 1 | Water Mains; Parcels; Zoning; ..."
// counts first, then the names of the layers drawing now (clipped to fit). It is the
// positive signal the dashboard needs: "this page is fine" clears an outage or a broken
// layer at once, and "these layers are on" feeds its Right now tab. An unchanged status is
// not resent more than once every 15 minutes.
export function startLayerStatus (w: any) {
    w.stopLayerStatus()
    if (!w.beacon || w.props.config?.telemetryLayers === false) return
    w._statusTimer = setTimeout(() => { w.sendLayerStatus() }, 10000)
}

export function stopLayerStatus (w: any) {
    if (w._statusTimer) { clearTimeout(w._statusTimer); w._statusTimer = null }
}

export function sendLayerStatus (w: any) {
    w._statusTimer = null
    if (w._unmounted || !w.beacon) return
    const minutes = Math.max(1, Math.min(120, Number(w.props.config?.layerHealthMinutes) || 5))
    const next = () => { if (!w._unmounted) w._statusTimer = setTimeout(() => { w.sendLayerStatus() }, minutes * 60000) }
    try {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { next(); return }
        const view = w.viewFromMapWidget || w.jmvFromMap?.view
        const allLayers = view?.map?.allLayers
        if (!allLayers) { next(); return }
        const on: string[] = []
        const drawing = (l: any): boolean => { let p: any = l; for (let i = 0; p && i < 20; i++) { if (p.visible === false) return false; const dc = p.declaredClass || ''; if (dc === 'esri.Map' || dc === 'esri.WebMap') return true; p = p.parent } return true }
        const addLeaf = (l: any) => { const t = String(l.title ?? l.name ?? '').trim(); if (t) on.push(t) }
        allLayers.forEach((l: any) => {
            if (!l || w.telemetrySkips(l) || l.declaredClass === 'esri.layers.GroupLayer' || !drawing(l)) return
            const subs = l.allSublayers
            if (subs && typeof subs.forEach === 'function' && subs.length) {
                subs.forEach((s: any) => { if (s && !(s.sublayers && s.sublayers.length) && drawing(s)) addLeaf(s) })
            } else addLeaf(l)
        })
        const down = Array.from(w._serviceDown.values()).filter(Boolean).length
        const head = `on ${on.length} | down ${down} | broken ${w._brokenReported.size} | `
        let names = ''
        for (const n of on) { const piece = (names ? '; ' : '') + n.replace(/[|;]/g, ' '); if (head.length + names.length + piece.length > 240) { names += names ? '; ...' : '...'; break } names += piece }
        const detail = head + names
        const now = Date.now()
        if (detail !== w._lastStatus || now - w._lastStatusAt > 15 * 60000) {
            w._lastStatus = detail; w._lastStatusAt = now
            w.beacon.action('layers-status', detail)
        }
    } catch (e) { /* status is best effort */ }
    next()
}
