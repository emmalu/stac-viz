import type { LayerConfig } from '../catalog/layers'
import { type ClassScheme, rgbToHex, toColormapParam } from '../classes/classes'

/**
 * Helpers for a titiler-pgstac raster API (what VEDA runs). Endpoints used:
 *   /collections/{c}/items/{i}/WebMercatorQuad/tilejson.json
 *   /collections/{c}/items/{i}/WebMercatorQuad/map (link only)
 *   /collections/{c}/items/{i}/statistics
 *   /collections/{c}/items/{i}/point/{lon},{lat}
 */

function itemBase(layer: LayerConfig, itemId: string) {
  return `${layer.rasterApi}/collections/${layer.collection}/items/${encodeURIComponent(itemId)}`
}

function baseParams(layer: LayerConfig): URLSearchParams {
  const params = new URLSearchParams({ assets: layer.asset })
  if (layer.bidx != null) params.set('bidx', String(layer.bidx))
  if (layer.nodata != null) params.set('nodata', String(layer.nodata))
  return params
}

/** The catalog render as titiler query params: its colormap / rescale / bands, as-is. */
function renderParams(layer: LayerConfig): URLSearchParams {
  const render = layer.render ?? {}
  const params = new URLSearchParams()
  for (const asset of render.assets ?? [layer.asset]) params.append('assets', asset)
  for (const b of render.bidx ?? []) params.append('bidx', String(b))
  if (render.nodata != null) params.set('nodata', String(render.nodata))
  if (render.resampling) params.set('resampling', render.resampling)
  if (render.colormap) params.set('colormap', JSON.stringify(render.colormap))
  if (render.colormap_name) params.set('colormap_name', render.colormap_name)
  for (const range of render.rescale ?? []) params.append('rescale', range.join(','))
  return params
}

/**
 * Classified layers: one band, no colormap yet (`withColormap` adds it).
 * RGB layers: drawn exactly as the catalog render says.
 */
export function tileJsonUrl(layer: LayerConfig, itemId: string): string {
  const params = layer.kind === 'rgb' ? renderParams(layer) : baseParams(layer)
  if (layer.kind !== 'rgb') params.set('resampling', 'nearest') // keep class edges crisp
  return `${itemBase(layer, itemId)}/WebMercatorQuad/tilejson.json?${params}`
}

/** Returns an XYZ tile URL template (with {z}/{x}/{y}). */
export async function fetchTileTemplate(layer: LayerConfig, itemId: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(tileJsonUrl(layer, itemId), { signal })
  if (!res.ok) throw new Error(`tilejson ${res.status}`)
  const tilejson = (await res.json()) as { tiles: string[] }
  return tilejson.tiles[0]
}

/** Adds the categorical colormap to a tile template. */
export function withColormap(template: string, scheme: ClassScheme): string {
  const sep = template.includes('?') ? '&' : '?'
  return `${template}${sep}colormap=${encodeURIComponent(toColormapParam(scheme))}`
}

/**
 * titiler's built-in map viewer, rendering the item exactly as the catalog's
 * render says (its own colormap / rescale), with none of this app's classes.
 */
export function viewerUrl(layer: LayerConfig, itemId: string): string {
  return `${itemBase(layer, itemId)}/WebMercatorQuad/map?${renderParams(layer)}`
}

export interface ClassCounts {
  counts: number[]
  edges: number[]
  validPixels: number
  min: number
  max: number
  percentile2: number
  percentile98: number
}

/**
 * Pixel counts per class, computed server-side by passing the class breaks as
 * histogram bins. Note: titiler computes this on a downsampled overview
 * (max_size ≈ 1024 px across the whole item), so for a global dataset each
 * "pixel" is tens of km wide and extreme values get smoothed away.
 */
export async function fetchClassCounts(
  layer: LayerConfig,
  itemId: string,
  breaks: number[],
  signal?: AbortSignal,
): Promise<ClassCounts> {
  const res = await fetch(statisticsUrl(layer, itemId, breaks), { signal })
  if (!res.ok) throw new Error(`statistics ${res.status}`)
  const body = (await res.json()) as Record<string, BandStats>
  const band = Object.values(body)[0]
  if (!band) throw new Error('statistics: empty response')
  return {
    counts: band.histogram[0],
    edges: band.histogram[1],
    validPixels: band.valid_pixels,
    min: band.min,
    max: band.max,
    percentile2: band.percentile_2,
    percentile98: band.percentile_98,
  }
}

/** `/statistics` with the class breaks as custom histogram bin edges. */
export function statisticsUrl(layer: LayerConfig, itemId: string, breaks: number[]): string {
  const params = baseParams(layer)
  params.set('histogram_bins', breaks.join(','))
  return `${itemBase(layer, itemId)}/statistics?${params}`
}

interface BandStats {
  min: number
  max: number
  histogram: [number[], number[]]
  valid_pixels: number
  percentile_2: number
  percentile_98: number
}

/** A titiler named colormap (e.g. "rdylgn") as 256 hex colors, low to high. */
export async function fetchNamedColormap(rasterApi: string, name: string, signal?: AbortSignal): Promise<string[]> {
  const res = await fetch(`${rasterApi}/colorMaps/${encodeURIComponent(name)}`, { signal })
  if (!res.ok) throw new Error(`colorMaps ${res.status}`)
  const body = (await res.json()) as Record<string, number[]>
  return Object.keys(body)
    .sort((a, b) => Number(a) - Number(b))
    .map((key) => rgbToHex(body[key]))
}

/** Value of the layer's band (`bidx`, default 1) at a point, or null for nodata / outside. */
export async function fetchPointValue(
  layer: LayerConfig,
  itemId: string,
  lon: number,
  lat: number,
  signal?: AbortSignal,
): Promise<number | null> {
  const params = new URLSearchParams({ assets: layer.asset })
  const res = await fetch(`${itemBase(layer, itemId)}/point/${lon.toFixed(6)},${lat.toFixed(6)}?${params}`, { signal })
  if (!res.ok) return null
  const body = (await res.json()) as { values?: unknown[] }
  // The response holds every band. titiler versions differ: `values: [b1, b2]`
  // or `values: [[asset, [b1, b2], names]]`. Masked pixels come back as null.
  const first = body.values?.[0]
  const bands = Array.isArray(first) ? (first[1] as unknown[]) : body.values
  const raw = bands?.[(layer.bidx ?? 1) - 1]
  if (typeof raw !== 'number') return null
  // Renders may give nodata as a string ("0", "nan"); "nan" never equals a number, and masked NaNs are null above.
  if (layer.nodata !== undefined && raw === Number(layer.nodata)) return null
  return raw
}
