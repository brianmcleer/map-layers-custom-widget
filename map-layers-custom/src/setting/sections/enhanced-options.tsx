/** @jsx jsx */
/*
  enhanced-options.tsx  -  the Enhanced options section and its tool switches.

  Moved out of setting.tsx in 1.53.0, code unchanged. Each function takes the settings
  panel instance (w); the panel keeps a one-line member of the same name that calls in here.
*/
import { Label, Switch, TextInput } from 'jimu-ui'
import { React, jsx } from 'jimu-core'
import { SettingRow } from 'jimu-ui/advanced/setting-components'

// Renders the "Enhanced options" group: the extra power features added by
// this custom fork. Only shown in map-widget mode where they apply.
// Indented sub-switch that defaults to ON (undefined === enabled).
export function getToolSwitch (w: any, key: string, labelKey: string) {
  return (
    <SettingRow tag='label' label={w.getTranslatedString(labelKey)} className='ml-3'>
      <Switch
        className='can-x-switch'
        checked={(w.props.config ? (w.props.config as any)[key] !== false : true)}
        data-key={key}
        onChange={(evt) => { w.onOptionsChanged(evt.target.checked, key) }}
      />
    </SettingRow>
  )
}

// Indented sub-switch that defaults to OFF.
export function getToolSwitchOff (w: any, key: string, labelKey: string) {
  return (
    <SettingRow tag='label' label={w.getTranslatedString(labelKey)} className='ml-3'>
      <Switch
        className='can-x-switch'
        checked={!!(w.props.config && (w.props.config as any)[key])}
        data-key={key}
        onChange={(evt) => { w.onOptionsChanged(evt.target.checked, key) }}
      />
    </SettingRow>
  )
}

export function getEnhancedOptionsContent (w: any) {
  const collapsibleOn = !!(w.props.config && w.props.config.collapsibleList)
  const searchOn = !!(w.props.config && w.props.config.searchLayers)
  const extraToolsOn = !!(w.props.config && w.props.config.extraLayerTools)
  const pickOneOn = !!(w.props.config && w.props.config.enablePickOneGroups)
  const categoriesOn = !!(w.props.config && w.props.config.enableAttributeCategories)
  const healthOn = !!(w.props.config && w.props.config.enableLayerHealth)
  const addLayerOn = !!(w.props.config && w.props.config.enableAddLayer)
  const cleanOn = !!(w.props.config && w.props.config.cleanLayerNames)
  return (
    <React.Fragment>
      <SettingRow tag='label' label={w.getFormattedMessage('autoShowParentLayers')}>
        <Switch
          className='can-x-switch'
          checked={(w.props.config ? w.props.config.autoShowParentLayers !== false : true)}
          data-key='autoShowParentLayers'
          onChange={(evt) => { w.onOptionsChanged(evt.target.checked, 'autoShowParentLayers') }}
        />
      </SettingRow>
      <SettingRow tag='label' label={w.getFormattedMessage('openTopLevelGroups')}>
        <Switch
          className='can-x-switch'
          checked={(w.props.config ? w.props.config.openTopLevelGroups !== false : true)}
          data-key='openTopLevelGroups'
          onChange={(evt) => { w.onOptionsChanged(evt.target.checked, 'openTopLevelGroups') }}
        />
      </SettingRow>
      {w.getSwitchOption('soloLayer')}
      <SettingRow tag='label' label={w.getFormattedMessage('enablePickOneGroups')}>
        <Switch
          className='can-x-switch'
          checked={pickOneOn}
          data-key='enablePickOneGroups'
          onChange={(evt) => { w.onEnablePickOneChange(evt.target.checked) }}
        />
      </SettingRow>
      {pickOneOn && w.getPickOneGroupList()}
      <SettingRow tag='label' label={w.getFormattedMessage('enableAttributeCategories')}>
        <Switch
          className='can-x-switch'
          checked={categoriesOn}
          data-key='enableAttributeCategories'
          onChange={(evt) => { w.onEnableCategoriesChange(evt.target.checked) }}
        />
      </SettingRow>
      {categoriesOn && w.getCategoryLayerList()}
      {w.getSwitchOption('enableShareLink')}
      {(w.props.config?.enableShareLink && !w.props.config?.layerBatchOptions) &&
        <SettingRow flow='wrap'>
          <Label className='enhanced-options-desc'>{w.getTranslatedString('shareLinkNeedsBatch')}</Label>
        </SettingRow>
      }
      {w.getToolSwitch('telemetryLayers', 'telemetryLayers')}
      {w.getToolSwitch('reportBrokenLayers', 'reportBrokenLayers')}
      {w.getSwitchOption('enableLayerCsv')}
      {(w.props.config?.enableLayerCsv && !w.props.config?.layerBatchOptions) &&
        <SettingRow flow='wrap'>
          <Label className='enhanced-options-desc'>{w.getTranslatedString('layerCsvNeedsBatch')}</Label>
        </SettingRow>
      }
      {w.getSwitchOption('enableLayerHealth')}
      {healthOn &&
        <SettingRow flow='wrap' label={w.getFormattedMessage('layerHealthMinutes')} className='ml-3'>
          <TextInput
            className='w-100'
            size='sm'
            type='number'
            min={1}
            max={120}
            value={String(w.props.config?.layerHealthMinutes ?? 5)}
            onChange={(evt) => {
              const n = Math.max(1, Math.min(120, Math.round(Number(evt.target.value)) || 5))
              w.props.onSettingChange({ id: w.props.id, config: w.props.config.set('layerHealthMinutes', n) })
            }}
          />
        </SettingRow>
      }
      {w.getSwitchOption('extraLayerTools')}
      {extraToolsOn &&
        <React.Fragment>
          {w.getToolSwitch('toolFlash', 'flashLayer')}
          {w.getToolSwitch('toolCopyUrl', 'copyUrl')}
          {w.getToolSwitch('toolRefresh', 'refreshLayer')}
          {w.getToolSwitch('toolDetails', 'layerDetails')}
          {w.getToolSwitch('toolSpotlight', 'spotlight')}
          {w.getToolSwitch('toolMove', 'moveLayer')}
          {w.getToolSwitch('toolZoomToScale', 'zoomToScale')}
        </React.Fragment>
      }
      {w.getSwitchOption('enableAddLayer')}
      {addLayerOn && w.getToolSwitchOff('enableImageryIndex', 'enableImageryIndex')}
      {addLayerOn && w.props.config?.enableImageryIndex &&
        <SettingRow flow='wrap' label={w.getFormattedMessage('imageryIndexUrl')} className='ml-3'>
          <TextInput
            className='w-100'
            size='sm'
            value={w.props.config?.imageryIndexUrl || ''}
            placeholder='https://osmlab.github.io/editor-layer-index/imagery.geojson'
            onChange={(evt) => { w.props.onSettingChange({ id: w.props.id, config: w.props.config.set('imageryIndexUrl', evt.target.value) }) }}
          />
        </SettingRow>
      }
      {w.getSwitchOption('enableFavorites')}
      {w.getSwitchOption('roamUserData')}
      {w.props.config?.roamUserData &&
        <SettingRow flow='wrap'>
          <Label className='enhanced-options-desc'>{w.getTranslatedString('roamUserDataDesc')}</Label>
        </SettingRow>
      }
      {w.getSwitchOption('enableUndo')}
      {w.getSwitchOption('enableInViewFilter')}
      {w.props.config?.enableInViewFilter &&
        <SettingRow flow='wrap'>
          <Label className='enhanced-options-desc'>
            {w.getTranslatedString(w.props.config?.layerBatchOptions ? 'inViewFilterDesc' : 'inViewNeedsBatch')}
          </Label>
        </SettingRow>
      }
      {w.getSwitchOption('cleanLayerNames')}
      {cleanOn &&
        <React.Fragment>
          <SettingRow flow='wrap' label={w.getFormattedMessage('cleanNamePrefix')} className='ml-3'>
            <TextInput
              className='w-100'
              size='sm'
              value={w.props.config?.cleanNamePrefix || ''}
              placeholder={w.getTranslatedString('cleanNamePrefixHint')}
              onChange={(evt) => { w.props.onSettingChange({ id: w.props.id, config: w.props.config.set('cleanNamePrefix', evt.target.value) }) }}
            />
          </SettingRow>
          {w.getToolSwitchOff('cleanNameTitleCase', 'cleanNameTitleCase')}
        </React.Fragment>
      }
      {w.getSwitchOption('translateLayerNames')}
      {w.props.config?.translateLayerNames && w.getLayerNameLanguageContent()}
      {w.getSwitchOption('enableMasterOpacity')}
      {w.getSwitchOption('enableBasemapSwitcher')}
      {w.getSwitchOption('enableLegendPanel')}
      {w.getSwitchOption('showLayerCount')}
      {w.getSwitchOption('enableLayerViews')}
      {w.getPresetViewsSection()}
      {w.getSwitchOption('collapsibleList')}
      {collapsibleOn &&
        <SettingRow tag='label' label={w.getFormattedMessage('startCollapsed')} className='ml-3'>
          <Switch
            className='can-x-switch'
            checked={(w.props.config && w.props.config.startCollapsed) || false}
            data-key='startCollapsed'
            onChange={(evt) => { w.onOptionsChanged(evt.target.checked, 'startCollapsed') }}
          />
        </SettingRow>
      }
      {searchOn && w.getToolSwitchOff('searchLayerDescriptions', 'searchLayerDescriptions')}
      {searchOn &&
        <SettingRow flow='wrap' label={w.getFormattedMessage('filterPlaceholderLabel')}>
          <TextInput
            className='w-100'
            size='sm'
            value={(w.props.config && w.props.config.filterPlaceholder) || ''}
            placeholder={w.getTranslatedString('filterPlaceholderHint')}
            onChange={w.onFilterPlaceholderChange}
          />
        </SettingRow>
      }
    </React.Fragment>
  )
}
