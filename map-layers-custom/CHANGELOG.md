# Changelog

Newest first. Every release bumps `manifest.json` and `package.json` together.

## 1.55.0 (2026-12-10)

- Added: **Keep top-level groups open** (`openTopLevelGroups`, under Enhanced options, on by default). The widget has always opened every top-level group when the list loads and whenever a group is switched on or off, whatever "Expand all layers by default" says. Turn the switch off and groups start closed, as in Esri's Map Layers widget (unless "Expand all layers by default" is on), and stay open or closed as the user leaves them. A nested group still opens when it is switched on. Asked for on Esri Community.
- Included in settings export and import.
- Tests: `tests/group-open.test.cjs`.
- Not checked in a running app.

## 1.54.1 (2026-12-04)

Esri check against Experience Builder 1.22 (Maps SDK for JavaScript 5.2). No new features.

- Changed: every Accessor `.watch('prop', ...)` (seven places: category panel, in-view filter, visible-layer count, layer telemetry, group open/close) is now `reactiveUtils.watch(() => obj.prop, ...)`. `watch()` is deprecated in Maps SDK 5.x.
- Changed: the add-layer extent check uses the 5.2 operator names `projectExecute`, `projectIsLoaded` and `projectLoad` (the old `execute`, `isLoaded`, `load` are deprecated in 5.2), with the old names as a fallback on older SDKs.
- Changed: the visibility range panel creates `<arcgis-slider-scale-range>`, the native slider Esri recommends over the wrapped `<arcgis-scale-range-slider>` and uses in its own 1.22 Map Layers widget. Falls back to the wrapped one where the native one is not registered.
- Ported from Esri's 1.22 Map Layers widget: Knowledge Graph tables listed inside a Knowledge Graph layer get the table actions (`knowledgeGraphOptions` plus a listener on the nested table list, removed with the list); the options menu clears its previous content before it reopens so it does not flash; the table list does not build before the map view or data source exists; the table list is cleared with the layer list when the widget has no map or data source.
- Fixed: a map widget that reported no view, or no map widget at all, could reach a call on a null view in `onActiveViewChange`. Now both cases clear the lists and stop, as in Esri's 1.22 widget.
- Fixed: Flash no longer blinks the layer when the system asks for reduced motion; it just turns the layer on. `src/runtime/lib/motion.ts`.
- Fixed: the LibreTranslate API key saved for layer-name translation is no longer written into an exported settings file, and the settings panel now says beside the box that anyone who opens the app can read it.
- Added: `src/vendor-shims.d.ts` declares the `arcgis-map-components` side-effect import, so `npx tsc -p . --ignoreDeprecations 6.0` reports 0 errors (it reported 3 TS2882). Left out of the release zip like the other shims.
- Tests: `tests/sdk-rules.test.cjs` (Maps SDK rules: no Accessor `.watch()`, no `esri/widgets`, 5.2 operator names, no `view.popup` or `highlightOptions`, no `__esri`, native scale slider, Knowledge Graph wiring, the null-view guard), `tests/motion.test.cjs`, `tests/settings-xml.test.cjs`, `tests/add-layer-labels.test.cjs`. 81 tests.
- Changed: the Add Data "URL" tab title and the "WMS" and "WMTS" type labels come from the translation file like the rest of the panel (`urlTab`, `wmsService`, `wmtsService`). `tests/add-layer-labels.test.cjs`.
- Docs: README requirements name Experience Builder 1.22; the Visual Studio section matches the tsconfig (`react-jsx`) and lists the new shim.
- Not checked in a running app.

## 1.54.0 (2026-11-30)

- Added: **favorites and saved views follow signed-in users** (`roamUserData`, under Enhanced options, off by default). The lists still live in the browser first, so nothing changes signed out, offline, or on a portal without the store. When the switch is on and the user is signed in, each list is copied to one row of a hosted table and read back on the next page load, on any computer. The newer copy wins whole (so a delete sticks); a browser that already had stars or views before the switch was turned on is merged with the stored row instead of replaced. Changes are sent about a second and a half after they are made.
- The store is a hosted table found the way the Beacon sink is: a portal item with the typeKeyword `exb-user-data-store`. `user_data_store_setup.py` (beside `beacon_sink_setup.py`) creates it: shared with the organization only, Create, Query and Update, editor tracking with ownership-based access control so a user reads and changes only their own rows. The item owner and portal administrators can see every row. A row holds the user name, app id, widget id, kind and the list itself; nothing else. A hosted table was chosen over an item in each user's content because Viewer user types cannot create items.
- Not used for anonymous users or in the builder's design mode. A list larger than 100,000 characters is not sent (reported to the beacon once as `roam-too-big`).
- `src/runtime/lib/user-data.ts` (pure, tested in `tests/user-data.test.cjs`), `src/runtime/features/roaming.ts`. `favorites.ts` and `layer-views.tsx` now record the time of each change beside the list.
- Help guide: with roaming on, Where things live says the lists follow a signed-in user. Tests gain a `roaming` flag.
- Tests: `help-consistency` pins for `HelpPopup.tsx` and `FirstRunHint.tsx` updated. Both copies have carried the exb-i18n wire lines since 2026-10-09 and the test had been failing since; the difference from the earlier pins is those lines only (checked for `HelpPopup.tsx` against the 2026-10-08 backup).
- Not yet run against a portal. Try it on the test portal before turning it on in a production app.

## 1.53.0 (2026-11-30)

No change in behavior. The two big files were split so a change to one feature no longer means editing a 118 KB class.

- Changed: `src/runtime/widget.tsx` went from 118 KB to 73 KB. Forty-three methods moved, code unchanged, into `src/runtime/features/`: `layer-telemetry.ts` (on/off rows, broken layer reports, status heartbeat), `layer-health.ts`, `layer-names.ts` (clean names, translation, marks), `pick-one.ts`, `categories.ts`, `visibility-watchers.ts` (parents on, groups open, layers moved out of a group), `share-link.ts`, `bridge.ts` and `help-features.ts`. Each function takes the widget instance; the widget keeps a one-line method of the same name that calls it, so nothing that calls the widget changed.
- Changed: `src/setting/setting.tsx` went from 66 KB to 27 KB the same way. Thirty-two members moved into `src/setting/sections/`: `settings-xml.ts`, `customize-layers.tsx`, `pick-one.tsx`, `categories.tsx`, `preset-views.tsx`, `layer-names.tsx` and `enhanced-options.tsx`. The one edit to moved code: the XML export and import read the portable key list through the panel instance instead of the class name.
- Added: `src/runtime/load-status.ts` holds the `LoadStatus` enum so feature modules can read it without importing `widget.tsx`. `widget.tsx` still exports it.
- The move was done by script from the syntax tree (method text copied, `this` replaced by the instance), then type checked against the editor shims with no new errors.

## 1.52.0 (2026-11-30)

- Added: **Undo** (`enableUndo`, under Enhanced options, off by default). A curved-arrow button appears in the bar after a change that switches many layers at once: turn all on or off, reset to default visibility, a preset view, a saved view, or Solo. One click puts every layer and sublayer back; it steps back through the last ten changes. Single ticks are not recorded, and Layer focus keeps its own Exit focus card. The stack is per widget and is dropped when the map view changes. `src/runtime/lib/visibility-history.ts` (pure, tested in `tests/visibility-history.test.cjs`). Beacon `undo` with the label of the change.
- Added: **Show layers in view only** (`enableInViewFilter`, under Enhanced options, off by default, needs batch options). A batch menu item that lists only the layers with features in the current map extent and shows the count after each name, `Parcels (124)`. Counts again about a second after the map stops moving. Cost: one count request per layer per pass, four at a time, 200 layers at most; layers past the cap, layers that cannot be queried (tiles, imagery, WMS) and failed requests stay listed. Map service sublayers are counted through `createFeatureLayer()` when the sublayer has no count method of its own, and the sublayer's current filter is honored. `src/runtime/lib/in-view.ts` (pure, tested in `tests/in-view.test.cjs`); the count mark is part of `lib/display-title.ts`. Beacon `in-view-filter` when switched on.
- Keyboard and screen reader pass, by code review: closing a layer's options menu from the keyboard now returns focus to the options button itself when the button holds nothing else focusable (before, focus could be dropped); the match count beside the filter box is announced (`role="status"`), as are the Undo and in-view notes; the Undo button has a spoken name that includes the change it reverses. The options menu no longer sets state after it has closed while its data actions were still loading (same guard as Esri's 1.21 widget). Not yet walked through with a screen reader.
- Help guide: bar line for Undo, find and troubleshooting lines for layers in view. Tests gain `undo` and `inView` flags and two control names.

## 1.51.2 (2026-11-30)

Follow-up to 1.51.1, so a blank row button cannot ship again.

- Added: `tests/list-actions.test.cjs`. Fails if any action class lacks a Calcite `iconName`, if the options button is not the `ellipsis` icon, or if a row's action sections come out without icons. The row's action sections are now built in `src/runtime/lib/list-item-actions.ts` (pure, no Experience Builder imports) so the test runs under node. It checks what the widget hands the list component, not the drawn row; the drawn row still needs a look in the browser.
- Changed: the five menu-only actions (labels, popup, transparency, visibility range, change symbol) carry an `iconName` too, so every action has one.
- Changed: the tick-box color pass inside the layer list's shadow root runs at most once per frame instead of once per row redraw, and is skipped when tick boxes are off. Matters on map services with hundreds of sublayers.
- Removed: the element and class rules for list rows in `lib/style.ts`. They stopped matching when the list moved into a shadow root in 1.51.0; the working copies are in `lib/list-components.ts`.
- Checked, no change needed: the attribute category panel (inline styles on its own element), the row highlight in `lib/layer-bridge.ts` (already searches the shadow roots), the category panel button (already a Calcite icon).

## 1.51.1 (2026-11-30)

- Fixed: the options (three dot) button on each layer and table row was blank after 1.51.0, so the layer menu could not be opened. The `arcgis-layer-list` and `arcgis-table-list` components draw an action from its Calcite `icon` name; the `esri-icon-*` class the widget classes used does nothing inside the shadow root. Every action now carries an `iconName` (`ellipsis` for the options button) and the list item callback passes it as `icon`, the same way Esri's Map Layers widget does in Experience Builder 1.21.

## 1.51.0 (2026-11-23)

- Changed: the layer list, table list, legend panel and visibility range slider now use the Maps SDK `arcgis-layer-list`, `arcgis-table-list`, `arcgis-legend` and `arcgis-scale-range-slider` components instead of the `LayerList`, `TableList`, `Legend` and `ScaleRangeSlider` widget classes. Reason: Esri deprecated the widgets in the ArcGIS Maps SDK for JavaScript at version 5.0 and plans to remove them as early as Q1 2027, so anything built on them stops working on an Experience Builder release that ships without them. See [Deprecation: Widgets in ArcGIS Maps SDK for JavaScript](https://support.esri.com/en-us/knowledge-base/deprecation-widgets-in-arcgis-maps-sdk-for-javascript-000040437).
- The components draw inside a shadow root, so three things moved into the new `src/runtime/lib/list-components.ts`, following what Esri's own Map Layers widget does in Experience Builder 1.21: the element and class rules from `lib/style.ts` are added inside the shadow root; the options button click is read from the click's composed path; and the options menu anchors to a stand-in element on the page (`OptionAnchorManager`).
- The layer list bridge's row highlight (`flashRow`) now looks for rows inside the list components' shadow roots.

## 1.50.1 (2026-10-26)

- Fixed: the layer list bridge's reveal highlighted the group around a layer (and picked the group when a group and a layer share a name). It now matches the row by the names above it and its depth, and draws the highlight over that one row only (the row's own line, not its nested rows), following it while the list scrolls. Waits up to about three seconds for rows inside a just-opened group to render.

## 1.50.0 (2026-10-26)

- Added: **layer list bridge** for widgets that work through this list, first used by Mappy (the in-app assistant). The widget publishes `window.__exbLayerLists[<widget id>]` (`src/runtime/lib/layer-bridge.ts`, contract version 1, no Experience Builder imports) and fires `exb-layer-list-change` when it registers, finishes building the list, or unmounts. Other widgets can read the tree exactly as the list shows it (customize whitelist applied, display names, groups at any depth, tick state, effective visibility, scale state, pick-one groups, favorites), switch a layer through the list items (rows above ticked, a group with nothing ticked gets its rows ticked, the top one only in a pick-one group, hidden container groups turned on when auto show parents is on), reveal a layer (opens the rows above, expands a collapsed list, scrolls the row into view and flashes an outline), list and apply builder presets, and read the starred layers. Nothing changes for users when no other widget uses it.

## 1.49.0 (2026-10-15)

Idea from an Esri Community request: the Map Layers widget only switches whole layers or layer views, so showing one asset category at a time meant one layer view per category, which clutters the list and splits the data for display only.

- Added: **Expand layers by attribute value** (`enableAttributeCategories`, under Enhanced options). Pick a field for any feature layer or map service sublayer in the map; in the app that layer gets a panel under its name (the panel button beside the layer, or open on load with `attributeCategoryOpen`) listing the field's distinct values as tick boxes, with All and None links and an "n of m shown" line. Unticking a value hides those features by rewriting the layer's `definitionExpression` on top of whatever expression the web map or the Filter widget gave it (a change made from outside is adopted as the new base). Coded value domains show their names; `(no value)` stands for null and is handled with IS NULL / IS NOT NULL; values the query did not list keep drawing. Optional feature count per value (`attributeCategoryCounts`, one grouped count query per layer) and a cap on listed values (`attributeCategoryMax`, default 50). The legend and the categories share the item panel when both are on. The web map is never changed: the original expression is restored on unmount and when a layer leaves the settings. Settings list the layers at any depth with their text and whole-number fields (alias and name). Config `attributeCategories` keyed by map view then layer (map specific, not in the XML export); the switch and the three options are portable. `src/runtime/lib/attribute-categories.ts` (pure, tested in `tests/attribute-categories.test.cjs`), `src/runtime/components/attribute-categories-panel.ts` (plain DOM inside the SDK list item). Beacon `category-filter` with the layer title and counts only, never a value.
- Help guide: Turning layers on and off gains the categories lines (wording follows the counts setting), a troubleshooting line for features missing from a layer, and a tip. Tests gain `categories` and `categoryCounts` flags and four control names.

## 1.48.0 (2026-10-09)

- Added: **layer names in the app language** (`translateLayerNames`, under Enhanced options). The list shows each web map name translated for the current locale and switches live when the locale changes (`?locale=`, the browser, the ArcGIS profile, the Language Switcher). Display only: layer titles never change, so search, popups, other widgets and saved views keep working on the web map names. Sources, first match wins: a "keep as is" list (proper nouns, acronyms), the builder's own translations (JSON in settings), the shared exb-i18n-kit translation memory (`layerNamesFromMemory`, on; `layerNameMemoryUrl` for your own), an optional LibreTranslate server for names nobody translated yet (`layerNameMtUrl`, `layerNameMtKey`, cached per page), then the web map name. **Collect layer names** in settings adds every name in the map to your translations and copies a file the shared memory can read. The list filter matches the translated names. `src/runtime/lib/layer-name-i18n.ts`, no Experience Builder imports.

## 1.47.0 (2026-09-30)

- Added: **layer status heartbeat** for City Map Beacon. Each open page sends one `layers-status` row about 10 seconds after the list is ready, then on the health check interval (default 5 minutes), only while the page is visible, and an unchanged status at most every 15 minutes. Detail: `on 7 | down 0 | broken 1 | Water Mains; Parcels; ...` (counts, then the names of the layers drawing now, clipped to fit). The dashboard uses it to clear a restored layer or service at once and to show which layers are on right now. Rides on the layer telemetry switch (`telemetryLayers`).
- Changed: layer on and off rows are sent immediately instead of on the beacon's 10 second batch, so they reach the dashboard's Right now feed within seconds.

## 1.46.0 (2026-09-30)

- Added: **broken layer reports** (`reportBrokenLayers`, on by default, under Enhanced options next to the layer telemetry switch). One `layer-broken` row per layer per page load, detail `Group > Layer | reason`: a layer whose load fails (not authorized, not found, server error, timed out, with the HTTP status), a layer that loads but cannot draw (`layerview-create-error`), and, when the layer health check is on, a map service sublayer the service no longer lists. The reason is a short category, never the raw message, so no URLs or tokens reach the table. Basemap, hidden and draw layers are skipped, same as the on/off telemetry.

## 1.45.0 (2026-09-29)

- Changed: **layer telemetry covers every depth.** The on/off watcher now sits on the map, not on the list items: `map.allLayers` (flattened across group layers) plus each layer's sublayers walked recursively (map image, tile, WMS, KML), with collection watchers so layers and sublayers added later count too. Before, only leaf list items were reported, and children the list had not built yet (collapsed groups, lazily loaded sublayers, `hide-children` layers) were missed.
- Changed: rows carry the path, `Utilities > Water > Water Mains`, so two layers with the same name in different groups stay apart. City Map Beacon 1.12 splits it into Layer and Group. Group layers switched on by a user count too; groups turned on automatically because a child was switched on (auto show parents) do not.
- Skipped as before: basemap layers, `listMode: hide` layers, the draw layers. Batch rule (more than five in 600 ms is one `layers-batch` row) and the load-time quiet window unchanged.

## 1.44.0 (2026-09-29)

Ideas borrowed from osmlab/editor-layer-index and Esri's 3.x arcgis-dijit-layer-list.

- Added: **Imagery nearby** tab in the Add layer panel (`enableImageryIndex`, `imageryIndexUrl`). Reads the OSM Editor Layer Index (GeoJSON, once per page through `esri/request`), projects the view extent to WGS84 with `projectOperator`, and lists the TMS and WMS sources covering it: regional before worldwide, "best" first, searchable by name, top 80. Add builds a `WebTileLayer` (`{zoom}/{x}/{y}` and `{switch:a,b}` templates converted; flipped-y and quadkey templates skipped) or a `WMSLayer` (base URL, LAYERS, FORMAT and VERSION parsed from the GetMap template), sets the attribution as `copyright`, and puts it at the bottom of the operational layers like a second basemap. License note shown in the tab. `src/runtime/lib/eli.ts`, tested. Beacon `add-imagery`.
- Added: **Clean layer names** (`cleanLayerNames`, `cleanNamePrefix`, `cleanNameTitleCase`). List titles get underscores turned to spaces, an optional case-insensitive prefix pattern stripped (for example `GJ_|sde\.`), and optional Title Case that leaves acronyms alone. Display only; the web map is untouched. The 3.x dijit's `removeUnderscores`, widened. `src/runtime/lib/display-title.ts` also owns the mark order: favorite star, then the service note.
- Added: **Favorites** (`enableFavorites`). Add to favorites / Remove from favorites in the layer menu; starred names carry ★ in the list; Show favorites only in batch options keeps starred layers and the groups above them. Per browser, per widget (`localStorage`). Beacon `favorite-add` / `favorite-remove`.
- Added: **Zoom until visible** extra tool (`toolZoomToScale`, on by default with the other extra tools). Offered only while the map is outside a layer's visible range; one click moves the map to a scale just inside it. Beacon `zoom-to-scale`.
- Help guide: menu lines for the two tools, find line for favorites, add and troubleshooting lines for imagery. Tests gain `favorites`, `imagery`, `zoomToScale` flags, five control names, and `tests/display-title.test.cjs`.

## 1.43.0 (2026-09-29)

- Added: **Preset views**. Under Enhanced options, "Preset views (built into the app)" lists presets per map view: turn on the layers you want in the builder's map, click Add preset from map, rename inline, Update from map, reorder, delete. Each preset stores the ids of the switchable layers that are on (`presetViews` config keyed by map view; not in the XML export, map specific). In the app they sit read-only at the top of the Saved views menu under a "Presets" heading; applying one switches the named layers on, every other switchable layer off, and turns on parent groups (the existing saved-view apply path). The bookmark button shows whenever presets exist, even with saved layer views off; with saved views off the menu holds presets only. Beacon `apply-preset` with the preset name.
- Help guide: the Saved views section explains presets and shows with either feature; bar line adapts. Tests gain a `presetViews` flag.

## 1.42.0 (2026-09-29)

- Added: **Search descriptions and tags too** (sub-switch under Search layers, `searchLayerDescriptions`). Once per list refresh the header builds an index from each layer's portal item (title, summary, description, tags) and service metadata (description, copyright), HTML stripped, six layers at a time. The filter box and the match count then match that text as well as the name; map service sublayers share their parent's text. `src/runtime/lib/search-index.ts`.
- Added: **Export layer list (CSV)** in batch options (`enableLayerCsv`, needs batch options). One row per list item including groups and sublayers: layer, group path, type, on, opacity, min and max scale, URL. Cells are quoted and leading `= + - @` are defused; UTF-8 BOM so Excel opens it cleanly. `src/runtime/lib/layer-csv.ts`.
- Added: **Layer health check** (`enableLayerHealth`, `layerHealthMinutes` default 5). Four seconds after the list loads and then on the timer, the widget asks each distinct service behind the list for `?f=json` through `esri/request` (sign-in and proxy rules apply; not the global fetch the CityMap shim intercepts), four at a time with a 10 second timeout. A service that errors or times out marks its layers "(service not answering)" in the list, kept across list rebuilds, and reports `layer-unreachable` to the telemetry once; recovery clears the mark and reports `layer-recovered`. Basemap layers, group layers and the draw layer are skipped. Timer stops on unmount.
- Help guide: find, layers, batch and troubleshooting lines for the three features. Tests gain `searchDeep`, `layerCsv`, `layerHealth` flags plus `tests/layer-csv.test.cjs`.

## 1.41.0 (2026-09-29)

- Added: **Copy link to these layers** in the batch options menu (Enhanced options switch `enableShareLink`, needs layer batch options). Copies the page address with `?mlc=<layer ids>` naming the layers that are on. On load the widget reads the parameter once, switches those layers on and every other switchable layer off, turns on their parent groups, and ignores ids the map does not have. The address bar is never rewritten by the widget. A short "Link copied" note shows beside the menu. `src/runtime/lib/share-link.ts` holds the pure functions; `tests/share-link.test.cjs` covers them.
- Added: layer on and off clicks go to the usage telemetry as `layer-on` / `layer-off` rows with the layer title (never attribute values). Changes are buffered for 600 ms; a burst of more than five (batch action, saved view, share link) becomes one `layers-batch` row with the counts, and the widget's own load-time changes are not counted. Switch `telemetryLayers` (default on) under Enhanced options; the beacon's own off switches still apply. New beacon actions: `copy-share-link`, `open-share-link`.
- Help guide: batch line and tip for Copy link, a "Where things live" line and a troubleshooting line. Tests gain a `shareLink` flag and the control name.

## 1.40.0 (2026-09-29)

- Added: **Pick one layer per group (radio buttons)**. Enhanced options gains a switch plus a per-map-view list of the web map's group layers. Each group switched on runs in the Maps SDK's exclusive visibility mode, so only one of its layers can be on at a time; with "Use tick boxes" on, the layer list draws those layers with round buttons instead of boxes, and with eye icons the group still allows only one. On load the widget trims a configured group to a single visible layer (the one highest in the list) before switching the mode. Groups removed from the list, and every group on unmount, go back to the visibility mode the web map gave them. Config: `enablePickOneGroups` (portable in the XML export) and `pickOneGroupIds` keyed by map view (not exported, map specific).
- Help guide: the "Turning layers on and off" section explains pick-one groups (wording follows the tick box setting) and troubleshooting covers a layer switching off by itself. Test suite gains a `pickOne` flag and a wording test.
- Settings: the group walk is now a shared `collectParentLayers` helper used by both the auto-include list and the pick-one list.

## 1.39.5 (2026-09-22)

- Fixed: "Cannot read properties of null (reading 'appendChild')" in `createLayerList` (94 beacon reports on 1.39.3 across six apps, Sept 19 to 22). The layer list builds asynchronously; when the widget closed or its page changed before the LayerList module and view finished loading, the build wrote into a container React had already removed. The build now checks the container after every await and stops quietly if it is gone. Same guard on the table list.
- Fixed: the widget had no unmount cleanup. It now cancels the pending refresh timer, removes the map's layer-view listener and the reparent watcher, and destroys the LayerList and TableList when it unmounts, so reopening a panel no longer stacks listeners on the view.
- The deferred refresh in `componentDidUpdate` is debounced, so a burst of prop updates schedules one rebuild instead of several racing ones.

## 1.39.4 (2026-09-18)

- Settings: a **Show help guide** option. Turn it off and the question-mark button and the first-run hint both disappear; the guide itself is untouched. Undefined means on, so apps configured before this release keep their help button.

## 1.39.3 (2026-09-18)

- Security: the beacon's session id now falls back to `crypto.getRandomValues` and then to a clock value instead of `Math.random`, which CodeQL flags as insecure randomness (shared beacon 1.1.1). The id only groups one page load's events; it is never a secret or a credential.
- Build: `tsconfig.json` is `jsx: react-jsx` with `jsxImportSource: @emotion/react`, matching the Experience Builder client. ts-loader reads the widget tsconfig, and the previous classic `jsx: react` setting made the settings panel and runtime fail with "Cannot convert undefined or null to object" after a full rebuild. No functional change.

## 1.39.2 (2026-09-18)

- Added: anonymous usage and error telemetry (shared beacon module; off unless the portal publishes an exb-beacon-sink table; telemetry: false in config disables it).

## 1.39.1 (2026-09-17)

- Packaging: the Visual Studio editor shims are no longer in the release zip. `publish.ps1` strips them from a staging copy (`$ReleaseOnlyExclude`) and refuses to zip if any ambient `declare module` of react, jimu or esri survives. The shims stay in the GitHub repo; clone users delete them before building.

## 1.39.0

### Added
- In-widget help guide (shared GIS Division pattern): Help button at the right of the header, searchable accordion guide with sections for turning layers on and off, finding a layer, the layer menu, the top bar, saved views, adding a layer, where things live, troubleshooting and tips. Every line is gated on the builder's switches and the map-widget mode, so the guide never mentions a control that is not on screen. First-run hint stored per browser under `mapLayersCustom.helpHintDismissed.<widgetId>`.
- `src/runtime/theme.ts`, `src/runtime/components/HelpPopup.tsx` and `src/runtime/components/FirstRunHint.tsx` copied unchanged from the widget family; `src/runtime/helpSections.ts` and the `help*` / `firstRun*` strings in `src/runtime/translations/default.ts` are the widget-specific parts.
- `tests/help-guide.test.cjs` and `tests/help-consistency.test.cjs` (plain Node, `node --test tests/*.cjs`).

### Changed
- The header bar now always renders once the list has loaded, because it carries the Help button. Before, it was hidden when no header option was switched on.
- Visual Studio setup moved to the self-contained mode for EB 1.21 (pnpm): `tsconfig.json` no longer uses `baseUrl`/`paths` or `react-jsx`, `src/exb-editor-shims.d.ts` is the copied family master, and `src/typings.d.ts` holds only this widget's extra declarations. `npx tsc -p .` reports 0 errors. Four type-only touch-ups in source for the same reason: `React` imported in `actions/remove.tsx`, `useDataSources`/`useMapWidgetIds` typed loosely on `WidgetProps`, and two `as any` casts in `setting.tsx`. The webpack build is unaffected.
- README: help guide feature line, Visual Studio section, Tests section.
- `.gitignore` / `.npmignore` exclude `Claude outputs/` and `*.zip`.
