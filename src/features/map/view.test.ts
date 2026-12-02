import { describe, expect, it } from 'vitest'
import { fitCorners, wrapView } from './view'

describe('wrapView', () => {
  it('keeps a view on the main world copy', () => {
    expect(wrapView(-87.1, 30.4, -86.6, 30.7)).toEqual([-87.1, 30.4, -86.6, 30.7])
    expect(wrapView(-180, -10, 180, 10)).toEqual([-180, -10, 180, 10])
  })

  it('wraps a view panned onto another world copy', () => {
    expect(wrapView(499.5, 35, 500, 36)).toEqual([139.5, 35, 140, 36])
    expect(wrapView(190, 0, 210, 10)).toEqual([-170, 0, -150, 10])
  })

  it('gives west > east for a view across the antimeridian', () => {
    expect(wrapView(170, -20, 190, -10)).toEqual([170, -20, -170, -10])
  })

  it('treats a view wider than the world as the whole world', () => {
    expect(wrapView(-300, -95, 300, 95)).toEqual([-180, -90, 180, 90])
  })
})

describe('fitCorners', () => {
  it('clamps the poles and unwraps an antimeridian box eastward', () => {
    expect(fitCorners([-180, -90, 180, 90])).toEqual([
      [-180, -85],
      [180, 85],
    ])
    expect(fitCorners([170, -20, -170, -10])).toEqual([
      [170, -20],
      [190, -10],
    ])
  })
})
