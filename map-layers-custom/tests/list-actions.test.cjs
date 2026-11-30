/*
  Row buttons on the layer and table lists (src/runtime/lib/list-item-actions.ts and
  the action classes in src/runtime/actions).

  The Maps SDK list components draw a row button from its Calcite `icon` name. In
  1.51.0 the actions only carried the old esri-icon class, so the options (three dot)
  button rendered blank and the layer menu could not be opened. These tests fail if
  that can happen again.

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
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: () => ({}), Object, Array, String, Number }, { filename: rel })
  return mod.exports
}

const lia = loadTs('src/runtime/lib/list-item-actions.ts')

const OPTION = 100
const MENU_ONLY = [1, 3, 2, 4, 6]
const action = (id, group, iconName, valid = true) => ({ id, title: id, className: 'esri-icon-x', iconName, group, isValid: () => valid })
const ACTIONS = [
  action('goto', 0, 'zoom-out-fixed'),
  action('label', 1, 'label'),
  action('information', 5, 'information'),
  action('table-only', 7, 'trash', false),
  action('option-action', OPTION, 'ellipsis')
]

test('collectActionGroups: valid actions only, each with its Calcite icon', () => {
  const groups = lia.collectActionGroups({}, false, ACTIONS)
  assert.deepEqual(Object.keys(groups).sort(), ['0', '1', '100', '5'])
  assert.deepEqual(plain(groups['100']), [{ id: 'option-action', title: 'option-action', icon: 'ellipsis', className: 'esri-icon-x' }])
  Object.values(groups).forEach((section) => section.forEach((item) => assert.ok(item.icon, `${item.id} has an icon`)))
})

test('options button: the only row button whenever the menu is needed', () => {
  const groups = lia.collectActionGroups({}, false, ACTIONS)
  const withDataActions = lia.sortedActionSections(lia.filterActionGroupsByOptionAction(groups, true, OPTION, MENU_ONLY))
  assert.equal(withDataActions.length, 1)
  assert.equal(withDataActions[0][0].id, 'option-action')
  assert.equal(withDataActions[0][0].icon, 'ellipsis', 'the three dots need a Calcite icon to be visible')

  // Data actions off, but a menu-only action (label) is present: still the options button.
  const menuNeeded = lia.sortedActionSections(lia.filterActionGroupsByOptionAction(lia.collectActionGroups({}, false, ACTIONS), false, OPTION, MENU_ONLY))
  assert.deepEqual(menuNeeded.map(s => s[0].id), ['option-action'])
})

test('options button: dropped for a single native action with data actions off', () => {
  const one = [action('goto', 0, 'zoom-out-fixed'), action('option-action', OPTION, 'ellipsis')]
  const sections = lia.sortedActionSections(lia.filterActionGroupsByOptionAction(lia.collectActionGroups({}, false, one), false, OPTION, MENU_ONLY))
  assert.deepEqual(sections.map(s => s[0].id), ['goto'])
  assert.equal(sections[0][0].icon, 'zoom-out-fixed', 'a native row button needs its icon too')
})

test('sortedActionSections: group order, empty sections left out', () => {
  const sections = lia.sortedActionSections({ 100: [{ id: 'o', title: 'o' }], 5: [{ id: 'i', title: 'i' }], 0: [{ id: 'g', title: 'g' }], 3: [] })
  assert.deepEqual(sections.map(s => s[0].id), ['g', 'i', 'o'])
})

test('every action class sets a Calcite iconName', () => {
  const dir = path.join(root, 'src/runtime/actions')
  const skip = new Set(['action.ts', 'index.ts', 'constants.ts', 'reorder-utils.ts'])
  const files = fs.readdirSync(dir).filter(f => /\.tsx?$/.test(f) && !skip.has(f))
  assert.ok(files.length >= 20, 'found the action files')
  files.forEach((f) => {
    const src = fs.readFileSync(path.join(dir, f), 'utf8')
    if (!/extends Action\b/.test(src)) return
    assert.match(src, /this\.iconName\s*=\s*'[a-z0-9-]+'/, `${f} sets this.iconName`)
  })
  const option = fs.readFileSync(path.join(dir, 'option-action.ts'), 'utf8')
  assert.match(option, /this\.iconName\s*=\s*'ellipsis'/, 'the options button is the three dots')
})

test('the list item callback goes through list-item-actions', () => {
  const widget = fs.readFileSync(path.join(root, 'src/runtime/widget.tsx'), 'utf8')
  assert.match(widget, /collectActionGroups\(listItem, isTableList, this\.layerListActions\)/)
  assert.match(widget, /sortedActionSections\(actionGroups\)/)
  const base = fs.readFileSync(path.join(root, 'src/runtime/actions/action.ts'), 'utf8')
  assert.match(base, /iconName\?: string/)
})
