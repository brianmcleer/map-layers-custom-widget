/*
  Undo for batch layer changes (src/runtime/lib/visibility-history.ts).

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
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: () => ({}), Array, Set, Map }, { filename: rel })
  return mod.exports
}

const vh = loadTs('src/runtime/lib/visibility-history.ts')
const lyr = (id, visible, sublayers) => ({ id, visible, sublayers })
const collection = (arr) => ({ toArray: () => arr })

test('capture walks layers and sublayers; restore puts each one back', () => {
  const sub1 = lyr(0, true); const sub2 = lyr(1, false, collection([lyr(2, true)]))
  const service = lyr('svc', true, collection([sub1, sub2]))
  const parcels = lyr('parcels', false)
  const group = { id: 'grp', visible: true }
  const all = collection([service, parcels, group, { id: 'no-flag' }])
  const snap = vh.captureVisibility(all, 'Turn off all layers')
  assert.equal(snap.label, 'Turn off all layers')
  assert.equal(snap.entries.length, 6, 'the layer without a visible flag is left out')
  assert.equal(vh.hasChanged(snap), false)

  service.visible = false; sub1.visible = false; parcels.visible = true
  assert.equal(vh.hasChanged(snap), true)
  assert.equal(vh.restoreVisibility(snap), 3)
  assert.deepEqual([service.visible, sub1.visible, sub2.visible, parcels.visible], [true, true, false, false])
  assert.equal(vh.restoreVisibility(snap), 0, 'nothing left to switch')
})

test('restore skips destroyed layers and switches off before on', () => {
  const order = []
  const watched = (id, visible) => {
    const o = { id, _v: visible }
    Object.defineProperty(o, 'visible', { get () { return o._v }, set (v) { order.push(`${id}:${v}`); o._v = v } })
    return o
  }
  const a = watched('a', true); const b = watched('b', false); const gone = lyr('gone', true)
  const snap = vh.captureVisibility([a, b, gone], 'x')
  a._v = false; b._v = true; gone.visible = false; gone.destroyed = true
  assert.equal(vh.restoreVisibility(snap), 2)
  assert.deepEqual(order, ['b:false', 'a:true'])
  assert.equal(gone.visible, false)
})

test('the stack is per widget, newest first out, ten deep, and tells subscribers', () => {
  const seen = []
  const off = vh.subscribeUndo((id) => seen.push(id))
  assert.equal(vh.peekUndo('w1'), null)
  assert.equal(vh.popUndo('w1'), null)
  for (let i = 1; i <= 12; i++) vh.pushUndo('w1', vh.captureVisibility([lyr('a', true)], `change ${i}`))
  vh.pushUndo('w2', vh.captureVisibility([lyr('b', true)], 'other widget'))
  vh.pushUndo('w1', { label: 'empty', entries: [] })
  assert.equal(vh.peekUndo('w1'), 'change 12', 'an empty snapshot is not recorded')
  let n = 0
  while (vh.popUndo('w1')) n += 1
  assert.equal(n, vh.UNDO_DEPTH)
  assert.equal(vh.peekUndo('w2'), 'other widget')
  vh.clearUndo('w2')
  assert.equal(vh.peekUndo('w2'), null)
  off()
  vh.pushUndo('w2', vh.captureVisibility([lyr('b', true)], 'after unsubscribe'))
  assert.equal(seen.filter((id) => id === 'w1').length, 12 + vh.UNDO_DEPTH)
  assert.equal(seen.filter((id) => id === 'w2').length, 2)
  vh.clearUndo('w2')
})

test('recordUndo records only a change that switched something', () => {
  const a = lyr('a', true)
  vh.recordUndo('w3', [a], 'no-op', () => { a.visible = true })
  assert.equal(vh.peekUndo('w3'), null)
  vh.recordUndo('w3', [a], 'Turn off all layers', () => { a.visible = false })
  assert.equal(vh.peekUndo('w3'), 'Turn off all layers')
  vh.restoreVisibility(vh.popUndo('w3'))
  assert.equal(a.visible, true)
})
