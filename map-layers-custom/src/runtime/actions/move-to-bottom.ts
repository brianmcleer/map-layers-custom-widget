import Action from './action'
import type { Widget } from '../widget'
import { ACTION_INDEXES } from './constants'
import { reorderLayerItem } from './reorder-utils'

// Moves a layer to the bottom row of its group in the layer list.
export default class MoveToBottom extends Action {
  constructor (widget: Widget, title: string) {
    super()
    this.id = 'move-to-bottom'
    this.title = title
    this.className = 'esri-icon-down-arrow'
    // Calcite icon: the list component draws in a shadow root, where the esri-icon font classes do nothing.
    this.iconName = 'chevrons-down'
    this.group = ACTION_INDEXES.MoveBottom
    this.widget = widget
  }

  isValid = (layerItem, isTableList): boolean => {
    if (isTableList) return false
    if (!this.useMapWidget() || !this.widget.props.config.extraLayerTools || this.widget.props.config.toolMove === false) return false
    return !!(layerItem && layerItem.layer)
  }

  execute = (layerItem): void => {
    const w: any = this.widget
    const view = w.viewFromMapWidget || w.jmvFromMap?.view
    const layerList = w.layerListRef?.current
    // Only promote (bypass the customize whitelist) when the layer is actually
    // being lifted OUT of a group. Reordering a top-level layer or group must
    // not promote it, or hidden layers would reappear on a simple move.
    try {
      const insideGroup = !!(layerItem?.parent?.layer?.layers)
      if (insideGroup && layerItem?.layer?.id != null) {
        (w._promotedLayerIds || (w._promotedLayerIds = new Set())).add(layerItem.layer.id)
      }
    } catch (e) { /* noop */ }
    reorderLayerItem(view, layerList, layerItem, 'bottom')
  }
}
