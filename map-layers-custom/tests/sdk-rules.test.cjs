/*
  Maps SDK rules for the widget's own code (not the .d.ts shims), from the Esri check on
  Experience Builder 1.22 / Maps SDK 5.2. Each rule names what to use instead.

    node --test tests/*.cjs          (from the widget folder)
*/
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const src = path.resolve(__dirname, '..', 'src')
const files = []
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'translations') walk(p) } else if (/\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) files.push(p)
  }
}
walk(src)
// Comments are left out so a note that names an old API does not trip a rule.
const code = (p) => fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const hits = (re) => files.flatMap((p) => code(p).split('\n').map((l, i) => re.test(l) ? `${path.relative(src, p)}:${i + 1}: ${l.trim()}` : null).filter(Boolean))

test('found the source files', () => { assert.ok(files.length > 60, `${files.length} files`) })

test('no Accessor .watch("prop", ...): use reactiveUtils.watch(() => obj.prop, ...)', () => {
  assert.deepEqual(hits(/\.watch\(\s*['"`]/), [])
})

test('no esri/widgets imports: use the Maps SDK components', () => {
  assert.deepEqual(hits(/['"]esri\/widgets\//), [])
})

test('no esri/geometry/projection or geometryEngine: use geometry operators', () => {
  assert.deepEqual(hits(/esri\/geometry\/(projection|geometryEngine)/), [])
})

test('projectOperator uses the 5.2 names (projectExecute, projectIsLoaded, projectLoad)', () => {
  assert.deepEqual(hits(/projectOperator\.(execute|executeMany)\(/), [])
  const addLayer = code(path.join(src, 'runtime/components/add-layer.tsx'))
  assert.match(addLayer, /projectOperator\.projectExecute/)
})

test('no view.popup properties or highlightOptions', () => {
  assert.deepEqual(hits(/view\??\.popup\??\.|highlightOptions/), [])
})

test('no __esri types in widget code', () => {
  assert.deepEqual(hits(/__esri\./), [])
})

test('scale range panel prefers the native arcgis-slider-scale-range', () => {
  const s = code(path.join(src, 'runtime/components/visibility-range-slider.tsx'))
  assert.match(s, /'arcgis-slider-scale-range'/)
  // Same rule as the component, without loading React: the native tag when it is registered.
  const m = s.match(/export const scaleRangeSliderTag = [^\n]*\): string =>\s*([^\n]*)\n/)
  assert.ok(m, 'scaleRangeSliderTag found')
  const pick = new Function('registry', `return ${m[1]}`)
  assert.equal(pick({ get: (n) => (n === 'arcgis-slider-scale-range' ? class {} : undefined) }), 'arcgis-slider-scale-range')
  assert.equal(pick({ get: () => undefined }), 'arcgis-scale-range-slider')
  assert.equal(pick(null), 'arcgis-scale-range-slider')
})

test('Knowledge Graph tables get the table actions, and the handle is removed', () => {
  const w = code(path.join(src, 'runtime/widget.tsx'))
  assert.match(w, /knowledgeGraphOptions\s*=\s*\{\s*listItemCreatedFunction: this\.defineLayerListActionsGenerator\(true\)/)
  assert.match(w, /reactiveUtils\.on\(\s*\(\) => layerList\.tableList,\s*'trigger-action'/)
  assert.match(w, /destroyLayerList\(\) \{\s*this\.knowledgeGraphTableActionHandle\?\.remove\(\)/)
})

test('a map widget without a view never gets a listener call on a null view', () => {
  const w = code(path.join(src, 'runtime/widget.tsx'))
  const body = w.slice(w.indexOf('onActiveViewChange = '), w.indexOf('onDataSourceCreated = '))
  const guard = body.indexOf('if (!useMapWidget || !(jimuMapView && jimuMapView.view))')
  const listen = body.indexOf('jimuMapView.addJimuLayerViewCreatedListener')
  assert.ok(guard > 0 && listen > guard, 'the guard returns before the listener is added')
})
