import { describe, expect, it } from 'vitest'
import { CATALOG, layerFromCollection } from './layers'
import type { VedaCollection } from './stac'

const collection = (fields: Partial<VedaCollection>) => ({ id: 'col', ...fields }) as VedaCollection

describe('layerFromCollection', () => {
  it('builds a layer from renders.dashboard', () => {
    const render = { assets: ['total'], bidx: [1], nodata: 0, colormap: [] }
    const layer = layerFromCollection(
      collection({
        id: 'gaia-total-composite',
        title: 'GAIA',
        renders: { total: { assets: ['other'] }, dashboard: render },
      }),
    )
    expect(layer).toEqual({
      id: 'gaia-total-composite',
      title: 'GAIA',
      kind: 'classified',
      ...CATALOG,
      collection: 'gaia-total-composite',
      asset: 'total',
      bidx: 1,
      nodata: 0,
      render,
      renderName: 'dashboard',
    })
  })

  it('carries the collection description, provider names and license', () => {
    const layer = layerFromCollection(
      collection({
        description: 'Nighttime lights.',
        providers: [{ name: 'NASA Black Marble' }, { name: 'NASA Disasters Program' }],
        license: 'CC0-1.0',
        renders: { dashboard: { assets: ['ntl'], bidx: [1] } },
      }),
    )
    expect(layer?.description).toBe('Nighttime lights.')
    expect(layer?.providers).toEqual(['NASA Black Marble', 'NASA Disasters Program'])
    expect(layer?.license).toBe('CC0-1.0')
  })

  it('falls back to the first render when there is no dashboard render', () => {
    const layer = layerFromCollection(collection({ renders: { ndvi: { assets: ['ndvi'], bidx: [1] } } }))
    expect(layer?.asset).toBe('ndvi')
    expect(layer?.renderName).toBe('ndvi')
  })

  it('uses the collection id when there is no title, and leaves bidx unset when the render has none', () => {
    const layer = layerFromCollection(collection({ renders: { dashboard: { assets: ['nbr'] } } }))
    expect(layer?.title).toBe('col')
    expect(layer?.bidx).toBeUndefined()
  })

  it('builds an RGB layer from a 3-band render, leaving the bands in the render', () => {
    const layer = layerFromCollection(
      collection({ renders: { dashboard: { assets: ['truecolor'], bidx: [5, 3, 2] } } }),
    )
    expect(layer?.kind).toBe('rgb')
    expect(layer?.bidx).toBeUndefined()
    expect(layer?.render?.bidx).toEqual([5, 3, 2])
  })

  it('skips renders with another band count', () => {
    expect(
      layerFromCollection(collection({ renders: { dashboard: { assets: ['ab'], bidx: [1, 2] } } })),
    ).toBeUndefined()
  })

  it('skips collections without renders or without an asset', () => {
    expect(layerFromCollection(collection({}))).toBeUndefined()
    expect(layerFromCollection(collection({ renders: {} }))).toBeUndefined()
    expect(layerFromCollection(collection({ renders: { dashboard: { bidx: [1] } } }))).toBeUndefined()
  })
})
