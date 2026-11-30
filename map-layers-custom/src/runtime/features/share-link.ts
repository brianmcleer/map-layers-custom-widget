/*
  share-link.ts  -  reads ?mlc= from the page address once and switches the map's
  layers to match.

  Moved out of widget.tsx in 1.53.0, code unchanged. The function takes the widget
  instance (w); the widget keeps a one-line method of the same name that calls in here.
*/
import { applyShareIds, readShareIds } from '../lib/share-link'

// ==================== Layer state in the URL (?mlc=) ====================

// Reads the ?mlc= parameter the first time the list is ready and switches the map's
// layers to match. Layers the map does not have are ignored. Runs once per widget life so
// a later list rebuild (config change, runtime layer added) does not undo the user's clicks.
export function applyShareLinkOnce (w: any) {
    if (w._shareApplied) return
    const config: any = w.props.config || {}
    if (!config.useMapWidget || !config.layerBatchOptions || !config.enableShareLink) return
    w._shareApplied = true
    let ids: string[] | null = null
    try { ids = readShareIds(typeof window !== 'undefined' ? window.location.search : '') } catch (e) { ids = null }
    if (!ids) return
    const view = w.viewFromMapWidget || w.jmvFromMap?.view
    const allLayers = view?.map?.allLayers
    if (!allLayers) return
    try {
        const found = applyShareIds(allLayers, ids)
        // Groups holding a linked layer must be on for it to draw.
        if (config.autoShowParentLayers !== false) {
            allLayers.forEach((layer: any) => {
                if (layer && layer.visible === true && layer.declaredClass !== 'esri.layers.GroupLayer') w.ensureAncestorsVisible(layer)
            })
        }
        w.beacon?.action('open-share-link', `${found} of ${ids.length}`)
    } catch (e) {
        w.beacon?.error(e, 'open-share-link')
    }
}
