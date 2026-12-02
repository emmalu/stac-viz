import type { Map as MaplibreMap, RasterTileSource } from 'maplibre-gl'

export const SOURCE_ID = 'data'
export const LAYER_ID = 'data-layer'

/** Footprint each map's raster source was created with. */
const sourceBounds = new WeakMap<MaplibreMap, string | undefined>()

/**
 * Add, update or remove the data raster layer. `boundsKey` is the item
 * footprint as "west,south,east,north"; a source can't change its bounds, so
 * it's recreated when the footprint changes.
 */
export function syncRasterLayer(
  map: MaplibreMap,
  tiles: string | undefined,
  opacity: number,
  boundsKey: string | undefined,
) {
  let source = map.getSource(SOURCE_ID) as RasterTileSource | undefined

  if (!tiles || (source && sourceBounds.get(map) !== boundsKey)) {
    if (map.getLayer(LAYER_ID)) map.removeLayer(LAYER_ID)
    if (source) map.removeSource(SOURCE_ID)
    source = undefined
    if (!tiles) return
  }

  if (source) {
    source.setTiles([tiles])
  } else {
    // `bounds` stops requests for tiles outside the item. Those 404, and
    // MapLibre throws while redrawing failed tiles after setTiles.
    const [west, south, east, north] = boundsKey?.split(',').map(Number) ?? []
    map.addSource(SOURCE_ID, {
      type: 'raster',
      tiles: [tiles],
      tileSize: 256,
      maxzoom: 14,
      ...(boundsKey ? { bounds: [west, Math.max(south, -85.05), east, Math.min(north, 85.05)] } : {}),
    })
    sourceBounds.set(map, boundsKey)
    // Put the data under the basemap labels so place names stay readable.
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    map.addLayer(
      {
        id: LAYER_ID,
        type: 'raster',
        source: SOURCE_ID,
        paint: { 'raster-opacity': opacity, 'raster-resampling': 'nearest' },
      },
      firstSymbol,
    )
  }
  map.setPaintProperty(LAYER_ID, 'raster-opacity', opacity)
}
