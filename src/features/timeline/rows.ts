import { bbox2d, itemLabel, itemTime, type StacItem } from '../catalog/stac'

export interface TimelineRow {
  id: string
  time: number
  /** Position in its UTC day's stack, 0 at the bottom */
  stack: number
  label: string
  /** False when an area is locked and the item's bbox misses it */
  inArea: boolean
}

const DAY = 24 * 60 * 60 * 1000

/**
 * Items in time order, with same-day items stacked. Items without a datetime are left out.
 * With an `area`, each row says whether the item's bbox overlaps it.
 */
export function toTimelineRows(items: StacItem[], area?: number[]): TimelineRow[] {
  const rows = items
    .map((item) => ({
      id: item.id,
      time: itemTime(item),
      stack: 0,
      label: itemLabel(item),
      inArea: !area || (item.bbox !== undefined && bboxIntersects(item.bbox, area)),
    }))
    .filter((row) => !Number.isNaN(row.time))
    .sort((a, b) => a.time - b.time)
  const perDay = new Map<number, number>()
  for (const row of rows) {
    const day = Math.floor(row.time / DAY)
    row.stack = perDay.get(day) ?? 0
    perDay.set(day, row.stack + 1)
  }
  return rows
}

/**
 * Whether two [west, south, east, north] boxes overlap (touching counts). A 3D
 * bbox uses its 2D part. A box crossing the antimeridian (west > east, as STAC
 * allows) covers west..180 and -180..east.
 */
export function bboxIntersects(a: number[], b: number[]): boolean {
  const [aw, as, ae, an] = bbox2d(a)
  const [bw, bs, be, bn] = bbox2d(b)
  if (as > bn || bs > an) return false
  return lonSpans(aw, ae).some(([w1, e1]) => lonSpans(bw, be).some(([w2, e2]) => w1 <= e2 && w2 <= e1))
}

const lonSpans = (west: number, east: number) =>
  west <= east
    ? [[west, east]]
    : [
        [west, 180],
        [-180, east],
      ]
