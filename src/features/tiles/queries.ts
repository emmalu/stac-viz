import { queryOptions } from '@tanstack/react-query'
import type { LayerConfig } from '../catalog/layers'
import { fetchClassCounts, fetchNamedColormap, fetchTileTemplate } from './raster'

// Everything here is fixed for a given item + breaks, so it never goes stale.

export const namedColormapQuery = (rasterApi: string, name: string | undefined) =>
  queryOptions({
    queryKey: ['colormap', rasterApi, name],
    queryFn: ({ signal }) => fetchNamedColormap(rasterApi, name!, signal),
    enabled: !!name,
    staleTime: Infinity,
  })

export const tileTemplateQuery = (layer: LayerConfig, itemId: string | undefined) =>
  queryOptions({
    queryKey: ['tile-template', layer.id, itemId],
    queryFn: ({ signal }) => fetchTileTemplate(layer, itemId!, signal),
    enabled: !!itemId,
    staleTime: Infinity,
  })

export const classCountsQuery = (layer: LayerConfig, itemId: string | undefined, breaks: number[] | undefined) =>
  queryOptions({
    queryKey: ['class-counts', layer.id, itemId, breaks],
    queryFn: ({ signal }) => fetchClassCounts(layer, itemId!, breaks!, signal),
    enabled: !!itemId && !!breaks,
    staleTime: Infinity,
    // Keep showing the old counts while breaks change, but not across layers.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === layer.id ? previous : undefined),
  })
