/*
  visibility-watchers.ts  -  what happens when a layer is switched: parents turned on,
  groups opened, layers moved out of a group kept in the list.

  Moved out of widget.tsx in 1.53.0, code unchanged. Each function takes the widget
  instance (w); the widget keeps a one-line method of the same name that calls in here.
*/
import * as reactiveUtils from 'esri/core/reactiveUtils'

// Whether the widget keeps top-level groups open. On unless the app turns
// "Open top-level groups" off (openTopLevelGroups === false); then groups start
// as the list builds them (closed, as in Esri's widget, unless "Expand all
// layers" is on) and stay as the user leaves them. Added in 1.55.0.
export function keepTopLevelGroupsOpen (w: any): boolean {
    return w?.props?.config?.openTopLevelGroups !== false
}

// Watches the map's top-level layer collection. When a layer is added there
// at runtime (e.g. dragged out of a group), promote it so the whitelist
// filter does not hide it, and reveal it in the current list immediately.
export function setupReparentPromotion (w: any, layerList: any) {
    try {
        const view = w.viewFromMapWidget || w.jmvFromMap?.view
        const map = view && view.map
        if (!map || !map.layers || typeof map.layers.on !== 'function') return
        if (w._reparentHandle && typeof w._reparentHandle.remove === 'function') {
            w._reparentHandle.remove()
        }
        // 'after-add' fires only for layers added AFTER this point, so the
        // initial (already-present) layers are not affected — only moves.
        // IMPORTANT: this only re-applies visibility to layers that were
        // EXPLICITLY promoted (via "move out of group"). It must NOT add
        // layers to the promoted set on its own, or a plain reorder (which
        // removes and re-adds a layer/group to the map) would wrongly
        // bypass the customize whitelist and reveal hidden layers.
        w._reparentHandle = map.layers.on('after-add', (event: any) => {
            const lyr = event && event.item
            if (lyr && lyr.id != null && w._promotedLayerIds.has(lyr.id)) {
                try {
                    const item = w.findListItemByLayer(layerList.operationalItems, lyr)
                    if (item) item.hidden = false
                } catch (e) { /* noop */ }
            }
        })
    } catch (e) { /* noop */ }
}

// New function to set up watchers for layer visibility changes
export function setLayerVisibilityWatchers (w: any, layerList: any) {
    if (!layerList || !layerList.operationalItems) return;

    w.watchLayerItemsVisibility(layerList.operationalItems);

    // Add multiple delayed checks to ensure functionality works in production environment
    setTimeout(() => {
        w.ensureTopLevelGroupsExpanded(layerList.operationalItems);
        // Re-setup watchers in case they weren't properly established
        w.watchLayerItemsVisibility(layerList.operationalItems);
    }, 1000);

    // Additional check for production environments with slower authentication
    setTimeout(() => {
        w.ensureTopLevelGroupsExpanded(layerList.operationalItems);
        w.watchLayerItemsVisibility(layerList.operationalItems);
    }, 3000);

    // Final check to ensure everything is working
    setTimeout(() => {
        w.ensureTopLevelGroupsExpanded(layerList.operationalItems);
    }, 5000);
}

// Function to ensure top-level groups are expanded (for Enterprise authentication)
export function ensureTopLevelGroupsExpanded (w: any, items: any) {
    if (!items || !keepTopLevelGroupsOpen(w)) return;

    items.forEach(item => {
        // Set top-level group layers to always be expanded
        if (item.children && item.children.length > 0) {
            item.open = true;
        }
    });
}

// Walks a layer's parent chain and switches every ancestor group layer on,
// so that turning a (possibly auto-included) sub-layer on actually renders
// it. Guarded against loops: only sets visible=true (a no-op when already
// true, so the JSAPI does not re-fire the watcher). Also expands the
// ancestor list items so a deeply-nested layer is revealed in the tree even
// when an intermediate group was already visible but collapsed.
export function ensureAncestorsVisible (w: any, layer: any) {
    let parent: any = layer && layer.parent
    while (parent && parent.declaredClass) {
        // Only force real layers (group layers, map-image layers, etc.) on.
        // Skip Sublayers: poking their visibility here makes the SDK log a
        // per-sublayer warning, and child sublayers are gated by the parent
        // service layer's visibility anyway.
        const isSublayer = parent.declaredClass === 'esri.layers.support.Sublayer'
        if (!isSublayer && typeof parent.visible === 'boolean' && parent.visible !== true) {
            w._autoParentOn.add(parent)
            try { parent.visible = true } catch (e) { /* some layers are not toggleable */ }
        }
        parent = parent.parent;
    }
    w.openAncestorListItems(layer);
}

// Finds the list item wrapping a given layer and opens all of its ancestor
// list items (expanding nested groups in the UI).
export function openAncestorListItems (w: any, layer: any) {
    const list: any = w.layerListRef && w.layerListRef.current
    if (!list || !list.operationalItems || !layer) return;
    const found = w.findListItemByLayer(list.operationalItems, layer);
    if (!found) return;
    let p: any = found.parent;
    while (p) {
        p.open = true;
        p = p.parent;
    }
}

export function findListItemByLayer (w: any, items: any, layer: any): any {
    if (!items) return null;
    const arr = items.toArray ? items.toArray() : items;
    for (const item of arr) {
        if (item && item.layer === layer) return item;
        if (item && item.children && item.children.length > 0) {
            const child = w.findListItemByLayer(item.children, layer);
            if (child) return child;
        }
    }
    return null;
}

// New recursive function to watch all items including nested ones
export function watchLayerItemsVisibility (w: any, items: any, isTopLevel: boolean = true) {
    if (!items) return;
    const keepOpen = keepTopLevelGroupsOpen(w)

    items.forEach(item => {
        // Set top-level group layers to always be expanded
        if (keepOpen && isTopLevel && item.children && item.children.length > 0) {
            item.open = true;
        }

        // Watch for visibility changes - handle both layer and item properties
        if (item.layer) {
            // Remove any existing watcher to prevent duplicates
            if ((item as any)._visibilityHandle) {
                (item as any)._visibilityHandle.remove();
            }

            // Set up the visibility watcher
            const handle = reactiveUtils.watch(() => item.layer.visible, (visible) => {
                // When a layer is switched on, make sure its parent group
                // layers are on too — otherwise a surfaced sub-layer whose
                // group is off will tick on but never render.
                if (visible && w.props.config?.autoShowParentLayers !== false) {
                    w.ensureAncestorsVisible(item.layer);
                }
                // For top-level group layers: always keep them expanded regardless of visibility
                // (left alone when "Open top-level groups" is off)
                if (isTopLevel && item.children && item.children.length > 0) {
                    if (keepOpen) item.open = true;
                }
                // For nested group layers: expand when turned on, collapse when turned off
                else if (item.children && item.children.length > 0 && !isTopLevel) {
                    if (!w._spotlightAdjusting) item.open = visible;
                }
            });

            // Store handle for cleanup
            (item as any)._visibilityHandle = handle;
        }

        // Also watch the item's visible property as a fallback
        if (item.children && item.children.length > 0) {
            // Remove any existing item watcher
            if ((item as any)._itemVisibilityHandle) {
                (item as any)._itemVisibilityHandle.remove();
            }

            const itemHandle = reactiveUtils.watch(() => item.visible, (visible) => {
                // For top-level group layers: always keep them expanded
                // (left alone when "Open top-level groups" is off)
                if (isTopLevel) {
                    if (keepOpen) item.open = true;
                }
                // For nested group layers: expand/collapse based on visibility
                else {
                    if (!w._spotlightAdjusting) item.open = visible;
                }
            });

            (item as any)._itemVisibilityHandle = itemHandle;
        }

        // Recursively watch children (with isTopLevel=false for the next level)
        if (item.children) {
            w.watchLayerItemsVisibility(item.children, false);
        }
    });
}
