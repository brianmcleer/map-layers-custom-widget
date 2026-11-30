import type { Widget } from '../widget'

export default class Action {
  id: string = 'id'
  title: string = 'title'
  className: string = 'esri-icon'
  // Calcite icon name. The list components need it: class-based esri-icon fonts do not render inside their shadow root.
  iconName?: string = null
  group: number = 0
  widget: Widget = null
  icon?: any = null

  useMapWidget (): boolean {
    return this.widget.props.config.useMapWidget
  }

  isValid = (layerItem: any, isTableList: boolean = false): boolean => false
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  execute = (layerItem: any): void | any => {}
}
