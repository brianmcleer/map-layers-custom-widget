/** @jsx jsx */
/*
  customize-layers.tsx  -  the Customize layers list and the groups whose new sub-layers are included automatically.

  Moved out of setting.tsx in 1.53.0, code unchanged. Each function takes the settings
  panel instance (w); the panel keeps a one-line member of the same name that calls in here.
*/
import { Alert, Label, Switch } from 'jimu-ui'
import { Immutable, React, jsx } from 'jimu-core'
import { LayerSetting, SettingRow, getAllItemsInMapView } from 'jimu-ui/advanced/setting-components'
import { MapViewManager, type JimuMapView } from 'jimu-arcgis'

// Walk every layer in the active map view and collect each parent-style
// layer's jimuLayerViewId + title. A "parent" here is anything users can
// nest sub-layers under: GroupLayer is the common case in AGO Map Viewer,
// but MapImageLayer and similar also expose nested children and may host
// newly-added content. Waits for the view to be ready so we don't read an
// empty layer collection on first call.
export async function loadGroupLayerInfos (w: any, jmvId: string) {
  if (!jmvId) return
  let jmv: JimuMapView = w.state.mapViews?.[jmvId]
  if (!jmv) {
    const allViews = MapViewManager.getInstance().getJimuMapViewGroup(w.props.useMapWidgetIds?.[0])?.jimuMapViews || {}
    jmv = allViews[jmvId]
  }
  if (!jmv) {
    if (w.state.activeCustomizeJmvId === jmvId) {
      w.setState({ groupLayerInfos: [], groupLayerInfosLoaded: true })
    }
    return
  }

  // Wait for the view to settle. On a fresh settings panel the map is
  // often still loading when onListItemBodyClick fires.
  try {
    if (jmv.view && (jmv.view as any).when) {
      await (jmv.view as any).when()
    }
  } catch (e) { /* continue even if view rejects */ }

  if (!jmv.view?.map) {
    if (w.state.activeCustomizeJmvId === jmvId) {
      w.setState({ groupLayerInfos: [], groupLayerInfosLoaded: true })
    }
    return
  }

  const result = await w.collectParentLayers(jmv, new Set([
    'esri.layers.GroupLayer',
    'esri.layers.MapImageLayer',
    'esri.layers.TileLayer',
    'esri.layers.CatalogLayer'
  ]))

  if (w.state.activeCustomizeJmvId === jmvId) {
    w.setState({ groupLayerInfos: result, groupLayerInfosLoaded: true })
  }
}

// Walks every layer in a map view (loading each so nested collections are
// ready) and returns the jimuLayerViewId + title of each layer whose class is
// in `types`, in map order, without duplicates.
export async function collectParentLayers (w: any, jmv: JimuMapView, types: Set<string>): Promise<Array<{ jlvId: string, title: string }>> {
  const result: Array<{ jlvId: string, title: string }> = []
  const seen = new Set<string>()

  const visit = async (layers: any) => {
    if (!layers) return
    const arr: any[] = []
    if (layers.forEach) {
      layers.forEach((l: any) => arr.push(l))
    } else if (Array.isArray(layers)) {
      arr.push(...layers)
    }
    for (const layer of arr) {
      if (!layer) continue
      if (layer.load && layer.loadStatus !== 'loaded') {
        try { await layer.load() } catch (e) { /* ignore */ }
      }
      if (types.has(layer.declaredClass)) {
        try {
          const jlvId = jmv.getJimuLayerViewIdByAPILayer(layer)
          if (jlvId && !seen.has(jlvId)) {
            seen.add(jlvId)
            result.push({ jlvId, title: layer.title || layer.id || jlvId })
          }
        } catch (e) { /* ignore unresolved */ }
      }
      // Recurse into nested children (groups can hold groups)
      if (layer.layers) await visit(layer.layers)
      else if (layer.sublayers) await visit(layer.sublayers)
    }
  }

  await visit(jmv.view.map.layers)
  return result
}

export function onAutoIncludeGroupChange (w: any, jlvId: string, enabled: boolean) {
  const jmvId = w.state.activeCustomizeJmvId
  if (!jmvId) return

  const existing: string[] = Array.from(w.props.config?.customizeLayerOptions?.[jmvId]?.autoIncludeChildrenGroupIds || [])
  let nextIds: string[]
  if (enabled) {
    nextIds = existing.indexOf(jlvId) === -1 ? [...existing, jlvId] : [...existing]
  } else {
    nextIds = existing.filter(id => id !== jlvId)
  }

  let newConfig = w.props.config.setIn(
    ['customizeLayerOptions', jmvId, 'autoIncludeChildrenGroupIds'],
    nextIds
  )

  // When turning auto-include ON, also ensure the group itself is in the
  // whitelist. Otherwise the group would be hidden and its (auto-included)
  // children would have no visible parent in the layer tree.
  if (enabled) {
    const showIds = w.props.config?.customizeLayerOptions?.[jmvId]?.showJimuLayerViewIds
    if (showIds && showIds.indexOf(jlvId) === -1) {
      newConfig = newConfig.setIn(
        ['customizeLayerOptions', jmvId, 'showJimuLayerViewIds'],
        [...showIds, jlvId]
      )
    }
  }

  w.props.onSettingChange({
    id: w.props.id,
    config: newConfig
  })
}

export function getSelectedValues (w: any) {
  // For the app that has `showJimuLayerViewIds`, uses it directly
  const ret = {}
  const jmvId = w.state.activeCustomizeJmvId
  if (jmvId && w.props.config?.customizeLayerOptions?.[jmvId]) {
    if (w.props.config.customizeLayerOptions[jmvId].isEnabled && w.props.config.customizeLayerOptions[jmvId].showJimuLayerViewIds) {
      ret[jmvId] = w.props.config.customizeLayerOptions[jmvId].showJimuLayerViewIds
      return ret
    }
  }
  return { [w.state.activeCustomizeJmvId]: Immutable(getAllItemsInMapView(w.state.activeCustomizeJmvId, true)) }
}

export function onCustomizeLayerChange (w: any, enable: boolean, jlvIds: string[]) {
  // No matter it's on/off, clean up the ids array
  w.props.onSettingChange({
    id: w.props.id,
    config: w.props.config.setIn(['customizeLayerOptions', w.state.activeCustomizeJmvId], {
      isEnabled: enable,
      hiddenJimuLayerViewIds: [],
      // Store all layer ids when enabling customization
      showJimuLayerViewIds: enable ? [...jlvIds] : [],
      // Reset auto-include set when toggling — stale group ids from a
      // previously-customized state would be silently re-applied otherwise.
      autoIncludeChildrenGroupIds: []
    })
  })
  // Refresh group layer list now that customization is (re)enabled.
  if (enable) {
    w.loadGroupLayerInfos(w.state.activeCustomizeJmvId)
  }
}

export function getCustomizeLayerList (w: any) {
  return (
    <div ref={w.customizeLayersTrigger} className='w-100'>
      <LayerSetting
        mapWidgetId={w.props.useMapWidgetIds?.[0]}
        onMapItemClick={w.onListItemBodyClick}
        mapViewId={w.state.activeCustomizeJmvId}
        isCustomizeEnabled={w.getActiveCustomizeStatus()}
        isShowRuntimeAddedLayerEnabled={w.getShowRuntimeAddedLayerStatus()}
        showTable={true}
        onToggleCustomize={w.onCustomizeLayerChange}
        onShowRuntimeAddedLayersChange={w.onShowRuntimeAddedLayersChange}
        onSelectedLayerIdChange={w.onLayerIdChange}
        selectedValues={w.getSelectedValues()}
      />
      {w.getAutoIncludeGroupList()}
    </div>
  )
}

// Renders a per-group "Auto-include new sub-layers" switch list. Always
// visible while customization is enabled so users can discover it — shows
// either the list of groups, a "loading" hint, or an empty-state message.
export function getAutoIncludeGroupList (w: any) {
  if (!w.getActiveCustomizeStatus()) return null

  const infos = w.state.groupLayerInfos
  const loaded = w.state.groupLayerInfosLoaded

  let body: React.ReactNode
  if (!loaded) {
    body = (
      <div className='auto-include-empty'>
        {w.getTranslatedString('autoIncludeLoading')}
      </div>
    )
  } else if (!infos || infos.length === 0) {
    body = (
      <div className='auto-include-empty'>
        {w.getTranslatedString('autoIncludeNoGroups')}
      </div>
    )
  } else {
    body = infos.map(info => (
      <SettingRow
        key={info.jlvId}
        tag='label'
        label={info.title}
        className='auto-include-row'
      >
        <Switch
          className='can-x-switch'
          aria-label={`${w.getTranslatedString('autoIncludeAria')} ${info.title}`}
          checked={w.isAutoIncludeEnabled(info.jlvId)}
          onChange={(evt) => {
            w.onAutoIncludeGroupChange(info.jlvId, evt.target.checked)
          }}
        />
      </SettingRow>
    ))
  }

  return (
    <div className='auto-include-section w-100' role='group' aria-label={w.getTranslatedString('autoIncludeSectionLabel')}>
      <div className='auto-include-header-row'>
        <Label className='auto-include-header'>
          {w.getTranslatedString('autoIncludeSectionLabel')}
        </Label>
        <a
          className='auto-include-refresh'
          role='button'
          tabIndex={0}
          onClick={() => { w.loadGroupLayerInfos(w.state.activeCustomizeJmvId) }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              w.loadGroupLayerInfos(w.state.activeCustomizeJmvId)
            }
          }}
        >
          {w.getTranslatedString('autoIncludeRefresh')}
        </a>
      </div>
      <div className='auto-include-desc'>
        {w.getTranslatedString('autoIncludeSectionDesc')}
      </div>
      {body}
    </div>
  )
}

export function getCustomizeSettingContent (w: any) {
  const label = <Label id='multiple-jimu-map-desc'>{w.getTranslatedString('customizeDescription')}</Label>
  return (
    w.shouldShowCustomizeLayerOptions() && (
      <React.Fragment>
        <SettingRow
          label={label}
          flow='wrap'
          aria-label={w.getTranslatedString('customizeDescription')}
          className={w.isCustomizeOptionEmpty() ? 'empty-customize-layer-list' : 'customize-layer-list'}
        >
          {w.shouldShowCustomizeWarning() &&
            <Alert
              tabIndex={0}
              className={'warningMsg'}
              open
              text={w.getTranslatedString('customizeLayerWarnings')}
              type={'warning'}
            />
          }
          {
            w.shouldShowLayerList() && w.getCustomizeLayerList()
          }
        </SettingRow>
      </React.Fragment>
    )
  )
}
