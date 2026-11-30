/*
  visibility-history.ts  -  the Undo button's memory.

  A change that switches many layers at once (turn all on or off, reset, a preset or
  saved view, Solo) records what every layer and sublayer looked like just before it.
  Undo puts that back. One stack per widget, newest last, ten deep. Pure, no Experience
  Builder or SDK imports, so tests/visibility-history.test.cjs runs it in plain Node.

  A snapshot holds the layer objects themselves, not ids: map service sublayers share
  ids across services, and a layer removed from the map since is simply skipped.
*/

export interface VisibilityEntry {
  layer: any
  visible: boolean
}

export interface VisibilitySnapshot {
  /** What the user did, shown on the Undo button ("Turn off all layers", a view name). */
  label: string
  entries: VisibilityEntry[]
}

export const UNDO_DEPTH = 10

const toArr = (c: any): any[] => {
  if (!c) return []
  if (typeof c.toArray === 'function') return c.toArray()
  return Array.isArray(c) ? c : []
}

/** Every layer in the collection, and every sublayer under each, with its visible flag. */
export function captureVisibility (allLayers: any, label: string): VisibilitySnapshot {
  const entries: VisibilityEntry[] = []
  const seen = new Set<any>()
  const walk = (layer: any) => {
    if (!layer || seen.has(layer)) return
    seen.add(layer)
    if (typeof layer.visible === 'boolean') entries.push({ layer, visible: layer.visible })
    toArr(layer.sublayers).forEach(walk)
  }
  toArr(allLayers).forEach(walk)
  return { label, entries }
}

/** True when any layer in the snapshot no longer has the visibility it was captured with. */
export function hasChanged (snapshot: VisibilitySnapshot): boolean {
  return snapshot.entries.some((e) => !e.layer.destroyed && e.layer.visible !== e.visible)
}

/** Puts every surviving layer back. Returns how many were switched. */
export function restoreVisibility (snapshot: VisibilitySnapshot): number {
  let changed = 0
  // Off first, then on, so a pick-one group never sees two layers on at once.
  const apply = (want: boolean) => {
    snapshot.entries.forEach((e) => {
      if (e.visible !== want || e.layer.destroyed) return
      try {
        if (e.layer.visible !== e.visible) { e.layer.visible = e.visible; changed += 1 }
      } catch (err) { /* a layer that cannot be switched is skipped */ }
    })
  }
  apply(false)
  apply(true)
  return changed
}

const stacks = new Map<string, VisibilitySnapshot[]>()
const listeners = new Set<(widgetId: string) => void>()
const notify = (widgetId: string) => { listeners.forEach((fn) => { try { fn(widgetId) } catch (e) { /* noop */ } }) }

export function pushUndo (widgetId: string, snapshot: VisibilitySnapshot): void {
  if (!widgetId || !snapshot || snapshot.entries.length === 0) return
  const stack = stacks.get(widgetId) || []
  stack.push(snapshot)
  while (stack.length > UNDO_DEPTH) stack.shift()
  stacks.set(widgetId, stack)
  notify(widgetId)
}

/** The label of the change Undo would reverse, or null when there is nothing to undo. */
export function peekUndo (widgetId: string): string | null {
  const stack = stacks.get(widgetId)
  return stack && stack.length > 0 ? stack[stack.length - 1].label : null
}

export function popUndo (widgetId: string): VisibilitySnapshot | null {
  const stack = stacks.get(widgetId)
  if (!stack || stack.length === 0) return null
  const snapshot = stack.pop()
  notify(widgetId)
  return snapshot
}

export function clearUndo (widgetId: string): void {
  if (!stacks.has(widgetId)) return
  stacks.delete(widgetId)
  notify(widgetId)
}

export function subscribeUndo (fn: (widgetId: string) => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/**
 * Runs a change that finishes before it returns and records it for Undo, but only when
 * it switched something. For a change that keeps working after it returns (a saved
 * view re-applies itself while the list redraws), capture and push before starting.
 */
export function recordUndo (widgetId: string, allLayers: any, label: string, change: () => void): void {
  let snapshot: VisibilitySnapshot | null = null
  try { snapshot = captureVisibility(allLayers, label) } catch (e) { snapshot = null }
  change()
  if (snapshot && hasChanged(snapshot)) pushUndo(widgetId, snapshot)
}
