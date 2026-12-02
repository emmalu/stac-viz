import { describe, expect, it } from 'vitest'
import {
  breaksForCount,
  canUseLogBreaks,
  classBreaks,
  classLabels,
  exactValue,
  isValidScheme,
  linearScheme,
  logBreaksFor,
  schemeFromColormap,
  splitPoint,
} from './classes'

describe('schemeFromColormap', () => {
  it('reads an interval colormap, sorted by lower bound', () => {
    const scheme = schemeFromColormap([
      [
        [25000, 50000],
        [62, 134, 158, 255],
      ],
      [
        [0, 25000],
        [63, 42, 107, 255],
      ],
      [
        [50000, 10000000],
        [207, 73, 49, 255],
      ],
    ])
    expect(scheme).toEqual({
      breaks: [0, 25000, 50000, 10000000],
      colors: ['#3f2a6b', '#3e869e', '#cf4931'],
    })
  })

  it('turns discrete codes into one class per code, each running to the next code', () => {
    // OPERA DSWx WTR: gaps between codes, 255 is transparent fill
    const scheme = schemeFromColormap({
      '1': [30, 100, 200, 255],
      '2': [120, 190, 235, 255],
      '3': [0, 150, 120, 255],
      '251': [140, 140, 140, 160],
      '252': [225, 225, 235, 160],
      '255': [0, 0, 0, 0],
    })
    expect(scheme).toEqual({
      breaks: [1, 2, 3, 251, 252, 253],
      colors: ['#1e64c8', '#78beeb', '#009678', '#8c8c8c', '#e1e1eb'],
    })
  })

  it('sorts discrete codes numerically, not as strings', () => {
    const scheme = schemeFromColormap({ '10': [0, 0, 0, 255], '9': [255, 255, 255, 255] })
    expect(scheme?.breaks).toEqual([9, 10, 11])
  })

  it('leaves out transparent codes (nodata / clear)', () => {
    // planet cloud mask: 0 and 999 are transparent
    const scheme = schemeFromColormap({ '0': [0, 0, 0, 0], '1': [255, 255, 255, 255], '999': [0, 0, 0, 0] })
    expect(scheme).toEqual({ breaks: [1, 2], colors: ['#ffffff'] })
  })

  it('returns undefined when there is nothing usable', () => {
    expect(schemeFromColormap(undefined)).toBeUndefined()
    expect(schemeFromColormap('viridis')).toBeUndefined()
    expect(schemeFromColormap([])).toBeUndefined()
    expect(schemeFromColormap({ '255': [0, 0, 0, 0] })).toBeUndefined()
  })

  it('returns undefined for an interval colormap whose ranges overlap', () => {
    expect(
      schemeFromColormap([
        [
          [0, 10],
          [0, 0, 0, 255],
        ],
        [
          [0, 5],
          [255, 255, 255, 255],
        ],
      ]),
    ).toBeUndefined()
  })
})

describe('linearScheme', () => {
  const ramp = ['#000000', '#ffffff']

  it('splits the range into equal classes, rounded to 3 significant digits of the span', () => {
    // span 2 → steps of 0.01
    expect(linearScheme(-1, 1, ramp).breaks).toEqual([-1, -0.67, -0.33, 0, 0.33, 0.67, 1])
  })

  it('keeps whole numbers for large ranges', () => {
    expect(linearScheme(13000, 16000, ramp).breaks).toEqual([13000, 13500, 14000, 14500, 15000, 15500, 16000])
  })

  it('keeps enough precision for small ranges', () => {
    expect(linearScheme(-0.1, 0.2, ramp).breaks).toEqual([-0.1, -0.05, 0, 0.05, 0.1, 0.15, 0.2])
  })

  it('samples colors evenly along the palette, ends included', () => {
    const { colors } = linearScheme(0, 1, ramp, 3)
    expect(colors).toEqual(['#000000', '#808080', '#ffffff'])
  })

  it('honours the class count and always gives a valid scheme', () => {
    const scheme = linearScheme(-40, 40, ramp, 4)
    expect(scheme.colors).toHaveLength(4)
    expect(scheme.breaks).toHaveLength(5)
    expect(isValidScheme(scheme)).toBe(true)
  })
})

describe('classLabels', () => {
  it('labels a one-wide integer class with just its code', () => {
    expect(classLabels({ breaks: [1, 2, 3, 251, 252], colors: ['#000000', '#000000', '#000000', '#000000'] })).toEqual([
      '1',
      '2',
      '3–251',
      '251',
    ])
  })

  it('still labels ranges and the open top class as before', () => {
    expect(classLabels({ breaks: [0, 25000, 450000, 10000000], colors: ['#000000', '#000000', '#000000'] })).toEqual([
      '0–25K',
      '25K–450K',
      '≥ 450K',
    ])
  })

  it('does not treat a one-wide fractional class as a code', () => {
    expect(classLabels({ breaks: [0.5, 1.5, 3], colors: ['#000000', '#000000'] }, false)).toEqual(['0.5–1.5', '1.5–3'])
  })
})

describe('classBreaks', () => {
  it('uses linear breaks for ranges that cross zero or stay below 10', () => {
    expect(classBreaks(-1, 1, 4)).toEqual([-1, -0.5, 0, 0.5, 1])
    expect(classBreaks(0.2, 0.4, 2)).toEqual([0.2, 0.3, 0.4])
    expect(isValidScheme({ breaks: classBreaks(-1, 1, 4), colors: ['#000000', '#111111', '#222222', '#333333'] })).toBe(
      true,
    )
  })

  it('keeps log breaks for non-negative data spanning orders of magnitude', () => {
    expect(canUseLogBreaks(4.8, 142823)).toBe(true)
    expect(canUseLogBreaks(0, 100)).toBe(true)
    expect(canUseLogBreaks(-1, 1)).toBe(false)
    expect(canUseLogBreaks(0, 1)).toBe(false)
    const breaks = classBreaks(1, 1000, 3)
    expect(breaks).toEqual([1, 10, 100, 1000])
  })
})

describe('splitPoint', () => {
  it('splits fractional classes inside their edges', () => {
    expect(splitPoint(0.2, 0.4)).toBe(0.3)
    expect(splitPoint(-1, -0.5)).toBe(-0.75)
  })

  it('keeps whole-number midpoints, and the geometric one for wide positive classes', () => {
    expect(splitPoint(25000, 50000)).toBe(37500)
    expect(splitPoint(450000, 10000000)).toBe(2121320)
  })
})

describe('zero-width ranges', () => {
  it('split and linear breaks do not throw when the bounds are equal', () => {
    expect(splitPoint(5, 5)).toBe(5)
    expect(() => linearScheme(5, 5, ['#000000', '#ffffff'])).not.toThrow()
  })
})

describe('breaksForCount', () => {
  it('keeps the outer bounds and spans the data range inside them', () => {
    expect(breaksForCount([-1, 0, 1], 4, { min: -0.8, max: 0.8 })).toEqual([-1, -0.4, 0, 0.4, 1])
  })

  it('falls back to the bounds when they sit outside the data range', () => {
    const next = breaksForCount([200_000, 1_000_000, 10_000_000], 4, { min: 4.8, max: 142_823 })
    expect(isValidScheme({ breaks: next, colors: ['#000000', '#111111', '#222222', '#333333'] })).toBe(true)
    expect([next[0], next[4]]).toEqual([200_000, 10_000_000])
  })
})

describe('logBreaksFor', () => {
  it('keeps the low end and the open top of the current scheme', () => {
    const next = logBreaksFor([0, 25_000, 10_000_000], { min: 4.8, max: 142_823 })
    expect(next[0]).toBe(0)
    expect(next[2]).toBe(10_000_000)
    expect(next[1]).toBeGreaterThan(0)
  })
})

describe('exactValue', () => {
  it('shows small values with their decimals and large ones whole', () => {
    expect(exactValue(0.3789643)).toBe('0.378964')
    expect(exactValue(0.63)).toBe('0.63')
    expect(exactValue(502_454.56)).toBe('502,455')
  })
})
