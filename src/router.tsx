import { createRootRoute, createRoute, createRouter, Outlet } from '@tanstack/react-router'
import { Home } from './pages/Home'
import { LayerView } from './pages/LayerView'

/**
 * Code-based routes (no codegen). To add a new kind of visualization, write a
 * component in src/pages and register a route below.
 */

const rootRoute = createRootRoute({
  component: () => <Outlet />,
})

export interface HomeSearch {
  hazard?: string
}

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: (search: Record<string, unknown>): HomeSearch => ({
    hazard: typeof search.hazard === 'string' ? search.hazard : undefined,
  }),
  component: Home,
})

export interface LayerSearch {
  hazard?: string
  item?: string
  breaks?: number[]
  colors?: string[]
  opacity?: number
  /** Locked map area [west, south, east, north]: the map stays put and the timeline dims items outside it */
  area?: number[]
  /** Timeline zoom: a year, or a month (1–12) of it; unset is the top level */
  year?: number
  month?: number
}

const layerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/layers/$layerId',
  validateSearch: (search: Record<string, unknown>): LayerSearch => ({
    hazard: typeof search.hazard === 'string' ? search.hazard : undefined,
    item: typeof search.item === 'string' ? search.item : undefined,
    breaks: isNumberArray(search.breaks) ? search.breaks : undefined,
    colors: isStringArray(search.colors) ? search.colors : undefined,
    opacity: typeof search.opacity === 'number' ? search.opacity : undefined,
    area: isNumberArray(search.area) && search.area.length === 4 ? search.area : undefined,
    year: Number.isInteger(search.year) ? (search.year as number) : undefined,
    month:
      Number.isInteger(search.year) &&
      Number.isInteger(search.month) &&
      (search.month as number) >= 1 &&
      (search.month as number) <= 12
        ? (search.month as number)
        : undefined,
  }),
  component: LayerView,
})

const routeTree = rootRoute.addChildren([indexRoute, layerRoute])

// Matches Vite's `base` (e.g. /stac-viz/ on GitHub Pages), so links and deep URLs resolve.
export const router = createRouter({ routeTree, basepath: import.meta.env.BASE_URL })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'number')
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string')
}
