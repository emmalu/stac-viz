import maplibregl from 'maplibre-gl'
import { type ReactNode, useEffect, useRef } from 'react'
import 'maplibre-gl/dist/maplibre-gl.css'
import { bbox2d } from '../catalog/stac'
import { syncRasterLayer } from './syncRasterLayer'
import { fitCorners, wrapView } from './view'

const BASEMAP = 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json'

interface ClassMapProps {
  /** XYZ template with colormap already applied; undefined hides the layer */
  tiles: string | undefined
  opacity: number
  /** The item's STAC bbox (2D or 3D); the map fits to it whenever it changes, unless an `area` is locked */
  bounds?: number[]
  /** Locked view [west, south, east, north]: the map fits to it exactly and stops following `bounds` */
  area?: number[]
  /**
   * Called with the visible [west, south, east, north] (longitudes wrapped into -180..180) after
   * every move; `byUser` is true for pans and zooms the viewer made, false for the map's own fits.
   */
  onViewChange?: (view: number[], byUser: boolean) => void
  /** Called on click; return HTML for a popup (or null for none) */
  inspect?: (lngLat: { lng: number; lat: number }) => Promise<string | null>
  /** Overlays drawn on top of the map, e.g. the legend */
  children?: ReactNode
}

export function ClassMap({ tiles, opacity, bounds, area, onViewChange, inspect, children }: ClassMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const readyRef = useRef(false)
  const inspectRef = useRef(inspect)
  inspectRef.current = inspect
  // Value key for the item footprint, so a new array with the same bbox is a no-op.
  const boundsKey = bounds?.length === 4 || bounds?.length === 6 ? bbox2d(bounds).join(',') : undefined
  const areaKey = area?.join(',')
  const latest = useRef({ tiles, opacity, boundsKey, areaKey, onViewChange })
  latest.current = { tiles, opacity, boundsKey, areaKey, onViewChange }
  // The last reported view, so locking the current view doesn't refit to it.
  const viewKeyRef = useRef<string>(undefined)

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const map = new maplibregl.Map({
      container,
      style: BASEMAP,
      center: [0, 20],
      zoom: 2,
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    map.addControl(new maplibregl.ScaleControl(), 'bottom-left')
    mapRef.current = map

    const reportView = (byUser: boolean) => {
      const b = map.getBounds()
      const view = wrapView(b.getWest(), b.getSouth(), b.getEast(), b.getNorth())
      viewKeyRef.current = view.join(',')
      latest.current.onViewChange?.(view, byUser)
    }
    // MapLibre sets `originalEvent` on moves from a gesture (drag, wheel, keyboard, zoom buttons), not on fitBounds.
    map.on('moveend', (event) => reportView(event.originalEvent !== undefined))

    map.on('load', () => {
      readyRef.current = true
      syncRasterLayer(map, latest.current.tiles, latest.current.opacity, latest.current.boundsKey)
      reportView(false)
    })

    const popup = new maplibregl.Popup({ closeButton: true, closeOnClick: false, maxWidth: '260px' })
    // One popup for all clicks, moved to each new click (not closed by it; × closes it). Only the latest
    // click may fill it, so a slow earlier reply can't overwrite it.
    let latestClick = 0
    map.on('click', async (event) => {
      const fn = inspectRef.current
      if (!fn) return
      const click = ++latestClick
      popup.setLngLat(event.lngLat).setHTML('<em>Loading…</em>').addTo(map)
      let html: string | null
      try {
        // Wrapped, so a click on another world copy (lng 499.7) queries the real place (139.7).
        html = await fn(event.lngLat.wrap())
      } catch {
        html = '<span class="warning">Couldn’t read a value here.</span>'
      }
      if (click !== latestClick) return
      if (html) popup.setHTML(html)
      else popup.remove()
    })

    // MapLibre only tracks window resizes; the drawer resizes just the container.
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(container)

    return () => {
      observer.disconnect()
      readyRef.current = false
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Update tiles / opacity / footprint when they change.
  useEffect(() => {
    const map = mapRef.current
    if (map && readyRef.current) syncRasterLayer(map, tiles, opacity, boundsKey)
  }, [tiles, opacity, boundsKey])

  // Fit to the item's footprint when it changes, unless an area is locked.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !boundsKey || latest.current.areaKey) return
    map.fitBounds(fitCorners(boundsKey.split(',').map(Number)), { padding: 40, maxZoom: 12, duration: 600 })
  }, [boundsKey])

  // Fit exactly to a locked area, e.g. one opened from a shared URL.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !areaKey || areaKey === viewKeyRef.current) return
    map.fitBounds(fitCorners(areaKey.split(',').map(Number)), { padding: 0, duration: 0 })
  }, [areaKey])

  // MapLibre owns the container's children, so overlays sit beside it.
  return (
    <div className="map-wrap">
      <div ref={containerRef} className="map" />
      {children}
    </div>
  )
}
