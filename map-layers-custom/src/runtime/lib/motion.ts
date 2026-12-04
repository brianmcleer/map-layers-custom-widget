/*
  motion.ts  -  whether the person has asked their system for less motion.

  Pure (the window is passed in) so tests/motion.test.cjs runs it in plain Node. Used by the
  Flash action, which blinks a layer on the map; the row highlight in lib/layer-bridge.ts
  has its own check.
*/

export function prefersReducedMotion (win: any): boolean {
  try {
    return !!(win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches)
  } catch (e) {
    return false
  }
}
