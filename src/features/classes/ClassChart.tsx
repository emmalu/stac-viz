import { barY, defineChart } from '@tanstack/charts'
import { Chart } from '@tanstack/charts/react'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { tooltip } from '@tanstack/charts/tooltip'
import { useMemo } from 'react'
import type { ClassShareRow } from './shares'

const percent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
})

interface ClassChartProps {
  rows: ClassShareRow[]
  height?: number
  ariaLabel?: string
}

/**
 * Bar chart of the share of valid pixels in each class, colored to match the
 * map. Generic over any ClassShareRow[], so it works for every layer.
 */
export function ClassChart({ rows, height = 220, ariaLabel = 'Pixel distribution per class' }: ClassChartProps) {
  const definition = useMemo(
    () =>
      defineChart({
        marks: [
          barY(rows, {
            x: 'label',
            y: 'share',
            fill: (row) => row.color,
          }),
        ],
        scales: {
          x: {
            scale: () => scaleBand<string>().padding(0.15),
          },
          y: {
            scale: scaleLinear,
            nice: true,
            grid: true,
            axis: {
              ticks: { count: 4, format: (value) => percent.format(value) },
            },
          },
        },
        tooltip,
      }),
    [rows],
  )

  return <Chart definition={definition} height={height} ariaLabel={ariaLabel} />
}
