/**
 * A categorical (interval) color scheme: `breaks` has one more entry than
 * `colors`. Class i covers [breaks[i], breaks[i + 1]).
 */
export interface ClassScheme {
  breaks: number[]
  colors: string[] // '#rrggbb'
}

/** titiler interval colormap entry: [[min, max], [r, g, b, a]] */
export type IntervalColormap = Array<[[number, number], [number, number, number, number]]>

export function hexToRgba(hex: string): [number, number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 255]
}

export function rgbToHex([r, g, b]: readonly number[]): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export function isValidScheme(scheme: ClassScheme | undefined): scheme is ClassScheme {
  if (!scheme) return false
  const { breaks, colors } = scheme
  if (colors.length === 0 || breaks.length !== colors.length + 1) return false
  if (breaks.some((b) => !Number.isFinite(b))) return false
  for (let i = 1; i < breaks.length; i++) {
    if (breaks[i] <= breaks[i - 1]) return false
  }
  return colors.every((c) => /^#[0-9a-f]{6}$/i.test(c))
}

/** JSON string for titiler's `colormap` query parameter. */
export function toColormapParam(scheme: ClassScheme): string {
  const cmap: IntervalColormap = scheme.colors.map((color, i) => [
    [scheme.breaks[i], scheme.breaks[i + 1]],
    hexToRgba(color),
  ])
  return JSON.stringify(cmap)
}

/**
 * Seed a scheme from a STAC `renders` colormap. Handles interval colormaps
 * (`[[[min, max], rgba], …]`) and discrete value→color maps
 * (`{"1": rgba, …}`). Returns undefined for anything else.
 */
export function schemeFromColormap(colormap: unknown): ClassScheme | undefined {
  let scheme: ClassScheme
  if (Array.isArray(colormap)) {
    if (colormap.length === 0) return undefined
    const sorted = [...(colormap as IntervalColormap)].sort((a, b) => a[0][0] - b[0][0])
    scheme = {
      breaks: [sorted[0][0][0], ...sorted.map((e) => e[0][1])],
      colors: sorted.map((e) => rgbToHex(e[1])),
    }
  } else if (colormap && typeof colormap === 'object') {
    // Integer codes: code v becomes the class [v, next code), and the last
    // one [v, v + 1). Fully transparent codes are nodata/fill, so leave them out.
    const sorted = Object.entries(colormap as Record<string, number[]>)
      .filter(([, rgba]) => rgba[3] !== 0)
      .map(([value, rgba]) => [Number(value), rgba] as const)
      .sort((a, b) => a[0] - b[0])
    if (sorted.length === 0) return undefined
    scheme = {
      breaks: [...sorted.map(([value]) => value), sorted[sorted.length - 1][0] + 1],
      colors: sorted.map(([, rgba]) => rgbToHex(rgba)),
    }
  } else {
    return undefined
  }
  return isValidScheme(scheme) ? scheme : undefined
}

/**
 * Equal-width classes across [min, max] (e.g. a render's `rescale`), with
 * colors sampled evenly from `palette` (e.g. a titiler named colormap).
 */
export function linearScheme(min: number, max: number, palette: string[], classes = 6): ClassScheme {
  return { breaks: linearBreaks(min, max, classes), colors: resamplePalette(palette, classes) }
}

/** Equal-width breaks from min to max, rounded to 3 significant digits of the range. */
export function linearBreaks(min: number, max: number, classes: number): number[] {
  return Array.from({ length: classes + 1 }, (_, i) => roundTo(min + ((max - min) * i) / classes, max - min))
}

/**
 * Log breaks only suit non-negative data spanning at least an order of
 * magnitude above 1 (like built-up m²); `logBreaks` floors at 1, so a range
 * like NDVI's -1..1 would land every value in the first class.
 */
export function canUseLogBreaks(min: number, max: number): boolean {
  return min >= 0 && max >= 10 * Math.max(min, 1)
}

/** Breaks for a new class count: log where the range suits it, linear otherwise. */
export function classBreaks(min: number, max: number, classes: number): number[] {
  return canUseLogBreaks(min, max) ? logBreaks(min, max, classes) : linearBreaks(min, max, classes)
}

/**
 * Where to split the class [lo, hi]: the geometric midpoint for positive
 * classes spanning over 10×, else the middle, rounded to the class's precision
 * so 0.2–0.4 splits at 0.3 (not at a rounded 0).
 */
export function splitPoint(lo: number, hi: number): number {
  const mid = lo > 0 && hi / lo > 10 ? Math.sqrt(lo * hi) : (lo + hi) / 2
  return roundTo(mid, hi - lo)
}

/**
 * Round to 3 significant digits of the range: across [-1, 1] (span 2), -0.6666… becomes -0.67.
 * An empty or invalid span (equal breaks, `rescale` [[5, 5]]) leaves the value as is.
 */
function roundTo(value: number, span: number): number {
  if (!(span > 0) || !Number.isFinite(span)) return value
  const decimals = Math.min(100, Math.max(0, 2 - Math.floor(Math.log10(span))))
  return Number(value.toFixed(decimals))
}

/**
 * Breaks for `classes` classes, keeping the scheme's outer bounds. Inner breaks
 * span the data `range` where it overlaps the current bounds (overview stats
 * understate the true extremes), or the bounds themselves otherwise.
 */
export function breaksForCount(breaks: number[], classes: number, range?: { min: number; max: number }): number[] {
  const lo = breaks[0]
  const hi = breaks[breaks.length - 1]
  const min = range ? Math.max(lo, range.min) : lo
  const max = range ? Math.min(hi, range.max) : hi
  const next = min < max ? classBreaks(min, max, classes) : classBreaks(lo, hi, classes)
  // Keep the outer bounds so nothing falls off the ends (when they still bracket the inner breaks).
  if (classes === 1 || lo < next[1]) next[0] = lo
  if (classes === 1 || hi > next[classes - 1]) next[classes] = hi
  return next
}

/**
 * Log breaks across the data range for the scheme's class count. The scheme's
 * own outer bounds are kept when they reach further: overview stats are
 * smoothed, so full-resolution values run below the overview min and above its max.
 */
export function logBreaksFor(breaks: number[], range: { min: number; max: number }): number[] {
  const classes = breaks.length - 1
  const next = logBreaks(range.min, range.max, classes)
  next[0] = Math.min(next[0], breaks[0])
  next[classes] = Math.max(next[classes], breaks[classes])
  return next
}

/** Index of the class a value falls into, or -1. */
export function classIndex(value: number, scheme: ClassScheme): number {
  const { breaks } = scheme
  for (let i = 0; i < breaks.length - 1; i++) {
    if (value >= breaks[i] && value < breaks[i + 1]) return i
  }
  return -1
}

const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

/** A point value at full precision for reading, e.g. 502,454.56 → "502,455" and 0.3789643 → "0.378964". */
export function exactValue(value: number): string {
  return value.toLocaleString('en-US', { maximumSignificantDigits: 6 })
}

export function formatValue(value: number): string {
  return Math.abs(value) >= 10_000 ? compact.format(value) : value.toLocaleString('en-US')
}

/** Human labels like "1K–2.5K", with the open top class shown as "≥ 450K". */
export function classLabels(scheme: ClassScheme, openTop = true): string[] {
  return scheme.colors.map((_, i) => {
    const lo = scheme.breaks[i]
    const hi = scheme.breaks[i + 1]
    if (Number.isInteger(lo) && hi === lo + 1) return formatValue(lo) // a single integer code
    if (openTop && i === scheme.colors.length - 1) return `≥ ${formatValue(lo)}`
    return `${formatValue(lo)}–${formatValue(hi)}`
  })
}

/** Geometrically spaced breaks, useful for heavily skewed data. */
export function logBreaks(min: number, max: number, classes: number): number[] {
  const lo = Math.max(min, 1)
  const hi = Math.max(max, lo * 10)
  const step = Math.log10(hi / lo) / classes
  const breaks = Array.from({ length: classes + 1 }, (_, i) => niceRound(lo * 10 ** (step * i)))
  // never cut off the top of the data after rounding
  breaks[classes] = Math.max(breaks[classes], Math.ceil(hi))
  // keep strictly increasing after rounding
  for (let i = 1; i < breaks.length; i++) {
    if (breaks[i] <= breaks[i - 1]) breaks[i] = breaks[i - 1] + 1
  }
  return breaks
}

function niceRound(value: number): number {
  if (value < 10) return Math.round(value)
  const magnitude = 10 ** Math.floor(Math.log10(value) - 1)
  return Math.round(value / magnitude) * magnitude
}

/** Linear interpolation between two hex colors. */
export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgba(a)
  const cb = hexToRgba(b)
  return rgbToHex(ca.slice(0, 3).map((v, i) => Math.round(v + (cb[i] - v) * t)))
}

/** Resample an existing palette to `n` colors (keeps the same look). */
export function resamplePalette(colors: string[], n: number): string[] {
  if (colors.length === 0) return []
  if (n === 1) return [colors[0]]
  return Array.from({ length: n }, (_, i) => {
    const pos = (i / (n - 1)) * (colors.length - 1)
    const lo = Math.floor(pos)
    const hi = Math.min(lo + 1, colors.length - 1)
    return mixHex(colors[lo], colors[hi], pos - lo)
  })
}

export const FALLBACK_SCHEME: ClassScheme = {
  breaks: [1, 10, 100, 1_000, 10_000, 100_000, 1_000_000],
  colors: ['#3f2a6b', '#3e869e', '#73c0c3', '#f7e99c', '#e78e41', '#cf4931'],
}
