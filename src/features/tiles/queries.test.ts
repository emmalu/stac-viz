import { describe, expect, it } from 'vitest'
import type { LayerConfig } from '../catalog/layers'
import { classCountsQuery } from './queries'

describe('classCountsQuery placeholderData', () => {
  const layer = { id: 'ndvi' } as LayerConfig
  const previous = { counts: [1, 2] }
  type Placeholder = (previous: unknown, query: unknown) => unknown
  const placeholder = classCountsQuery(layer, 'item', [0, 1]).placeholderData as Placeholder

  it('keeps the previous counts while the same layer re-classes', () => {
    expect(placeholder(previous, { queryKey: ['class-counts', 'ndvi', 'item', [0, 0.5]] })).toBe(previous)
  })

  it('drops them when the previous query was another layer', () => {
    expect(placeholder(previous, { queryKey: ['class-counts', 'gaia', 'item', [0, 1]] })).toBeUndefined()
  })

  it('has nothing to keep on the first query', () => {
    expect(placeholder(undefined, undefined)).toBeUndefined()
  })
})
