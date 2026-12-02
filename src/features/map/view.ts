const round = (values: number[]) => values.map((v) => Number(v.toFixed(5)))
const clampLat = (lat: number) => Math.min(90, Math.max(-90, lat))

/**
 * The visible map as [west, south, east, north], longitudes wrapped into
 * -180..180 so panning onto another copy of the world reads the same as the
 * original. A view across the antimeridian comes out with west > east (as a
 * STAC bbox would); a view wider than the world becomes -180..180. Rounded to
 * ~1 m so the URL stays short.
 */
export function wrapView(west: number, south: number, east: number, north: number): number[] {
  if (east - west >= 360) return round([-180, clampLat(south), 180, clampLat(north)])
  const w = west - 360 * Math.floor((west + 180) / 360) // into [-180, 180)
  const e = east - 360 * Math.ceil((east - 180) / 360) // into (-180, 180]
  return round([w, clampLat(south), e, clampLat(north)])
}

/**
 * Corners for `fitBounds` from a [west, south, east, north] box. A box across
 * the antimeridian (west > east) is unwrapped eastward so the map takes the
 * short way round, and latitudes are clamped to what Web Mercator can show.
 */
export function fitCorners(bbox: number[]): [[number, number], [number, number]] {
  const [west, south, east, north] = bbox
  return [
    [west, Math.max(south, -85)],
    [east < west ? east + 360 : east, Math.min(north, 85)],
  ]
}
