/*
  "Show layers in view only" (src/runtime/lib/in-view.ts).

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
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: () => ({}), Array, Set, Map, Promise, Math, isFinite }, { filename: rel })
  return mod.exports
}

const iv = loadTs('src/runtime/lib/in-view.ts')
const leaf = (id, extra = {}) => ({ layer: { id, ...extra }, children: [] })
const group = (id, children) => ({ layer: { id }, children: { toArray: () => children, length: children.length } })

test('collectTargets: leaf rows the caller can count, hidden rows and repeats left out', () => {
  const parcels = leaf('parcels'); const tiles = leaf('tiles', { noQuery: true })
  const hiddenRow = Object.assign(leaf('hidden-row'), { hidden: true })
  const listHidden = leaf('list-hidden', { listMode: 'hide' })
  const items = [group('utilities', [leaf('water'), group('sewer', [leaf('mains')])]), parcels, tiles, hiddenRow, listHidden, { layer: parcels.layer, children: [] }]
  const targets = iv.collectTargets({ toArray: () => items }, (layer) => (layer.noQuery ? null : async () => 1))
  assert.deepEqual(Array.from(targets, (t) => t.layer.id), ['water', 'mains', 'parcels'])
})

test('countInView: caps how many run at once and in all, and a failure is unknown, not empty', async () => {
  let running = 0; let peak = 0
  const target = (id, result) => ({
    layer: { id },
    count: async () => {
      running += 1; peak = Math.max(peak, running)
      await new Promise((resolve) => setTimeout(resolve, 5))
      running -= 1
      if (result instanceof Error) throw result
      return result
    }
  })
  const targets = [target('a', 3), target('b', 0), target('c', new Error('timeout')), target('d', 7), target('e', 1), target('f', 2)]
  const res = await iv.countInView(targets, { concurrency: 2, max: 5 })
  assert.ok(peak <= 2, `ran ${peak} at once`)
  assert.equal(res.asked, 5)
  assert.equal(res.skipped, 1)
  assert.equal(res.counts.get(targets[0].layer), 3)
  assert.equal(res.counts.get(targets[1].layer), 0)
  assert.equal(res.counts.get(targets[2].layer), null)
  assert.equal(res.counts.has(targets[5].layer), false)
  assert.equal(iv.inViewTotal(res.counts), 3)
})

test('countInView: stops asking once cancelled', async () => {
  let asked = 0; let cancelled = false
  const targets = [1, 2, 3, 4].map((n) => ({ layer: { id: n }, count: async () => { asked += 1; cancelled = true; return n } }))
  const res = await iv.countInView(targets, { concurrency: 1, isCancelled: () => cancelled })
  assert.equal(asked, 1)
  assert.equal(res.asked, 1)
})

test('keepInView: empty layers go, unknown layers stay, a group stays for any child', () => {
  const water = leaf('water'); const mains = leaf('mains'); const tiles = leaf('tiles'); const failed = leaf('failed')
  const emptyGroup = group('sewer', [mains])
  const utilities = group('utilities', [water, emptyGroup])
  const counts = new Map([[water.layer, 12], [mains.layer, 0], [failed.layer, null]])
  assert.equal(iv.keepInView(water, counts), true)
  assert.equal(iv.keepInView(mains, counts), false)
  assert.equal(iv.keepInView(emptyGroup, counts), false)
  assert.equal(iv.keepInView(utilities, counts), true)
  assert.equal(iv.keepInView(tiles, counts), true, 'never asked')
  assert.equal(iv.keepInView(failed, counts), true, 'asked, no answer')
  assert.equal(iv.keepInView(null, counts), true)
})
