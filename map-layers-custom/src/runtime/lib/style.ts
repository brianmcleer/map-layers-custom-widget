import { type IMThemeVariables, css, type SerializedStyles } from 'jimu-core'
import type { IMConfig } from '../../config'

export function getStyle(theme: IMThemeVariables, widgetConfig: IMConfig): SerializedStyles {
  return css`
    overflow: auto;
    .widget-layerlist {
      width: 100%;
      height: 100%;
      min-height: 32px;
      overflow-x: hidden;

      // Drag handler popper text
      --calcite-dropdown-item-text-color: var(--sys-color-surface-overlay-text);
      --calcite-dropdown-group-title-text-color: var(--sys-color-surface-overlay-text);
      --calcite-dropdown-item-background-color-hover: rgba(0, 0, 0, 0.2);
      --calcite-dropdown-item-text-color-press: var(--sys-color-surface-overlay-text);

      // Action hover text color, it should stay the same
      --calcite-color-text-1: var(--sys-color-action-text);
      // Action hover bg opacity
      --calcite-color-transparent-hover: rgba(0, 0, 0, 0.2);

      --calcite-list-background-color-hover: rgba(0, 0, 0, 0.2);

      // Action elements color
      --calcite-color-text-3: var(--sys-color-action-text);
      // ListItem color
      --calcite-list-label-text-color: var(--sys-color-surface-paper-text);
      // Action button color
      --calcite-action-text-color: var(--sys-color-action-text);
      --calcite-font-family: ${theme.sys.typography.body.fontFamily};

      // Let the Paper component decide the color
      --calcite-list-background-color: transparent;

      // Element and class rules for the list rows (calcite-flow, calcite-action,
      // calcite-list-item, .esri-layer-list__*, .esri-legend__*) live in
      // lib/list-components.ts: the list components draw inside a shadow root, which
      // rules written here cannot reach. Custom properties above still inherit.

      .table-list-divider {
        border-block-start: 1px solid var(--sys-color-divider-secondary);
        font-size: var(--calcite-font-size-0);
        font-weight: 500;
        padding: 20px 12px;
        height: 28px;
      }

      .map-layers-collapsible-region {
        transition: opacity 0.15s ease;
      }

      .map-layers-header {
        gap: 4px;
      }
    }
  `
}
