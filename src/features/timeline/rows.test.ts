import type { StacItem } from 'stac-ts'
import { describe, expect, it } from 'vitest'
import { bboxIntersects, toTimelineRows } from './rows'

const item = (id: string, datetime?: string) => ({ id, properties: { datetime } }) as unknown as StacItem

describe('toTimelineRows', () => {
  it('orders items by time', () => {
    const rows = toTimelineRows([
      item('c', '2024-10-12T00:00:00Z'),
      item('a', '2024-10-02T00:00:00Z'),
      item('b', '2024-10-07T00:00:00Z'),
    ])
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', 'c'])
    expect(rows.every((r) => r.stack === 0)).toBe(true)
  })

  it('stacks items from the same UTC day in time order', () => {
    const rows = toTimelineRows([
      item('late', '2024-10-02T23:59:00Z'),
      item('early', '2024-10-02T00:30:00Z'),
      item('next-day', '2024-10-03T00:00:00Z'),
      item('noon', '2024-10-02T12:00:00Z'),
    ])
    expect(rows.map((r) => [r.id, r.stack])).toEqual([
      ['early', 0],
      ['noon', 1],
      ['late', 2],
      ['next-day', 0],
    ])
  })

  it('labels each row and leaves out items without a time', () => {
    const rows = toTimelineRows([item('undated'), item('scene', '2024-11-23T23:49:00Z')])
    expect(rows).toEqual([
      { id: 'scene', time: Date.UTC(2024, 10, 23, 23, 49), stack: 0, label: '2024-11-23 23:49 UTC', inArea: true },
    ])
  })

  it('handles no items', () => {
    expect(toTimelineRows([])).toEqual([])
  })
})

describe('bboxIntersects', () => {
  const area = [-75, 40, -73, 41]

  it('detects overlap, containment and touching edges', () => {
    expect(bboxIntersects([-74.5, 40.5, -72, 42], area)).toBe(true)
    expect(bboxIntersects([-180, -90, 180, 90], area)).toBe(true)
    expect(bboxIntersects([-74.1, 40.1, -74, 40.2], area)).toBe(true)
    expect(bboxIntersects([-73, 41, -72, 42], area)).toBe(true)
  })

  it('rejects boxes apart on either axis', () => {
    expect(bboxIntersects([-72, 40, -71, 41], area)).toBe(false)
    expect(bboxIntersects([-75, 42, -73, 43], area)).toBe(false)
  })

  it('handles boxes crossing the antimeridian', () => {
    const fiji = [177, -19, -178, -16]
    expect(bboxIntersects(fiji, [178, -18, 179, -17])).toBe(true)
    expect(bboxIntersects(fiji, [-179, -18, -178.5, -17])).toBe(true)
    expect(bboxIntersects(fiji, [0, -18, 10, -17])).toBe(false)
    expect(bboxIntersects(fiji, [170, -18, -170, -17])).toBe(true)
  })

  it('uses the 2D part of a 3D bbox', () => {
    expect(bboxIntersects([-74.5, 40.5, 0, -74, 40.6, 100], area)).toBe(true)
    expect(bboxIntersects([10, 10, 0, 11, 11, 100], area)).toBe(false)
  })
})

describe('toTimelineRows with an area', () => {
  const located = (id: string, bbox?: number[]) =>
    ({ id, bbox, properties: { datetime: '2024-10-02T00:00:00Z' } }) as unknown as StacItem

  it('flags items whose bbox misses the area, or that have no bbox', () => {
    const rows = toTimelineRows(
      [located('here', [-74.5, 40.5, -74, 41]), located('far', [10, 10, 11, 11]), located('nowhere')],
      [-75, 40, -73, 41],
    )
    expect(Object.fromEntries(rows.map((r) => [r.id, r.inArea]))).toEqual({ here: true, far: false, nowhere: false })
  })

  it('keeps every item in area when no area is locked', () => {
    expect(toTimelineRows([located('far', [10, 10, 11, 11])]).map((r) => r.inArea)).toEqual([true])
  })
})
