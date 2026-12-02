import type { StacRender, VedaCollection } from './stac'

/**
 * `classified`: one band, drawn as editable classes.
 * `rgb`: three bands drawn by titiler exactly as the render says.
 */
export type LayerKind = 'classified' | 'rgb'

/**
 * A dataset to explore. One is built from each collection in the catalog
 * (`layerFromCollection`). Everything comes from the catalog.
 */
export interface LayerConfig {
  /** URL slug: the collection id, e.g. /layers/gaia-total-composite */
  id: string
  title: string
  kind: LayerKind
  /** STAC API root, no trailing slash */
  stacApi: string
  /** titiler-pgstac raster API root, no trailing slash */
  rasterApi: string
  collection: string
  /** Asset key on each item */
  asset: string
  /** Band of a classified layer (RGB layers use `render.bidx`) */
  bidx?: number
  nodata?: number | string
  /** The collection's `renders` entry used for asset, band and starting classes */
  render?: StacRender
  /** Its key in `renders`, e.g. "dashboard" */
  renderName?: string
  /** From the collection, for the About card */
  description?: string
  providers?: string[]
  license?: string
}

export const CATALOG = {
  stacApi: 'https://staging.disasters.openveda.cloud/api/stac',
  rasterApi: 'https://staging.disasters.openveda.cloud/api/raster',
}

/**
 * A layer from a collection's `renders.dashboard` (or its first render):
 * classified for one band, RGB for three. Undefined for collections without
 * renders or with another band count.
 */
export function layerFromCollection(collection: VedaCollection): LayerConfig | undefined {
  const renders = collection.renders ?? {}
  const renderName = 'dashboard' in renders ? 'dashboard' : Object.keys(renders)[0]
  const render = renderName ? renders[renderName] : undefined
  const asset = render?.assets?.[0]
  const bands = render?.bidx?.length ?? 1
  if (!render || !asset || (bands !== 1 && bands !== 3)) return undefined
  return {
    id: collection.id,
    title: collection.title ?? collection.id,
    kind: bands === 3 ? 'rgb' : 'classified',
    ...CATALOG,
    collection: collection.id,
    asset,
    bidx: bands === 1 ? render.bidx?.[0] : undefined,
    nodata: render.nodata,
    render,
    renderName,
    description: collection.description,
    providers: collection.providers?.map((provider) => provider.name),
    license: collection.license,
  }
}
