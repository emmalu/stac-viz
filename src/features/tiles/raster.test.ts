import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LayerConfig } from '../catalog/layers'
import { fetchNamedColormap, fetchPointValue, statisticsUrl, tileJsonUrl, viewerUrl } from './raster'

afterEach(() => vi.unstubAllGlobals())

describe('fetchNamedColormap', () => {
  it('returns hex colors ordered by numeric key', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ '10': [255, 255, 255, 255], '9': [128, 128, 128, 255], '0': [0, 0, 0, 255] })),
    )
    vi.stubGlobal('fetch', fetch)
    expect(await fetchNamedColormap('https://raster.test', 'rdylgn')).toEqual(['#000000', '#808080', '#ffffff'])
    expect(fetch).toHaveBeenCalledWith('https://raster.test/colorMaps/rdylgn', expect.anything())
  })

  it('throws when the colormap does not exist', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    )
    await expect(fetchNamedColormap('https://raster.test', 'nope')).rejects.toThrow('colorMaps 404')
  })
})

const layer = {
  kind: 'classified',
  rasterApi: 'https://raster.test',
  collection: 'gaia',
  asset: 'total',
  bidx: 1,
  nodata: 0,
} as LayerConfig
const base = 'https://raster.test/collections/gaia/items/item%201'

describe('tileJsonUrl / statisticsUrl', () => {
  it('ask for the layer asset, band and nodata, with crisp resampling for tiles', () => {
    expect(tileJsonUrl(layer, 'item 1')).toBe(
      `${base}/WebMercatorQuad/tilejson.json?assets=total&bidx=1&nodata=0&resampling=nearest`,
    )
  })

  it('draw RGB layers with the render’s own bands and stretch', () => {
    const rgb = {
      ...layer,
      kind: 'rgb',
      bidx: undefined,
      render: {
        assets: ['truecolor'],
        bidx: [5, 3, 2],
        nodata: 0,
        rescale: [
          [0, 5000],
          [0, 4800],
          [0, 4200],
        ],
      },
    } as LayerConfig
    const params = new URL(tileJsonUrl(rgb, 'item 1')).searchParams
    expect(params.getAll('bidx')).toEqual(['5', '3', '2'])
    expect(params.getAll('rescale')).toEqual(['0,5000', '0,4800', '0,4200'])
    expect(params.get('assets')).toBe('truecolor')
    expect(params.has('resampling')).toBe(false)
  })

  it('pass the breaks as histogram bins', () => {
    expect(statisticsUrl(layer, 'item 1', [0, 10, 100])).toBe(
      `${base}/statistics?assets=total&bidx=1&nodata=0&histogram_bins=0%2C10%2C100`,
    )
  })
})

describe('viewerUrl', () => {
  const params = (url: string) => new URL(url).searchParams

  it('carries the render’s colormap as JSON', () => {
    const colormap = [
      [
        [0, 25000],
        [255, 0, 0, 255],
      ],
    ]
    const url = viewerUrl(
      { ...layer, render: { assets: ['total'], bidx: [1], nodata: 0, resampling: 'nearest', colormap } },
      'item 1',
    )
    expect(url.startsWith(`${base}/WebMercatorQuad/map?`)).toBe(true)
    expect(Object.fromEntries(params(url))).toEqual({
      assets: 'total',
      bidx: '1',
      nodata: '0',
      resampling: 'nearest',
      colormap: JSON.stringify(colormap),
    })
  })

  it('carries rescale and a named colormap', () => {
    const url = viewerUrl({ ...layer, render: { assets: ['ndvi'], rescale: [[-1, 1]], colormap_name: 'rdylgn' } }, 'i')
    expect(Object.fromEntries(params(url))).toEqual({ assets: 'ndvi', rescale: '-1,1', colormap_name: 'rdylgn' })
  })

  it('falls back to the layer asset when there is no render', () => {
    expect(Object.fromEntries(params(viewerUrl(layer, 'i')))).toEqual({ assets: 'total' })
  })
})

describe('fetchPointValue', () => {
  const respond = (body: unknown) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(body))),
    )

  it('reads the layer band from either response shape', async () => {
    const band2 = { ...layer, bidx: 2 }
    respond({ values: [10, 20, 30], band_names: ['b1', 'b2', 'b3'] })
    expect(await fetchPointValue(band2, 'item 1', 1, 2)).toBe(20)
    respond({ values: [['total', [10, 20, 30], ['b1', 'b2', 'b3']]] })
    expect(await fetchPointValue(band2, 'item 1', 1, 2)).toBe(20)
    expect(await fetchPointValue({ ...layer, bidx: undefined }, 'item 1', 1, 2)).toBe(10)
  })

  it('treats nodata as null, also when the render gives it as a string', async () => {
    respond({ values: [0] })
    expect(await fetchPointValue(layer, 'item 1', 1, 2)).toBeNull()
    expect(await fetchPointValue({ ...layer, nodata: '0' }, 'item 1', 1, 2)).toBeNull()
    respond({ values: [0.38] })
    expect(await fetchPointValue({ ...layer, nodata: 'nan' }, 'item 1', 1, 2)).toBe(0.38)
  })

  it('returns null for masked pixels and points outside the item', async () => {
    respond({ values: [null] })
    expect(await fetchPointValue(layer, 'item 1', 1, 2)).toBeNull()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"detail":"outside"}', { status: 404 })),
    )
    expect(await fetchPointValue(layer, 'item 1', 1, 2)).toBeNull()
  })
})
