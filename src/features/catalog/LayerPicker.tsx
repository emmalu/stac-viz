import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useMemo } from 'react'
import type { LayerKind } from './layers'
import { hazardsQuery, layersQuery } from './queries'

const TABS: { kind: LayerKind; label: string }[] = [
  { kind: 'classified', label: 'Classified' },
  { kind: 'rgb', label: 'Imagery (RGB)' },
]

interface LayerPickerProps {
  /** Which kind of layer the dropdown lists */
  tab: LayerKind
  onTabChange: (tab: LayerKind) => void
  /** The open layer, if any */
  layerId?: string
  hazard?: string
  opacity?: number
}

/**
 * Classified / Imagery tabs, then the hazard filter + layer dropdown for that
 * tab. Picking a layer opens it (keeping the hazard filter and opacity);
 * picking a hazard only narrows the layer list.
 */
export function LayerPicker({ tab, onTabChange, layerId, hazard, opacity }: LayerPickerProps) {
  const navigate = useNavigate()
  const layers = useQuery(layersQuery())
  const hazards = useQuery(hazardsQuery())
  const tabLayers = useMemo(() => layers.data?.filter((layer) => layer.kind === tab), [layers.data, tab])

  // Only offer hazards that match at least one of this tab's layers.
  const hazardOptions = useMemo(() => {
    const ids = new Set(tabLayers?.map((layer) => layer.id))
    return Object.entries(hazards.data ?? {})
      .map(([name, collections]) => ({ name, count: collections.filter((id) => ids.has(id)).length }))
      .filter((option) => option.count > 0)
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [tabLayers, hazards.data])

  const visible = useMemo(() => {
    if (!hazard || !hazards.data) return tabLayers ?? []
    const ids = new Set(hazards.data[hazard] ?? [])
    // Keep the open layer listed even if the hazard filter excludes it.
    return (tabLayers ?? []).filter((layer) => ids.has(layer.id) || layer.id === layerId)
  }, [tabLayers, hazards.data, hazard, layerId])
  // The open layer may belong to the other tab; then nothing is selected here.
  const selected = visible.some((layer) => layer.id === layerId) ? layerId : ''

  return (
    <div className="controls picker">
      <div className="tabs" role="tablist">
        {TABS.map(({ kind, label }) => (
          <button key={kind} type="button" role="tab" aria-selected={tab === kind} onClick={() => onTabChange(kind)}>
            {label} {layers.data && <span className="muted">{layers.data.filter((l) => l.kind === kind).length}</span>}
          </button>
        ))}
      </div>
      <label>
        Hazard
        <select
          value={hazard ?? ''}
          disabled={!hazards.data}
          onChange={(e) =>
            navigate({ to: '.', search: (prev) => ({ ...prev, hazard: e.target.value || undefined }), replace: true })
          }
        >
          <option value="">{hazards.isPending ? 'Loading…' : 'All hazards'}</option>
          {hazardOptions.map((option) => (
            <option key={option.name} value={option.name}>
              {option.name} ({option.count})
            </option>
          ))}
        </select>
      </label>
      <label>
        Layer
        <select
          value={selected}
          disabled={!layers.data}
          onChange={(e) =>
            navigate({ to: '/layers/$layerId', params: { layerId: e.target.value }, search: { hazard, opacity } })
          }
        >
          <option value="" disabled>
            {layers.isPending ? 'Loading…' : `Choose a layer (${visible.length})`}
          </option>
          {visible.map((layer) => (
            <option key={layer.id} value={layer.id}>
              {layer.title}
            </option>
          ))}
        </select>
      </label>
      {(layers.error ?? hazards.error) && (
        <p className="warning">
          Couldn’t load {layers.error ? 'collections' : 'hazards'}: {(layers.error ?? hazards.error)!.message}
        </p>
      )}
    </div>
  )
}
