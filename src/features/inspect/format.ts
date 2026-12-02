/** The tile covering the center of `bbox`, at the zoom where the bbox spans about one tile. */
export function exampleTile(template: string, bbox: number[]): string {
  const [west, south, east, north] = bbox.length === 6 ? [bbox[0], bbox[1], bbox[3], bbox[4]] : bbox
  const z = Math.max(0, Math.min(12, Math.floor(Math.log2(360 / Math.max(east - west, 1e-6)))))
  const n = 2 ** z
  const lon = (west + east) / 2
  const lat = Math.max(-85, Math.min(85, (south + north) / 2)) * (Math.PI / 180)
  const x = Math.min(n - 1, Math.floor(((lon + 180) / 360) * n))
  const y = Math.min(n - 1, Math.floor(((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * n))
  return template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
}

/** Indented JSON, with arrays of plain values kept on one line ([0, 25000]). */
export function prettyJson(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(
    /\[\s+([^[\]{}]*?)\s+\]/g,
    (_, inner: string) => `[${inner.replace(/\s+/g, ' ')}]`,
  )
}
