import { useState } from 'react'
import type { LayerConfig } from './layers'

/** Descriptions can run LONG; this is the clamp size. */
const LONG = 250

const monthYear = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

interface LayerAboutProps {
  layer: LayerConfig
  /** Dated items, in time order */
  times: number[]
}

/** The collection's description (clamped, expandable) plus item count, time span, providers and license. */
export function LayerAbout({ layer, times }: LayerAboutProps) {
  const [expanded, setExpanded] = useState(false)
  const { description, providers, license } = layer
  const long = (description?.length ?? 0) > LONG
  const first = times.length ? monthYear.format(times[0]) : undefined
  const last = times.length ? monthYear.format(times[times.length - 1]) : undefined

  return (
    <section className="panel about">
      <h2>About this layer</h2>
      {description && (
        <div>
          <p className={long && !expanded ? 'description clamped' : 'description'}>{description}</p>
          {long && (
            <button type="button" className="btn-ghost btn-sm" onClick={() => setExpanded(!expanded)}>
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}
        </div>
      )}
      <dl className="facts">
        {times.length > 0 && (
          <>
            <dt>Items</dt>
            <dd>
              {times.length.toLocaleString('en-US')} · {first === last ? first : `${first} – ${last}`}
            </dd>
          </>
        )}
        {providers && providers.length > 0 && (
          <>
            <dt>{providers.length === 1 ? 'Provider' : 'Providers'}</dt>
            <dd>{providers.join(', ')}</dd>
          </>
        )}
        {license && (
          <>
            <dt>License</dt>
            <dd>{license}</dd>
          </>
        )}
      </dl>
    </section>
  )
}
