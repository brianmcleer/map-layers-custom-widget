/*
  categories.ts  -  "Expand layers by attribute value": which layers have a field
  configured and the panel each one gets.

  Moved out of widget.tsx in 1.53.0, code unchanged. Each function takes the widget
  instance (w); the widget keeps a one-line method of the same name that calls in here.
*/
import { CategoryPanel } from '../components/attribute-categories-panel'

// ==================== Expand layers by attribute value ====================

// The per-layer category settings for the active map view, or an empty object
// when the option is off. Same check the settings panel and the help guide use.
export function categoryConfigMap (w: any): { [jlvId: string]: { field: string } } {
    const config: any = w.props.config || {}
    if (!config.useMapWidget || !config.enableAttributeCategories) return {}
    const raw: any = config.attributeCategories?.[w.state.jimuMapViewId]
    if (!raw) return {}
    const plain: any = raw.asMutable ? raw.asMutable({ deep: true }) : raw
    const out: { [jlvId: string]: { field: string } } = {}
    for (const id of Object.keys(plain)) {
        const field = plain[id] && typeof plain[id].field === 'string' ? plain[id].field.trim() : ''
        if (field) out[id] = { field }
    }
    return out
}

export function categoryLayerCount (w: any): number {
    return Object.keys(w.categoryConfigMap()).length
}

// The field configured for a list item's layer, or null. Sublayers of a map service
// resolve through the same jimuLayerViewId lookup the customize list uses.
export function categoryFieldFor (w: any, layer: any): string | null {
    if (!layer || !w.jimuMapView) return null
    const map = w.categoryConfigMap()
    if (Object.keys(map).length === 0) return null
    let jlvId: string = null
    try { jlvId = w.jimuMapView.getJimuLayerViewIdByAPILayer(layer) } catch (e) { return null }
    return jlvId && map[jlvId] ? map[jlvId].field : null
}

// Returns the panel for a layer, building it on first sight or when its settings changed.
export function categoryPanelFor (w: any, layer: any, field: string): CategoryPanel {
    const config: any = w.props.config || {}
    const showCounts = !!config.attributeCategoryCounts
    const max = Math.max(1, Math.min(500, Math.round(Number(config.attributeCategoryMax)) || 50))
    const signature = `${field}|${showCounts ? 1 : 0}|${max}`
    const existing = w._categoryPanels.get(layer)
    if (existing && existing.signature === signature) return existing.panel
    if (existing) {
        try { existing.panel.destroy() } catch (e) { /* noop */ }
        w._categoryPanels.delete(layer)
    }
    const title = (): string => { try { return String(layer.title || layer.id || '') } catch (e) { return '' } }
    const panel = new CategoryPanel({
        layer,
        field,
        showCounts,
        max,
        t: w.t,
        onChange: (shown: number, total: number) => {
            // Layer title and counts only: attribute values never reach the telemetry.
            w.beacon?.action('category-filter', `${title()} | ${shown} of ${total}`)
        },
        onError: (e: any) => { w.beacon?.error(e, 'category-values') }
    })
    w._categoryPanels.set(layer, { panel, signature })
    panel.load()
    return panel
}

// Destroys the panels `drop` says to, restoring each layer's original expression.
export function destroyCategoryPanels (w: any, drop: (layer: any) => boolean) {
    if (!w._categoryPanels || w._categoryPanels.size === 0) return
    w._categoryPanels.forEach((entry, layer) => {
        if (!drop(layer)) return
        try { entry.panel.destroy() } catch (e) { /* noop */ }
        w._categoryPanels.delete(layer)
    })
}

// Called on every list rebuild: panels for layers no longer configured (option off,
// layer removed from the settings, map view changed) go away and restore their layers.
export function pruneCategoryPanels (w: any) {
    const wanted = w.categoryConfigMap()
    const any = Object.keys(wanted).length > 0
    w.destroyCategoryPanels((layer: any) => {
        if (!any) return true
        const field = w.categoryFieldFor(layer)
        return !field
    })
}
