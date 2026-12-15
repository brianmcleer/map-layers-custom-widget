/** @jsx jsx */
import {
  React,
  Immutable,
  type ImmutableObject,
  type DataSourceJson,
  type IMState,
  FormattedMessage,
  jsx,
  getAppStore,
  type UseDataSource,
  AllDataSourceTypes,
  type WidgetJson
} from 'jimu-core'
import { Switch, Radio, Label, Alert, Checkbox, TextInput, TextArea, Button, Select, Option, defaultMessages as jimuDefaultMessages } from 'jimu-ui'
import {
  MapWidgetSelector,
  SettingSection,
  SettingRow,
  LayerSetting,
  getAllItemsInMapView
} from 'jimu-ui/advanced/setting-components'
import { DataSourceSelector } from 'jimu-ui/advanced/data-source-selector'
import type { AllWidgetSettingProps } from 'jimu-for-builder'
import type { Config, IMConfig } from '../config'
import defaultMessages from './translations/default'
import MapThumb from './components/map-thumb'
import { getStyle } from './lib/style'
import { type JimuMapView, JimuMapViewComponent, MapViewManager } from 'jimu-arcgis'
import { visibleLayerIds } from '../runtime/lib/share-link'
import { DEFAULT_MEMORY_URL, namesAsDefaultTs } from '../runtime/lib/layer-name-i18n'
import { isCategoryFieldType } from '../runtime/lib/attribute-categories'
import type { PresetView } from '../config'
import { __setIntl, __t } from './i18n-t'
import * as settingsXml from './sections/settings-xml'
import * as customizeLayers from './sections/customize-layers'
import * as pickOneSection from './sections/pick-one'
import * as categoriesSection from './sections/categories'
import * as presetViews from './sections/preset-views'
import * as layerNamesSection from './sections/layer-names'
import * as enhancedOptions from './sections/enhanced-options'

const allDefaultMessages = Object.assign({}, defaultMessages, jimuDefaultMessages)

interface ExtraProps {
  dsJsons: ImmutableObject<{ [dsId: string]: DataSourceJson }>
}

export interface WidgetSettingState {
  useMapWidget: boolean
  viewIdsFromMapWidget: string[]
  mapViews: { [viewId: string]: JimuMapView }
  activeCustomizeJmvId: string
  // List of GroupLayers in the currently active jimuMapView, used to render
  // the per-group "auto-include new sub-layers" toggles.
  groupLayerInfos: Array<{ jlvId: string, title: string }>
  // Whether loadGroupLayerInfos has finished running for the active view.
  // Drives the empty-state message versus a "loading" placeholder.
  groupLayerInfosLoaded: boolean
  // Transient feedback for the XML import/export of settings.
  importStatus?: { kind: 'success' | 'error', message: string }
  // GroupLayers per map view, for the "Pick one layer per group" switches.
  // Keyed by jimuMapViewId; a key present in pickOneLoaded means the walk for
  // that view has finished (drives the loading versus empty-state message).
  pickOneGroupInfos: { [jmvId: string]: Array<{ jlvId: string, title: string }> }
  pickOneLoaded: { [jmvId: string]: boolean }
  // Layers that can expand by attribute value (feature layers and map service
  // sublayers) per map view, with the fields the panel can list.
  categoryLayerInfos: { [jmvId: string]: CategoryLayerInfo[] }
  categoryLoaded: { [jmvId: string]: boolean }
}

export interface CategoryLayerInfo {
  jlvId: string
  title: string
  fields: Array<{ name: string, alias: string }>
}

export type WidgetSettingProps = AllWidgetSettingProps<IMConfig> & ExtraProps & {
  // Builder-injected properties that are missing from some EB 1.21 editor
  // type surfaces even though they are present at runtime.
  id: string
  useDataSources?: UseDataSource[] | any
  useMapWidgetIds?: string[] | any
}

export default class Setting extends React.PureComponent<
WidgetSettingProps,
WidgetSettingState
> {
  // Type-only declarations for Visual Studio under the EB 1.21 pnpm layout.
  // They restore the React instance members when VS fails to follow React's
  // inherited type declarations. `declare` fields emit no JavaScript.
  declare readonly props: Readonly<WidgetSettingProps>
  declare state: Readonly<WidgetSettingState>
  declare setState: (
    state: Partial<WidgetSettingState> | ((previousState: Readonly<WidgetSettingState>, props: Readonly<WidgetSettingProps>) => Partial<WidgetSettingState> | null),
    callback?: () => void
  ) => void

  supportedDsTypes = Immutable([
    AllDataSourceTypes.WebMap,
    AllDataSourceTypes.WebScene
  ])

  customizeLayersTrigger = React.createRef<HTMLDivElement>()
  // Hidden file input used by the "Import settings" button.
  importFileRef = React.createRef<HTMLInputElement>()

  // Config keys that the XML import/export covers: the Options and Enhanced
  // options. The map selection is deliberately excluded (no useMapWidgetIds,
  // no useMapWidget source toggle, no per-map customizeLayerOptions), so a file
  // can be moved between apps without dragging a specific map's layers along.
  static readonly PORTABLE_KEYS: Array<keyof Config> = [
    'goto', 'label', 'opacity', 'information', 'setVisibility', 'enableLegend',
    'useTickBoxes', 'showAllLegend', 'reorderLayers', 'searchLayers',
    'expandAllLayers', 'showTables', 'popup', 'visibilityRange', 'layerBatchOptions',
    'changeSymbolForRuntimeLayers', 'soloLayer', 'showLayerCount', 'collapsibleList',
    'startCollapsed', 'filterPlaceholder', 'enableLayerViews', 'autoShowParentLayers', 'openTopLevelGroups',
    'extraLayerTools', 'enableAddLayer', 'enableMasterOpacity', 'enableBasemapSwitcher',
    'enableLegendPanel', 'toolFlash', 'toolCopyUrl', 'toolRefresh', 'toolDetails',
    'toolSpotlight', 'toolMove', 'symbolOption', 'enablePickOneGroups',
    'enableShareLink', 'telemetryLayers', 'reportBrokenLayers', 'searchLayerDescriptions', 'enableLayerCsv',
    'enableLayerHealth', 'layerHealthMinutes', 'cleanLayerNames', 'cleanNamePrefix', 'cleanNameTitleCase',
    'enableFavorites', 'enableImageryIndex', 'imageryIndexUrl', 'toolZoomToScale',
    'enableUndo', 'enableInViewFilter', 'roamUserData',
    'translateLayerNames', 'layerNamesFromMemory', 'layerNameMemoryUrl', 'layerNameMtUrl', 'layerNameMtKey', 'layerNameKeep', 'layerNameOverrides',
    'enableAttributeCategories', 'attributeCategoryCounts', 'attributeCategoryOpen', 'attributeCategoryMax'
  ]

  static mapExtraStateProps = (state: IMState): ExtraProps => {
    return {
      dsJsons: state.appStateInBuilder.appConfig.dataSources
    }
  }

  constructor (props) {
    super(props)
    this.state = {
      mapViews: null,
      useMapWidget: this.props.config.useMapWidget || false,
      viewIdsFromMapWidget: null,
      activeCustomizeJmvId: '',
      groupLayerInfos: [],
      groupLayerInfosLoaded: false,
      importStatus: null,
      pickOneGroupInfos: {},
      pickOneLoaded: {},
      categoryLayerInfos: {},
      categoryLoaded: {}
    }
    // this.setDefaultConfig()
  }

  setDefaultConfig() {
    if (this.props.config?.showTables === undefined) {
      this.props.onSettingChange({
        id: this.props.id,
        config: this.props.config.set('showTables', true)
      })
    }
  }

  getTranslatedString (stringId: string) {
    return this.props.intl.formatMessage({
      id: stringId,
      defaultMessage: allDefaultMessages[stringId]
    })
  }

  getFormattedMessage (stringId: string) {
    return <FormattedMessage id={stringId} defaultMessage={allDefaultMessages[stringId]} />
  }

  buildSettingsXml = (): string => settingsXml.buildSettingsXml(this)

  exportSettingsXml = () => settingsXml.exportSettingsXml(this)

  parseSettingsXml = (text: string): Partial<Config> => settingsXml.parseSettingsXml(this, text)

  onImportFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => settingsXml.onImportFileChosen(this, e)

  getSwitchOption(optionKeys: keyof Omit<Config, 'customizeLayerOptions' | 'symbolOption'>, stringKey?: string) {
    return (
      <React.Fragment>
        <SettingRow tag='label' label={this.getFormattedMessage(stringKey || optionKeys)} >
        <Switch
          className="can-x-switch"
          checked={!!(this.props.config && this.props.config[optionKeys])}
          data-key={optionKeys}
          onChange={(evt) => {
            this.onOptionsChanged(evt.target.checked, optionKeys)
          }}
        />
        </SettingRow>
      </React.Fragment>
    )
  }

  getPortUrl = (): string => {
    const portUrl = getAppStore().getState().portalUrl
    return portUrl
  }

  shouldShowCustomizeLayerOptions = () => {
    return this.props.useMapWidgetIds?.length > 0
  }

  shouldShowLayerList = () => {
    return !this.isDataSourceEmpty()
  }

  isCustomizeOptionEmpty = () => {
    return this.isDataSourceEmpty() && !this.shouldShowCustomizeWarning()
  }

  onMapModeChange = (useMapWidget) => {
    const setting: Partial<WidgetJson> = {
      id: this.props.id,
      config: this.props.config.set('useMapWidget', useMapWidget)
    }

    // Clean up map id when switching to the ds mode
    if (!useMapWidget) {
      setting.useMapWidgetIds = []
    }

    this.props.onSettingChange(setting as any)

    this.setState({
      useMapWidget: useMapWidget
    })
  }

  onOptionsChanged = (checked, name): void => {
    this.props.onSettingChange({
      id: this.props.id,
      config: this.props.config.set(name, checked)
    })
  }

  onFilterPlaceholderChange = (evt): void => {
    this.props.onSettingChange({
      id: this.props.id,
      config: this.props.config.set('filterPlaceholder', evt.target.value)
    })
  }

  onToggleUseDataEnabled = (useDataSourcesEnabled: boolean) => {
    this.props.onSettingChange({
      id: this.props.id,
      useDataSourcesEnabled
    })
  }

  onDataSourceChange = (useDataSources: UseDataSource[]) => {
    if (!useDataSources) {
      return
    }

    this.props.onSettingChange({
      id: this.props.id,
      useDataSources: useDataSources
    })
  }

  onMapWidgetSelected = (useMapWidgetIds: string[]) => {
    // Update mapViews when connect to another widget
    const mapViews = MapViewManager.getInstance().getJimuMapViewGroup(useMapWidgetIds[0])?.jimuMapViews || {}
    this.setState({
      mapViews: mapViews
    })

    this.props.onSettingChange({
      id: this.props.id,
      useMapWidgetIds: useMapWidgetIds
    })
  }

  onViewsCreate = (views: { [viewId: string]: JimuMapView }) => {
    const viewIdsFromMapWidget = Object.keys(views)
    this.setState({
      mapViews: views,
      viewIdsFromMapWidget
    }, () => {
      if (this.state.activeCustomizeJmvId) {
        this.loadGroupLayerInfos(this.state.activeCustomizeJmvId)
      }
      if (this.props.config?.enablePickOneGroups) {
        this.loadPickOneGroupInfos()
      }
      if (this.props.config?.enableAttributeCategories) {
        this.loadCategoryLayerInfos()
      }
    })
  }

  onListItemBodyClick = (dataSourceId: string) => {
    const jmvId = `${this.props.useMapWidgetIds?.[0]}-${dataSourceId}`
    this.setState({
      activeCustomizeJmvId: jmvId,
      groupLayerInfos: [],
      groupLayerInfosLoaded: false
    }, () => {
      this.loadGroupLayerInfos(jmvId)
    })
  }

  loadGroupLayerInfos = async (jmvId: string) => customizeLayers.loadGroupLayerInfos(this, jmvId)

  collectParentLayers = async (jmv: JimuMapView, types: Set<string>): Promise<Array<{ jlvId: string, title: string }>> => customizeLayers.collectParentLayers(this, jmv, types)

  // ----- Pick one layer per group (radio buttons) ---------------------------

  // Every map view the connected map widget exposes, keyed by jimuMapViewId.
  getAllMapViews = (): { [jmvId: string]: JimuMapView } => {
    const fromState = this.state.mapViews
    if (fromState && Object.keys(fromState).length > 0) return fromState
    return MapViewManager.getInstance().getJimuMapViewGroup(this.props.useMapWidgetIds?.[0])?.jimuMapViews || {}
  }

  loadPickOneGroupInfos = async () => pickOneSection.loadPickOneGroupInfos(this)

  isPickOneEnabled = (jmvId: string, jlvId: string): boolean => {
    const ids = this.props.config?.pickOneGroupIds?.[jmvId]
    return !!ids && ids.indexOf(jlvId) !== -1
  }

  onPickOneGroupChange = (jmvId: string, jlvId: string, enabled: boolean) => pickOneSection.onPickOneGroupChange(this, jmvId, jlvId, enabled)

  onEnablePickOneChange = (enabled: boolean) => {
    this.onOptionsChanged(enabled, 'enablePickOneGroups')
    if (enabled) {
      this.setState({ pickOneGroupInfos: {}, pickOneLoaded: {} }, () => { this.loadPickOneGroupInfos() })
    }
  }

  getPickOneGroupList = () => pickOneSection.getPickOneGroupList(this)

  loadCategoryLayerInfos = async () => categoriesSection.loadCategoryLayerInfos(this)

  collectCategoryLayers = async (jmv: JimuMapView): Promise<CategoryLayerInfo[]> => categoriesSection.collectCategoryLayers(this, jmv)

  categoryFieldFor = (jmvId: string, jlvId: string): string => {
    const entry: any = this.props.config?.attributeCategories?.[jmvId]?.[jlvId]
    return entry && typeof entry.field === 'string' ? entry.field : ''
  }

  onCategoryFieldChange = (jmvId: string, jlvId: string, field: string) => categoriesSection.onCategoryFieldChange(this, jmvId, jlvId, field)

  onEnableCategoriesChange = (enabled: boolean) => {
    this.onOptionsChanged(enabled, 'enableAttributeCategories')
    if (enabled) {
      this.setState({ categoryLayerInfos: {}, categoryLoaded: {} }, () => { this.loadCategoryLayerInfos() })
    }
  }

  getCategoryLayerList = () => categoriesSection.getCategoryLayerList(this)

  // ----- Preset views (captured in the builder, read-only in the app) -----

  getPresets = (jmvId: string): PresetView[] => {
    const raw: any = this.props.config?.presetViews?.[jmvId]
    return raw ? (raw.asMutable ? raw.asMutable({ deep: true }) : Array.from(raw)) : []
  }

  setPresets = (jmvId: string, next: PresetView[]) => {
    this.props.onSettingChange({ id: this.props.id, config: this.props.config.setIn(['presetViews', jmvId], next) })
  }

  captureLayerIds = (jmvId: string): string[] | null => presetViews.captureLayerIds(this, jmvId)

  onAddPreset = (jmvId: string) => presetViews.onAddPreset(this, jmvId)

  onUpdatePreset = (jmvId: string, id: string) => presetViews.onUpdatePreset(this, jmvId, id)

  onRenamePreset = (jmvId: string, id: string, name: string) => presetViews.onRenamePreset(this, jmvId, id, name)

  onDeletePreset = (jmvId: string, id: string) => presetViews.onDeletePreset(this, jmvId, id)

  onMovePreset = (jmvId: string, id: string, delta: number) => presetViews.onMovePreset(this, jmvId, id, delta)

  getPresetViewsSection = () => presetViews.getPresetViewsSection(this)

  isAutoIncludeEnabled = (jlvId: string): boolean => {
    const ids = this.props.config?.customizeLayerOptions?.[this.state.activeCustomizeJmvId]?.autoIncludeChildrenGroupIds
    return !!ids && ids.indexOf(jlvId) !== -1
  }

  onAutoIncludeGroupChange = (jlvId: string, enabled: boolean) => customizeLayers.onAutoIncludeGroupChange(this, jlvId, enabled)

  getActiveCustomizeStatus = () => {
    return this.props.config?.customizeLayerOptions?.[this.state.activeCustomizeJmvId]?.isEnabled || false
  }

  getToolSwitch = (key: string, labelKey: string) => enhancedOptions.getToolSwitch(this, key, labelKey)

  getToolSwitchOff = (key: string, labelKey: string) => enhancedOptions.getToolSwitchOff(this, key, labelKey)

  // ---- Layer names in the app language ----
  setConfigValue = (key: string, value: any) => {
    this.props.onSettingChange({ id: this.props.id, config: this.props.config.set(key, value) })
  }

  collectNames = (): string[] => layerNamesSection.collectNames(this)

  onCollectNames = () => layerNamesSection.onCollectNames(this)

  getLayerNameLanguageContent = () => layerNamesSection.getLayerNameLanguageContent(this)

  getEnhancedOptionsContent = () => enhancedOptions.getEnhancedOptionsContent(this)

  getShowRuntimeAddedLayerStatus = () => {
    return this.props.config?.customizeLayerOptions?.[this.state.activeCustomizeJmvId]?.showRuntimeAddedLayers ?? true
  }

  getSelectedValues = () => customizeLayers.getSelectedValues(this)

  onCustomizeLayerChange = (enable: boolean, jlvIds: string[]) => customizeLayers.onCustomizeLayerChange(this, enable, jlvIds)

  onShowRuntimeAddedLayersChange = (enable) => {
    const newConfig = this.props.config.setIn(['customizeLayerOptions', this.state.activeCustomizeJmvId, 'showRuntimeAddedLayers'], enable)
    this.props.onSettingChange({
      id: this.props.id,
      config: newConfig
    })
  }

  onLayerIdChange = (showJimuLayerViewIds: string[]) => {
    const newConfig = this.props.config.setIn(['customizeLayerOptions', this.state.activeCustomizeJmvId, 'showJimuLayerViewIds'], showJimuLayerViewIds)

    this.props.onSettingChange({
      id: this.props.id,
      config: newConfig
    })
  }

  getCustomizeLayerList = () => customizeLayers.getCustomizeLayerList(this)

  getAutoIncludeGroupList = () => customizeLayers.getAutoIncludeGroupList(this)

  getCustomizeSettingContent = () => customizeLayers.getCustomizeSettingContent(this)

  shouldShowCustomizeWarning = (): boolean => {
    // Not connecting to a map widget
    if (!this.state.useMapWidget) {
      return true
    } else {
      return this.isDataSourceEmpty()
    }
  }

  isDataSourceEmpty = (): boolean => {
    const mapViews = MapViewManager.getInstance().getJimuMapViewGroup(this.props.useMapWidgetIds[0])?.jimuMapViews || {}
    // The connected widget only have ONE map view & have no data source
    if (Object.keys(mapViews).length === 1 && !(Object.values(mapViews) as any[])?.[0]?.dataSourceId) {
      return true
    } else {
      return false
    }
  }

  render () {
    __setIntl((this.props as any).intl)
    const portalUrl = this.getPortUrl()

    let setDataContent = null
    let dataSourceSelectorContent = null
    let mapSelectorContent = null
    let actionsContent = null
    let optionsContent = null

    dataSourceSelectorContent = (
      <div className="data-selector-section">
        <SettingRow>
          <DataSourceSelector
            types={this.supportedDsTypes}
            useDataSources={this.props.useDataSources}
            useDataSourcesEnabled
            mustUseDataSource
            onChange={this.onDataSourceChange}
            widgetId={this.props.id}
          />
        </SettingRow>
        {portalUrl &&
          this.props.dsJsons &&
          this.props.useDataSources &&
          this.props.useDataSources.length === 1 && (
            <SettingRow>
              <div className="w-100">
                <div
                  className="webmap-thumbnail"
                  title={
                    this.props.dsJsons[
                      this.props.useDataSources[0].dataSourceId
                    ]?.label
                  }
                >
                  <MapThumb
                    mapItemId={
                      this.props.dsJsons[
                        this.props.useDataSources[0].dataSourceId
                      ]
                        ? this.props.dsJsons[
                          this.props.useDataSources[0].dataSourceId
                        ].itemId
                        : null
                    }
                    portUrl={
                      this.props.dsJsons[
                        this.props.useDataSources[0].dataSourceId
                      ]
                        ? this.props.dsJsons[
                          this.props.useDataSources[0].dataSourceId
                        ].portalUrl
                        : null
                    }
                  />
                </div>
              </div>
            </SettingRow>
        )}
      </div>
    )

    mapSelectorContent = (
      <div className="map-selector-section">
        <SettingRow>
          <MapWidgetSelector
            onSelect={this.onMapWidgetSelected}
            useMapWidgetIds={this.props.useMapWidgetIds}
          />
        </SettingRow>
        <JimuMapViewComponent
          useMapWidgetId={this.props.useMapWidgetIds?.[0]}
          onViewsCreate={this.onViewsCreate}
        />
        {this.getCustomizeSettingContent()}
      </div>
    )

    if (this.state.useMapWidget) {
      setDataContent = mapSelectorContent

      actionsContent = (
        <React.Fragment>
          {this.getSwitchOption('goto')}
          {this.getSwitchOption('label', 'showOrHideLabels')}
          {this.getSwitchOption('popup')}
          {this.getSwitchOption('opacity', 'transparency')}
          {this.getSwitchOption('visibilityRange')}
          {this.getSwitchOption('information')}
          {this.getSwitchOption('changeSymbolForRuntimeLayers')}
        </React.Fragment>
      )

      optionsContent = (
        <React.Fragment>
          {this.getSwitchOption('useTickBoxes')}
          {this.getSwitchOption('enableLegend')}
          {
            (this.props.config && this.props.config.enableLegend) &&
            <SettingRow>
              <Label aria-label={this.getTranslatedString('showAllLegend')} className='cursor-pointer'>
                <Checkbox
                  className='mr-2'
                  checked={this.props.config && this.props.config.showAllLegend}
                  onChange={(evt) => {
                    this.onOptionsChanged(evt.target.checked, 'showAllLegend')
                  }}
                />
                <span className='check-box-label'>
                  {` ${this.getTranslatedString('showAllLegend')}`}
                </span>
              </Label>
            </SettingRow>
          }

          {this.getSwitchOption('reorderLayers')}
          {this.getSwitchOption('searchLayers')}
          {this.getSwitchOption('expandAllLayers', 'expandAllLayersByDefault')}
          {this.getSwitchOption('layerBatchOptions')}

          {this.getSwitchOption('showTables')}
        </React.Fragment>
      )
    } else {
      setDataContent = dataSourceSelectorContent
      actionsContent = (
        <React.Fragment>
          {this.getSwitchOption('information')}
        </React.Fragment>
      )
      optionsContent = (
        <React.Fragment>
          {this.getSwitchOption('expandAllLayers', 'expandAllLayersByDefault')}
          {this.getSwitchOption('layerBatchOptions')}
          {this.getSwitchOption('showTables')}
        </React.Fragment>
      )
    }

    return (
      <div css={getStyle(this.props.theme)}>
        <div className="widget-setting-layerlist">
          <SettingSection
            title={this.getTranslatedString('sourceLabel')}
            role="group"
            aria-label={this.getTranslatedString('sourceLabel')}
          >
            <SettingRow>
              <div className="layerlist-tools w-100">
                <div className="w-100">
                  <div className="layerlist-tools-item radio">
                    <Radio
                      id="map-data"
                      style={{ cursor: 'pointer' }}
                      name="source-option"
                      onChange={(e) => { this.onMapModeChange(false) }}
                      checked={!this.state.useMapWidget}
                    />
                    <Label
                      style={{ cursor: 'pointer' }}
                      for="map-data"
                      className="ml-1"
                    >
                      {this.getTranslatedString('showLayerForMap')}
                    </Label>
                  </div>
                </div>
                <div className="w-100">
                  <div className="layerlist-tools-item radio">
                    <Radio
                      id="map-view"
                      style={{ cursor: 'pointer' }}
                      name="source-option"
                      onChange={(e) => { this.onMapModeChange(true) }}
                      checked={this.state.useMapWidget}
                    />
                    <Label
                      style={{ cursor: 'pointer' }}
                      for="map-view"
                      className="ml-1"
                    >
                      {this.getTranslatedString('interactWithMap')}
                    </Label>
                  </div>
                </div>
              </div>
            </SettingRow>
            {setDataContent}
          </SettingSection>

          <SettingSection
            title={this.getTranslatedString('options')}
            role="group"
            aria-label={this.getTranslatedString('options')}
          >
            {actionsContent}
            {optionsContent}
          </SettingSection>

          {this.state.useMapWidget &&
            <SettingSection
              title={this.getTranslatedString('enhancedOptionsLabel')}
              role="group"
              aria-label={this.getTranslatedString('enhancedOptionsLabel')}
            >
              <SettingRow flow='wrap'>
                <Label className='enhanced-options-desc'>{this.getTranslatedString('enhancedOptionsDesc')}</Label>
              </SettingRow>
              {this.getEnhancedOptionsContent()}
            </SettingSection>
          }

          <SettingSection
            title={this.getTranslatedString('importExportLabel')}
            role="group"
            aria-label={this.getTranslatedString('importExportLabel')}
          >
            <SettingRow flow='wrap'>
              <Label className='enhanced-options-desc'>{this.getTranslatedString('importExportDesc')}</Label>
            </SettingRow>
            <SettingRow>
              <Button type='primary' size='sm' onClick={this.exportSettingsXml}>
                {this.getTranslatedString('exportSettings')}
              </Button>
              <Button
                type='default'
                size='sm'
                className='ml-2'
                onClick={() => { this.importFileRef.current && this.importFileRef.current.click() }}
              >
                {this.getTranslatedString('importSettings')}
              </Button>
              <input
                ref={this.importFileRef}
                type='file'
                accept='.xml,text/xml,application/xml'
                style={{ display: 'none' }}
                onChange={this.onImportFileChosen}
              />
            </SettingRow>
            {this.state.importStatus &&
              <SettingRow>
                <Alert
                  type={this.state.importStatus.kind === 'success' ? 'success' : 'error'}
                  text={this.state.importStatus.message}
                  withIcon
                  closable
                  onClose={() => { this.setState({ importStatus: null }) }}
                />
              </SettingRow>
            }
          </SettingSection>
          <SettingSection title={__t("help")}>
            <SettingRow tag='label' label={__t("showHelpGuide")}>
              <Switch
                checked={this.props.config?.showHelp !== false}
                onChange={(evt) => { this.props.onSettingChange({ id: this.props.id, config: (this.props.config as any).set('showHelp', evt.target.checked) }) }}
                aria-label={__t("showTheQuestionMarkButtonThat")}
              />
            </SettingRow>
          </SettingSection>
        </div>
      </div>
    )
  }
}
