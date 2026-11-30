/*
  bridge.ts  -  publishes this list to other widgets (window.__exbLayerLists, see
  lib/layer-bridge.ts for the contract).

  Moved out of widget.tsx in 1.53.0, code unchanged. The function takes the widget
  instance (w); the widget keeps a one-line method of the same name that calls in here.
*/
import { BRIDGE_VERSION, applyPresetToMap, buildParentMap, findItem, flashRow, openToItem, registerBridge, selectItem, setItemVisible, type LayerListBridge, walkItems } from '../lib/layer-bridge'
import { LoadStatus } from '../load-status'
import { getAppStore } from 'jimu-core'
import { getFavorites, isFavorite } from '../lib/favorites'

// ==================== Layer list bridge (other widgets work through this list) ====================

// Publishes window.__exbLayerLists[<widget id>] (lib/layer-bridge.ts) so an assistant such as
// Mappy sees the tree exactly as this list shows it and switches layers through the list's
// own rules instead of poking the map behind its back.
export function registerLayerBridge (w: any) {
    const self = w
    const list = (): any => self.layerListRef && self.layerListRef.current
    const tables = (): any => self.tableListRef && self.tableListRef.current
    const listFor = (layer: any): any => findItem(list()?.operationalItems, layer) ? list() : tables()
    const view = (): any => self.viewFromMapWidget || self.jmvFromMap?.view || null
    let label = ''
    try { label = getAppStore().getState()?.appConfig?.widgets?.[w.props.id]?.label || '' } catch (e) { /* no store */ }
    const bridge: LayerListBridge = {
        version: BRIDGE_VERSION,
        widgetId: w.props.id,
        label: label || w.translate('_widgetLabel'),
        get ready () { return !self._unmounted && !!list()?.operationalItems && self.state.listLoadStatus === LoadStatus.Fulfilled },
        get view () { return view() },
        get mapWidgetId () { return (self.props.useMapWidgetIds && self.props.useMapWidgetIds[0]) || null },
        get element () { const host = self.layerListContainerRef.current; return host?.closest('.widget-layerlist') as HTMLElement || host || null },
        items: () => {
            const l = list()
            if (!l?.operationalItems) return []
            const config: any = self.props.config || {}
            const options = {
                titleOf: (item: any) => self.displayTitle(item.layer) || String(item.title || ''),
                favorite: (layer: any) => !!config.enableFavorites && isFavorite(self.props.id, layer?.id)
            }
            return [...walkItems(l.operationalItems, options), ...walkItems(tables()?.operationalItems, options).map(item => ({ ...item, isTable: true }))]
        },
        setVisible: (layer: any, on: boolean) => {
            const l = list()
            const map = view()?.map
            const parents = (self.props.config?.autoShowParentLayers !== false && map) ? buildParentMap(map) : null
            // Pick-one groups are exclusive layers, so the SDK switches the siblings off itself.
            return setItemVisible(l?.operationalItems, layer, on, parents ? (x: any) => parents.get(x) : undefined)
        },
        reveal: (layer: any) => {
            const l = listFor(layer)
            if (!l?.operationalItems) return false
            const item = openToItem(l.operationalItems, layer)
            if (!item) return false
            // Clear temporary search/favorites/visible-only filters through their owner.
            window.dispatchEvent(new CustomEvent('exb-layer-list-reveal', { detail: { widgetId: self.props.id } }))
            l.filterPredicate = null
            selectItem(l, item)
            if (self.state.isListCollapsed) self.setState({ isListCollapsed: false })
            // Rows render after the tree opens; try a few times.
            let tries = 0
            const attempt = () => {
                if (self._unmounted) return
                const found = openToItem(l.operationalItems, layer)
                if (found) selectItem(l, found)
                if (flashRow(l === tables() ? self.tableListContainerRef.current : self.layerListContainerRef.current, found || item)) return
                if (++tries < 16) setTimeout(attempt, 200)
            }
            setTimeout(attempt, 120)
            return true
        },
        presets: () => self.currentPresets().map(p => ({ id: p.id, name: p.name })),
        applyPreset: (idOrName: string) => {
            const want = String(idOrName || '').trim().toLowerCase()
            const p = self.currentPresets().find(x => x.id.toLowerCase() === want || x.name.toLowerCase() === want)
            const map = view()?.map
            if (!p || !map) return false
            applyPresetToMap(map, p.layerIds, self.props.config?.autoShowParentLayers !== false)
            self.beacon?.action('apply-preset', p.name)
            return true
        },
        favorites: () => {
            const ids = getFavorites(self.props.id)
            const out: string[] = []
            try { view()?.map?.allLayers?.forEach((lyr: any) => { if (lyr && ids.has(String(lyr.id))) out.push(self.displayTitle(lyr)) }) } catch (e) { /* noop */ }
            return out
        }
    }
    registerBridge(bridge)
}
