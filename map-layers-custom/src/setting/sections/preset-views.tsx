/** @jsx jsx */
/*
  preset-views.tsx  -  preset views built into the app: add from the map, rename, update, reorder, delete.

  Moved out of setting.tsx in 1.53.0, code unchanged. Each function takes the settings
  panel instance (w); the panel keeps a one-line member of the same name that calls in here.
*/
import { Button, Label, TextInput } from 'jimu-ui'
import { jsx } from 'jimu-core'
import { visibleLayerIds } from '../../runtime/lib/share-link'

// The layers currently on in the builder's copy of the map view.
export function captureLayerIds (w: any, jmvId: string): string[] | null {
  const jmv = w.getAllMapViews()[jmvId]
  const allLayers = jmv?.view?.map?.allLayers
  if (!allLayers) return null
  return visibleLayerIds(allLayers)
}

export function onAddPreset (w: any, jmvId: string) {
  const ids = w.captureLayerIds(jmvId)
  if (!ids) return
  const presets = w.getPresets(jmvId)
  presets.push({ id: `preset-${Date.now()}`, name: `${w.getTranslatedString('presetDefaultName')} ${presets.length + 1}`, layerIds: ids })
  w.setPresets(jmvId, presets)
}

export function onUpdatePreset (w: any, jmvId: string, id: string) {
  const ids = w.captureLayerIds(jmvId)
  if (!ids) return
  w.setPresets(jmvId, w.getPresets(jmvId).map(p => (p.id === id ? { ...p, layerIds: ids } : p)))
}

export function onRenamePreset (w: any, jmvId: string, id: string, name: string) {
  w.setPresets(jmvId, w.getPresets(jmvId).map(p => (p.id === id ? { ...p, name } : p)))
}

export function onDeletePreset (w: any, jmvId: string, id: string) {
  w.setPresets(jmvId, w.getPresets(jmvId).filter(p => p.id !== id))
}

export function onMovePreset (w: any, jmvId: string, id: string, delta: number) {
  const presets = w.getPresets(jmvId)
  const i = presets.findIndex(p => p.id === id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= presets.length) return
  const [moved] = presets.splice(i, 1)
  presets.splice(j, 0, moved)
  w.setPresets(jmvId, presets)
}

export function getPresetViewsSection (w: any) {
  const views = w.getAllMapViews()
  const jmvIds = Object.keys(views)
  const multi = jmvIds.length > 1
  const viewLabel = (jmvId: string): string => {
    const dsId = views[jmvId]?.dataSourceId
    return (dsId && w.props.dsJsons?.[dsId]?.label) || dsId || jmvId
  }
  return (
    <div className='auto-include-section w-100' role='group' aria-label={w.getTranslatedString('presetViewsLabel')}>
      <div className='auto-include-header-row'>
        <Label className='auto-include-header'>{w.getTranslatedString('presetViewsLabel')}</Label>
      </div>
      <div className='auto-include-desc'>{w.getTranslatedString('presetViewsDesc')}</div>
      {jmvIds.length === 0 && <div className='auto-include-empty'>{w.getTranslatedString('pickOneLoading')}</div>}
      {jmvIds.map(jmvId => {
        const presets = w.getPresets(jmvId)
        return (
          <div key={jmvId}>
            {multi && <div className='auto-include-desc'><strong>{viewLabel(jmvId)}</strong></div>}
            {presets.length === 0 && <div className='auto-include-empty'>{w.getTranslatedString('presetNone')}</div>}
            {presets.map((p, i) => (
              <div key={p.id} className='preset-row'>
                <TextInput
                  size='sm'
                  className='w-100'
                  value={p.name}
                  aria-label={w.getTranslatedString('presetName')}
                  onChange={(evt) => { w.onRenamePreset(jmvId, p.id, evt.target.value) }}
                />
                <div className='preset-row-meta'>
                  <span className='preset-row-count'>{`${p.layerIds.length} ${w.getTranslatedString('presetLayersOn')}`}</span>
                  <Button size='sm' type='tertiary' onClick={() => { w.onUpdatePreset(jmvId, p.id) }} title={w.getTranslatedString('presetUpdateHint')}>{w.getTranslatedString('presetUpdate')}</Button>
                  <Button size='sm' type='tertiary' icon disabled={i === 0} aria-label={w.getTranslatedString('presetMoveUp')} title={w.getTranslatedString('presetMoveUp')} onClick={() => { w.onMovePreset(jmvId, p.id, -1) }}>↑</Button>
                  <Button size='sm' type='tertiary' icon disabled={i === presets.length - 1} aria-label={w.getTranslatedString('presetMoveDown')} title={w.getTranslatedString('presetMoveDown')} onClick={() => { w.onMovePreset(jmvId, p.id, 1) }}>↓</Button>
                  <Button size='sm' type='tertiary' aria-label={`${w.getTranslatedString('presetDelete')}: ${p.name}`} onClick={() => { w.onDeletePreset(jmvId, p.id) }}>{w.getTranslatedString('presetDelete')}</Button>
                </div>
              </div>
            ))}
            <Button size='sm' type='primary' className='mt-2' onClick={() => { w.onAddPreset(jmvId) }}>{w.getTranslatedString('presetAdd')}</Button>
          </div>
        )
      })}
    </div>
  )
}
