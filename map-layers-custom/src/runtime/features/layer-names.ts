/*
  layer-names.ts  -  the name each list row shows: cleaned, translated, and marked
  (favorite star, in-view count, service note).

  Moved out of widget.tsx in 1.53.0, code unchanged. Each function takes the widget
  instance (w); the widget keeps a one-line method of the same name that calls in here.
*/
import { DEFAULT_MEMORY_URL, loadMemory, machineTranslate, memoryLocale, translateName } from '../lib/layer-name-i18n'
import { cleanTitle, decorateTitle } from '../lib/display-title'
import { isFavorite } from '../lib/favorites'

// ==================== List titles (clean names, favorite star, health note) ====================

// The name shown for a layer: the web map title, cleaned when the builder asked for it.
// The layer's own title is never changed.
export function displayTitle (w: any, layer: any): string {
    const config: any = w.props.config || {}
    const original = String(layer?.title ?? '')
    const cleaned = cleanTitle(original, {
        clean: !!config.cleanLayerNames,
        prefix: config.cleanNamePrefix || '',
        titleCase: !!config.cleanNameTitleCase
    })
    if (!config.translateLayerNames) return cleaned
    // The web map name first (exact match), then the cleaned one.
    const opts = w.nameOptions()
    const locale = w.appLocale()
    const byOriginal = translateName(original, locale, opts, w._nameMemory || undefined)
    if (byOriginal !== original) return byOriginal
    return translateName(cleaned, locale, opts, w._nameMemory || undefined)
}

export function nameOptions (w: any) {
    const config: any = w.props.config || {}
    const plain = (v: any) => (v && typeof v.asMutable === 'function' ? v.asMutable({ deep: true }) : v)
    return {
        overrides: plain(config.layerNameOverrides) || {},
        keep: plain(config.layerNameKeep) || [],
        useMemory: config.layerNamesFromMemory !== false,
        memoryUrl: config.layerNameMemoryUrl || DEFAULT_MEMORY_URL,
        mtUrl: config.layerNameMtUrl || '',
        mtApiKey: config.layerNameMtKey || ''
    }
}

// Every web map title in the list (and its cleaned form), for the machine-translation fallback.
export function listTitles (w: any): string[] {
    const out: string[] = []
    const list: any = w.layerListRef && w.layerListRef.current
    if (!list || !list.operationalItems) return out
    const config: any = w.props.config || {}
    const walk = (items: any) => {
        const arr = items.toArray ? items.toArray() : items
        for (const item of arr) {
            const t = String(item?.layer?.title ?? '')
            if (t) out.push(cleanTitle(t, { clean: !!config.cleanLayerNames, prefix: config.cleanNamePrefix || '', titleCase: !!config.cleanNameTitleCase }))
            if (item?.children && item.children.length > 0) walk(item.children)
        }
    }
    walk(list.operationalItems)
    return out
}

// Loads what the current locale needs and redraws the list titles. Cheap when nothing changed.
export function syncNameLanguage (w: any) {
    const config: any = w.props.config || {}
    const locale = w.appLocale()
    const opts = w.nameOptions()
    const key = [config.translateLayerNames ? 1 : 0, memoryLocale(locale), opts.useMemory ? opts.memoryUrl : '', opts.mtUrl,
        JSON.stringify(opts.overrides), JSON.stringify(opts.keep)].join('|')
    if (key === w._nameKey) return
    const localeChanged = memoryLocale(locale) !== w._nameLocale
    w._nameKey = key
    w._nameLocale = memoryLocale(locale)
    if (!config.translateLayerNames) { w._nameMemory = null; w.refreshAllTitles(); return }
    if (localeChanged) w._nameMemory = null
    w.refreshAllTitles() // overrides and keep list apply right away
    const seq = ++w._nameSeq
    ;(async () => {
        const memory = opts.useMemory ? await loadMemory(opts.memoryUrl, locale) : null
        if (w._unmounted || seq !== w._nameSeq) return
        w._nameMemory = memory
        w.refreshAllTitles()
        if (opts.mtUrl) {
            const missing = w.listTitles().filter(t => translateName(t, locale, opts, memory || undefined) === t)
            await machineTranslate(missing, locale, opts.mtUrl, opts.mtApiKey)
            if (w._unmounted || seq !== w._nameSeq) return
            w.refreshAllTitles()
        }
    })()
}

// Sets a list item's title from the display name plus its marks. Safe to call often:
// it only writes when the value changes, so the LayerList does not re-render for nothing.
export function refreshItemTitle (w: any, listItem: any) {
    const layer: any = listItem?.layer
    if (!layer) return
    const config: any = w.props.config || {}
    const url = w.healthUrlFor(layer)
    const down = !!config.enableLayerHealth && !!url && w._serviceDown.get(url) === true
    const fav = !!config.enableFavorites && layer.declaredClass !== 'esri.layers.GroupLayer' && isFavorite(w.props.id, layer.id)
    const inViewCount = w._inViewCounts ? w._inViewCounts.get(layer) : undefined
    const next = decorateTitle(w.displayTitle(layer), {
        favorite: fav,
        count: typeof inViewCount === 'number' ? inViewCount : undefined,
        unavailable: down ? w.translate('layerUnavailable') : undefined
    })
    try { if (listItem.title !== next) listItem.title = next } catch (e) { /* title not settable on this item */ }
}

export function refreshAllTitles (w: any) {
    const list: any = w.layerListRef && w.layerListRef.current
    if (!list || !list.operationalItems) return
    const walk = (items: any) => {
        const arr = items.toArray ? items.toArray() : items
        for (const item of arr) {
            if (!item) continue
            w.refreshItemTitle(item)
            if (item.children && item.children.length > 0) walk(item.children)
        }
    }
    walk(list.operationalItems)
}
