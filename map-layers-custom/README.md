# Map Layers Custom (ArcGIS Experience Builder widget)

A customized version of Esri's Map Layers widget for ArcGIS Experience Builder. It keeps everything the stock widget does and adds layer management, data tools, and quality-of-life features for municipal GIS workflows.

## Features

- Auto-include new sub-layers. Designate a parent group so layers added to it later appear automatically in deployed apps, with no whitelist edits or redeploy.
- Pick one layer per group (radio buttons). Choose group layers that allow only one layer on at a time; with tick boxes on, those layers show round buttons.
- Expand layers by attribute value. Pick a field for a feature layer or map service sublayer and users get its values as tick boxes under the layer: untick a category to hide those features, with optional counts. One layer stays one layer; no layer views per category.
- Copy link to these layers. A batch option that copies a page address opening the app with the same layers on.
- Export layer list (CSV). A batch option that saves every layer, group and sublayer with its state and URL.
- Layer health check. Services behind the list are checked on a timer; a layer whose service does not answer is marked in the list and reported to telemetry.
- Broken layer reports. A layer that fails to load (not authorized, not found, server error, timed out), fails to draw, or names a sublayer its service no longer has is reported once per page load, at any group depth. On by default.
- Imagery nearby. Aerial and satellite sources from the OpenStreetMap Editor Layer Index that cover the current view, added under your layers.
- Clean layer names, favorites with a favorites-only filter, and a Zoom until visible tool for greyed-out layers.
- Layer names in the app language: translated live when the locale changes (?locale=, browser, ArcGIS profile, Language Switcher), from your own translations, the shared exb-i18n-kit memory, or an optional LibreTranslate server. Display only; the web map is untouched.
- Layer focus (isolate). Show only the chosen layer or service sub-layer and hide everything else, with a clear exit. Works on real layers and on map-service sub-layers.
- Live visible-layer count badge.
- Collapsible layer list with an optional start-collapsed state.
- Add data. A tabbed panel for adding a layer by URL (ArcGIS service, vector tile, WMS, WMTS, GeoJSON, CSV, KML) or by local file (GeoJSON, CSV, KML, and zipped shapefile).
- Master opacity. A popover slider that sets opacity across all layers at once.
- Basemap switcher using your organization's basemaps.
- Legend panel.
- Saved views, with export and import to JSON, plus builder-authored preset views that every user sees.
- Enhanced search and filtering, including a match count that includes service sub-layers, a visible-only filter, and optional matching on layer descriptions and tags.
- Batch tools: turn all on or off, reset visibility, zoom to visible, export the map image, and expand or collapse all.
- Undo for changes that switch many layers at once (turn all on or off, reset, a preset or saved view, Solo), ten steps back.
- Favorites and saved views can follow signed-in users to other computers (optional, needs a hosted table on your portal; see CHANGELOG 1.54.0).
- Show layers in view only: lists the layers that have features in the current map extent, with the count after each name.
- Per-layer tools: flash, copy URL, refresh, layer details, move to top or bottom, and move out of group, each individually toggleable.
- In-widget help guide: a Help button in the header opens a short, searchable, plain-language guide that only describes the features the builder has turned on, plus a dismissable first-run hint. Same look and wording as the other GIS Division widgets.

## Requirements

- ArcGIS Experience Builder Developer Edition 1.22 (Maps SDK for JavaScript 5.2). Releases up to 1.54.0 were built on 1.19 through 1.21; this one uses Maps SDK 5.2 names and falls back where an older SDK lacks them, but it is built and checked on 1.22.
- Experience Builder 1.18 and earlier run React 18 and are not supported.

## Install

1. Download the release zip and extract it.
2. Copy the `map-layers-custom` folder into your Experience Builder client extensions folder so that `manifest.json` sits directly inside:

   ```
   client/your-extensions/widgets/map-layers-custom/manifest.json
   ```

   Do not nest it a second level deep (for example `widgets/map-layers-custom/map-layers-custom/`). A second-level nest is the usual reason a widget does not register.
3. From the `client` folder, run `npm install`. Experience Builder installs this widget's dependencies automatically from its `package.json`, so there are no per-dependency commands to run.
4. Start or restart the client (`npm start`), then hard-refresh the builder (Ctrl+Shift+R).

The widget then appears in the builder's widget panel as "Map Layers Custom."

## Layer list bridge (for other widgets)

From 1.50.0 the widget publishes a small browser-side bridge so another widget in the same page can work through the list instead of switching map layers behind its back. Mappy uses it to turn layers on and off, open groups, and flash the row it changed. The contract lives in `src/runtime/lib/layer-bridge.ts`:

- `window.__exbLayerLists[<widget id>]`: `items()` (rows as the list shows them, top first), `setVisible(layer, on)`, `reveal(layer)`, `presets()`, `applyPreset(idOrName)`, `favorites()`, plus `ready`, `view`, `mapWidgetId`, `element`, `label`.
- `window` event `exb-layer-list-change` (detail `{ widgetId }`) when the list registers, finishes building or unmounts.

It has no effect unless another widget calls it.

## Usage telemetry

This widget records anonymous usage counts and errors so the GIS Division can see which widgets and versions are in use and which errors users hit. It records the app id and title, widget name and version, the action name, a truncated error message, the site host name and browser family. Layer on and off clicks are recorded with the layer name and its group path, at any depth (for example `Utilities > Water > Water Mains`; switch off with "Record layer on and off clicks" in Enhanced options). Broken layers are recorded with the same path and a short reason such as "not found (HTTP 404)", never the raw error message (switch off with "Report layers that fail to load or draw"). Each open page also sends a short layer status every few minutes while it is visible: how many layers are drawing, how many services are down or layers broken, and the names of the layers drawing (off with the layer clicks switch). It never records usernames, coordinates, addresses, attribute values or URLs with query strings. Where the data goes: on page load the widget asks the app's portal for a public item tagged `exb-beacon-sink` and posts to that table. If your portal has no such item, nothing is sent anywhere. To turn it off for an app, set `"telemetry": false` in the widget's config, or users can enable Do Not Track in their browser. The shared module is `src/shared/beacon.ts`.

## Troubleshooting: `map-layers-custom is duplicated`

This means the widget name is registered more than once, so a second copy is present somewhere in the install. Replacing just one folder does not fix it. Check, in order:

1. A nested folder: `widgets/map-layers-custom/map-layers-custom/`. The manifest must sit directly inside the widget folder, not a second level deep.
2. A leftover folder from an earlier build or version, including any `-copy` folder or a folder under a previous name.
3. A stale compiled build in `client/dist/widgets`. Stop the client, delete the matching folder under `dist/widgets` (or run a clean build), then start again. This is common after moving a widget between EB versions.

If removing one copy makes the widget disappear from the Entrypoint list entirely, the copy that remains is nested too deep. Move it so the manifest is directly inside the widget folder.

## Visual Studio (EB 1.21 and later)

Webpack (`npm start` in `client`) is the only type authority. Visual Studio's Error List is a separate, IDE-only analysis, and on EB 1.21 and later (pnpm) it cannot read `client\node_modules`, which shows up as `IDE1100 Access to the path ... is denied` plus a flood of jimu-core errors. This widget ships a self-contained `tsconfig.json` (no `paths`, `jsx: "react-jsx"` with `jsxImportSource: "@emotion/react"` to match the client, `noEmit`) and three type-only shim files so the Error List reads zero without touching the build:

- `src/exb-editor-shims.d.ts` is the shared editor master copied from the widget family. Do not edit it; copy a newer master in when the family updates it.
- `src/typings.d.ts` holds the declarations this widget needs on top of the master (extra jimu members, named icon exports, `reactiveUtils`, `shpjs`).
- `src/vendor-shims.d.ts` declares the `arcgis-map-components` side-effect import.

Open the widget folder on its own (`File > Open > Folder`), not `client`. To verify from a terminal opened in the widget folder (Command Prompt or PowerShell, regular user): `npx tsc -p .` should report 0 errors (add `--ignoreDeprecations 6.0` with TypeScript 6). If the Error List still shows jimu-core files, close Visual Studio, delete the widget's `.vs` folder, and reopen.

## Tests

`tests/` holds Node tests that run without Experience Builder (Command Prompt or PowerShell, regular user, from the widget folder):

```
node --test tests/*.cjs
```

They cover the pure helpers in `src/runtime/lib`, the Maps SDK rules from the Esri check (no Accessor `.watch()`, 5.2 operator names, the native scale range slider), and the help guide: every help string resolves, that feature gating hides the text for switched-off features, that the writing rules hold (no em dashes, no jargon, control names spelled as the interface spells them), and that the files copied from the widget family are still byte-identical to the masters.

## Feedback

Questions and issues are welcome on the Esri Community Experience Builder Custom Widgets board (https://community.esri.com/t5/experience-builder-custom-widgets/map-layers-custom/ba-p/1707477), or as a GitHub issue on this repository.

## Credits and license

This widget is a derivative work based on Esri's ArcGIS Experience Builder "Map Layers" widget (by Esri R&D Center Beijing), which Esri publishes under the Apache License, Version 2.0. It has been modified and extended by the City of Grand Junction, CO.

Licensed under Apache-2.0. See [LICENSE](LICENSE) for the full terms and [NOTICE](NOTICE) for attribution. Original work copyright Esri; modifications copyright City of Grand Junction, CO. This software is free to use, modify, and redistribute under those terms.

## Localization verification

The October 2026 i18n pass connects local UI helpers, messages and metadata to the app locale and uses the app locale for date/number formatting. Existing units, currencies and configured format options are preserved. Translation files use Esri wording, shared memory and English fallbacks; machine translations still need language review. Catalog coverage is separate from UI coverage. Changes were checked with the widget’s Experience Builder webpack build and compared against its existing TypeScript diagnostics. Test runtime, settings, accessibility text and locale switching in your target languages.
