/** @jsx jsx */
import { AppMode, React, jsx, type AllWidgetProps, DataSourceComponent, MutableStoreManager, isKeyboardMode, focusElementInKeyboardMode, type MapDataSource, DataSourceTypes, type IMState, ExBAddedJSAPIProperties, semver, getAppStore, appActions, type ImmutableObject, type ResourceSessions } from 'jimu-core'
import {
    loadArcGISJSAPIModules,
    JimuMapViewComponent,
    type JimuMapView,
    MapViewManager,
    type JimuLayerView
} from 'jimu-arcgis'
import { WidgetPlaceholder, Popper, defaultMessages as jimuDefaultMessages, Loading, getFocusableElements, LoadingType, Paper } from 'jimu-ui'
// Registers the Maps SDK map components (<arcgis-layer-list>, <arcgis-table-list>)
// through Experience Builder's shared bundle. Nothing is bundled here.
import 'arcgis-map-components'
import * as reactiveUtils from 'esri/core/reactiveUtils'
// Read as a namespace so loadArcGISMapComponents (Experience Builder 1.21+) can be used when present.
import * as jimuCoreExports from 'jimu-core'
import type { IMConfig } from '../config'
import { getStyle } from './lib/style'
import { OptionAnchorManager, applyVisibleToggleColor, eventPath, findClickedAction, innerActionButton, styleListShadowRoot } from './lib/list-components'
import { collectActionGroups, filterActionGroupsByOptionAction, sortedActionSections } from './lib/list-item-actions'
import type Action from './actions/action'
import defaultMessages from './translations/default'
import layerListIcon from '../../icon.svg'
import { versionManager } from '../version-manager'
import MapLayersActionList from './components/map-layers-action-list'
import { TableOutlined } from 'jimu-icons/outlined/data/table'
import { getLayerListActions } from './actions'
import { restoreSpotlight } from './actions/spotlight'
import MapLayersHeader from './components/map-layers-header'
import { ACTION_INDEXES } from './actions/constants'
import HelpPopup from './components/HelpPopup'
import FirstRunHint from './components/FirstRunHint'
import { buildHelpSections } from './helpSections'
import type { HelpFeatures } from './helpSections'
import { beacon } from '../shared/beacon'
import type { BeaconHandle } from '../shared/beacon'
import { readShareIds, applyShareIds } from './lib/share-link'
import { cleanTitle, decorateTitle } from './lib/display-title'
import { loadMemory, machineTranslate, translateName, memoryLocale, DEFAULT_MEMORY_URL } from './lib/layer-name-i18n'
import { isFavorite, subscribeFavorites, getFavorites } from './lib/favorites'
import { registerBridge, unregisterBridge, notifyBridge, walkItems, setItemVisible, openToItem, selectItem, findItem, flashRow, applyPresetToMap, buildParentMap, BRIDGE_VERSION } from './lib/layer-bridge'
import type { LayerListBridge } from './lib/layer-bridge'
import { CategoryPanel } from './components/attribute-categories-panel'
import { __setIntl } from './i18n-t'
import { LoadStatus } from './load-status'
import { startRoaming, stopRoaming } from './features/roaming'
import * as layerTelemetry from './features/layer-telemetry'
import * as layerHealth from './features/layer-health'
import * as layerNames from './features/layer-names'
import * as pickOne from './features/pick-one'
import * as categories from './features/categories'
import * as visibilityWatchers from './features/visibility-watchers'
import * as shareLink from './features/share-link'
import * as bridge from './features/bridge'
import * as helpFeaturesModule from './features/help-features'

const allDefaultMessages = Object.assign({}, defaultMessages, jimuDefaultMessages)

// Kept as an export of this file for anything that imported it from here.
export { LoadStatus }

export interface WidgetProps extends AllWidgetProps<IMConfig> {
    // Experience Builder injects these at runtime, but the EB 1.21 editor
    // declarations do not consistently expose them under pnpm/Visual Studio.
    // useDataSources and useMapWidgetIds are typed loosely on purpose: the
    // widget reads them with plain indexing, and the real props are immutable
    // arrays whose element access works the same way.
    id: string
    originVersion?: string
    useDataSources?: any
    useMapWidgetIds?: any
    enableDataAction?: boolean
}

export interface WidgetState {
    mapWidgetId: string
    jimuMapViewId: string
    mapDataSourceId: string
    listLoadStatus: LoadStatus
    tableLoadStatus: LoadStatus
    isActionListPopperOpen: boolean
    // Bumped each time the options menu opens, so its Popper is re-created at the new anchor.
    actionListPopperVersion: number
    actionListDOM: React.ReactNode
    nativeActionPopper: React.JSX.Element
    oldConfigUpdated: boolean
    headerKey: string
    // Whether the collapsible layer list body is currently collapsed down to
    // just the header bar (only relevant when config.collapsibleList is on).
    isListCollapsed: boolean
    // Name of the layer currently spotlighted/isolated, or null. Drives the
    // focus overlay (dimmed backdrop + exit card) shown over the layer panel.
    spotlightLayerName: string
    // True briefly while exiting focus: keeps the overlay up (hiding the tree
    // reflow) and swaps the card to a "restoring" state until the tree settles.
    spotlightExiting?: boolean
    // In-widget help guide (shared pattern, see WIDGETHANDOFF Section 10).
    helpOpen: boolean
    showFirstRunHint: boolean
}

interface ExtraProps {
    isDesignMode: boolean
    resourceSessions: ImmutableObject<ResourceSessions>
}

export class Widget extends React.PureComponent<WidgetProps & ExtraProps, WidgetState> {
    // Type-only declarations for Visual Studio under the EB 1.21 pnpm layout.
    // They restore the React instance members when VS fails to follow React's
    // inherited type declarations. `declare` fields emit no JavaScript.
    declare readonly props: Readonly<WidgetProps & ExtraProps>
    declare state: Readonly<WidgetState>
    declare setState: (
        state: Partial<WidgetState> | ((previousState: Readonly<WidgetState>, props: Readonly<WidgetProps & ExtraProps>) => Partial<WidgetState> | null),
        callback?: () => void
    ) => void

    public beacon: BeaconHandle | null = null
    // The ?mlc= layer ids are applied once per widget life, the first time the list is ready.
    private _shareApplied = false
    // Layer on/off telemetry is buffered so a batch action becomes one row, not fifty.
    private _layerEvents: Array<{ on: boolean, title: string }> = []
    private _layerEventTimer: ReturnType<typeof setTimeout> | null = null
    // True while the widget itself is switching layers (share link on load), so those
    // changes are not counted as user clicks.
    private _suppressLayerTelemetry = false
    // Layer telemetry watches the map itself (every layer and sublayer at any depth), not the
    // list items, so groups inside groups, map-image sublayers and layers added later all count.
    private _layerTelHandles: any[] = []
    private _layerTelWatched: WeakSet<any> = new WeakSet()
    private _autoParentOn: WeakSet<any> = new WeakSet()
    // Broken layers already reported this page load (by path), so each is one row.
    private _brokenReported: Set<string> = new Set()
    // Layer status heartbeat for City Map Beacon (layers-status rows).
    private _statusTimer: ReturnType<typeof setTimeout> | null = null
    private _lastStatus = ''
    private _lastStatusAt = 0
    // Layer health: service url -> false while it is not answering. Timer for the next check.
    private _serviceDown: Map<string, boolean> = new Map<string, boolean>()
    private _healthTimer: ReturnType<typeof setTimeout> | null = null
    private _healthRunning = false
    private _esriRequest: any = null
    private _unsubscribeFavorites: (() => void) | null = null
    // Layer names in the app language: the locale they were loaded for, the shared memory for it,
    // and a counter so a slow load for an old locale never overwrites a newer one.
    private _nameLocale = ''
    private _nameKey = ''
    private _nameMemory: Map<string, string> | null = null
    private _nameSeq = 0
    // Knowledge Graph nested table list "trigger-action" listener, removed in destroyLayerList.
    private knowledgeGraphTableActionHandle: any = null
    // Set in componentWillUnmount. Async list builds check it after every await so a widget that
    // closed mid-load (panel closed, page switched) never touches a detached container.
    private _unmounted = false
    // Debounce handle for the deferred list refresh scheduled in componentDidUpdate.
    private _refreshTimer: ReturnType<typeof setTimeout> | null = null

    public viewFromMapWidget: any | any
    // This is used by the popup action
    public jmvFromMap: JimuMapView
    private dataSource: MapDataSource
    private mapView: any
    private sceneView: any
    private MapView: any
    private SceneView: any
    private readonly layerListActions: Action[]
    private renderPromise: Promise<void>
    private currentUseMapWidgetId: string
    private currentUseDataSourceId: string
    private jimuMapView: JimuMapView

    static mapExtraStateProps = (state: IMState, props: AllWidgetProps<IMConfig>): ExtraProps => {
        return {
            isDesignMode: state.appRuntimeInfo.appMode === AppMode.Design,
            resourceSessions: state.resourceSessions
        }
    }

    static versionManager = versionManager

    mapContainerRef: React.RefObject<HTMLDivElement>
    layerListContainerRef: React.RefObject<HTMLDivElement>
    tableListContainerRef: React.RefObject<HTMLDivElement>
    optionBtnRef: React.MutableRefObject<HTMLElement | null>
    // The options button sits inside the list component's shadow root, where a Popper
    // cannot anchor. The manager keeps a stand-in on the page (lib/list-components.ts).
    private readonly optionAnchorManager = new OptionAnchorManager()
    // The calcite-action whose options menu is open.
    private optionActionElementRef: HTMLElement | null = null
    // Set when a click on the open menu's own button dismissed it as a "click outside",
    // so the click that follows does not open it straight back up.
    private suppressNextOptionClickAfterDismiss = false
    // Watches the layer list's shadow root to keep the tick-box color applied.
    private layerListShadowObserver: MutationObserver | null = null
    private layerListShadowMappingRafId: number | null = null
    // <arcgis-layer-list> and <arcgis-table-list> elements.
    layerListRef: React.MutableRefObject<any | null>
    tableListRef: React.MutableRefObject<any | null>
    oldSublayersSetMap: Map<string, Set<string>>
    // Layer ids the user explicitly moved out of / between groups. These must
    // stay visible in the list even if the whitelist/auto-include filter would
    // otherwise hide them once they leave their original group.
    _promotedLayerIds: Set<string> = new Set<string>()
    _reparentHandle: any = null
    // True while Layer focus is restoring; suppresses the visibility watcher's
    // open/collapse coupling so the tree's expand state can be restored cleanly.
    _spotlightAdjusting: boolean = false
    // Layer focus (isolate) working state, assigned by the spotlight actions.
    _spotlightVisBackup: Map<any, boolean> = null
    _spotlightOpenBackup: Map<any, boolean> = null
    _spotlightLayerId: string = null
    // Group layers this widget switched into pick-one (exclusive) mode, with
    // the visibilityMode each had before, so a config change or unmount can
    // put the map back the way the web map author left it.
    _pickOneOriginalModes: Map<any, string> = new Map<any, string>()
    // Expand layers by attribute value: one panel per configured layer, keyed by the
    // layer object so a list rebuild reuses the values and the user's check state.
    // The signature records the settings the panel was built with; a change rebuilds it.
    _categoryPanels: Map<any, { panel: CategoryPanel, signature: string }> = new Map<any, { panel: CategoryPanel, signature: string }>()
    // Features in the current map extent per layer while "Show layers in view only" is on.
    _inViewCounts: Map<any, number | null> | null = null
    // State of features/roaming.ts while it is running for this widget, else null.
    _roam: any = null

    constructor(props) {
        super(props)
        this.state = {
            mapWidgetId: null,
            mapDataSourceId: null,
            jimuMapViewId: null,
            listLoadStatus: LoadStatus.Pending,
            isActionListPopperOpen: false,
            actionListPopperVersion: 0,
            actionListDOM: null,
            tableLoadStatus: LoadStatus.Pending,
            nativeActionPopper: null,
            oldConfigUpdated: false,
            headerKey: null,
            isListCollapsed: props.config?.collapsibleList ? (props.config?.startCollapsed ?? false) : false,
            spotlightLayerName: null,
            spotlightExiting: false,
            helpOpen: false,
            showFirstRunHint: false
        }
        this.renderPromise = Promise.resolve()
        this.layerListActions = getLayerListActions(this)
        this.mapContainerRef = React.createRef()
        this.layerListContainerRef = React.createRef()
        this.tableListContainerRef = React.createRef()
        this.optionBtnRef = React.createRef()
        this.layerListRef = React.createRef()
        this.tableListRef = React.createRef()
        this.oldSublayersSetMap = new Map()
    }

    public translate = (stringId: string) => {
        return this.props.intl.formatMessage({
            id: stringId,
            defaultMessage: allDefaultMessages[stringId]
        })
    }

    componentWillUnmount() {
        unregisterBridge(this.props.id)
        stopRoaming(this)
        this._unmounted = true
        if (this._refreshTimer) {
            clearTimeout(this._refreshTimer)
            this._refreshTimer = null
        }
        this.stopLayerHealth()
        this.stopLayerStatus()
        this.teardownLayerTelemetry()
        if (this._unsubscribeFavorites) { this._unsubscribeFavorites(); this._unsubscribeFavorites = null }
        if (this._layerEventTimer) {
            clearTimeout(this._layerEventTimer)
            this._layerEventTimer = null
            this.flushLayerEvents()
        }
        if (this.jmvFromMap) {
            try { this.jmvFromMap.removeJimuLayerViewCreatedListener(this._addJlvCreatedListener) } catch (_) { /* view already gone */ }
        }
        if (this._reparentHandle && typeof this._reparentHandle.remove === 'function') {
            try { this._reparentHandle.remove() } catch (_) { /* noop */ }
            this._reparentHandle = null
        }
        this.restorePickOneGroups(new Set<string>())
        this.destroyCategoryPanels(() => true)
        this.destroyLayerList()
        this.destroyTableList()
        this.optionAnchorManager.cleanup()
    }

    componentDidMount() {
        this._unmounted = false
        this.beacon = beacon.init(this.props)
        this.bindClickHandler()
        // A star toggled from the layer menu updates the list titles and the favorites filter.
        this._unsubscribeFavorites = subscribeFavorites((widgetId: string) => {
            if (widgetId === this.props.id) this.refreshAllTitles()
        })
        // First-run hint shows until the user dismisses it once (or opens the guide)
        if (!this.readHintDismissed()) this.setState({ showFirstRunHint: true })
        this.syncNameLanguage()
        this.registerLayerBridge()
        // Signed-in users' favorites and saved views follow them when the builder turned that on.
        startRoaming(this)
    }

    registerLayerBridge() { return bridge.registerLayerBridge(this) }

    // ==================== In-widget help guide (shared pattern, see WIDGETHANDOFF Section 10) ====================

    /** Translate helper for the guide. Uses the widget's intl so the help strings localize with the rest of the UI. */
    private readonly t = (id: string, values?: Record<string, string>): string => {
        return this.props.intl.formatMessage({ id, defaultMessage: allDefaultMessages[id] }, values)
    }

    /** Storage key for the first-run hint dismissal, namespaced by widget id so two copies in one app do not share it. */
    private get firstRunHintKey(): string {
        return `mapLayersCustom.helpHintDismissed.${this.props.id}`
    }

    private readHintDismissed(): boolean {
        try {
            return typeof window !== 'undefined' && !!window.localStorage && window.localStorage.getItem(this.firstRunHintKey) === '1'
        } catch (_) {
            // Private browsing can throw on read; the guide is not worth breaking the widget over.
            return false
        }
    }

    private readonly dismissFirstRunHint = (): void => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) window.localStorage.setItem(this.firstRunHintKey, '1')
        } catch (_) { /* private browsing */ }
        this.setState({ showFirstRunHint: false })
    }

    /** Opening the guide counts as answering the hint, so it dismisses the hint too. */
    private readonly openHelp = (): void => {
        if (this.state.showFirstRunHint) this.dismissFirstRunHint()
        this.setState({ helpOpen: true })
    }

    private readonly closeHelp = (): void => {
        this.setState({ helpOpen: false })
    }

    private helpFeatures(): HelpFeatures { return helpFeaturesModule.helpFeatures(this) }

    componentDidUpdate(prevProps: WidgetProps & ExtraProps, prevState: WidgetState) {
        // Layer names follow the app language (and the name settings) without a reload.
        this.syncNameLanguage()
        if (this.props.isDesignMode && this.props.isDesignMode !== prevProps.isDesignMode) {
            // Clean up the native popper when switch to the design mode
            this.setState({ nativeActionPopper: null })
        }

        if (this.needToPreventRefreshList(prevProps, prevState)) {
            return
        }

        // Clean up the data action list before rerendering the layerlist
        this.setState({
            actionListDOM: null
        })

        // Close the popper when dataAction toggled OR config changed
        // This could keep the action list's state to the latest
        if (this.props.enableDataAction !== prevProps.enableDataAction || this.props.config !== prevProps.config) {
            this.optionAnchorManager.cleanup()
            this.optionBtnRef.current = null
            this.setState({ isActionListPopperOpen: false })
        }

        this.bindClickHandler()

        if (this.props.config?.showTables !== prevProps.config?.showTables) {
            this.renderTableList()
            // Do not refresh the layerlist if it's caused by the showTables
            return
        }

        if ((this.props.config.useMapWidget && this.state.mapWidgetId === this.currentUseMapWidgetId) ||
            (!this.props.config.useMapWidget && this.state.mapDataSourceId === this.currentUseDataSourceId)) {
            // Put the layerlist render into the next marco task, so it will not slow down the setting panel UI.
            // Debounced: a burst of updates schedules one refresh, and unmount cancels it.
            if (this._refreshTimer) clearTimeout(this._refreshTimer)
            this._refreshTimer = setTimeout(() => {
                this._refreshTimer = null
                if (this._unmounted) return
                this.syncRenderer(this.renderPromise)
            }, 150)
        }
        if (!this.props.config.popup && prevProps.config.popup) {
            this.restoreLayerPopupField()
        }
    }

    restoreLayerPopupField() {
        const popupValue = MutableStoreManager.getInstance().getStateValue([this.props.widgetId, 'popup']) || {}
        for (const entry of Object.values(popupValue)) {
            (entry as any).layer.popupEnabled = (entry as any).initialValue
        }
        if (popupValue) {
            MutableStoreManager.getInstance().updateStateValue(this.props.widgetId, 'popup', null)
        }
    }

    // The fake "options" action: by id where the SDK exposes it, else by its title.
    isOptionActionElement = (element: HTMLElement): boolean => {
        return element.getAttribute('data-action-id') === 'option-action' ||
            element.title === this.translate('options') || element.title === 'Options'
    }

    bindClickHandler() {
        const bindHelper = (refNode: HTMLElement) => {
            if (refNode && !refNode.onclick) {
                refNode.onclick = (e) => {
                    // The list draws inside a shadow root, so the action is read from the click's path.
                    const { actionElement, buttonElement } = findClickedAction(e)
                    // Only manipulate the fake action
                    if (!actionElement || !this.isOptionActionElement(actionElement)) return

                    const sameAction = this.optionActionElementRef === actionElement
                    const anchorSource = buttonElement || innerActionButton(actionElement) || actionElement
                    // This same click already closed the menu through the Popper's click-outside.
                    const dismissedByThisClick = !this.state.isActionListPopperOpen && this.suppressNextOptionClickAfterDismiss
                    this.optionBtnRef.current = this.optionAnchorManager.ensure(anchorSource)
                    this.optionActionElementRef = actionElement

                    if (dismissedByThisClick) {
                        this.suppressNextOptionClickAfterDismiss = false
                        return
                    }
                    if (this.state.isActionListPopperOpen && sameAction) {
                        this.optionAnchorManager.cleanup()
                        this.optionActionElementRef = null
                        this.setState({ isActionListPopperOpen: false, nativeActionPopper: null })
                        return
                    }
                    this.suppressNextOptionClickAfterDismiss = false
                    // A new version re-creates the popper so it re-calculates the position. The
                    // previous content is cleared first so it does not flash while the deferred
                    // action handler prepares the new menu (same as Esri's 1.22 widget).
                    this.setState({
                        isActionListPopperOpen: true,
                        actionListDOM: null,
                        nativeActionPopper: null,
                        actionListPopperVersion: this.state.actionListPopperVersion + 1
                    })
                }
            }
        }

        bindHelper(this.layerListContainerRef.current)
        bindHelper(this.tableListContainerRef.current)
    }

    needToPreventRefreshList(prevProps: WidgetProps & ExtraProps, prevState: WidgetState) {
        if (prevState.isActionListPopperOpen !== this.state.isActionListPopperOpen || prevState.nativeActionPopper !== this.state.nativeActionPopper || prevState.listLoadStatus !== this.state.listLoadStatus || prevState.tableLoadStatus !== this.state.tableLoadStatus || prevState.headerKey !== this.state.headerKey || prevState.isListCollapsed !== this.state.isListCollapsed) {
            return true
        }
        // Opening or closing the help guide, or dismissing its hint, never refreshes the layer list
        if (prevState.helpOpen !== this.state.helpOpen || prevState.showFirstRunHint !== this.state.showFirstRunHint) {
            return true
        }
        if (prevState.actionListDOM !== this.state.actionListDOM || prevState.actionListPopperVersion !== this.state.actionListPopperVersion) {
            return true
        }
        if (prevState.tableLoadStatus !== this.state.tableLoadStatus) {
            return true
        }
        // Sometimes clicking the option will fetch the layer's info, which causes portalSelf changes
        if (this.props.isDesignMode !== prevProps.isDesignMode || this.props.portalSelf !== prevProps.portalSelf) {
            return true
        }
        return false
    }

    // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
    async createView(): Promise<any | any | unknown> {
        if (this.props.config.useMapWidget) {
            return this.jimuMapView?.view
        } else {
            return await this.createViewByDataSource()
        }
    }

    async createViewByDataSource() {
        await this.loadViewModules(this.dataSource)

        if (this.dataSource.type === DataSourceTypes.WebMap) {
            return await new Promise((resolve, reject) => { this.createWebMapView(this.MapView, resolve, reject) })
        } else if (this.dataSource.type === DataSourceTypes.WebScene) {
            return new Promise((resolve, reject) => { this.createSceneView(this.SceneView, resolve, reject) })
        } else {
            return Promise.reject(new Error(null))
        }
    }

    createWebMapView(MapView, resolve, reject) {
        if (this.mapView) {
            this.mapView.map = this.dataSource.map
        } else {
            const mapViewOption: any = {
                map: this.dataSource.map,
                container: this.mapContainerRef.current
            }
            this.mapView = new MapView(mapViewOption)
        }
        this.mapView.when(
            () => {
                resolve(this.mapView)
            },
            (error) => reject(error)
        )
    }

    createSceneView(SceneView, resolve, reject) {
        if (this.sceneView) {
            this.sceneView.map = this.dataSource.map
        } else {
            const mapViewOption: any = {
                map: this.dataSource.map,
                container: this.mapContainerRef.current
            }
            this.sceneView = new SceneView(mapViewOption)
        }

        this.sceneView.when(
            () => {
                resolve(this.sceneView)
            },
            (error) => reject(error)
        )
    }

    destroyView() {
        this.mapView && !this.mapView.destroyed && this.mapView.destroy()
        this.sceneView && !this.sceneView.destroyed && this.sceneView.destroy()
    }

    async getModule(moduleName: string, getter: any, setter: any) {
        const currentValue = getter()
        if (currentValue) {
            return currentValue
        }
        const module = await loadArcGISJSAPIModules([moduleName])
        setter(module[0])
        return module[0]
    }

    async loadViewModules(dataSource: MapDataSource): Promise<any | any> {
        let ret = null
        if (dataSource.type === DataSourceTypes.WebMap) {
            ret = await this.getModule('esri/views/MapView', () => this.MapView, (value) => { this.MapView = value })
        } else if (dataSource.type === DataSourceTypes.WebScene) {
            ret = await this.getModule('esri/views/SceneView', () => this.SceneView, (value) => { this.SceneView = value })
        }
        return ret
    }

    // The map components are registered by the 'arcgis-map-components' import. In the
    // data source mode there may be no Map widget on the page to have loaded them, so
    // ask Experience Builder to load them too when it offers that (1.21+).
    private loadMapComponentsPromise: Promise<any> | null = null
    ensureMapComponentsLoaded = async (): Promise<void> => {
        const load: (() => Promise<any>) | undefined = (jimuCoreExports as any).loadArcGISMapComponents
        if (typeof load === 'function') {
            if (!this.loadMapComponentsPromise) this.loadMapComponentsPromise = load()
            try {
                await this.loadMapComponentsPromise
            } catch (error) {
                this.loadMapComponentsPromise = null
                throw error
            }
        }
        // Bounded, so a page where the components never register reports an error
        // instead of showing the loading dots forever.
        let timer: ReturnType<typeof setTimeout> | null = null
        try {
            await Promise.race([
                Promise.all([
                    customElements.whenDefined('arcgis-layer-list'),
                    customElements.whenDefined('arcgis-table-list')
                ]),
                new Promise((resolve, reject) => {
                    timer = setTimeout(() => { reject(new Error('The layer list components are not registered')) }, 15000)
                })
            ])
        } finally {
            if (timer) clearTimeout(timer)
        }
    }

    onLayerListTriggerAction = (evt: any) => {
        this.onLayerListActionsTriggered(evt?.detail)
    }

    onTableListTriggerAction = (evt: any) => {
        this.onLayerListActionsTriggered(evt?.detail, true)
    }

    // Puts the list component into its host (replacing any earlier one) and waits for it to load.
    mountListComponent = async (host: HTMLElement, element: any): Promise<void> => {
        host.replaceChildren(element)
        if (typeof element.componentOnReady === 'function') await element.componentOnReady()
        styleListShadowRoot(element.shadowRoot)
    }

    destroyListComponent = (element: any, onTriggerAction: (evt: any) => void) => {
        element.removeEventListener('arcgisTriggerAction', onTriggerAction)
        element.remove()
        // destroy() returns a promise on the component
        try {
            Promise.resolve(element.destroy?.()).catch((error) => { console.warn(error) })
        } catch (error) { console.warn(error) }
    }

    // Keeps the tick-box color applied inside the layer list's shadow root as rows are drawn.
    teardownLayerListShadowMapping = () => {
        if (this.layerListShadowMappingRafId != null) {
            window.cancelAnimationFrame(this.layerListShadowMappingRafId)
            this.layerListShadowMappingRafId = null
        }
        if (this.layerListShadowObserver) {
            this.layerListShadowObserver.disconnect()
            this.layerListShadowObserver = null
        }
    }

    setupLayerListShadowMapping = (layerList: any) => {
        this.teardownLayerListShadowMapping()
        const start = () => {
            const root = layerList.shadowRoot
            if (!root) {
                this.layerListShadowMappingRafId = window.requestAnimationFrame(start)
                return
            }
            this.layerListShadowMappingRafId = null
            const apply = () => { applyVisibleToggleColor(root, !!this.props.config?.useTickBoxes) }
            apply()
            // A big map service redraws hundreds of rows at once and each redraw fires the
            // observer. Coalesce to one pass per frame.
            const schedule = () => {
                if (this.layerListShadowMappingRafId != null) return
                this.layerListShadowMappingRafId = window.requestAnimationFrame(() => {
                    this.layerListShadowMappingRafId = null
                    apply()
                })
            }
            this.layerListShadowObserver = new MutationObserver(schedule)
            this.layerListShadowObserver.observe(root, { childList: true, subtree: true })
        }
        start()
    }

    destroyTableList() {
        const tableList = this.tableListRef.current
        if (tableList) {
            this.destroyListComponent(tableList, this.onTableListTriggerAction)
            this.tableListRef.current = null
        }
    }

    destroyLayerList() {
        this.knowledgeGraphTableActionHandle?.remove()
        this.knowledgeGraphTableActionHandle = null
        this.teardownLayerListShadowMapping()
        const layerList = this.layerListRef.current
        if (layerList) {
            this.destroyListComponent(layerList, this.onLayerListTriggerAction)
            this.layerListRef.current = null
        }
    }

    async createTableList(view: any | any) {
        this.setState({ tableLoadStatus: LoadStatus.Pending })
        await this.ensureMapComponentsLoaded()

        // The host div is gone if the widget unmounted or showTables flipped off while the components loaded
        const host = this.tableListContainerRef.current
        if (this._unmounted || !host) return null

        this.destroyTableList()

        // <arcgis-table-list> in place of the TableList widget class (deprecated in SDK 5.0).
        const tableList: any = document.createElement('arcgis-table-list')
        tableList.className = 'table-list'
        tableList.view = view
        tableList.map = view.map
        tableList.dragEnabled = this.props.config?.reorderLayers
        tableList.listItemCreatedFunction = this.defineLayerListActionsGenerator(true)
        tableList.addEventListener('arcgisTriggerAction', this.onTableListTriggerAction)

        await this.mountListComponent(host, tableList)
        if (this._unmounted) {
            this.destroyListComponent(tableList, this.onTableListTriggerAction)
            return null
        }

        this.tableListRef.current = tableList
        return this.tableListRef.current
    }

    async createLayerList(view: any | any) {
        this.setState({ listLoadStatus: LoadStatus.Pending })
        await this.ensureMapComponentsLoaded()

        // The host div is gone if the widget unmounted (panel closed, page switched) or fell back to the
        // placeholder while the components or the view loaded. Bail quietly: nothing to render into.
        const host = this.layerListContainerRef.current
        if (this._unmounted || !host) return null

        this.destroyLayerList()
        // Category panels for layers that are no longer configured restore their layers now;
        // the ones still configured are reused by the item-created callback below.
        this.pruneCategoryPanels()

        // <arcgis-layer-list> in place of the LayerList widget class (deprecated in SDK 5.0).
        // Properties are set before the element is attached, so it binds to this view
        // instead of looking for a parent <arcgis-map>.
        const layerList: any = document.createElement('arcgis-layer-list')
        layerList.className = 'jimu-widget'
        layerList.view = view
        layerList.listItemCreatedFunction = this.defineLayerListActionsGenerator(false)
        // Knowledge Graph layers list their tables in a nested table list; give those rows the
        // table actions (same as Esri's 1.22 widget).
        layerList.knowledgeGraphOptions = {
            listItemCreatedFunction: this.defineLayerListActionsGenerator(true)
        }
        if (this.props.config.useMapWidget) {
            layerList.dragEnabled = this.props.config?.reorderLayers ?? false
            layerList.visibilityAppearance = this.props.config?.useTickBoxes ? 'checkbox' : 'default'
        }
        layerList.addEventListener('arcgisTriggerAction', this.onLayerListTriggerAction)

        await this.mountListComponent(host, layerList)
        if (this._unmounted) {
            this.destroyListComponent(layerList, this.onLayerListTriggerAction)
            return null
        }
        this.setupLayerListShadowMapping(layerList)
        this.layerListRef.current = layerList
        // Knowledge Graph table actions are emitted by the nested table list, not the layer list.
        try {
            this.knowledgeGraphTableActionHandle = reactiveUtils.on(
                () => layerList.tableList,
                'trigger-action',
                (event: any) => { this.onLayerListActionsTriggered(event, true) }
            )
        } catch (e) { /* no nested table list on this SDK */ }

        if (this.props.config.expandAllLayers && layerList.operationalItems) {
            this.toggleExpand(layerList.operationalItems, true)
        }

        // The rest runs once the list is in place and renderLayerList has marked it loaded
        // (the LayerList widget ran this from its when() callback).
        setTimeout(() => {
            if (this._unmounted || this.layerListRef.current !== layerList) return

            // Set up visibility watchers after the layer list is ready
            this.setLayerVisibilityWatchers(layerList);

            // The widget's own load-time changes (pick-one trim, share link) are not user
            // clicks: keep the layer telemetry quiet until the SDK has fired their watchers.
            this._suppressLayerTelemetry = true

            // Pick-one groups: switch the configured groups into exclusive
            // visibility (radio buttons) and release any no longer configured.
            this.applyPickOneGroups();

            // Layer state from the page address (?mlc=), once per widget life.
            this.applyShareLinkOnce();

            setTimeout(() => { this._suppressLayerTelemetry = false }, 800)

            // Service health: first check shortly after load, then on the configured timer.
            this.startLayerHealth();
            // Status heartbeat for the dashboard (after the first health check has had time to run).
            this.startLayerStatus();

            // Keep any layer that gets moved OUT to the top level (via drag or
            // the Move-out menu) visible, even though it no longer matches the
            // group-based whitelist.
            this.setupReparentPromotion(layerList);

            // Tell widgets working through this list (Mappy) that the tree is ready.
            notifyBridge(this.props.id)
        }, 0)

        return layerList
    }

    // Builder-authored presets for the active map view (plain arrays for the header).
    currentPresets(): Array<{ id: string, name: string, layerIds: string[] }> {
        const raw: any = this.props.config?.presetViews?.[this.state.jimuMapViewId]
        if (!raw) return []
        const arr: any[] = raw.asMutable ? raw.asMutable({ deep: true }) : Array.from(raw)
        return arr.filter((p: any) => p && p.name).map((p: any) => ({ id: String(p.id), name: String(p.name), layerIds: Array.from(p.layerIds || []) as string[] }))
    }

    applyShareLinkOnce() { return shareLink.applyShareLinkOnce(this) }

    setupLayerTelemetry(view: any) { return layerTelemetry.setupLayerTelemetry(this, view) }

    reportBrokenLayer(lyr: any, err: any, stage: 'load' | 'draw' | 'missing') { return layerTelemetry.reportBrokenLayer(this, lyr, err, stage) }

    brokenReason(err: any, stage: 'load' | 'draw' | 'missing'): string { return layerTelemetry.brokenReason(this, err, stage) }

    teardownLayerTelemetry() { return layerTelemetry.teardownLayerTelemetry(this) }

    telemetrySkips(lyr: any): boolean { return layerTelemetry.telemetrySkips(this, lyr) }

    layerPath(lyr: any): string { return layerTelemetry.layerPath(this, lyr) }

    recordLayerEvent(on: boolean, title: string) { return layerTelemetry.recordLayerEvent(this, on, title) }

    flushLayerEvents() { return layerTelemetry.flushLayerEvents(this) }

    startLayerStatus() { return layerTelemetry.startLayerStatus(this) }

    stopLayerStatus() { return layerTelemetry.stopLayerStatus(this) }

    sendLayerStatus() { return layerTelemetry.sendLayerStatus(this) }

    healthUrlFor(layer: any): string | null { return layerHealth.healthUrlFor(this, layer) }

    startLayerHealth() { return layerHealth.startLayerHealth(this) }

    stopLayerHealth() { return layerHealth.stopLayerHealth(this) }

    scheduleNextHealth() { return layerHealth.scheduleNextHealth(this) }

    async runLayerHealth() { return layerHealth.runLayerHealth(this) }

    refreshHealthMarks() { return layerHealth.refreshHealthMarks(this) }

    displayTitle(layer: any): string { return layerNames.displayTitle(this, layer) }

    // ==================== Layer names in the app language ====================

    // The app language: the widget intl (?locale=, browser, ArcGIS profile, Language Switcher).
    appLocale(): string {
        const intl: any = (this.props as any).intl
        let loc: string = intl?.locale || ''
        if (!loc) { try { loc = (getAppStore().getState() as any)?.appContext?.locale || '' } catch (e) { /* no store */ } }
        return loc || (typeof navigator !== 'undefined' ? navigator.language : 'en') || 'en'
    }

    nameOptions() { return layerNames.nameOptions(this) }

    listTitles(): string[] { return layerNames.listTitles(this) }

    syncNameLanguage() { return layerNames.syncNameLanguage(this) }

    refreshItemTitle(listItem: any) { return layerNames.refreshItemTitle(this, listItem) }

    // "Show layers in view only": the header hands over the feature count per layer (null
    // when the filter is off) and the names show it.
    setInViewCounts = (counts: Map<any, number | null> | null) => {
        if (!counts && !this._inViewCounts) return
        this._inViewCounts = counts
        this.refreshAllTitles()
    }

    refreshAllTitles() { return layerNames.refreshAllTitles(this) }

    pickOneGroupIdSet(): Set<string> { return pickOne.pickOneGroupIdSet(this) }

    applyPickOneGroups() { return pickOne.applyPickOneGroups(this) }

    trimToOneVisibleChild(group: any) { return pickOne.trimToOneVisibleChild(this, group) }

    restorePickOneGroups(keep: Set<string>) { return pickOne.restorePickOneGroups(this, keep) }

    categoryConfigMap(): { [jlvId: string]: { field: string } } { return categories.categoryConfigMap(this) }

    categoryLayerCount(): number { return categories.categoryLayerCount(this) }

    categoryFieldFor(layer: any): string | null { return categories.categoryFieldFor(this, layer) }

    categoryPanelFor(layer: any, field: string): CategoryPanel { return categories.categoryPanelFor(this, layer, field) }

    destroyCategoryPanels(drop: (layer: any) => boolean) { return categories.destroyCategoryPanels(this, drop) }

    pruneCategoryPanels() { return categories.pruneCategoryPanels(this) }

    setupReparentPromotion(layerList: any) { return visibilityWatchers.setupReparentPromotion(this, layerList) }

    setLayerVisibilityWatchers(layerList: any) { return visibilityWatchers.setLayerVisibilityWatchers(this, layerList) }

    ensureTopLevelGroupsExpanded(items: any) { return visibilityWatchers.ensureTopLevelGroupsExpanded(this, items) }

    ensureAncestorsVisible(layer: any) { return visibilityWatchers.ensureAncestorsVisible(this, layer) }

    openAncestorListItems(layer: any) { return visibilityWatchers.openAncestorListItems(this, layer) }

    findListItemByLayer(items: any, layer: any): any { return visibilityWatchers.findListItemByLayer(this, items, layer) }

    watchLayerItemsVisibility(items: any, isTopLevel: boolean = true) { return visibilityWatchers.watchLayerItemsVisibility(this, items, isTopLevel) }

    defineLayerListActionsGenerator = (isTableList = false) => {
        return (event) => {
            const listItem = event.item
            listItem.actionsSections = []

            // While Layer focus is entering/exiting, a list rebuild recreates
            // items defaulting to collapsed. Restore this item's expand state at
            // creation so it is never rendered collapsed (no flicker).
            if (this._spotlightAdjusting && this._spotlightOpenBackup && listItem.layer) {
                const k = listItem.layer.uid
                if (k != null && this._spotlightOpenBackup.has(k)) {
                    try { listItem.open = this._spotlightOpenBackup.get(k) } catch (e) { /* noop */ }
                }
            }

            // Display name plus marks (favorite star, service note) survive list rebuilds.
            if (!isTableList && listItem.layer) this.refreshItemTitle(listItem)

            let legendPanel = false
            if (!isTableList && this.props.config?.useMapWidget && this.props.config?.enableLegend && listItem.layer.legendEnabled) {
                if (typeof listItem.layer?.id !== 'string' || !listItem.layer.id.startsWith('jimu-draw')) {
                    legendPanel = true
                    listItem.panel = {
                        content: 'legend',
                        // The JSAPI handle the layer invisible case, it will not have a selected UI.
                        // https://devtopia.esri.com/WebGIS/arcgis-js-api/issues/51484
                        open: this.props.config?.showAllLegend
                    }
                }
            }

            // Expand by attribute value: the configured field's values become check boxes in
            // the item's panel, beside the legend when that is on too.
            if (!isTableList && listItem.layer) {
                const field = this.categoryFieldFor(listItem.layer)
                if (field) {
                    try {
                        const panel = this.categoryPanelFor(listItem.layer, field)
                        const open = !!this.props.config?.attributeCategoryOpen || (legendPanel && !!this.props.config?.showAllLegend)
                        const panelOptions: any = {
                            content: legendPanel ? ['legend', panel.el] : panel.el,
                            open,
                            title: this.t('categoriesPanelTitle')
                        }
                        if (!legendPanel) panelOptions.icon = 'filter'
                        listItem.panel = panelOptions
                    } catch (e) {
                        this.beacon?.error(e, 'category-panel')
                    }
                }
            }

            // Every valid action by group, then either the row's own button or the options
            // (three dot) button that opens the widget's menu. See lib/list-item-actions.ts.
            const dataActionEnabled = this.props.enableDataAction ?? true
            const menuOnlyIndexes = [ACTION_INDEXES.Label, ACTION_INDEXES.Transparency, ACTION_INDEXES.Popup, ACTION_INDEXES.VisibilityRange, ACTION_INDEXES.ChangeSymbol]
            const actionGroups = filterActionGroupsByOptionAction(
                collectActionGroups(listItem, isTableList, this.layerListActions),
                dataActionEnabled,
                ACTION_INDEXES.Option,
                menuOnlyIndexes
            )

            const customizeLayerOptions = this.props?.config?.customizeLayerOptions?.[this.state.jimuMapViewId]
            if (customizeLayerOptions && customizeLayerOptions.isEnabled) {
                const hiddenLayerSet = new Set<string>(Array.from(customizeLayerOptions?.hiddenJimuLayerViewIds ?? []) as string[])
                const showLayerSet = new Set<string>(Array.from(customizeLayerOptions?.showJimuLayerViewIds ?? []) as string[])
                const currentJimuLayerViewId = this.jimuMapView.getJimuLayerViewIdByAPILayer(listItem.layer)
                if (hiddenLayerSet.has(currentJimuLayerViewId)) {
                    listItem.hidden = true
                }

                if (customizeLayerOptions?.showJimuLayerViewIds) {
                    listItem.hidden = !showLayerSet.has(currentJimuLayerViewId)
                    // Auto-include: if the layer is NOT explicitly in the
                    // whitelist, but any of its ancestor group layers is
                    // marked for auto-include, show it. Lets newly added
                    // children of those groups appear without re-editing.
                    if (listItem.hidden) {
                        const autoIncludeIds = customizeLayerOptions?.autoIncludeChildrenGroupIds
                        if (autoIncludeIds && autoIncludeIds.length > 0) {
                            const autoIncludeSet = new Set<string>(Array.from(autoIncludeIds) as string[])
                            if (this.isUnderAutoIncludeGroup(listItem.layer, autoIncludeSet)) {
                                listItem.hidden = false
                            }
                        }
                    }
                }

                if (this.isLayerFromRuntime(listItem.layer)) {
                    listItem.hidden = !(customizeLayerOptions?.showRuntimeAddedLayers ?? true)
                }

                if (this.isWMTSSublayer(listItem.layer)) {
                    listItem.hidden = false
                }

                // Keep layers the user explicitly moved out of a group visible,
                // even though they no longer pass the group-based whitelist.
                if (this._promotedLayerIds && listItem.layer && this._promotedLayerIds.has(listItem.layer.id)) {
                    listItem.hidden = false
                }
            }

            sortedActionSections(actionGroups).forEach((section) => {
                listItem.actionsSections.push(section)
            })
        }
    }

    onActionListItemClick() {
        // Let the action popper find the reference DOM node
        setTimeout(() => {
            this.setState({ isActionListPopperOpen: false })
        }, 100)
    }

    onLayerListActionsTriggered = (event, isTableList = false) => {
        const action = event?.action
        const listItem = event?.item
        if (!action || !listItem) return
        const actionObj = this.layerListActions.find(
            (actionObj) => actionObj.id === action.id
        )
        if (!actionObj) return

        this.beacon?.action('apply-action', actionObj?.id)

        if (actionObj.id === 'option-action') {
            // Popup the window when click option-action
            const supportedActionObjects = this.layerListActions.filter((actionObj) => {
                return actionObj.isValid(listItem, isTableList) && actionObj.id !== 'option-action'
            })

            const shouldHideEmptyList = supportedActionObjects.length > 0
            const enableDataAction = this.props.enableDataAction ?? true

            // Create data action list in the next macro task so the optionBtnRef is the latest
            setTimeout(() => {
                const mapLayersDsActionList = <MapLayersActionList
                    widgetId={this.props.id}
                    jimuMapView={this.jimuMapView}
                    mapDataSource={this.dataSource}
                    actionObjects={supportedActionObjects}
                    listItem={listItem} onActionListItemClick={() => { this.onActionListItemClick() }}
                    enableDataAction={enableDataAction}
                    shouldHideEmptyList={shouldHideEmptyList}
                    optionBtnRef={this.optionBtnRef}
                >
                </MapLayersActionList>

                this.setState({ actionListDOM: mapLayersDsActionList })
            }, 0)
        } else {
            // A native action
            const actionElement = actionObj.execute(listItem)
            if (actionElement) {
                this.setState({
                    nativeActionPopper: actionElement
                })
            }
        }
    }

    async renderLayerList() {
        try {
            const view = await this.createView() as any | any
            if (this.props.config?.showTables) {
                await this.renderTableList()
            }
            if (this._unmounted) return
            const layerList = await this.createLayerList(view)
            if (this._unmounted || !layerList) return
            this.setState({
                listLoadStatus: LoadStatus.Fulfilled,
                headerKey: Math.random().toString()
            })
        } catch (error) {
            this.beacon?.error(error, 'load-layers')
            console.error(error)
        }
    }

    async renderTableList() {
        try {
            // Nothing to list yet: no view from the map widget, or no data source.
            if (this.props.config.useMapWidget ? !this.jimuMapView?.view : !this.dataSource) {
                return
            }
            const view = await this.createView() as any | any
            if (this._unmounted) return
            if (this.props.config?.showTables) {
                const tableList = await this.createTableList(view)
                if (this._unmounted || !tableList) return
                this.setState({ tableLoadStatus: LoadStatus.Fulfilled })
            } else {
                this.destroyTableList()
            }
        } catch (error) {
            this.beacon?.error(error, 'load-tables')
            console.error(error)
        }
    }

    async syncRenderer(preRenderPromise) {
        if (this._unmounted) return
        this.jimuMapView = MapViewManager.getInstance().getJimuMapViewById(this.state.jimuMapViewId)

        // The datasource mode does not have a jimuMapView
        if (this.jimuMapView) {
            await this.jimuMapView.whenJimuMapViewLoaded()
        }
        await preRenderPromise
        if (this._unmounted) return

        this.renderPromise = this.renderLayerList()
    }

    private readonly _addJlvCreatedListener = (jlv: JimuLayerView) => {
        if (jlv.fromRuntime) {
            this.syncRenderer(this.renderPromise)
        }
    }

    onActiveViewChange = (jimuMapView: JimuMapView) => {
        const useMapWidget =
            this.props.useMapWidgetIds && this.props.useMapWidgetIds[0]
        // Remove the previous listener so the callback will not be invoked multiple times
        if (this.jmvFromMap) {
            this.jmvFromMap.removeJimuLayerViewCreatedListener(this._addJlvCreatedListener)
            this.jmvFromMap = null
        }
        // No map widget, or a map widget without a view: clear both lists. Before 1.54.1 the
        // no-map-widget case fell into the first branch and could call a method on a null view.
        // Matches Esri's 1.22 widget.
        if (!useMapWidget || !(jimuMapView && jimuMapView.view)) {
            this.viewFromMapWidget = null
            this.destroyLayerList()
            this.destroyTableList()
            this.setState({
                nativeActionPopper: null,
                mapWidgetId: null,
                jimuMapViewId: null
            })
            return
        }
        this.jmvFromMap = jimuMapView
        jimuMapView.addJimuLayerViewCreatedListener(this._addJlvCreatedListener)
        this.viewFromMapWidget = jimuMapView.view
        this.setupLayerTelemetry(this.viewFromMapWidget)
        this.setState({
            nativeActionPopper: null
        }, function afterPopperClose() {
            this.setState({
                mapWidgetId: useMapWidget,
                jimuMapViewId: jimuMapView.id,
            })
        })
    }

    onDataSourceCreated = (dataSource: MapDataSource): void => {
        this.dataSource = dataSource
        this.setState({
            mapDataSourceId: dataSource.id,
        })
    }

    isLayerFromRuntime = (layer): boolean => {
        if (this.isWMTSSublayer(layer)) {
            return false
        }

        return layer[ExBAddedJSAPIProperties.EXB_LAYER_FROM_RUNTIME]
    }

    isWMTSSublayer(layer: any): boolean {
        let parentLayer = layer.parent
        const layerTypes: string[] = [
            'esri.layers.WMTSLayer'
        ]

        while (parentLayer) {
            if (layerTypes.includes(parentLayer.declaredClass)) {
                return true
            }
            parentLayer = (parentLayer as any).parent
        }

        return false
    }

    // Walks the layer's parent chain. Returns true if any ancestor's
    // jimuLayerViewId is in the auto-include set (i.e. the user has
    // toggled "auto-include new sub-layers" on for that group).
    isUnderAutoIncludeGroup = (layer: any, autoIncludeSet: Set<string>): boolean => {
        if (!autoIncludeSet || autoIncludeSet.size === 0 || !this.jimuMapView) {
            return false
        }
        let parentLayer: any = (layer as any).parent
        while (parentLayer && parentLayer.declaredClass) {
            try {
                const parentJlvId = this.jimuMapView.getJimuLayerViewIdByAPILayer(parentLayer)
                if (parentJlvId && autoIncludeSet.has(parentJlvId)) {
                    return true
                }
            } catch (e) {
                // Some intermediate layers (e.g. map root) may not resolve
                // to a jimuLayerViewId — that's fine, keep walking.
            }
            parentLayer = parentLayer.parent
        }
        return false
    }

    async getAllLayers(layerCollection, result = []) {
        const specialLayerTypes = [
            'esri.layers.WMSLayer',
            'esri.layers.support.WMSSublayer',
            'esri.layers.WMTSLayer',
            'esri.layers.support.WMTSSublayer',
            'esri.layers.KMLLayer',
            'esri.layers.support.KMLSublayer',
            'esri.layers.CatalogLayer',
            'esri.layers.catalog.CatalogDynamicGroupLayer',
            'esri.layers.catalog.CatalogFootprintLayer',
            'esri.layers.KnowledgeGraphLayer',
            'esri.layers.knowledgeGraph.KnowledgeGraphSublayer',
            'esri.layers.LinkChartLayer',
            // The GroupLayer may contain special layers
            'esri.layers.GroupLayer',
        ]

        for (const layer of layerCollection) {
            // Only load types of layer above
            if (!specialLayerTypes.includes(layer.declaredClass)) {
                continue
            }
            // Call load so the layers/sublayers field is ready
            if (layer.load) {
                await layer.load()
            }
            result.push(layer) // Add current layer

            if (layer.layers) {
                await this.getAllLayers(layer.layers, result)
            } else if (layer.sublayers) {
                await this.getAllLayers(layer.sublayers, result)
            }
        }
        return result
    }

    // This is for compatible with app that toggle on customize layers before 1.18.0
    getOldVersionUnselectableSublayer(layer: any, jmv: JimuMapView, oldSublayersSetMap: Map<string, Set<string>>): boolean {
        const specialParentLayerTypes = [
            'esri.layers.WMSLayer',
            'esri.layers.WMTSLayer',
            'esri.layers.KMLLayer',
            'esri.layers.CatalogLayer',
            'esri.layers.KnowledgeGraphLayer',
            'esri.layers.LinkChartLayer'
        ]

        const currentJimuLayerViewId = jmv.getJimuLayerViewIdByAPILayer(layer)
        let parentLayer = layer.parent
        while (parentLayer) {
            if (specialParentLayerTypes.includes(parentLayer.declaredClass)) {
                if (oldSublayersSetMap.has(jmv.id)) {
                    oldSublayersSetMap.get(jmv.id).add(currentJimuLayerViewId)
                } else {
                    const set = new Set<string>()
                    set.add(currentJimuLayerViewId)
                    oldSublayersSetMap.set(jmv.id, set)
                }
                return true
            }
            parentLayer = (parentLayer as any).parent
        }

        return false
    }

    editWidgetConfig = (jmvIds: string[]) => {
        let newConfig = this.props.config

        for (const jmvId of jmvIds) {
            const oldShowJlvIds = this.props.config.customizeLayerOptions?.[jmvId]?.showJimuLayerViewIds || []
            const sublayerIdsSet = this.oldSublayersSetMap.get(jmvId)
            if (sublayerIdsSet) {
                newConfig = newConfig.setIn(['customizeLayerOptions', jmvId, 'showJimuLayerViewIds'], [...oldShowJlvIds, ...sublayerIdsSet])
            }
        }

        let appConfig = getAppStore().getState().appConfig
        appConfig = appConfig.setIn(['widgets', this.props.id, 'config'], newConfig)
        getAppStore().dispatch(appActions.appConfigChanged(appConfig))
        this.setState({
            oldConfigUpdated: true
        })
    }

    upgradeOldSublayerConfig = async (jmvs: { [jmvId: string]: JimuMapView }) => {
        const originVersion = this.props.originVersion
        if (!originVersion || !semver.lt(originVersion, '1.18.0') || this.state.oldConfigUpdated) {
            return
        }

        for (const jmvId of Object.keys(jmvs)) {
            const isCustomized = this.props.config.customizeLayerOptions?.[jmvId]?.isEnabled
            const showJlvIds = this.props.config.customizeLayerOptions?.[jmvId]?.showJimuLayerViewIds
            // Do not update app that still uses hiddenList
            if (showJlvIds === undefined) {
                break
            }
            if (isCustomized) {
                const jmv = jmvs[jmvId]
                const allLayers = await this.getAllLayers(jmv.view.map.layers)
                for (const layer of allLayers) {
                    this.getOldVersionUnselectableSublayer(layer, jmv, this.oldSublayersSetMap)
                }
            }
        }

        if (this.oldSublayersSetMap.size > 0) {
            this.editWidgetConfig(Object.keys(jmvs))
        }
    }

    onToggleActionsPopper = (evt?: any, type?: string) => {
        const isClickOutside = type === 'clickOutside'
        if (isClickOutside) {
            // A click on an options button (this row's or another's) is "outside" this
            // menu, but the click handler is about to close or move it. Leave it to the handler.
            const path = eventPath(evt)
            const clickedOption = path.find((node) => node instanceof HTMLElement && node.tagName === 'CALCITE-ACTION' && this.isOptionActionElement(node))
            const hosts = [this.layerListContainerRef.current, this.tableListContainerRef.current]
            if (clickedOption && hosts.some((host) => !!host && (path.includes(host) || host.contains(clickedOption)))) return
        }

        // A click on this menu's own button also reads as "outside" (the button is inside
        // the list's shadow root). Remember it so the click handler does not reopen the menu.
        this.suppressNextOptionClickAfterDismiss = isClickOutside && this.optionAnchorManager.isClickInsideCurrentOptionAnchor(evt)
        const focusTarget = this.optionAnchorManager.sourceAnchor || this.optionBtnRef.current
        this.optionAnchorManager.cleanup()
        if (!isClickOutside) {
            this.suppressNextOptionClickAfterDismiss = false
            this.optionActionElementRef = null
        }
        this.optionBtnRef.current = focusTarget
        this.setState({ isActionListPopperOpen: false, actionListDOM: null })
        if (isKeyboardMode()) {
            // Keyboard users land back on the options button the menu was opened from. The
            // button itself is the target when it holds nothing else that can take focus.
            const focusableElements: HTMLElement[] = getFocusableElements(focusTarget)
            const backTo: HTMLElement | null = focusableElements[0] || focusTarget
            if (focusableElements[0]) focusElementInKeyboardMode(backTo)
            else if (backTo && typeof backTo.focus === 'function') backTo.focus()
        }
    }

    toggleExpand = (operationalItems: any, expand: boolean) => {
        for (const item of operationalItems) {
            item.open = expand
            if (item.children) {
                this.toggleExpand(item.children, expand)
            }
        }
    }

    // Exit the spotlight/focus mode: restore all layer visibility and hide the
    // focus overlay.
    onExitFocus = () => {
        if (this.state.spotlightExiting) return
        this.beacon?.action('exit-focus')
        try { this.setState({ spotlightExiting: true }) } catch (e) { /* noop */ }
        try { restoreSpotlight(this, { deferOverlayDismiss: true }) } catch (e) { /* noop */ }
    }

    render() {
    __setIntl((this.props as any).intl)
        const useMapWidget = this.props.useMapWidgetIds && this.props.useMapWidgetIds[0]
        const useDataSource = this.props.useDataSources && this.props.useDataSources[0]

        this.currentUseMapWidgetId = useMapWidget
        this.currentUseDataSourceId = useDataSource && useDataSource.dataSourceId

        let dataSourceContent = null
        if (this.props.config.useMapWidget) {
            dataSourceContent = (
                <JimuMapViewComponent
                    useMapWidgetId={this.props.useMapWidgetIds?.[0]}
                    onActiveViewChange={this.onActiveViewChange}
                    onViewsCreate={(jmvs) => {
                        this.upgradeOldSublayerConfig(jmvs)
                    }}
                />
            )
        } else if (useDataSource) {
            dataSourceContent = (
                <DataSourceComponent
                    useDataSource={useDataSource}
                    onDataSourceCreated={this.onDataSourceCreated}
                    onCreateDataSourceFailed={(err) => { console.error(err) }}
                />
            )
        }

        let content = null
        if (this.props.config.useMapWidget ? !useMapWidget : !useDataSource) {
            this.destroyLayerList()
            this.destroyTableList()
            content = (
                <div className="widget-layerlist">
                    <WidgetPlaceholder
                        icon={layerListIcon}
                        name={this.translate('_widgetLabel')}
                        widgetId={this.props.id}
                    />
                </div>
            )
        } else {
            let loadingContent = null
            if (this.state.listLoadStatus === LoadStatus.Pending) {
                loadingContent = <div className="jimu-secondary-loading" />
            }

            // The header always renders once the list has loaded: it carries the Help button
            // (shared help pattern) even when every other header control is switched off.
            const shouldShowHeader = !loadingContent

            const isCollapsible = this.props.config?.collapsibleList ?? false
            const isCollapsed = isCollapsible && this.state.isListCollapsed

            content = (
                <div className={`widget-layerlist widget-layerlist_${this.props.id}`}>
                    {shouldShowHeader &&
                        <MapLayersHeader
                            // Do not re-use the component when the layerlist rerenders, only rerender when the layerlist is refreshed
                            // This key will affect the whole component, do not render till need to, see #28550
                            headerKey={this.state.headerKey}
                            theme={this.props.theme}
                            jimuMapViewId={this.state.jimuMapViewId}
                            layerListRef={this.layerListRef}
                            tableListRef={this.tableListRef}
                            enableSearch={this.props.config.searchLayers ?? false}
                            enableBatchOption={this.props.config.layerBatchOptions ?? false}
                            isMapWidgetMode={this.props.config?.useMapWidget}
                            expandAllLayers={this.props.config?.expandAllLayers}
                            showLayerCount={this.props.config?.showLayerCount ?? false}
                            collapsible={isCollapsible}
                            isCollapsed={isCollapsed}
                            onToggleCollapse={() => { this.setState({ isListCollapsed: !this.state.isListCollapsed }) }}
                            filterPlaceholder={this.props.config?.filterPlaceholder}
                            viewFromMapWidget={this.viewFromMapWidget}
                            widgetId={this.props.id}
                            enableLayerViews={this.props.config?.enableLayerViews ?? false}
                            autoShowParents={this.props.config?.autoShowParentLayers !== false}
                            enableAddLayer={this.props.config?.enableAddLayer ?? false}
                            enableMasterOpacity={this.props.config?.enableMasterOpacity ?? false}
                            enableBasemapSwitcher={this.props.config?.enableBasemapSwitcher ?? false}
                            enableLegendPanel={this.props.config?.enableLegendPanel ?? false}
                            enableShareLink={this.props.config?.enableShareLink ?? false}
                            onLinkCopied={() => { this.beacon?.action('copy-share-link') }}
                            searchDescriptions={this.props.config?.searchLayerDescriptions ?? false}
                            enableLayerCsv={this.props.config?.enableLayerCsv ?? false}
                            onCsvExported={() => { this.beacon?.action('export-layer-csv') }}
                            enableFavorites={this.props.config?.enableFavorites ?? false}
                            enableImagery={this.props.config?.enableImageryIndex ?? false}
                            imageryIndexUrl={this.props.config?.imageryIndexUrl}
                            onImageryAdded={(name: string) => { this.beacon?.action('add-imagery', name) }}
                            presets={this.currentPresets()}
                            onApplyPreset={(name: string) => { this.beacon?.action('apply-preset', name) }}
                            enableUndo={this.props.config?.enableUndo ?? false}
                            onUndo={(label: string) => { this.beacon?.action('undo', label) }}
                            enableInView={(this.props.config?.enableInViewFilter ?? false) && (this.props.config?.layerBatchOptions ?? false)}
                            onInViewCounts={this.setInViewCounts}
                            onInViewToggled={(on: boolean) => { if (on) this.beacon?.action('in-view-filter') }}
                            onHelp={this.props.config?.showHelp !== false ? this.openHelp : undefined}
                            helpLabel={this.t('helpTitle')}
                        ></MapLayersHeader>
                    }
                    {this.props.config?.showHelp !== false && (shouldShowHeader && this.state.showFirstRunHint) &&
                        <FirstRunHint
                            title={this.t('firstRunTitle')}
                            body={this.t('firstRunBody')}
                            linkLabel={this.t('firstRunHelpLink')}
                            dismissLabel={this.t('firstRunDismiss')}
                            onOpenHelp={this.openHelp}
                            onDismiss={this.dismissFirstRunHint}
                        />
                    }
                    <div className='map-layers-collapsible-region' style={{ display: isCollapsed ? 'none' : 'block' }}>
                        <div ref={this.layerListContainerRef} />
                        {
                            this.props.config.showTables && (
                                <React.Fragment>
                                    {
                                        (loadingContent === null && this.state.tableLoadStatus === LoadStatus.Fulfilled) &&
                                        <div className='table-list-divider d-flex align-items-center'>
                                            <TableOutlined></TableOutlined>
                                            <span className='ml-1'>{this.translate('tables')}</span>
                                        </div>
                                    }
                                    {
                                        (loadingContent === null && this.state.tableLoadStatus === LoadStatus.Pending) && <Loading type={LoadingType.DotsPrimary}></Loading>
                                    }
                                    <div ref={this.tableListContainerRef} className='table-list-wrapper' />
                                </React.Fragment>
                            )
                        }
                    </div>
                    {/* Fix double scroll bar problem in the widget controller */}
                    <div style={{ position: 'absolute', opacity: 0, top: 0, left: 0, zIndex: -1 }} ref={this.mapContainerRef}>
                        {this.translate('mapContainer')}
                    </div>
                    <div style={{ position: 'absolute', display: 'none' }}>
                        {dataSourceContent}
                    </div>
                </div>
            )
        }

        return (
            <Paper
                variant='flat'
                css={getStyle(this.props.theme, this.props.config)}
                className="jimu-widget"
                shape='none'
                style={{ position: 'relative' }}
            >
                {content}
                {
                    this.state.spotlightLayerName &&
                    <div
                        className="mlc-focus-overlay"
                        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
                    >
                        <div style={{ background: '#fff', borderRadius: 6, padding: '20px 24px', maxWidth: 320, boxShadow: '0 4px 20px rgba(0,0,0,0.25)' }}>
                            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8, color: '#1a1a1a' }}>{this.translate('spotlight')}</div>
                            {this.state.spotlightExiting
                                ? <div style={{ fontSize: 14, color: '#4a4a4a', lineHeight: 1.4 }}>
                                    {this.translate('restoringYourLayers')}
                                  </div>
                                : <React.Fragment>
                                    <div style={{ fontSize: 14, color: '#4a4a4a', marginBottom: 18, lineHeight: 1.4 }}>
                                        {this.translate('showingOnly')} <strong>{this.state.spotlightLayerName}</strong> {this.translate('onTheMapEveryOtherLayer')}
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                        <button
                                            onClick={this.onExitFocus}
                                            style={{ background: '#076fe5', color: '#fff', border: 'none', borderRadius: 4, padding: '7px 16px', cursor: 'pointer', fontSize: 14, fontWeight: 500 }}
                                        >
                                            {this.translate('exitFocus')}
                                        </button>
                                    </div>
                                  </React.Fragment>
                            }
                        </div>
                    </div>
                }
                {
                    this.state.actionListDOM &&
                    <Popper key={this.state.actionListPopperVersion} style={{ minWidth: '170px', overflow: 'hidden' }} keepMount reference={this.optionBtnRef.current} open={this.state.isActionListPopperOpen} toggle={this.onToggleActionsPopper}>
                        {this.state.actionListDOM}
                    </Popper>
                }
                {this.state.nativeActionPopper}
                <HelpPopup
                    open={this.state.helpOpen}
                    onClose={this.closeHelp}
                    sections={buildHelpSections(this.t, this.helpFeatures())}
                    title={this.t('helpTitle')}
                    intro={this.t('helpIntro')}
                    searchPlaceholder={this.t('helpSearchPlaceholder')}
                    noMatches={this.t('helpNoMatches')}
                    closeLabel={this.t('close')}
                />
            </Paper>
        )
    }
}

export default Widget
