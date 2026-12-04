/*
  settings-xml.ts  -  export and import of the Options and Enhanced options as an XML file.

  Moved out of setting.tsx in 1.53.0, code unchanged. Each function takes the settings
  panel instance (w); the panel keeps a one-line member of the same name that calls in here.
*/
import type { Config } from '../../config'
import { Immutable, React } from 'jimu-core'

// ----- Import / export of the Options + Enhanced options as XML -----------
// Keys that never go into an exported file: an exported file gets passed around.
export const NOT_EXPORTED = new Set<string>(['layerNameMtKey'])

export function buildSettingsXml (w: any): string {
  const cfg: any = w.props.config ? w.props.config.asMutable({ deep: true }) : {}
  const esc = (s: any) => String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  const lines: string[] = []
  lines.push('<?xml version="1.0" encoding="UTF-8"?>')
  lines.push('<mapLayersCustomSettings schemaVersion="1">')
  w.constructor.PORTABLE_KEYS.forEach((k) => {
    if (NOT_EXPORTED.has(k as string)) return
    const v = cfg[k as string]
    if (v === undefined || v === null) return
    const type = typeof v
    if (type !== 'boolean' && type !== 'number' && type !== 'string') return
    lines.push(`  <option key="${esc(k)}" type="${type}">${esc(v)}</option>`)
  })
  lines.push('</mapLayersCustomSettings>')
  return lines.join('\n')
}

export function exportSettingsXml (w: any) {
  try {
    const xml = w.buildSettingsXml()
    const blob = new Blob([xml], { type: 'text/xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'map-layers-custom-settings.xml'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.setTimeout(() => { URL.revokeObjectURL(url) }, 1000)
  } catch (e) {
    w.setState({ importStatus: { kind: 'error', message: w.getTranslatedString('exportError') } })
  }
}

export function parseSettingsXml (w: any, text: string): Partial<Config> {
  const doc = new DOMParser().parseFromString(text, 'text/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) throw new Error('parse')
  const root = doc.documentElement
  if (!root || root.nodeName !== 'mapLayersCustomSettings') throw new Error('root')
  const allowed = new Set<string>(w.constructor.PORTABLE_KEYS as string[])
  const out: any = {}
  const opts = root.getElementsByTagName('option')
  for (let i = 0; i < opts.length; i++) {
    const el = opts[i]
    const key = el.getAttribute('key')
    if (!key || !allowed.has(key)) continue   // ignore anything outside the portable option set
    const type = el.getAttribute('type') || 'string'
    const raw = el.textContent != null ? el.textContent : ''
    if (type === 'boolean') {
      out[key] = (raw.trim() === 'true')
    } else if (type === 'number') {
      const n = Number(raw)
      if (!Number.isNaN(n)) out[key] = n
    } else {
      out[key] = raw
    }
  }
  return out
}

export function onImportFileChosen (w: any, e: React.ChangeEvent<HTMLInputElement>) {
  const input = e.target
  const file = input.files && input.files[0]
  if (!file) return
  const finish = (status: { kind: 'success' | 'error', message: string }) => {
    w.setState({ importStatus: status })
    input.value = ''   // allow re-importing the same file
  }
  file.text().then((text) => {
    let parsed: Partial<Config>
    try {
      parsed = w.parseSettingsXml(text)
    } catch (err) {
      finish({ kind: 'error', message: w.getTranslatedString('importError') }); return
    }
    const keys = Object.keys(parsed)
    if (keys.length === 0) {
      finish({ kind: 'error', message: w.getTranslatedString('importEmpty') }); return
    }
    let cfg = w.props.config || Immutable({} as Config)
    keys.forEach((k) => { cfg = cfg.set(k, (parsed as any)[k]) })
    w.props.onSettingChange({ id: w.props.id, config: cfg })
    finish({ kind: 'success', message: w.getTranslatedString('importSuccess') })
  }).catch(() => {
    finish({ kind: 'error', message: w.getTranslatedString('importError') })
  })
}
