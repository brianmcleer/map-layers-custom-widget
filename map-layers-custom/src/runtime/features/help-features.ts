/*
  help-features.ts  -  which features are on, and the control names as the interface
  shows them, for the help guide (helpSections.ts).

  Moved out of widget.tsx in 1.53.0, code unchanged. The function takes the widget
  instance (w); the widget keeps a one-line method of the same name that calls in here.
*/
import type { HelpFeatures } from '../helpSections'

/**
 * Feature flags for the guide, computed with the same checks the list, the header and the
 * layer actions use, so the guide never describes a control that is not on screen.
 * Header controls and most layer actions exist only in map-widget mode (see the header's
 * isMapWidgetMode gating and each action's isValid).
 */
export function helpFeatures (w: any): HelpFeatures {
    const config: any = w.props.config || {}
    const mapMode = !!config.useMapWidget
    const extra = !!config.extraLayerTools
    const tr = w.translate
    return {
        mapMode,
        tickBoxes: !!config.useTickBoxes,
        autoShowParents: config.autoShowParentLayers !== false,
        reorder: !!config.reorderLayers,
        layerLegend: mapMode && !!config.enableLegend,
        tables: !!config.showTables,
        search: !!config.searchLayers,
        batch: !!config.layerBatchOptions,
        layerCount: !!config.showLayerCount,
        collapsible: !!config.collapsibleList,
        savedViews: mapMode && !!config.enableLayerViews,
        presetViews: mapMode && w.currentPresets().length > 0,
        addLayer: mapMode && !!config.enableAddLayer,
        masterOpacity: mapMode && !!config.enableMasterOpacity,
        basemapSwitcher: mapMode && !!config.enableBasemapSwitcher,
        legendPanel: mapMode && !!config.enableLegendPanel,
        goto: mapMode && !!config.goto,
        labels: mapMode && !!config.label,
        popup: !!config.popup,
        transparency: !!config.opacity,
        visibilityRange: !!config.visibilityRange,
        information: !!config.information,
        changeSymbol: !!config.changeSymbolForRuntimeLayers,
        solo: mapMode && !!config.soloLayer,
        pickOne: mapMode && w.pickOneGroupIdSet().size > 0,
        categories: mapMode && w.categoryLayerCount() > 0,
        categoryCounts: mapMode && w.categoryLayerCount() > 0 && !!config.attributeCategoryCounts,
        shareLink: mapMode && !!config.layerBatchOptions && !!config.enableShareLink,
        searchDeep: !!config.searchLayers && !!config.searchLayerDescriptions,
        layerCsv: mapMode && !!config.layerBatchOptions && !!config.enableLayerCsv,
        layerHealth: mapMode && !!config.enableLayerHealth,
        favorites: mapMode && !!config.enableFavorites,
        undo: mapMode && !!config.enableUndo,
        inView: mapMode && !!config.layerBatchOptions && !!config.enableInViewFilter,
        roaming: mapMode && !!config.roamUserData && (!!config.enableLayerViews || !!config.enableFavorites),
        imagery: mapMode && !!config.enableAddLayer && !!config.enableImageryIndex,
        zoomToScale: mapMode && extra && config.toolZoomToScale !== false,
        flash: mapMode && extra && config.toolFlash !== false,
        copyUrl: extra && config.toolCopyUrl !== false,
        refresh: extra && config.toolRefresh !== false,
        details: extra && config.toolDetails !== false,
        spotlight: mapMode && extra && config.toolSpotlight !== false,
        move: mapMode && extra && config.toolMove !== false,
        labelsText: {
            tables: tr('tables'),
            batchOptions: tr('batchOptions'),
            turnOnAllLayers: tr('turnOnAllLayers'),
            turnOffAllLayers: tr('turnOffAllLayers'),
            resetVisibility: tr('resetVisibility'),
            zoomToVisible: tr('zoomToVisible'),
            exportMapImage: tr('exportMapImage'),
            showVisibleOnly: tr('showVisibleOnly'),
            showAllLayers: tr('showAllLayers'),
            expandAllLayers: tr('expandAllLayers'),
            collapseAllLayers: tr('collapseAllLayers'),
            savedViews: tr('savedViews'),
            presetViews: tr('presetViews'),
            saveCurrentView: tr('saveCurrentView'),
            save: tr('save'),
            exportViews: tr('exportViews'),
            importViews: tr('importViews'),
            addLayer: tr('addLayer'),
            addLayerTitle: tr('addLayerTitle'),
            addLayerSubmit: tr('addLayerSubmit'),
            addLayerError: tr('addLayerError'),
            masterOpacity: tr('masterOpacity'),
            basemap: tr('basemap'),
            legend: tr('legend'),
            goto: tr('goto'),
            showLabels: tr('showLabels'),
            hideLabels: tr('hideLabels'),
            enablePopup: tr('enablePopup'),
            disablePopup: tr('disablePopup'),
            transparency: tr('transparency'),
            visibilityRange: tr('visibilityRange'),
            information: tr('information'),
            changeSymbol: tr('changeSymbol'),
            soloLayer: tr('soloLayer'),
            flashLayer: tr('flashLayer'),
            copyUrl: tr('copyUrl'),
            refreshLayer: tr('refreshLayer'),
            layerDetails: tr('layerDetails'),
            spotlight: tr('spotlight'),
            clearSpotlight: tr('clearSpotlight'),
            moveToTop: tr('moveToTop'),
            moveToBottom: tr('moveToBottom'),
            moveOutOfGroup: tr('moveOutOfGroup'),
            remove: tr('remove'),
            copyLayerLink: tr('copyLayerLink'),
            exportLayerCsv: tr('exportLayerCsv'),
            layerUnavailable: tr('layerUnavailable'),
            favoriteAdd: tr('favoriteAdd'),
            favoriteRemove: tr('favoriteRemove'),
            showFavoritesOnly: tr('showFavoritesOnly'),
            undoChange: tr('undoChange'),
            showInViewOnly: tr('showInViewOnly'),
            imageryTab: tr('imageryTab'),
            zoomToScale: tr('zoomToScale'),
            categoriesPanelTitle: tr('categoriesPanelTitle'),
            categoriesAll: tr('categoriesAll'),
            categoriesNoneLink: tr('categoriesNoneLink'),
            categoriesNoValue: tr('categoriesNoValue')
        }
    }
}
