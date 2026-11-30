/*
  Favorites and saved views that follow a signed-in user (src/runtime/lib/user-data.ts).

    node --test tests/*.cjs          (from the widget folder)
*/
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ts = require(process.env.TYPESCRIPT_PATH || 'typescript')
const root = path.resolve(__dirname, '..')
const plain = (x) => JSON.parse(JSON.stringify(x))

function loadTs (rel) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText
  const mod = { exports: {} }
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: () => ({}), JSON, Array, Set, String, Number, isFinite }, { filename: rel })
  return mod.exports
}

const ud = loadTs('src/runtime/lib/user-data.ts')
const storage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)) }, m } }

test('local copy: the keys the widget already uses, plus a time beside each', () => {
  const s = storage()
  assert.equal(ud.dataKey('favorites', 'widget_7'), 'exb-maplayers-favorites::widget_7')
  assert.equal(ud.dataKey('views', 'widget_7'), 'exb-maplayers-views::widget_7')
  assert.deepEqual(plain(ud.readLocal(s, 'favorites', 'widget_7')), { t: 0, value: [] })
  s.setItem('exb-maplayers-favorites::widget_7', '["a","b"]')
  assert.deepEqual(plain(ud.readLocal(s, 'favorites', 'widget_7')), { t: 0, value: ['a', 'b'] }, 'data from before roaming has no time')
  ud.touchLocal(s, 'favorites', 'widget_7', 1000)
  assert.equal(ud.readLocal(s, 'favorites', 'widget_7').t, 1000)
  ud.writeLocal(s, 'views', 'widget_7', { t: 2000, value: [{ id: 'view-1', name: 'Utilities' }] })
  assert.deepEqual(plain(ud.readLocal(s, 'views', 'widget_7')), { t: 2000, value: [{ id: 'view-1', name: 'Utilities' }] })
  s.setItem('exb-maplayers-views::widget_7', '{not json')
  assert.deepEqual(plain(ud.readLocal(s, 'views', 'widget_7')), { t: 0, value: [] })
  assert.deepEqual(plain(ud.readLocal(null, 'views', 'widget_7')), { t: 0, value: [] })
})

test('payload round-trips and anything else reads as nothing stored', () => {
  const data = { t: 1234, value: ['a', 'b'] }
  assert.deepEqual(plain(ud.decodePayload(ud.encodePayload(data))), data)
  for (const bad of [null, '', 'x', '{"v":2,"t":1,"value":[]}', '{"v":1,"t":1,"value":"a"}']) assert.equal(ud.decodePayload(bad), null)
})

test('reconcile: nothing stored yet sends what this browser has', () => {
  const r = ud.reconcile('favorites', { t: 0, value: ['a'] }, null, 5000)
  assert.deepEqual(plain(r), { data: { t: 5000, value: ['a'] }, writeLocal: true, pushRemote: true })
  const empty = ud.reconcile('favorites', { t: 0, value: [] }, null, 5000)
  assert.equal(empty.pushRemote, false)
  assert.equal(empty.writeLocal, false)
})

test('reconcile: a browser with data from before roaming is merged, not replaced', () => {
  const fav = ud.reconcile('favorites', { t: 0, value: ['b', 'c'] }, { t: 900, value: ['a', 'b'] }, 5000)
  assert.deepEqual(plain(fav), { data: { t: 5000, value: ['a', 'b', 'c'] }, writeLocal: true, pushRemote: true })
  const same = ud.reconcile('favorites', { t: 0, value: ['a'] }, { t: 900, value: ['a', 'b'] }, 5000)
  assert.equal(same.pushRemote, false, 'the stored row already has everything')
  const views = ud.reconcile('views', { t: 0, value: [{ id: 'v2', name: 'Mine' }, { id: 'v1', name: 'Old copy' }] }, { t: 900, value: [{ id: 'v1', name: 'Stored' }] }, 5000)
  assert.deepEqual(plain(views.data.value), [{ id: 'v1', name: 'Stored' }, { id: 'v2', name: 'Mine' }])
  const fresh = ud.reconcile('views', { t: 0, value: [] }, { t: 900, value: [{ id: 'v1' }] }, 5000)
  assert.deepEqual(plain(fresh), { data: { t: 900, value: [{ id: 'v1' }] }, writeLocal: true, pushRemote: false })
})

test('reconcile: after that the newer copy wins whole, so a delete sticks', () => {
  const remoteNewer = ud.reconcile('favorites', { t: 1000, value: ['a', 'b'] }, { t: 2000, value: ['a'] }, 5000)
  assert.deepEqual(plain(remoteNewer), { data: { t: 2000, value: ['a'] }, writeLocal: true, pushRemote: false })
  const localNewer = ud.reconcile('favorites', { t: 3000, value: [] }, { t: 2000, value: ['a'] }, 5000)
  assert.deepEqual(plain(localNewer), { data: { t: 3000, value: [] }, writeLocal: false, pushRemote: true })
  const equal = ud.reconcile('favorites', { t: 2000, value: ['a'] }, { t: 2000, value: ['a'] }, 5000)
  assert.equal(equal.writeLocal || equal.pushRemote, false)
})

test('row: one per user, app, widget and kind; quotes in a name cannot break the filter', () => {
  assert.equal(ud.rowWhere('12', 'widget_7', "o'brien"), "owner_name = 'o''brien' AND app_id = '12' AND widget_id = 'widget_7'")
  const attrs = ud.rowAttributes('12', 'widget_7', 'jdoe', 'favorites', { t: 1234, value: ['a'] })
  assert.equal(attrs.kind, 'favorites')
  assert.equal(attrs.updated_at, 1234)
  assert.equal(attrs.widget_name, 'map-layers-custom')
  assert.deepEqual(plain(ud.decodePayload(attrs.payload)), { t: 1234, value: ['a'] })
  assert.ok(ud.MAX_PAYLOAD >= 100000)
})
