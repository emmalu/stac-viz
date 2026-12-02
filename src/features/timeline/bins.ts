/** What the timeline shows: all years, one year's months, or one month's items. Month is 1–12, only with a year. */
export interface Zoom {
  year?: number
  month?: number
}

/** The fields of a timeline row that binning needs. */
interface BinnableRow {
  id: string
  time: number
  inArea: boolean
}

/** One bar: a year, or a month of a year. */
export interface TimeBin {
  label: string
  /** Where clicking the bar zooms to */
  zoom: Zoom
  total: number
  /** Items overlapping the locked area (all of them when nothing is locked) */
  inside: number
  /** Holds the selected item */
  selected: boolean
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const yearOf = (time: number) => new Date(time).getUTCFullYear()
const monthOf = (time: number) => new Date(time).getUTCMonth() + 1

/**
 * The top level worth showing, skipping levels with a single bar: all years,
 * or the one year, or the one month. `rows` must be in time order.
 */
export function rootZoom(rows: BinnableRow[]): Zoom {
  if (rows.length === 0) return {}
  if (new Set(rows.map((row) => yearOf(row.time))).size > 1) return {}
  const year = yearOf(rows[0].time)
  if (new Set(rows.map((row) => monthOf(row.time))).size > 1) return { year }
  return { year, month: monthOf(rows[0].time) }
}

/**
 * Bars above the month level: one per year from the first to the last (empty
 * years included, so gaps show), or one per month of `zoom.year`. UTC throughout.
 */
export function timeBins(rows: BinnableRow[], zoom: Zoom, selectedId: string | undefined): TimeBin[] {
  const bin = (label: string, to: Zoom): TimeBin => ({ label, zoom: to, total: 0, inside: 0, selected: false })
  const add = (target: TimeBin, row: BinnableRow) => {
    target.total++
    if (row.inArea) target.inside++
    if (row.id === selectedId) target.selected = true
  }

  const { year } = zoom
  if (year === undefined) {
    if (rows.length === 0) return []
    const first = yearOf(rows[0].time)
    const last = yearOf(rows[rows.length - 1].time)
    const bins = Array.from({ length: last - first + 1 }, (_, i) => bin(String(first + i), { year: first + i }))
    for (const row of rows) add(bins[yearOf(row.time) - first], row)
    return bins
  }
  const bins = MONTHS.map((label, i) => bin(label, { year, month: i + 1 }))
  for (const row of rows) if (yearOf(row.time) === year) add(bins[monthOf(row.time) - 1], row)
  return bins
}

/** Whether a time falls inside a zoom. */
export function inZoom(time: number, zoom: Zoom): boolean {
  return (
    (zoom.year === undefined || yearOf(time) === zoom.year) &&
    (zoom.month === undefined || monthOf(time) === zoom.month)
  )
}

/** The zoom at the same level as `zoom` that holds `time`, so the view follows prev/next. */
export function zoomAt(time: number, zoom: Zoom): Zoom {
  if (zoom.year === undefined) return {}
  return zoom.month === undefined ? { year: yearOf(time) } : { year: yearOf(time), month: monthOf(time) }
}

/** Breadcrumbs from `root` down to `zoom`; the last one is where you are. */
export function crumbs(root: Zoom, zoom: Zoom): { label: string; zoom: Zoom }[] {
  const list: { label: string; zoom: Zoom }[] = []
  if (root.year === undefined) list.push({ label: 'All years', zoom: {} })
  const showYear = zoom.year !== undefined && root.month === undefined
  if (showYear) list.push({ label: String(zoom.year), zoom: { year: zoom.year } })
  if (zoom.month !== undefined) {
    const month = MONTHS[zoom.month - 1]
    list.push({ label: showYear ? month : `${month} ${zoom.year}`, zoom })
  }
  return list
}
