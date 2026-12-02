import type { Map as MaplibreMap } from 'maplibre-gl'
import { describe, expect, it, vi } from 'vitest'
import { LAYER_ID, SOURCE_ID, syncRasterLayer } from './syncRasterLayer'

/** Just enough of a MapLibre map to record what syncRasterLayer does. */
function fakeMap() {
  const sources: Record<string, { options: Record<string, unknown>; setTiles: ReturnType<typeof vi.fn> }> = {}
  const layers: { id: string; before?: string }[] = []
  const map = {
    getSource: (id: string) => sources[id],
    addSource: vi.fn((id: string, options: Record<string, unknown>) => {
      sources[id] = { options, setTiles: vi.fn() }
    }),
    removeSource: vi.fn((id: string) => delete sources[id]),
    getLayer: (id: string) => layers.find((l) => l.id === id),
    addLayer: vi.fn((layer: { id: string }, before?: string) => layers.push({ id: layer.id, before })),
    removeLayer: vi.fn((id: string) =>
      layers.splice(
        layers.findIndex((l) => l.id === id),
        1,
      ),
    ),
    getStyle: () => ({
      layers: [
        { id: 'water', type: 'fill' },
        { id: 'place-labels', type: 'symbol' },
      ],
    }),
    setPaintProperty: vi.fn(),
  }
  return { map, asMap: map as unknown as MaplibreMap, sources, layers }
}

const TILES = 'https://raster.test/tiles/{z}/{x}/{y}?colormap=a'

describe('syncRasterLayer', () => {
  it('adds the source limited to the item footprint, under the labels', () => {
    const { asMap, sources, layers, map } = fakeMap()
    syncRasterLayer(asMap, TILES, 0.8, '-91.05,32.03,-86.31,39.98')
    expect(sources[SOURCE_ID].options).toMatchObject({
      type: 'raster',
      tiles: [TILES],
      bounds: [-91.05, 32.03, -86.31, 39.98],
    })
    expect(layers).toEqual([{ id: LAYER_ID, before: 'place-labels' }])
    expect(map.setPaintProperty).toHaveBeenCalledWith(LAYER_ID, 'raster-opacity', 0.8)
  })

  it('clamps global footprints to the Web Mercator latitude limit', () => {
    const { asMap, sources } = fakeMap()
    syncRasterLayer(asMap, TILES, 1, '-180,-90,180,90')
    expect(sources[SOURCE_ID].options.bounds).toEqual([-180, -85.05, 180, 85.05])
  })

  it('omits bounds when the item has no footprint', () => {
    const { asMap, sources } = fakeMap()
    syncRasterLayer(asMap, TILES, 1, undefined)
    expect(sources[SOURCE_ID].options).not.toHaveProperty('bounds')
  })

  it('swaps tiles in place when only the colormap changes', () => {
    const { asMap, sources, map } = fakeMap()
    syncRasterLayer(asMap, TILES, 1, '0,0,1,1')
    const source = sources[SOURCE_ID]
    syncRasterLayer(asMap, `${TILES}&b`, 1, '0,0,1,1')
    expect(source.setTiles).toHaveBeenCalledWith([`${TILES}&b`])
    expect(map.addSource).toHaveBeenCalledTimes(1)
    expect(map.removeSource).not.toHaveBeenCalled()
  })

  it('recreates the source when the footprint changes', () => {
    const { asMap, sources, map } = fakeMap()
    syncRasterLayer(asMap, TILES, 1, '0,0,1,1')
    syncRasterLayer(asMap, TILES, 1, '10,10,11,11')
    expect(map.removeLayer).toHaveBeenCalledWith(LAYER_ID)
    expect(map.removeSource).toHaveBeenCalledWith(SOURCE_ID)
    expect(sources[SOURCE_ID].options.bounds).toEqual([10, 10, 11, 11])
  })

  it('removes the layer and source when there are no tiles', () => {
    const { asMap, sources, layers } = fakeMap()
    syncRasterLayer(asMap, TILES, 1, '0,0,1,1')
    syncRasterLayer(asMap, undefined, 1, '0,0,1,1')
    expect(sources[SOURCE_ID]).toBeUndefined()
    expect(layers).toEqual([])
  })

  it('tracks footprints per map', () => {
    const a = fakeMap()
    const b = fakeMap()
    syncRasterLayer(a.asMap, TILES, 1, '0,0,1,1')
    syncRasterLayer(b.asMap, TILES, 1, '5,5,6,6')
    syncRasterLayer(a.asMap, `${TILES}&b`, 1, '0,0,1,1')
    expect(a.map.removeSource).not.toHaveBeenCalled()
  })
})
