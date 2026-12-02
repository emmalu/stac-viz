import { describe, expect, it } from 'vitest'
import { exampleTile, prettyJson } from './format'

const template = 'https://raster.test/tiles/WebMercatorQuad/{z}/{x}/{y}@1x?colormap=x'

describe('exampleTile', () => {
  it('is the single world tile for a global bbox', () => {
    expect(exampleTile(template, [-180, -90, 180, 90])).toBe(
      'https://raster.test/tiles/WebMercatorQuad/0/0/0@1x?colormap=x',
    )
  })

  it('zooms in so a small bbox spans about one tile, centered on it', () => {
    // ~1° around Manhattan → z8, the tile containing (-74, 40.7)
    expect(exampleTile(template, [-74.5, 40.2, -73.5, 41.2])).toContain('/8/75/96@1x')
  })

  it('handles 3D bboxes', () => {
    expect(exampleTile(template, [-180, -90, 0, 180, 90, 100])).toContain('/0/0/0@1x')
  })
})

describe('prettyJson', () => {
  it('keeps arrays of plain values on one line', () => {
    expect(
      prettyJson({
        bidx: [1],
        colormap: [
          [
            [0, 25000],
            [63, 42, 107, 255],
          ],
        ],
      }),
    ).toBe(
      [
        '{',
        '  "bidx": [1],',
        '  "colormap": [',
        '    [',
        '      [0, 25000],',
        '      [63, 42, 107, 255]',
        '    ]',
        '  ]',
        '}',
      ].join('\n'),
    )
  })

  it('leaves objects and strings alone', () => {
    expect(prettyJson({ assets: ['a b'], nested: { x: 1 } })).toBe(
      '{\n  "assets": ["a b"],\n  "nested": {\n    "x": 1\n  }\n}',
    )
  })
})
