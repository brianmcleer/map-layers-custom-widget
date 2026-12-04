/*
  Add Data labels come from the translation file, acronyms included, so a language can
  spell them its own way (src/runtime/components/add-layer.tsx).

    node --test tests/*.cjs          (from the widget folder)
*/
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const src = fs.readFileSync(path.join(root, 'src/runtime/components/add-layer.tsx'), 'utf8')
const tr = fs.readFileSync(path.join(root, 'src/runtime/translations/default.ts'), 'utf8')

test('every Add Data URL type label is a translation key', () => {
  const block = src.slice(src.indexOf('const URL_TYPES'), src.indexOf(']', src.indexOf('const URL_TYPES')))
  assert.doesNotMatch(block, /label: '/, 'no literal labels')
  const keys = [...block.matchAll(/__t\("(\w+)"\)/g)].map(m => m[1])
  assert.ok(keys.length >= 8, `${keys.length} labels`)
  keys.forEach((k) => assert.match(tr, new RegExp(`^\\s*${k}:`, 'm'), `${k} is in default.ts`))
})

test('the URL tab title is a translation key', () => {
  assert.doesNotMatch(src, /<Tab id='url' title='/)
  assert.match(src, /<Tab id='url' title=\{translate\('urlTab'\)\}>/)
  assert.match(tr, /^\s*urlTab: 'URL',/m)
})
