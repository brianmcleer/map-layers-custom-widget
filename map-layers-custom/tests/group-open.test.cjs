/*
  "Keep top-level groups open" (openTopLevelGroups, src/runtime/features/visibility-watchers.ts).
  On by default; off leaves groups as the list builds them and as the user leaves them.

    node --test tests/*.cjs          (from the widget folder)
*/
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ts = require(process.env.TYPESCRIPT_PATH || 'typescript')
const root = path.resolve(__dirname, '..')

// reactiveUtils stand-in: keeps each watch callback so a test can fire it.
const watchers = []
const fakeReactive = { watch: (getter, cb) => { const h = { getter, cb, remove () {} }; watchers.push(h); return h } }

function loadTs (rel) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText
  const mod = { exports: {} }
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: () => fakeReactive }, { filename: rel })
  return mod.exports
}

const vw = loadTs('src/runtime/features/visibility-watchers.ts')

function widget (config) {
  const w = { props: { config }, _spotlightAdjusting: false, ensureAncestorsVisible () {} }
  w.watchLayerItemsVisibility = (items, top) => vw.watchLayerItemsVisibility(w, items, top)
  return w
}
function tree () {
  const leaf = { layer: { visible: true }, children: [] }
  const sub = { layer: { visible: false }, visible: false, open: false, children: [leaf] }
  const group = { layer: { visible: true }, visible: true, open: false, children: [sub] }
  return { group, sub, items: [group] }
}

test('default keeps top-level groups open (apps set up before 1.55.0 unchanged)', () => {
  for (const config of [undefined, {}, { openTopLevelGroups: true }]) {
    const w = widget(config)
    assert.equal(vw.keepTopLevelGroupsOpen(w), true)
    const t = tree()
    vw.ensureTopLevelGroupsExpanded(w, t.items)
    assert.equal(t.group.open, true)
    const t2 = tree()
    vw.watchLayerItemsVisibility(w, t2.items, true)
    assert.equal(t2.group.open, true)
  }
})

test('off: groups are not opened on load or when switched', () => {
  const w = widget({ openTopLevelGroups: false })
  assert.equal(vw.keepTopLevelGroupsOpen(w), false)
  const t = tree()
  vw.ensureTopLevelGroupsExpanded(w, t.items)
  assert.equal(t.group.open, false)
  watchers.length = 0
  vw.watchLayerItemsVisibility(w, t.items, true)
  assert.equal(t.group.open, false)
  // Fire every watcher on the top-level group: it must stay closed.
  for (const h of watchers) h.cb(true)
  assert.equal(t.group.open, false)
})

test('off still opens a nested group when it is switched on', () => {
  const w = widget({ openTopLevelGroups: false })
  const t = tree()
  watchers.length = 0
  vw.watchLayerItemsVisibility(w, t.items, true)
  for (const h of watchers) h.cb(true)
  assert.equal(t.sub.open, true)
})

test('the setting is in the settings panel, the settings file and the translations', () => {
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
  assert.match(read('src/config.ts'), /openTopLevelGroups\?: boolean/)
  assert.match(read('src/setting/setting.tsx'), /'openTopLevelGroups'/)
  assert.match(read('src/setting/sections/enhanced-options.tsx'), /openTopLevelGroups !== false/)
  assert.match(read('src/setting/translations/default.ts'), /openTopLevelGroups: '/)
})
