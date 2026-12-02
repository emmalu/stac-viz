import { type ClassScheme, classLabels } from './classes'

export interface ClassShareRow {
  label: string
  share: number
  count: number
  color: string
}

/** Turn per-class pixel counts into chart rows. */
export function toShareRows(scheme: ClassScheme, counts: number[]): ClassShareRow[] {
  const labels = classLabels(scheme)
  const total = counts.reduce((a, b) => a + b, 0) || 1
  return scheme.colors.map((color, i) => ({
    label: labels[i],
    count: counts[i] ?? 0,
    share: (counts[i] ?? 0) / total,
    color,
  }))
}
