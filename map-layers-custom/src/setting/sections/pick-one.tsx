/** @jsx jsx */
/*
  pick-one.tsx  -  the list of groups that allow one layer on at a time.

  Moved out of setting.tsx in 1.53.0, code unchanged. Each function takes the settings
  panel instance (w); the panel keeps a one-line member of the same name that calls in here.
*/
import { Label, Switch } from 'jimu-ui'
import { React, jsx } from 'jimu-core'
import { SettingRow } from 'jimu-ui/advanced/setting-components'

// Loads the GroupLayers of every map view for the pick-one switches. Only
// true GroupLayers qualify: exclusive visibility is a GroupLayer feature.
export async function loadPickOneGroupInfos (w: any) {
  const views = w.getAllMapViews()
  const ids = Object.keys(views)
  if (ids.length === 0) return
  for (const jmvId of ids) {
    const jmv = views[jmvId]
    let infos: Array<{ jlvId: string, title: string }> = []
    try {
      if (jmv?.view && (jmv.view as any).when) {
        await (jmv.view as any).when()
      }
      if (jmv?.view?.map) {
        infos = await w.collectParentLayers(jmv, new Set(['esri.layers.GroupLayer']))
      }
    } catch (e) { /* leave empty */ }
    w.setState((prev) => ({
      pickOneGroupInfos: { ...prev.pickOneGroupInfos, [jmvId]: infos },
      pickOneLoaded: { ...prev.pickOneLoaded, [jmvId]: true }
    }))
  }
}

export function onPickOneGroupChange (w: any, jmvId: string, jlvId: string, enabled: boolean) {
  const existing: string[] = Array.from(w.props.config?.pickOneGroupIds?.[jmvId] || [])
  const nextIds = enabled
    ? (existing.indexOf(jlvId) === -1 ? [...existing, jlvId] : existing)
    : existing.filter(id => id !== jlvId)
  w.props.onSettingChange({
    id: w.props.id,
    config: w.props.config.setIn(['pickOneGroupIds', jmvId], nextIds)
  })
}

// The per-view, per-group switch list shown under the pick-one option.
export function getPickOneGroupList (w: any) {
  const views = w.getAllMapViews()
  const jmvIds = Object.keys(views)
  const multi = jmvIds.length > 1

  const rowsFor = (jmvId: string): React.ReactNode => {
    const infos = w.state.pickOneGroupInfos[jmvId]
    const loaded = !!w.state.pickOneLoaded[jmvId]
    if (!loaded) {
      return <div className='auto-include-empty'>{w.getTranslatedString('pickOneLoading')}</div>
    }
    if (!infos || infos.length === 0) {
      return <div className='auto-include-empty'>{w.getTranslatedString('pickOneNoGroups')}</div>
    }
    return infos.map(info => (
      <SettingRow key={info.jlvId} tag='label' label={info.title} className='auto-include-row'>
        <Switch
          className='can-x-switch'
          aria-label={`${w.getTranslatedString('pickOneAria')} ${info.title}`}
          checked={w.isPickOneEnabled(jmvId, info.jlvId)}
          onChange={(evt) => { w.onPickOneGroupChange(jmvId, info.jlvId, evt.target.checked) }}
        />
      </SettingRow>
    ))
  }

  const viewLabel = (jmvId: string): string => {
    const dsId = views[jmvId]?.dataSourceId
    return (dsId && w.props.dsJsons?.[dsId]?.label) || dsId || jmvId
  }

  return (
    <div className='auto-include-section w-100' role='group' aria-label={w.getTranslatedString('enablePickOneGroups')}>
      <div className='auto-include-header-row'>
        <Label className='auto-include-header'>{w.getTranslatedString('pickOneGroupsLabel')}</Label>
        <a
          className='auto-include-refresh'
          role='button'
          tabIndex={0}
          onClick={() => { w.loadPickOneGroupInfos() }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') { w.loadPickOneGroupInfos() }
          }}
        >
          {w.getTranslatedString('pickOneRefresh')}
        </a>
      </div>
      <div className='auto-include-desc'>{w.getTranslatedString('pickOneDesc')}</div>
      {jmvIds.length === 0 && <div className='auto-include-empty'>{w.getTranslatedString('pickOneLoading')}</div>}
      {jmvIds.map(jmvId => (
        <div key={jmvId}>
          {multi && <div className='auto-include-desc'><strong>{viewLabel(jmvId)}</strong></div>}
          {rowsFor(jmvId)}
        </div>
      ))}
    </div>
  )
}
