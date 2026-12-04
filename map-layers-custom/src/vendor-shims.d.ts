// Visual Studio / tsc only, never in the release zip (publish.ps1 $ReleaseOnlyExclude: src\*-shims.d.ts).
// Experience Builder registers the Maps SDK components through this side-effect import;
// the module has no types reachable from the widget folder in mode B.
declare module 'arcgis-map-components'
