/** @jsx jsx */
/*
  layer-names.tsx  -  layer names in the app language: sources, keep-as-is list, the builder's own translations.

  Moved out of setting.tsx in 1.53.0, code unchanged. Each function takes the settings
  panel instance (w); the panel keeps a one-line member of the same name that calls in here.
*/
import { Button, Label, TextArea, TextInput } from 'jimu-ui'
import { DEFAULT_MEMORY_URL, namesAsDefaultTs } from '../../runtime/lib/layer-name-i18n'
import { React, jsx } from 'jimu-core'
import { SettingRow } from 'jimu-ui/advanced/setting-components'

// Every layer title in the builder's map views (groups and sublayers included).
export function collectNames (w: any): string[] {
  const out: string[] = []
  const views: any = w.getAllMapViews() || {}
  for (const id of Object.keys(views)) {
    const all = views[id]?.view?.map?.allLayers
    const arr = all ? (all.toArray ? all.toArray() : all) : []
    for (const l of arr) {
      if (l?.title) out.push(String(l.title))
      const subs = l?.allSublayers ? (l.allSublayers.toArray ? l.allSublayers.toArray() : l.allSublayers) : []
      for (const s of subs) if (s?.title) out.push(String(s.title))
    }
  }
  return Array.from(new Set(out.map(s => s.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b))
}

export function onCollectNames (w: any) {
  const names = w.collectNames()
  const raw: any = w.props.config?.layerNameOverrides
  const current: any = raw ? (raw.asMutable ? raw.asMutable({ deep: true }) : { ...raw }) : {}
  for (const n of names) if (!current[n]) current[n] = {}
  w.setConfigValue('layerNameOverrides', current)
  w.setState({ layerNameText: JSON.stringify(current, null, 2), layerNameMsg: w.getTranslatedString('collectLayerNamesDone').replace('{count}', String(names.length)) } as any)
  try { (navigator as any).clipboard?.writeText(namesAsDefaultTs(names)) } catch (e) { /* clipboard blocked */ }
}

export function getLayerNameLanguageContent (w: any) {
  const cfg: any = w.props.config || {}
  const plain = (v: any) => (v && typeof v.asMutable === 'function' ? v.asMutable({ deep: true }) : v)
  const st: any = w.state || {}
  const overridesText = st.layerNameText ?? JSON.stringify(plain(cfg.layerNameOverrides) || {}, null, 2)
  const keepText = st.layerNameKeepText ?? (plain(cfg.layerNameKeep) || []).join('\n')
  return (
    <React.Fragment>
      <SettingRow flow='wrap' className='ml-3'>
        <Label className='enhanced-options-desc'>{w.getTranslatedString('translateLayerNamesHint')}</Label>
      </SettingRow>
      {w.getToolSwitch('layerNamesFromMemory', 'layerNamesFromMemory')}
      {cfg.layerNamesFromMemory !== false &&
        <SettingRow flow='wrap' label={w.getFormattedMessage('layerNameMemoryUrl')} className='ml-3'>
          <TextInput className='w-100' size='sm' value={cfg.layerNameMemoryUrl || ''} placeholder={DEFAULT_MEMORY_URL}
            onChange={(evt) => { w.setConfigValue('layerNameMemoryUrl', evt.target.value) }} />
        </SettingRow>
      }
      <SettingRow flow='wrap' label={w.getFormattedMessage('layerNameMtUrl')} className='ml-3'>
        <TextInput className='w-100' size='sm' value={cfg.layerNameMtUrl || ''} placeholder='https://libretranslate.example.org'
          onChange={(evt) => { w.setConfigValue('layerNameMtUrl', evt.target.value) }} />
      </SettingRow>
      {!!cfg.layerNameMtUrl &&
        <SettingRow flow='wrap' label={w.getFormattedMessage('layerNameMtKey')} className='ml-3'>
          <TextInput className='w-100' size='sm' type='password' value={cfg.layerNameMtKey || ''}
            onChange={(evt) => { w.setConfigValue('layerNameMtKey', evt.target.value) }} />
          <Label className='enhanced-options-desc mt-1'>{w.getTranslatedString('layerNameMtKeyNote')}</Label>
        </SettingRow>
      }
      <SettingRow flow='wrap' label={w.getFormattedMessage('layerNameKeep')} className='ml-3'>
        <TextArea className='w-100' height={80} value={keepText}
          onChange={(evt: any) => {
            const text = String(evt.target.value)
            w.setState({ layerNameKeepText: text } as any)
            w.setConfigValue('layerNameKeep', text.split(/\r?\n/).map(s => s.trim()).filter(Boolean))
          }} />
      </SettingRow>
      <SettingRow flow='wrap' className='ml-3'>
        <Button size='sm' type='secondary' onClick={w.onCollectNames}>{w.getTranslatedString('collectLayerNames')}</Button>
        <Label className='enhanced-options-desc mt-1'>{st.layerNameMsg || w.getTranslatedString('collectLayerNamesHint')}</Label>
      </SettingRow>
      <SettingRow flow='wrap' label={w.getFormattedMessage('layerNameOverrides')} className='ml-3'>
        <TextArea className='w-100' height={160} value={overridesText}
          onChange={(evt: any) => {
            const text = String(evt.target.value)
            let ok = true
            try { const obj = JSON.parse(text || '{}'); if (obj && typeof obj === 'object' && !Array.isArray(obj)) w.setConfigValue('layerNameOverrides', obj); else ok = false } catch (e) { ok = false }
            w.setState({ layerNameText: text, layerNameMsg: ok ? '' : w.getTranslatedString('layerNameOverridesBad') } as any)
          }} />
      </SettingRow>
    </React.Fragment>
  )
}
