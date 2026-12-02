import { describe, expect, it } from 'vitest'
import { layersQuery } from './queries'
import type { VedaCollection } from './stac'

describe('layersQuery', () => {
  it('keeps only collections that make a layer', () => {
    const select = layersQuery().select!
    const collections = [
      { id: 'single', renders: { dashboard: { assets: ['a'], bidx: [1] } } },
      { id: 'rgb', renders: { dashboard: { assets: ['b'], bidx: [1, 2, 3] } } },
      { id: 'two', renders: { dashboard: { assets: ['c'], bidx: [1, 2] } } },
      { id: 'none' },
    ] as VedaCollection[]
    expect(select(collections).map((layer) => [layer.id, layer.kind])).toEqual([
      ['single', 'classified'],
      ['rgb', 'rgb'],
    ])
  })

  it('selects with a stable function, so layer objects keep their identity', () => {
    expect(layersQuery().select).toBe(layersQuery().select)
  })
})
