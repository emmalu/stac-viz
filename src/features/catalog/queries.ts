import { queryOptions } from "@tanstack/react-query";
import { CATALOG, type LayerConfig, layerFromCollection } from "./layers";
import {
  fetchCollections,
  fetchHazardCollections,
  fetchItems,
  type VedaCollection,
} from "./stac";

// To account for Collections and Item list changes
const CATALOG_STALE_TIME_MS = 60 * 60 * 24 * 1000; // 24 hrs

// Module-level so `select` keeps its identity and the layer objects stay stable.
const toLayers = (collections: VedaCollection[]) =>
  collections.flatMap((c) => layerFromCollection(c) ?? []);

/** Every catalog collection that can be shown as a classified or RGB layer. */
export const layersQuery = () =>
  queryOptions({
    queryKey: ["collections", CATALOG.stacApi],
    queryFn: ({ signal }) => fetchCollections(CATALOG.stacApi, signal),
    select: toLayers,
    staleTime: CATALOG_STALE_TIME_MS,
  });

/** Hazard → collection ids, from the items' `hazard` property. */
export const hazardsQuery = () =>
  queryOptions({
    queryKey: ["hazards", CATALOG.stacApi],
    queryFn: ({ signal }) => fetchHazardCollections(CATALOG.stacApi, signal),
    staleTime: CATALOG_STALE_TIME_MS,
  });

export const itemsQuery = (layer: LayerConfig) =>
  queryOptions({
    queryKey: ["items", layer.stacApi, layer.collection],
    queryFn: ({ signal }) =>
      fetchItems(layer.stacApi, layer.collection, signal),
    staleTime: CATALOG_STALE_TIME_MS,
  });
