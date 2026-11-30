/*
  pick-one.ts  -  groups that allow one layer on at a time (radio buttons).

  Moved out of widget.tsx in 1.53.0, code unchanged. Each function takes the widget
  instance (w); the widget keeps a one-line method of the same name that calls in here.
*/

// ==================== Pick one layer per group (radio buttons) ====================

// The group jimuLayerViewIds configured for the active map view, or an empty
// set when the option is off. Same check the settings panel and the help
// guide use, so the three never disagree.
export function pickOneGroupIdSet (w: any): Set<string> {
    const config: any = w.props.config || {}
    if (!config.useMapWidget || !config.enablePickOneGroups) return new Set<string>()
    const ids = config.pickOneGroupIds?.[w.state.jimuMapViewId]
    return new Set<string>(ids ? Array.from(ids) as string[] : [])
}

// Walks the map and puts every configured GroupLayer into the SDK's
// exclusive visibility mode (one child on at a time). Before flipping the
// mode, trims the group to a single visible child (the one highest in the
// list) so the SDK never sees two radio buttons on. Groups that were
// switched by an earlier apply but are no longer configured go back to
// their original mode.
export function applyPickOneGroups (w: any) {
    const wanted = w.pickOneGroupIdSet()
    w.restorePickOneGroups(wanted)
    if (wanted.size === 0) return
    const jmv = w.jimuMapView
    const view = w.viewFromMapWidget || jmv?.view
    const map = view && view.map
    if (!jmv || !map || !map.layers) return

    const visit = (layers: any) => {
        if (!layers) return
        const arr: any[] = layers.toArray ? layers.toArray() : (Array.isArray(layers) ? layers : [])
        for (const layer of arr) {
            if (!layer) continue
            if (layer.declaredClass === 'esri.layers.GroupLayer') {
                let jlvId: string = null
                try { jlvId = jmv.getJimuLayerViewIdByAPILayer(layer) } catch (e) { /* unresolved */ }
                if (jlvId && wanted.has(jlvId)) {
                    try {
                        if (!w._pickOneOriginalModes.has(layer)) {
                            w._pickOneOriginalModes.set(layer, layer.visibilityMode || 'independent')
                        }
                        w.trimToOneVisibleChild(layer)
                        if (layer.visibilityMode !== 'exclusive') layer.visibilityMode = 'exclusive'
                    } catch (e) { /* some layers refuse the mode; leave them */ }
                }
                visit(layer.layers)
            }
        }
    }
    visit(map.layers)
}

// Leaves at most one child visible in a group: the topmost in the list
// (the last one in the collection, since the list draws in reverse order).
export function trimToOneVisibleChild (w: any, group: any) {
    const children: any[] = group?.layers?.toArray ? group.layers.toArray() : []
    let keep: any = null
    for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i]
        if (child && child.visible === true) { keep = child; break }
    }
    if (!keep) return
    for (const child of children) {
        if (child && child !== keep && child.visible === true) {
            try { child.visible = false } catch (e) { /* noop */ }
        }
    }
}

// Puts back the original visibilityMode on every group this widget changed
// that is not in `keep`. Called with an empty set on unmount.
export function restorePickOneGroups (w: any, keep: Set<string>) {
    if (!w._pickOneOriginalModes || w._pickOneOriginalModes.size === 0) return
    const jmv = w.jimuMapView
    w._pickOneOriginalModes.forEach((mode: string, layer: any) => {
        let jlvId: string = null
        try { jlvId = jmv ? jmv.getJimuLayerViewIdByAPILayer(layer) : null } catch (e) { /* unresolved */ }
        if (jlvId && keep.has(jlvId)) return
        try { if (layer && !layer.destroyed) layer.visibilityMode = mode } catch (e) { /* noop */ }
        w._pickOneOriginalModes.delete(layer)
    })
}
