import { type ReactNode, useState } from 'react'

const STORAGE_KEY = 'stac-viz:drawer-open'

/** Open unless this viewer collapsed it before; storage can be unavailable (private mode). */
function readOpen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

interface ExplorerShellProps {
  /** The open layer, shown next to the app title so it stays visible with the drawer closed */
  layerTitle?: string
  /** The drawer's contents */
  sidebar: ReactNode
  /** The map column: map, then timeline */
  children: ReactNode
}

/**
 * The explorer layout: a top bar with the app title and the drawer toggle, a
 * left drawer of controls that pushes the map (not overlays it), and the map column.
 */
export function ExplorerShell({ layerTitle, sidebar, children }: ExplorerShellProps) {
  const [open, setOpen] = useState(readOpen)
  const toggle = () => {
    setOpen(!open)
    try {
      localStorage.setItem(STORAGE_KEY, String(!open))
    } catch {
      // Not remembered; the toggle still works for this visit.
    }
  }

  return (
    <div className={open ? 'explorer' : 'explorer collapsed'}>
      <header className="topbar">
        <button
          type="button"
          className="drawer-toggle"
          onClick={toggle}
          aria-expanded={open}
          aria-controls="drawer"
          aria-label="Controls"
          title={open ? 'Hide controls' : 'Show controls'}
        >
          {/* A side panel with a chevron pointing the way it will move: ‹ collapses, › expands. */}
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d={open ? 'M4 5h16v14H4zM9 5v14M16 10l-2 2 2 2' : 'M4 5h16v14H4zM9 5v14M14 10l2 2-2 2'}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <h1>STAC Viz</h1>
        {layerTitle && <span className="topbar-layer">{layerTitle}</span>}
      </header>
      <div className="drawer" id="drawer" inert={!open}>
        <aside className="sidebar">{sidebar}</aside>
      </div>
      <div className="map-column">{children}</div>
    </div>
  )
}
