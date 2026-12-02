import type { StacCollection, StacItem, StacLink } from 'stac-ts'

export type { StacItem }

/** `renders` extension entry (not typed by stac-ts). */
export interface StacRender {
  assets?: string[]
  bidx?: number[]
  nodata?: number | string
  colormap?: unknown
  colormap_name?: string
  rescale?: number[][]
  resampling?: string
}

export type VedaCollection = StacCollection & {
  renders?: Record<string, StacRender>
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`)
  return res.json() as Promise<T>
}

/** Every collection in the catalog, following `next` links. */
export async function fetchCollections(stacApi: string, signal?: AbortSignal): Promise<VedaCollection[]> {
  const all: VedaCollection[] = []
  let url: string | undefined = `${stacApi}/collections?limit=100`
  while (url) {
    const page: { collections: VedaCollection[]; links?: StacLink[] } = await getJson(url, signal)
    all.push(...page.collections)
    url = page.links?.find((link) => link.rel === 'next')?.href
  }
  return all
}

/**
 * Hazard → ids of collections with at least one item tagged with it.
 * `hazard` is an item property, so this pages through every tagged item,
 * asking only for `collection` and `hazard`.
 */
export async function fetchHazardCollections(stacApi: string, signal?: AbortSignal): Promise<Record<string, string[]>> {
  const byHazard: Record<string, Set<string>> = {}
  let request: { href: string; body?: unknown } | undefined = {
    href: `${stacApi}/search`,
    body: {
      limit: 1000,
      fields: {
        include: ['collection', 'properties.hazard'],
        exclude: ['links', 'geometry', 'assets', 'bbox'],
      },
      'filter-lang': 'cql2-json',
      filter: {
        op: 'not',
        args: [{ op: 'isNull', args: [{ property: 'hazard' }] }],
      },
    },
  }
  while (request) {
    const res = await fetch(request.href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request.body),
      signal,
    })
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${request.href}`)
    const page = (await res.json()) as {
      features: StacItem[]
      links?: (StacLink & { body?: unknown })[]
    }
    for (const item of page.features) {
      const hazards = item.properties.hazard
      for (const hazard of Array.isArray(hazards) ? hazards : [hazards]) {
        if (typeof hazard === 'string' && item.collection) {
          if (!byHazard[hazard]) {
            byHazard[hazard] = new Set()
          }
          byHazard[hazard].add(item.collection)
        }
      }
    }
    request = page.links?.find((link) => link.rel === 'next')
  }
  return Object.fromEntries(Object.entries(byHazard).map(([hazard, ids]) => [hazard, [...ids]]))
}

/** Every item in a collection, following `next` links. */
export async function fetchItems(stacApi: string, collection: string, signal?: AbortSignal): Promise<StacItem[]> {
  const all: StacItem[] = []
  let url: string | undefined = `${stacApi}/collections/${collection}/items?limit=1000`
  while (url) {
    const page: { features: StacItem[]; links?: StacLink[] } = await getJson(url, signal)
    all.push(...page.features)
    url = page.links?.find((link) => link.rel === 'next')?.href
  }
  return all
}

/** The 2D part of a STAC bbox, [west, south, east, north]; a 3D bbox is [w, s, zmin, e, n, zmax]. */
export function bbox2d(bbox: number[]): number[] {
  return bbox.length === 6 ? [bbox[0], bbox[1], bbox[3], bbox[4]] : bbox
}

/** The item's datetime (or start), in ms since epoch; NaN if it has none. */
export function itemTime(item: StacItem): number {
  const p = item.properties
  return Date.parse(p.datetime ?? p.start_datetime ?? '')
}

/** "2024-10-12", or "2024-10-12 14:03 UTC" when the time isn't midnight. */
export function itemLabel(item: StacItem): string {
  const time = itemTime(item)
  if (Number.isNaN(time)) return item.id
  const iso = new Date(time).toISOString()
  const clock = iso.slice(11, 16)
  return clock === '00:00' ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${clock} UTC`
}
