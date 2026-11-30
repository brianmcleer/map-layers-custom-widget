/*
  layer-health.ts  -  the timer that checks each service behind the list and marks the
  layers of one that does not answer.

  Moved out of widget.tsx in 1.53.0, code unchanged. Each function takes the widget
  instance (w); the widget keeps a one-line method of the same name that calls in here.
*/
import { loadArcGISJSAPIModules } from 'jimu-arcgis'

// ==================== Layer health (service not answering) ====================

// Service root url for a layer, or null for layers with nothing to ping (groups, graphics,
// the draw layer). Sublayers report their parent service so one request covers them all.
export function healthUrlFor (w: any, layer: any): string | null {
    if (!layer) return null
    if (layer.declaredClass === 'esri.layers.GroupLayer') return null
    if (layer.declaredClass === 'esri.layers.support.Sublayer') return w.healthUrlFor(layer.layer)
    if (typeof layer.id === 'string' && layer.id.startsWith('jimu-draw')) return null
    // Basemap layers are not in the list; leave them to the basemap switcher.
    if (layer.parent && layer.parent.declaredClass === 'esri.Basemap') return null
    const url = layer.url
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null
    return url.replace(/\/+$/, '')
}

export function startLayerHealth (w: any) {
    w.stopLayerHealth()
    const config: any = w.props.config || {}
    if (!config.useMapWidget || !config.enableLayerHealth) return
    w._healthTimer = setTimeout(() => { w.runLayerHealth() }, 4000)
}

export function stopLayerHealth (w: any) {
    if (w._healthTimer) {
        clearTimeout(w._healthTimer)
        w._healthTimer = null
    }
}

export function scheduleNextHealth (w: any) {
    w.stopLayerHealth()
    if (w._unmounted) return
    const config: any = w.props.config || {}
    if (!config.enableLayerHealth) return
    const minutes = Math.max(1, Math.min(120, Number(config.layerHealthMinutes) || 5))
    w._healthTimer = setTimeout(() => { w.runLayerHealth() }, minutes * 60000)
}

// Asks every distinct service behind the list for its JSON description (esri/request, so
// the app's sign-in and proxy rules apply and the CityMap fetch shim is bypassed). A
// service that errors or times out is "not answering": its layers get a note in the list
// and the outage is reported once. Recovery clears the note and is reported too.
export async function runLayerHealth (w: any) {
    if (w._healthRunning || w._unmounted) return
    w._healthRunning = true
    try {
        if (!w._esriRequest) {
            const mods = await loadArcGISJSAPIModules(['esri/request'])
            w._esriRequest = mods[0]
        }
        const view = w.viewFromMapWidget || w.jmvFromMap?.view
        const allLayers = view?.map?.allLayers
        if (!allLayers || w._unmounted) return
        const byUrl: Map<string, any[]> = new Map()
        allLayers.forEach((layer: any) => {
            const url = w.healthUrlFor(layer)
            if (!url) return
            if (!byUrl.has(url)) byUrl.set(url, [])
            byUrl.get(url).push(layer)
        })
        const urls = Array.from(byUrl.keys())
        const batch = 4
        for (let i = 0; i < urls.length && !w._unmounted; i += batch) {
            await Promise.all(urls.slice(i, i + batch).map(async (url: string) => {
                let ok = true
                try {
                    const res = await w._esriRequest(url, { query: { f: 'json' }, responseType: 'json', timeout: 10000 })
                    if (!res || !res.data || res.data.error) ok = false
                    // The service answers but a sublayer the map uses is gone from it.
                    else if (Array.isArray(res.data.layers)) {
                        const ids = new Set(res.data.layers.map((x: any) => Number(x.id)))
                        ;(byUrl.get(url) || []).forEach((lyr: any) => {
                            const subs = lyr.allSublayers || lyr.sublayers
                            if (subs && typeof subs.forEach === 'function' && lyr.declaredClass !== 'esri.layers.support.Sublayer') {
                                subs.forEach((sub: any) => { if (sub && typeof sub.id === 'number' && !ids.has(sub.id)) w.reportBrokenLayer(sub, null, 'missing') })
                            }
                        })
                    }
                } catch (e) { ok = false }
                const wasDown = w._serviceDown.get(url) === true
                if (!ok && !wasDown) {
                    w._serviceDown.set(url, true)
                    w.beacon?.action('layer-unreachable', String(byUrl.get(url)[0]?.title ?? url))
                } else if (ok && wasDown) {
                    w._serviceDown.delete(url)
                    w.beacon?.action('layer-recovered', String(byUrl.get(url)[0]?.title ?? url))
                }
            }))
        }
        w.refreshHealthMarks()
    } catch (e) {
        w.beacon?.error(e, 'layer-health')
    } finally {
        w._healthRunning = false
        w.scheduleNextHealth()
    }
}

export function refreshHealthMarks (w: any) {
    w.refreshAllTitles()
}
