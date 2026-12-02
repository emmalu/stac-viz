# STAC Viz

A small Vite + React playground for exploring the raster collections in a STAC catalog. Single-band layers are drawn as **categorical** maps, with discrete classes rather than a gradient. RGB imagery is drawn the way the catalog renders it.

It reads the [VEDA](https://www.earthdata.nasa.gov/esds/veda) disasters catalog's **dev** endpoints, so URLs and data may change without notice.

- **Layers come from the catalog.** Each collection with a render becomes a layer: a 1-band render is **classified**, and a 3-band render is **RGB imagery**. An "About this layer" panel shows the collection's description, item count and date range, providers and license.
- **Map:** MapLibre, with tiles from the catalog's titiler-pgstac raster API. Tiles are rendered server-side. Classified layers carry an interval `colormap`, and RGB layers use the render's own bands and stretch.
- **Classes:** they start from the collection's `renders` (its colormap, or equal classes across its `rescale`). Edit breaks and colors live; split, merge, change the class count, or apply log-spaced breaks.
- **Chart:** pixel share per class, from [TanStack Charts](https://tanstack.com/charts). The raster API computes it by using your breaks as `histogram_bins`.
- **Timeline:** for layers with several items, a strip under the map drills down from bars per year, to bars per month, to one dot per item across the month. Click a bar to zoom in and the breadcrumb to zoom out; click a dot, or use the ◀ ▶ buttons, to switch items.
- **Lock to this area:** the timeline's lock button keeps the map on the current view while you step through dates. Items that don't cover the extent area are dimmed and skipped by ◀ ▶. Panning or zooming while locked moves the area with you; **Unlock the area** releases it.
- **Inspect:** click a classified map to read the exact value and see which class it falls in.
- **API details:** a collapsed panel shows the STAC and titiler requests behind the current view: the collection and item, the render JSON, the catalog's own preview, and the app's tile and statistics URLs. It's there for learning and checking the APIs.
- **State in the URL:** the layer, item, breaks, colors, opacity, hazard filter, locked area and timeline zoom (year and month) live in the URL, so any view can be bookmarked or shared. Only the drawer's open or closed state stays in your browser.

## Local Development Setup

This project uses [pnpm](https://pnpm.io). If you don't have it, enable it through Corepack, which ships with Node:

```sh
corepack enable
```

To run the repo locally:

```sh
pnpm install
pnpm dev
```

Then open http://localhost:5173

Other available commands:

| Script           | What it does                                         |
| ---------------- | ---------------------------------------------------- |
| `pnpm build`     | Typecheck and build to `dist/`                       |
| `pnpm preview`   | Serve the build                                      |
| `pnpm typecheck` | TypeScript only                                      |
| `pnpm test`      | Vitest (`fetch` is stubbed, so no network calls)     |
| `pnpm lint`      | Biome: formatting, lint and import order (read-only) |
| `pnpm format`    | Apply Biome's fixes                                  |

pnpm 11 reads its settings from `pnpm-workspace.yaml`. `allowBuilds` there lets esbuild's install script run.

## Code layout

Code is grouped by feature, with tests next to the code:

```
src/
  main.tsx, router.tsx, styles.css   app shell; code-based TanStack Router, no codegen
  pages/          one component per route: Home, LayerView
  features/
    catalog/      STAC fetching, collection → layer, layer picker
    tiles/        titiler-pgstac URLs and requests
    classes/      class math, editor, chart, map legend
    map/          MapLibre map, view wrapping
    timeline/     item timeline and its year/month binning
    inspect/      the "API details" panel
  shared/         generic code only, no feature imports
    hooks/
    components/   ExplorerShell: top bar, drawer and map column
```

## Change the catalog

To point at a different catalog, change the STAC and raster API URLs via the `CATALOG` const in `src/features/catalog/layers.ts`.

## Add a visualization

Add a feature folder under `src/features/` and use it from a page, or add a page in `src/pages/` and register its route in `src/router.tsx`. These pieces are built to be reused:

| Piece          | Where                              | Reuse it for                                  |
| -------------- | ---------------------------------- | --------------------------------------------- |
| `ClassMap`     | `features/map/ClassMap.tsx`        | Any XYZ raster URL, with overlays as children |
| `ClassEditor`  | `features/classes/ClassEditor.tsx` | Any `ClassScheme` (breaks + colors)           |
| `ClassChart`   | `features/classes/ClassChart.tsx`  | Any `{ label, share, color }[]`               |
| `ClassLegend`  | `features/classes/ClassLegend.tsx` | Any `ClassScheme`, drawn over the map         |
| raster helpers | `features/tiles/raster.ts`         | tilejson, statistics, point and viewer URLs   |
| STAC helpers   | `features/catalog/stac.ts`         | Collections, items and hazard search          |
| query options  | `features/*/queries.ts`            | Shared, cached fetching                       |

## Deploy (TBD)

`.github/workflows/deploy.yml` will deploy to GitHub Pages on every push to `main`. It will lint, test and build with the repo name as the base path, then copy `index.html` to `404.html` so deep links work. To turn it on, we'll need to add the workflow and update the repo's **Settings → Pages** to set **Source** to **GitHub Actions**.

## Notes

- **Stats are approximate.** titiler computes statistics on a downsampled overview, about 1024 px across the whole item. For a global ~100 m dataset, each sampled pixel is tens of km wide, so high values get smoothed out. For example, the GAIA overview's maximum is about 143K, but a full-resolution cell in Manhattan reads about 502K. Use the chart for the overall shape, and click the map for exact values.
- **Rendering stays server-side.** Every class edit makes uncached tile requests to the shared VEDA titiler. That's fine for expected development use.
- **Labels are numeric.** The legend shows value ranges or codes, because the catalog has no class names (no `classification:classes`).
- **CORS.** The browser calls the STAC and raster APIs directly. The VEDA APIs currently allow this. If you use another API that blocks cross-origin requests, add a `server.proxy` in `vite.config.ts`.
- **TanStack Charts is young.** This was written against `@tanstack/charts` 1.1.0, where the React adapter is `@tanstack/charts/react` and scales are imported from `@tanstack/charts/scales/*`.
