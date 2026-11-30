/** @jsx jsx */
/*
  categories.tsx  -  "Expand layers by attribute value": the layers in the map and the field picked for each.

  Moved out of setting.tsx in 1.53.0, code unchanged. Each function takes the settings
  panel instance (w); the panel keeps a one-line member of the same name that calls in here.
*/
import type { CategoryLayerInfo } from '../setting'
import type { JimuMapView } from 'jimu-arcgis'
import { Label, Option, Select, Switch, TextInput } from 'jimu-ui'
import { React, jsx } from 'jimu-core'
import { SettingRow } from 'jimu-ui/advanced/setting-components'
import { isCategoryFieldType } from '../../runtime/lib/attribute-categories'

// ----- Expand layers by attribute value ----------------------------------

// Every layer in every map view that has a definitionExpression and fields: feature
// layers at any group depth and the sublayers of map image layers. Each is loaded so
// its fields are known; only field types the panel can list are offered.
export async function loadCategoryLayerInfos (w: any) {
  const views = w.getAllMapViews()
  const ids = Object.keys(views)
  if (ids.length === 0) return
  for (const jmvId of ids) {
    const jmv = views[jmvId]
    let infos: CategoryLayerInfo[] = []
    try {
      if (jmv?.view && (jmv.view as any).when) {
        await (jmv.view as any).when()
      }
      if (jmv?.view?.map) {
        infos = await w.collectCategoryLayers(jmv)
      }
    } catch (e) { /* leave empty */ }
    w.setState((prev) => ({
      categoryLayerInfos: { ...prev.categoryLayerInfos, [jmvId]: infos },
      categoryLoaded: { ...prev.categoryLoaded, [jmvId]: true }
    }))
  }
}

export async function collectCategoryLayers (w: any, jmv: JimuMapView): Promise<CategoryLayerInfo[]> {
  const result: CategoryLayerInfo[] = []
  const seen = new Set<string>()
  const fieldsOf = (layer: any): Array<{ name: string, alias: string }> => {
    const raw: any = layer && layer.fields
    const arr: any[] = raw ? (Array.isArray(raw) ? raw : (raw.toArray ? raw.toArray() : [])) : []
    return arr
      .filter((f: any) => f && typeof f.name === 'string' && isCategoryFieldType(f.type))
      .map((f: any) => ({ name: f.name, alias: f.alias && f.alias !== f.name ? `${f.alias} (${f.name})` : f.name }))
  }
  const visit = async (layers: any, path: string) => {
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
      const title = String(layer.title || layer.id || '')
      const label = path ? `${path} > ${title}` : title
      const supportsExpression = 'definitionExpression' in layer && typeof layer.queryFeatures === 'function'
      if (supportsExpression) {
        const fields = fieldsOf(layer)
        if (fields.length > 0) {
          try {
            const jlvId = jmv.getJimuLayerViewIdByAPILayer(layer)
            if (jlvId && !seen.has(jlvId)) {
              seen.add(jlvId)
              result.push({ jlvId, title: label, fields })
            }
          } catch (e) { /* unresolved */ }
        }
      }
      if (layer.layers) await visit(layer.layers, label)
      else if (layer.sublayers) await visit(layer.sublayers, label)
    }
  }
  await visit(jmv.view.map.layers, '')
  return result
}

export function onCategoryFieldChange (w: any, jmvId: string, jlvId: string, field: string) {
  let cfg = w.props.config
  if (field) {
    cfg = cfg.setIn(['attributeCategories', jmvId, jlvId], { field })
  } else {
    const raw: any = cfg.attributeCategories?.[jmvId]
    if (raw) cfg = cfg.setIn(['attributeCategories', jmvId], raw.without(jlvId))
  }
  w.props.onSettingChange({ id: w.props.id, config: cfg })
}

// The per-view, per-layer field pickers shown under the option.
export function getCategoryLayerList (w: any) {
  const views = w.getAllMapViews()
  const jmvIds = Object.keys(views)
  const multi = jmvIds.length > 1
  const cfg: any = w.props.config || {}

  const rowsFor = (jmvId: string): React.ReactNode => {
    const infos = w.state.categoryLayerInfos[jmvId]
    const loaded = !!w.state.categoryLoaded[jmvId]
    if (!loaded) {
      return <div className='auto-include-empty'>{w.getTranslatedString('attributeCategoriesLoading')}</div>
    }
    if (!infos || infos.length === 0) {
      return <div className='auto-include-empty'>{w.getTranslatedString('attributeCategoriesNoLayers')}</div>
    }
    return infos.map(info => {
      const current = w.categoryFieldFor(jmvId, info.jlvId)
      const known = info.fields.some(f => f.name === current)
      return (
        <SettingRow key={info.jlvId} flow='wrap' label={info.title} className='auto-include-row'>
          <Select
            size='sm'
            className='w-100'
            value={current}
            aria-label={`${w.getTranslatedString('attributeCategoryAria')} ${info.title}`}
            onChange={(evt: any) => { w.onCategoryFieldChange(jmvId, info.jlvId, String(evt.target.value || '')) }}
          >
            <Option value=''>{w.getTranslatedString('attributeCategoryNotExpanded')}</Option>
            {!known && current && <Option value={current}>{current}</Option>}
            {info.fields.map(f => <Option key={f.name} value={f.name}>{f.alias}</Option>)}
          </Select>
        </SettingRow>
      )
    })
  }

  const viewLabel = (jmvId: string): string => {
    const dsId = views[jmvId]?.dataSourceId
    return (dsId && w.props.dsJsons?.[dsId]?.label) || dsId || jmvId
  }

  return (
    <div className='auto-include-section w-100' role='group' aria-label={w.getTranslatedString('enableAttributeCategories')}>
      <div className='auto-include-header-row'>
        <Label className='auto-include-header'>{w.getTranslatedString('attributeCategoriesLabel')}</Label>
        <a
          className='auto-include-refresh'
          role='button'
          tabIndex={0}
          onClick={() => { w.loadCategoryLayerInfos() }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') { w.loadCategoryLayerInfos() }
          }}
        >
          {w.getTranslatedString('pickOneRefresh')}
        </a>
      </div>
      <div className='auto-include-desc'>{w.getTranslatedString('attributeCategoriesDesc')}</div>
      {jmvIds.length === 0 && <div className='auto-include-empty'>{w.getTranslatedString('attributeCategoriesLoading')}</div>}
      {jmvIds.map(jmvId => (
        <div key={jmvId}>
          {multi && <div className='auto-include-desc'><strong>{viewLabel(jmvId)}</strong></div>}
          {rowsFor(jmvId)}
        </div>
      ))}
      <SettingRow tag='label' label={w.getTranslatedString('attributeCategoryCounts')} className='mt-2'>
        <Switch
          className='can-x-switch'
          checked={!!cfg.attributeCategoryCounts}
          data-key='attributeCategoryCounts'
          onChange={(evt) => { w.onOptionsChanged(evt.target.checked, 'attributeCategoryCounts') }}
        />
      </SettingRow>
      <SettingRow tag='label' label={w.getTranslatedString('attributeCategoryOpen')}>
        <Switch
          className='can-x-switch'
          checked={!!cfg.attributeCategoryOpen}
          data-key='attributeCategoryOpen'
          onChange={(evt) => { w.onOptionsChanged(evt.target.checked, 'attributeCategoryOpen') }}
        />
      </SettingRow>
      <SettingRow flow='wrap' label={w.getFormattedMessage('attributeCategoryMax')}>
        <TextInput
          className='w-100'
          size='sm'
          type='number'
          min={1}
          max={500}
          value={String(cfg.attributeCategoryMax ?? 50)}
          onChange={(evt) => {
            const n = Math.max(1, Math.min(500, Math.round(Number(evt.target.value)) || 50))
            w.props.onSettingChange({ id: w.props.id, config: w.props.config.set('attributeCategoryMax', n) })
          }}
        />
      </SettingRow>
    </div>
  )
}
