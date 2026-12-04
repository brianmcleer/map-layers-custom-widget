/*
  Reduced motion (src/runtime/lib/motion.ts) and its use in the Flash action.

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
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: () => ({}) }, { filename: rel })
  return mod.exports
}

const { prefersReducedMotion } = loadTs('src/runtime/lib/motion.ts')
const win = (matches) => ({ matchMedia: (q) => ({ matches: q === '(prefers-reduced-motion: reduce)' && matches }) })

test('prefersReducedMotion reads the media query and never throws', () => {
  assert.equal(prefersReducedMotion(win(true)), true)
  assert.equal(prefersReducedMotion(win(false)), false)
  assert.equal(prefersReducedMotion(null), false)
  assert.equal(prefersReducedMotion({}), false)
  assert.equal(prefersReducedMotion({ matchMedia: () => { throw new Error('blocked') } }), false)
})

test('Flash turns the layer on and stops before blinking when motion is reduced', () => {
  const s = fs.readFileSync(path.join(root, 'src/runtime/actions/flash.ts'), 'utf8')
  const on = s.indexOf('layer.visible = true')
  const stop = s.indexOf('if (prefersReducedMotion(')
  const blink = s.indexOf('const tick = ')
  assert.ok(on > 0 && stop > on && blink > stop, 'on, then the reduced-motion return, then the blink')
})
