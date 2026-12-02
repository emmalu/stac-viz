import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { LayerPicker } from '../features/catalog/LayerPicker'
import { CATALOG, type LayerKind } from '../features/catalog/layers'
import { ClassMap } from '../features/map/ClassMap'
import { ExplorerShell } from '../shared/components/ExplorerShell'

const route = getRouteApi('/')

/** The explorer before a layer is chosen: the picker and an empty map. */
export function Home() {
  const { hazard } = route.useSearch()
  const [tab, setTab] = useState<LayerKind>('classified')

  return (
    <ExplorerShell
      sidebar={
        <>
          <LayerPicker tab={tab} onTabChange={setTab} hazard={hazard} />
          <p className="muted small">
            Classified maps of the single-band collections, and RGB imagery as the catalog renders it, from{' '}
            <code>{CATALOG.stacApi}</code>. Choose a layer to start.
          </p>
        </>
      }
    >
      <ClassMap tiles={undefined} opacity={0.85} />
    </ExplorerShell>
  )
}
