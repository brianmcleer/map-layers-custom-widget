# Map Layers Custom widget

[![License](https://img.shields.io/github/license/brianmcleer/map-layers-custom-widget)](LICENSE) [![Release](https://img.shields.io/github/v/release/brianmcleer/map-layers-custom-widget?display_name=tag)](https://github.com/brianmcleer/map-layers-custom-widget/releases) [![Issues](https://img.shields.io/github/issues/brianmcleer/map-layers-custom-widget)](https://github.com/brianmcleer/map-layers-custom-widget/issues)

A customized ArcGIS Experience Builder Map Layers widget for the City of Grand Junction, CO. It extends Esri's stock Map Layers widget with auto-include of new sub-layers, pick-one groups, layer focus (isolate), add data, imagery nearby, master opacity, a basemap switcher, a legend panel, saved and preset views, shareable layer links, favorites, a layer health check, broken layer reports, and enhanced search and batch tools.

The downloadable widget lives in the `map-layers-custom` subfolder. Download a release, drop that folder into your Experience Builder install, and run the standard client install (`pnpm install` on Experience Builder 1.21 and later). See the widget's own README for the feature list and install steps.

## Repository layout

```
map-layers-custom-widget/        <- this repo
├── README.md                    <- this file (GitHub landing page)
├── LICENSE                      <- Apache-2.0
├── .gitignore                   <- ignores node_modules, .vs, dist, OS cruft
├── publish.ps1                  <- one-command publish/update automation
└── map-layers-custom/           <- the widget (drops into your-extensions/widgets)
    ├── package.json
    ├── package-lock.json        <- generated in the EB environment
    ├── manifest.json
    ├── README.md                <- install steps and feature list
    ├── LICENSE
    └── src/ ...
```

## Install (for users)

See [map-layers-custom/README.md](map-layers-custom/README.md). In short: download the release zip, place the `map-layers-custom` folder so its `manifest.json` sits directly inside `client/your-extensions/widgets/map-layers-custom/`, then run `npm install` in the `client` folder and restart.

### The release zip and the editor shims

The zip is the widget only. The Visual Studio type shims in the repo (`map-layers-custom/src/exb-editor-shims.d.ts`, `map-layers-custom/src/typings.d.ts`) are left out on purpose: their ambient `declare module` blocks are not file-scoped and would rewrite the react, jimu and esri types for every other widget in your `your-extensions` folder.

If you clone the repository instead of using the zip, delete `map-layers-custom/src/exb-editor-shims.d.ts` and the other shim files listed above before building; nothing else depends on them.

## Requirements

- ArcGIS Experience Builder Developer Edition 1.22 (Maps SDK for JavaScript 5.2, React 19). Releases up to 1.54.0 were built on 1.19 through 1.21. EB 1.18 and earlier are not supported.

## Publishing updates (for the maintainer)

The widget is developed in the Experience Builder install, then synced into this repo and pushed with `publish.ps1`. Edit the three variables at the top of the script the first time on a new machine, then:

```
# Code update only
powershell -ExecutionPolicy Bypass -File .\publish.ps1

# Code update plus a new downloadable release
powershell -ExecutionPolicy Bypass -File .\publish.ps1 -Release v1.1.0
```

The script mirrors the widget from the EB folder into the `map-layers-custom` subfolder (skipping `node_modules` and `.vs`), commits, pushes, and optionally cuts a versioned GitHub release with a downloadable zip. Tags must increase and never repeat.

## Esri Community

Post: https://community.esri.com/t5/experience-builder-custom-widgets/map-layers-custom/ba-p/1707477

## Credits and license

This widget is a derivative work based on Esri's ArcGIS Experience Builder "Map Layers" widget (by Esri R&D Center Beijing), which Esri publishes under the Apache License, Version 2.0. It has been modified and extended by the City of Grand Junction, CO.

Licensed under Apache-2.0. See [LICENSE](LICENSE) for the full terms and [NOTICE](NOTICE) for attribution. Original work copyright Esri; modifications copyright City of Grand Junction, CO. This software is free to use, modify, and redistribute under those terms.

<!-- exb-i18n:languages -->
## Languages

The widget follows the Experience Builder app language: the ArcGIS profile language, the browser, `?locale=xx` in the URL, or the Language Switcher widget. Interface text lives in `src/runtime/translations/default.ts` (and `src/setting/translations/default.ts` for the settings panel), with language files for all 39 Experience Builder locales made by [exb-i18n-kit](https://github.com/brianmcleer/exb-i18n-kit).

- Esri's own Experience Builder translations are used first, so shared words match the out-of-the-box widgets.
- Other strings come from the kit's shared translation memory. Machine translations are marked for review.
- Anything not translated yet shows in English.
- Coverage per language: `map-layers-custom/i18n/STATUS.md`.
- To fix a translation for every widget that uses it, open a pull request on `memory/<locale>.json` in exb-i18n-kit.
