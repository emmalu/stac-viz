import { barY, defineChart, dot } from '@tanstack/charts'
import { Chart } from '@tanstack/charts/react'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { tooltip } from '@tanstack/charts/tooltip'
import { useMemo } from 'react'
import { crumbs, inZoom, rootZoom, type TimeBin, timeBins, type Zoom, zoomAt } from './bins'
import type { TimelineRow } from './rows'

const DAY = 24 * 60 * 60 * 1000
/** Both views share one height, so the strip doesn't jump when zooming. */
const CHART_HEIGHT = 120
/** Roughly the plot height left after the date axis. */
const PLOT_HEIGHT = 90
const dayFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

/** The nearest in-area row from `from` in direction `delta` (±1), not counting `from` itself. */
function nearestInArea(rows: TimelineRow[], from: number, delta: number): TimelineRow | undefined {
  for (let i = from + delta; i >= 0 && i < rows.length; i += delta) if (rows[i].inArea) return rows[i]
  return undefined
}

interface ItemTimelineProps {
  rows: TimelineRow[]
  selectedId: string | undefined
  /** The zoom from the URL; empty means the top level worth showing */
  zoom: Zoom
  /** Select an item and/or zoom; both are always given */
  onNavigate: (next: { item: string | undefined } & Zoom) => void
  /** Whether an area is locked; rows outside it are dimmed and skipped by prev/next */
  locked: boolean
  onToggleLock: () => void
}

/**
 * A layer's items over time, drilled down by clicking: bars per year, then per
 * month, then one dot per item in that month (same-day items stacked, which is
 * the daily distribution). The breadcrumb zooms back out. Levels with a single
 * bar are skipped, and prev/next move the view along when they leave it.
 */
export function ItemTimeline({ rows, selectedId, zoom, onNavigate, locked, onToggleLock }: ItemTimelineProps) {
  const root = useMemo(() => rootZoom(rows), [rows])
  const view = zoom.year === undefined ? root : zoom
  const index = rows.findIndex((row) => row.id === selectedId)

  const prev = index < 0 ? undefined : nearestInArea(rows, index, -1)
  const next = index < 0 ? undefined : nearestInArea(rows, index, 1)
  const inside = rows.filter((row) => row.inArea).length
  const step = (row: TimelineRow) =>
    onNavigate({
      item: row.id,
      ...(inZoom(row.time, view) ? zoom : zoomAt(row.time, view)),
    })

  const trail = crumbs(root, view)

  return (
    <section className="panel timeline">
      <header className="panel-header">
        <button
          type="button"
          className="btn-primary btn-icon"
          onClick={() => prev && step(prev)}
          disabled={!prev}
          aria-label="Previous item"
        >
          <Icon d="M15 6l-6 6 6 6" />
        </button>
        <strong className="timeline-date">{rows[index]?.label ?? 'Select an item'}</strong>
        <button
          type="button"
          className="btn-primary btn-icon"
          onClick={() => next && step(next)}
          disabled={!next}
          aria-label="Next item"
        >
          <Icon d="M9 6l6 6-6 6" />
        </button>
        <span className="muted small">
          {locked
            ? `${inside} of ${rows.length} items in this area`
            : index >= 0
              ? `${index + 1} of ${rows.length}`
              : `${rows.length} items`}
        </span>
        {/* The label says what a click does; the fill, icon and count show the state (so no aria-pressed). */}
        <button type="button" className="btn-toggle" onClick={onToggleLock} data-on={locked || undefined}>
          <Icon d={locked ? LOCKED : UNLOCKED} />
          {locked ? 'Unlock the area' : 'Lock to this area'}
        </button>
      </header>
      <nav className="crumbs small" aria-label="Timeline zoom">
        {trail.map((crumb, i) =>
          i < trail.length - 1 ? (
            <span key={crumb.label}>
              <button type="button" className="link" onClick={() => onNavigate({ item: selectedId, ...crumb.zoom })}>
                {crumb.label}
              </button>
              {' › '}
            </span>
          ) : (
            <strong key={crumb.label} aria-current="location">
              {crumb.label}
            </strong>
          ),
        )}
        {view.month === undefined && <span className="muted"> · click a bar to zoom in</span>}
      </nav>
      {view.year !== undefined && view.month !== undefined ? (
        <MonthDots
          rows={rows.filter((row) => inZoom(row.time, view))}
          year={view.year}
          month={view.month}
          selectedId={selectedId}
          onSelect={(id) => onNavigate({ item: id, ...zoom })}
        />
      ) : (
        <ZoomBars
          bins={timeBins(rows, view, selectedId)}
          locked={locked}
          onZoom={(to) => onNavigate({ item: selectedId, ...to })}
        />
      )}
    </section>
  )
}

const LOCKED = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z'
const UNLOCKED = 'M7 11V8a5 5 0 0 1 9.6-2M5 11h14v10H5z'

/** A 24px stroke icon from one path. */
function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const barTooltip = (bin: TimeBin, locked: boolean) =>
  `${bin.label}: ${bin.total} item${bin.total === 1 ? '' : 's'}${locked ? `, ${bin.inside} in this area` : ''}`

/** One bar per year or month; the part outside a locked area is faint, the selected item's bar is highlighted. */
function ZoomBars({ bins, locked, onZoom }: { bins: TimeBin[]; locked: boolean; onZoom: (zoom: Zoom) => void }) {
  const definition = useMemo(
    () =>
      defineChart({
        marks: [
          barY(bins, {
            id: 'outside',
            x: 'label',
            y1: 'inside',
            y2: 'total',
            key: 'label',
            fill: 'currentColor',
            fillOpacity: 0.15,
          }),
          barY(bins, {
            id: 'inside',
            x: 'label',
            y1: 0,
            y2: 'inside',
            key: 'label',
            fill: (bin) => (bin.selected ? 'var(--accent)' : 'currentColor'),
            fillOpacity: 0.55,
          }),
        ],
        scales: {
          x: { scale: () => scaleBand<string>().padding(0.15) },
          y: { scale: scaleLinear, nice: true, axis: { ticks: { count: 2 } } },
        },
        tooltip: {
          use: tooltip,
          format: (point) => barTooltip(point.datum as TimeBin, locked),
        },
      }),
    [bins, locked],
  )
  return (
    <Chart
      definition={definition}
      height={CHART_HEIGHT}
      ariaLabel={`Items per ${bins.length === 12 ? 'month' : 'year'}; select a bar to zoom in`}
      onSelect={(point) => {
        const bin = point?.datum as TimeBin | undefined
        if (bin?.total) onZoom(bin.zoom)
      }}
    />
  )
}

interface MonthDotsProps {
  rows: TimelineRow[]
  year: number
  month: number
  selectedId: string | undefined
  onSelect: (id: string) => void
}

/** One dot per item across the whole month, same-day items stacked; dots outside a locked area are faint. */
function MonthDots({ rows, year, month, selectedId, onSelect }: MonthDotsProps) {
  const tallest = rows.reduce((max, row) => Math.max(max, row.stack), 0)
  // Shrink dots on tall same-day stacks so they fit the fixed height: one stack step is this many pixels.
  const step = PLOT_HEIGHT / (Math.max(tallest, 1) + 1.5)
  const r = Math.max(1.5, Math.min(4, step / 2 - 0.5))
  const definition = useMemo(() => {
    const start = Date.UTC(year, month - 1, 1)
    const end = Date.UTC(year, month, 1)
    const ticks = [1, 8, 15, 22, 29].map((day) => Date.UTC(year, month - 1, day)).filter((t) => t < end)
    return defineChart({
      marks: [
        dot(
          rows.filter((row) => row.inArea),
          {
            id: 'items',
            x: 'time',
            y: 'stack',
            key: 'id',
            r,
            fill: 'currentColor',
            fillOpacity: 0.55,
          },
        ),
        dot(
          rows.filter((row) => !row.inArea),
          {
            id: 'outside',
            x: 'time',
            y: 'stack',
            key: 'id',
            r,
            fill: 'currentColor',
            fillOpacity: 0.15,
          },
        ),
        dot(
          rows.filter((row) => row.id === selectedId),
          {
            id: 'selected',
            x: 'time',
            y: 'stack',
            key: 'id',
            r: r + 2,
            fill: 'var(--accent)',
            stroke: 'var(--panel)',
            strokeWidth: 2,
          },
        ),
      ],
      scales: {
        x: {
          // The whole month, padded half a day so dots on the 1st and the last day aren't clipped.
          scale: scaleLinear().domain([start - DAY / 2, end - DAY / 2]),
          // Ticks at midnight on weekly days, so each sits under its day's dots.
          axis: {
            ticks: {
              values: ticks,
              format: (value) => dayFormat.format(Number(value)),
            },
          },
        },
        y: {
          scale: scaleLinear().domain([-0.75, Math.max(tallest, 1) + 0.75]),
          axis: false,
        },
      },
      tooltip: {
        use: tooltip,
        format: (point) => (point.datum as TimelineRow).label,
      },
    })
  }, [rows, year, month, selectedId, tallest, r])

  return (
    <Chart
      definition={definition}
      height={CHART_HEIGHT}
      ariaLabel={`${rows.length} items this month; same-day items are stacked`}
      onSelect={(point) => point && onSelect((point.datum as TimelineRow).id)}
    />
  )
}
