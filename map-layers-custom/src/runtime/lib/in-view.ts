/*
  in-view.ts  -  "Show layers in view only".

  Asks each layer in the list how many of its features fall inside the map's current
  extent, a few layers at a time, and tells the list filter which rows to keep. Pure:
  the caller supplies the count function per layer (the SDK query), so
  tests/in-view.test.cjs runs this in plain Node.

  Rules:
    - a layer that answers 0 is hidden
    - a layer that cannot be asked (tiles, imagery, WMS), was not asked (past the
      cap) or failed stays in the list: unknown is never treated as empty
    - a group stays when anything under it stays
*/

export type CountFn = () => Promise<number>

export interface InViewTarget {
  layer: any
  count: CountFn
}

export interface InViewResult {
  /** Feature count per layer asked; null when the request failed. Layers not asked are absent. */
  counts: Map<any, number | null>
  asked: number
  /** Layers that could be asked but were past the cap. */
  skipped: number
}

const kidsOf = (item: any): any[] => {
  const c = item?.children
  if (!c) return []
  if (typeof c.toArray === 'function') return c.toArray()
  return Array.isArray(c) ? c : []
}

/** The rows that can be asked: leaf items, not hidden, whose layer the caller can count. */
export function collectTargets (items: any, makeCount: (layer: any) => CountFn | null): InViewTarget[] {
  const out: InViewTarget[] = []
  const seen = new Set<any>()
  const walk = (list: any[]) => {
    list.forEach((item: any) => {
      if (!item || item.hidden) return
      const kids = kidsOf(item)
      if (kids.length > 0) { walk(kids); return }
      const layer = item.layer
      if (!layer || seen.has(layer) || layer.listMode === 'hide') return
      const count = makeCount(layer)
      if (!count) return
      seen.add(layer)
      out.push({ layer, count })
    })
  }
  walk(typeof items?.toArray === 'function' ? items.toArray() : (Array.isArray(items) ? items : []))
  return out
}

/** Runs the counts, at most `concurrency` at once and `max` in all. Stops early when cancelled. */
export async function countInView (targets: InViewTarget[], opts: { concurrency?: number, max?: number, isCancelled?: () => boolean } = {}): Promise<InViewResult> {
  const concurrency = Math.max(1, opts.concurrency || 4)
  const max = opts.max != null ? Math.max(0, opts.max) : targets.length
  const todo = targets.slice(0, max)
  const counts = new Map<any, number | null>()
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < todo.length) {
      if (opts.isCancelled && opts.isCancelled()) return
      const target = todo[next]
      next += 1
      try {
        const n = await target.count()
        counts.set(target.layer, typeof n === 'number' && isFinite(n) ? n : null)
      } catch (e) {
        counts.set(target.layer, null)
      }
    }
  }
  const workers: Array<Promise<void>> = []
  for (let i = 0; i < Math.min(concurrency, todo.length); i++) workers.push(worker())
  await Promise.all(workers)
  return { counts, asked: counts.size, skipped: targets.length - todo.length }
}

/** Whether a list row stays while the filter is on. */
export function keepInView (item: any, counts: Map<any, number | null>): boolean {
  if (!item) return true
  const kids = kidsOf(item)
  if (kids.length > 0) return kids.some((k: any) => keepInView(k, counts))
  const layer = item.layer
  if (!layer || !counts.has(layer)) return true
  return counts.get(layer) !== 0
}

/** How many of the asked layers have something in view. */
export function inViewTotal (counts: Map<any, number | null>): number {
  let n = 0
  counts.forEach((v) => { if (typeof v === 'number' && v > 0) n += 1 })
  return n
}
