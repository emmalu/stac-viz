import { describe, expect, it } from 'vitest'
import { crumbs, inZoom, rootZoom, timeBins, zoomAt } from './bins'

const row = (id: string, iso: string, inArea = true) => ({ id, time: Date.parse(iso), inArea })

const rows = [
  row('a', '2022-03-05T00:00:00Z'),
  row('b', '2024-10-02T00:00:00Z', false),
  row('c', '2024-10-12T23:00:00Z'),
  row('d', '2024-12-31T23:59:00Z'),
]

describe('rootZoom', () => {
  it('starts at all years when items span several', () => {
    expect(rootZoom(rows)).toEqual({})
  })

  it('skips to the year, or the month, when that is all there is', () => {
    expect(rootZoom(rows.slice(1))).toEqual({ year: 2024 })
    expect(rootZoom(rows.slice(1, 3))).toEqual({ year: 2024, month: 10 })
  })

  it('handles no items', () => {
    expect(rootZoom([])).toEqual({})
  })
})

describe('timeBins', () => {
  it('makes one bar per year, keeping empty years so gaps show', () => {
    const bins = timeBins(rows, {}, 'c')
    expect(bins.map((b) => [b.label, b.total, b.inside, b.selected])).toEqual([
      ['2022', 1, 1, false],
      ['2023', 0, 0, false],
      ['2024', 3, 2, true],
    ])
    expect(bins[2].zoom).toEqual({ year: 2024 })
  })

  it('makes twelve month bars for a year, in UTC', () => {
    const bins = timeBins(rows, { year: 2024 }, 'a')
    expect(bins).toHaveLength(12)
    expect(bins[9]).toEqual({ label: 'Oct', zoom: { year: 2024, month: 10 }, total: 2, inside: 1, selected: false })
    expect(bins[11].total).toBe(1)
    expect(bins.reduce((sum, b) => sum + b.total, 0)).toBe(3)
  })

  it('makes no bars without items', () => {
    expect(timeBins([], {}, undefined)).toEqual([])
  })
})

describe('inZoom and zoomAt', () => {
  const oct12 = Date.parse('2024-10-12T23:00:00Z')

  it('checks a time against each level', () => {
    expect(inZoom(oct12, {})).toBe(true)
    expect(inZoom(oct12, { year: 2024 })).toBe(true)
    expect(inZoom(oct12, { year: 2024, month: 10 })).toBe(true)
    expect(inZoom(oct12, { year: 2024, month: 11 })).toBe(false)
    expect(inZoom(oct12, { year: 2023 })).toBe(false)
  })

  it('moves to the zoom that holds a time, keeping the level', () => {
    expect(zoomAt(oct12, {})).toEqual({})
    expect(zoomAt(oct12, { year: 2022 })).toEqual({ year: 2024 })
    expect(zoomAt(oct12, { year: 2022, month: 3 })).toEqual({ year: 2024, month: 10 })
  })
})

describe('crumbs', () => {
  it('runs from all years down to a month', () => {
    expect(crumbs({}, { year: 2024, month: 10 })).toEqual([
      { label: 'All years', zoom: {} },
      { label: '2024', zoom: { year: 2024 } },
      { label: 'Oct', zoom: { year: 2024, month: 10 } },
    ])
  })

  it('starts at the root, naming the year on a month-only root', () => {
    expect(crumbs({ year: 2024 }, { year: 2024 })).toEqual([{ label: '2024', zoom: { year: 2024 } }])
    expect(crumbs({ year: 2024, month: 10 }, { year: 2024, month: 10 })).toEqual([
      { label: 'Oct 2024', zoom: { year: 2024, month: 10 } },
    ])
  })
})
