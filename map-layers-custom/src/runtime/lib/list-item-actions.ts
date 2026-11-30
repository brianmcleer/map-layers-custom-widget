/*
  Builds the action sections a list row hands to the Maps SDK list components
  (<arcgis-layer-list>, <arcgis-table-list>).

  Pure on purpose (no Experience Builder or SDK imports) so tests/list-actions.test.cjs
  can run it under node. The components draw a row button from the Calcite `icon` name;
  an action without one renders as a blank button, which is how the options (three dot)
  button went missing in 1.51.0.
*/

export interface ListActionSource {
  id: string
  title: string
  className?: string
  iconName?: string | null
  group: number
  isValid: (listItem: any, isTableList: boolean) => boolean
}

export interface ListActionItem {
  id: string
  title: string
  icon?: string
  className?: string
}

export interface ActionGroups {
  [groupIndex: string]: ListActionItem[]
}

/** Every action valid for this row, keyed by its group number. */
export function collectActionGroups (listItem: any, isTableList: boolean, actions: ListActionSource[]): ActionGroups {
  const groups: ActionGroups = {}
  actions.forEach((actionObj) => {
    if (!actionObj.isValid(listItem, isTableList)) return
    const key = String(actionObj.group)
    if (!groups[key]) groups[key] = []
    groups[key].push({
      id: actionObj.id,
      title: actionObj.title,
      icon: actionObj.iconName || undefined,
      className: actionObj.className
    })
  })
  return groups
}

/**
 * Decides between the row's own buttons and the options (three dot) button.
 * With data actions off, at most one native action and none of the actions that need
 * the menu, the options button is dropped and the native action shows on the row.
 * Otherwise only the options button stays; it opens the widget's own menu.
 */
export function filterActionGroupsByOptionAction (groups: ActionGroups, dataActionEnabled: boolean, optionIndex: number, menuOnlyIndexes: number[]): ActionGroups {
  const optionKey = String(optionIndex)
  const nativeActionCount = Object.keys(groups).length - 1
  if (!dataActionEnabled && nativeActionCount <= 1 && !menuOnlyIndexes.some(index => !!groups[String(index)])) {
    const rest: ActionGroups = {}
    Object.keys(groups).forEach((key) => { if (key !== optionKey) rest[key] = groups[key] })
    return rest
  }
  if (!groups[optionKey]) return groups
  return { [optionKey]: groups[optionKey] }
}

/** The groups as sections in group order, empty ones left out. */
export function sortedActionSections (groups: ActionGroups): ListActionItem[][] {
  return Object.keys(groups)
    .sort((a, b) => Number(a) - Number(b))
    .map(key => groups[key])
    .filter(section => !!section && section.length > 0)
}
