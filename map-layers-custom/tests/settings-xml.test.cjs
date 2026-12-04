/*
  Settings export (src/setting/sections/settings-xml.ts): the LibreTranslate key saved in the
  app never goes into an exported file.

    node --test tests/*.cjs          (from the widget folder)
*/
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ts = require(process.env.TYPESCRIPT_PATH || 'typescript')
const root = path.resolve(__dirname, '..')

function loadTs (rel) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText
  const mod = { exports: {} }
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: () => ({}), Set, String }, { filename: rel })
  return mod.exports
}

const xml = loadTs('src/setting/sections/settings-xml.ts')
const panel = (cfg) => ({ constructor: { PORTABLE_KEYS: ['layerNameMtUrl', 'layerNameMtKey', 'useTickBoxes'] }, props: { config: { asMutable: () => cfg } } })

test('the LibreTranslate key is left out of an exported settings file', () => {
  const out = xml.buildSettingsXml(panel({ layerNameMtUrl: 'https://mt.example.org', layerNameMtKey: 'secret-123', useTickBoxes: true }))
  assert.match(out, /key="layerNameMtUrl" type="string">https:\/\/mt\.example\.org</)
  assert.match(out, /key="useTickBoxes" type="boolean">true</)
  assert.doesNotMatch(out, /layerNameMtKey|secret-123/)
})

test('the settings panel says the key is readable beside the box', () => {
  const s = fs.readFileSync(path.join(root, 'src/setting/sections/layer-names.tsx'), 'utf8')
  assert.match(s, /getTranslatedString\('layerNameMtKeyNote'\)/)
  const tr = fs.readFileSync(path.join(root, 'src/setting/translations/default.ts'), 'utf8')
  assert.match(tr, /layerNameMtKeyNote: 'Anyone who opens the app can read this key\./)
})
