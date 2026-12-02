import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { useCallback, useMemo, useRef, useState } from 'react'
import { LayerAbout } from '../features/catalog/LayerAbout'
import { LayerPicker } from '../features/catalog/LayerPicker'
import type { LayerConfig, LayerKind } from '../features/catalog/layers'
import { itemsQuery, layersQuery } from '../features/catalog/queries'
import { ClassChart } from '../features/classes/ClassChart'
import { ClassEditor } from '../features/classes/ClassEditor'
import { ClassLegend } from '../features/classes/ClassLegend'
import {
  type ClassScheme,
  classIndex,
  classLabels,
  exactValue,
  FALLBACK_SCHEME,
  formatValue,
  isValidScheme,
  linearScheme,
  schemeFromColormap,
} from '../features/classes/classes'
import { toShareRows } from '../features/classes/shares'
import { ApiDetails } from '../features/inspect/ApiDetails'
import { ClassMap } from '../features/map/ClassMap'
import { classCountsQuery, namedColormapQuery, tileTemplateQuery } from '../features/tiles/queries'
import { fetchPointValue, withColormap } from '../features/tiles/raster'
import { ItemTimeline } from '../features/timeline/ItemTimeline'
import { toTimelineRows } from '../features/timeline/rows'
import { ExplorerShell } from '../shared/components/ExplorerShell'
import { useDebouncedValue } from '../shared/hooks/useDebouncedValue'
import { useLastDefined } from '../shared/hooks/useLastDefined'

const route = getRouteApi('/layers/$layerId')

export function LayerView() {
  const { layerId } = route.useParams()
  const layers = useQuery(layersQuery())
  const layer = layers.data?.find((l) => l.id === layerId)
  if (!layer) {
    return (
      <main className="empty">
        {layers.isPending ? (
          <p className="muted">Loading collections…</p>
        ) : layers.error ? (
          <p className="warning">Couldn’t load collections: {layers.error.message}</p>
        ) : (
          <p>No collection called “{layerId}” with a single-band or RGB render.</p>
        )}
        <Link to="/">Back to layers</Link>
      </main>
    )
  }
  return <LayerExplorer layer={layer} />
}

function LayerExplorer({ layer }: { layer: LayerConfig }) {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  const items = useQuery(itemsQuery(layer))
  // Keyed on a string so a new array with the same area is a no-op.
  const areaKey = search.area?.join(',')
  const timeline = useMemo(
    () => toTimelineRows(items.data ?? [], areaKey?.split(',').map(Number)),
    [items.data, areaKey],
  )
  // Default to the most recent item (in the locked area, if any).
  const times = useMemo(() => timeline.map((row) => row.time), [timeline])
  const latestInArea = [...timeline].reverse().find((row) => row.inArea)
  const itemId = search.item ?? latestInArea?.id ?? timeline[timeline.length - 1]?.id ?? items.data?.[0]?.id
  const item = items.data?.find((i) => i.id === itemId)
  const navigateTimeline = useCallback(
    (next: { item: string | undefined; year?: number; month?: number }) =>
      navigate({
        search: (prev) => ({ ...prev, item: next.item, year: next.year, month: next.month }),
        replace: true,
      }),
    [navigate],
  )

  // Locking saves the current view as `area` and pins the shown item, so nothing jumps.
  const viewRef = useRef<number[]>(undefined)
  const toggleLock = () =>
    navigate({
      search: (prev) => ({ ...prev, item: itemId, area: prev.area ? undefined : viewRef.current }),
      replace: true,
    })

  // The tab follows the open layer, until you switch tabs to browse the other kind.
  const [picked, setPicked] = useState<{ layerId: string; tab: LayerKind }>()
  const tab = picked?.layerId === layer.id ? picked.tab : layer.kind
  const selectTab = useCallback((next: LayerKind) => setPicked({ layerId: layer.id, tab: next }), [layer.id])

  // RGB layers are drawn by titiler as the render says: no classes at all.
  const classified = layer.kind === 'classified'

  // Starting classes: render's colormap → equal classes across
  // the render's `rescale`, colored from its named colormap → fallback.
  const { render } = layer
  const rescale = classified ? render?.rescale?.[0] : undefined
  const palette = useQuery(namedColormapQuery(layer.rasterApi, rescale ? render?.colormap_name : undefined))
  const defaultScheme = useMemo<ClassScheme | undefined>(() => {
    if (!classified) return undefined
    const fromColormap = schemeFromColormap(render?.colormap)
    if (fromColormap) return fromColormap
    if (rescale) {
      if (palette.isLoading) return undefined
      return linearScheme(rescale[0], rescale[1], palette.data ?? FALLBACK_SCHEME.colors)
    }
    return FALLBACK_SCHEME
  }, [classified, render, rescale, palette.isLoading, palette.data])

  // The scheme lives in the URL, so every tweak is shareable/bookmarkable. A link whose
  // breaks and colors don't pair up (e.g. truncated) falls back to the starting classes:
  // the editor needs n + 1 breaks for n colors. Out-of-order breaks are fine; the editor flags them.
  const urlShapeOk =
    search.breaks !== undefined &&
    search.colors !== undefined &&
    search.colors.length > 0 &&
    search.breaks.length === search.colors.length + 1
  const schemeKey = classified && urlShapeOk ? JSON.stringify([search.breaks, search.colors]) : undefined
  const scheme = useMemo<ClassScheme | undefined>(() => {
    if (!schemeKey) return defaultScheme
    const [breaks, colors] = JSON.parse(schemeKey) as [number[], string[]]
    return { breaks, colors }
  }, [schemeKey, defaultScheme])

  const setScheme = useCallback(
    (next: ClassScheme) =>
      navigate({
        search: (prev) => ({
          ...prev,
          breaks: next.breaks,
          colors: next.colors,
        }),
        replace: true,
      }),
    [navigate],
  )
  const resetScheme = () =>
    navigate({
      search: (prev) => ({ ...prev, breaks: undefined, colors: undefined }),
      replace: true,
    })

  // Only send valid, settled schemes to the tile server. Tagged with the layer
  // so a scheme still in the debounce never reaches the next layer's tiles.
  const tagged = useMemo(() => ({ layerId: layer.id, scheme }), [layer.id, scheme])
  const debounced = useDebouncedValue(tagged, 350)
  const appliedScheme = debounced.layerId === layer.id && isValidScheme(debounced.scheme) ? debounced.scheme : undefined
  const lastValid = useLastDefined(appliedScheme, layer.id)

  const template = useQuery(tileTemplateQuery(layer, itemId))
  const tiles = classified ? template.data && lastValid && withColormap(template.data, lastValid) : template.data

  const counts = useQuery(classCountsQuery(layer, itemId, lastValid?.breaks))
  const shareRows = useMemo(
    () => (lastValid && counts.data ? toShareRows(lastValid, counts.data.counts) : []),
    [lastValid, counts.data],
  )

  const inspect = useCallback(
    async ({ lng, lat }: { lng: number; lat: number }) => {
      if (!itemId || !lastValid) return null
      const value = await fetchPointValue(layer, itemId, lng, lat)
      if (value == null) return '<span class="muted">No data here</span>'
      const i = classIndex(value, lastValid)
      const label = i >= 0 ? classLabels(lastValid)[i] : 'outside all classes'
      const swatch = i >= 0 ? `<span class="swatch" style="background:${lastValid.colors[i]}"></span>` : ''
      return `<strong>${exactValue(value)}</strong><br/>${swatch}${label}`
    },
    [layer, itemId, lastValid],
  )

  const error = items.error ?? template.error

  return (
    <ExplorerShell
      layerTitle={layer.title}
      sidebar={
        <>
          <LayerPicker
            tab={tab}
            onTabChange={selectTab}
            layerId={layer.id}
            hazard={search.hazard}
            opacity={search.opacity}
          />

          {tab !== layer.kind ? (
            <p className="muted small">
              The map still shows <strong>{layer.title}</strong>. Choose a layer above to switch.
            </p>
          ) : (
            <>
              {error && <p className="warning">Couldn’t load data: {String((error as Error).message)}</p>}

              <div className="controls">
                <label>
                  Opacity{' '}
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={search.opacity ?? 0.85}
                    onChange={(e) =>
                      navigate({
                        search: (prev) => ({
                          ...prev,
                          opacity: Number(e.target.value),
                        }),
                        replace: true,
                      })
                    }
                  />
                </label>
              </div>

              {classified ? (
                <>
                  {scheme ? (
                    <ClassEditor
                      scheme={scheme}
                      onChange={setScheme}
                      onReset={resetScheme}
                      range={counts.data ? { min: counts.data.min, max: counts.data.max } : undefined}
                    />
                  ) : (
                    <p className="muted">Loading classes…</p>
                  )}

                  <section className="panel">
                    <header className="panel-header">
                      <h2>Pixel distribution</h2>
                      {counts.isFetching && <span className="muted small">updating…</span>}
                    </header>
                    {shareRows.length > 0 && <ClassChart rows={shareRows} />}
                    {counts.data && (
                      <p className="muted small">
                        From a {counts.data.validPixels.toLocaleString('en-US')}-pixel overview of the whole item, so
                        values are smoothed: overview max is {formatValue(counts.data.max)}, but full-resolution cells
                        go higher. Click the map to read exact values.
                      </p>
                    )}
                    {counts.error && <p className="warning">Statistics unavailable.</p>}
                  </section>
                </>
              ) : (
                <p className="muted small">Drawn by titiler exactly as the catalog render says (bands, stretch).</p>
              )}

              <LayerAbout key={layer.id} layer={layer} times={times} />
              <ApiDetails layer={layer} item={item} tiles={tiles} scheme={lastValid} />
            </>
          )}
        </>
      }
    >
      <ClassMap
        tiles={tiles}
        opacity={search.opacity ?? 0.85}
        bounds={item?.bbox}
        area={search.area}
        onViewChange={(view, byUser) => {
          viewRef.current = view
          // While locked, the area follows the viewer's own pans and zooms, so the filter and URL match the screen.
          if (byUser && search.area) navigate({ search: (prev) => ({ ...prev, area: view }), replace: true })
        }}
        inspect={classified ? inspect : undefined}
      >
        {classified && tiles && lastValid && <ClassLegend title={layer.title} scheme={lastValid} />}
      </ClassMap>
      {timeline.length > 1 && (
        <ItemTimeline
          rows={timeline}
          selectedId={itemId}
          zoom={{ year: search.year, month: search.month }}
          onNavigate={navigateTimeline}
          locked={search.area !== undefined}
          onToggleLock={toggleLock}
        />
      )}
    </ExplorerShell>
  )
}
