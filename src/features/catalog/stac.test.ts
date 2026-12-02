import type { StacItem } from 'stac-ts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchCollections, fetchHazardCollections, fetchItems, itemLabel, itemTime } from './stac'

const API = 'https://stac.test/api/stac'

/** Stub fetch with responses keyed by URL; records every call. */
function stubFetch(responses: Record<string, unknown>) {
  const calls: { url: string; init?: RequestInit }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init })
      const body = responses[url]
      return body === undefined
        ? new Response('not found', { status: 404, statusText: 'Not Found' })
        : new Response(JSON.stringify(body), { status: 200 })
    }),
  )
  return calls
}

/** Like stubFetch, but serves a sequence of POST responses in order. */
function stubFetchSequence(pages: unknown[]) {
  const calls: { url: string; init?: RequestInit }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init })
      return new Response(JSON.stringify(pages[calls.length - 1]), { status: 200 })
    }),
  )
  return calls
}

function item(id: string, properties: Record<string, unknown>, collection = 'c'): StacItem {
  return { id, collection, properties } as unknown as StacItem
}

afterEach(() => vi.unstubAllGlobals())

describe('fetchCollections', () => {
  it('follows `next` links and returns every page', async () => {
    const calls = stubFetch({
      [`${API}/collections?limit=100`]: {
        collections: [{ id: 'a' }, { id: 'b' }],
        links: [{ rel: 'next', href: `${API}/collections?limit=100&token=2` }],
      },
      [`${API}/collections?limit=100&token=2`]: { collections: [{ id: 'c' }], links: [{ rel: 'self', href: 'x' }] },
    })
    const collections = await fetchCollections(API)
    expect(collections.map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(calls).toHaveLength(2)
  })

  it('throws with the status and URL on an error response', async () => {
    stubFetch({})
    await expect(fetchCollections(API)).rejects.toThrow(`404 Not Found — ${API}/collections?limit=100`)
  })
})

describe('fetchItems', () => {
  it('follows `next` links past the first page', async () => {
    stubFetch({
      [`${API}/collections/c/items?limit=1000`]: {
        features: [item('1', {})],
        links: [{ rel: 'next', href: `${API}/collections/c/items?token=2` }],
      },
      [`${API}/collections/c/items?token=2`]: { features: [item('2', {}), item('3', {})] },
    })
    expect((await fetchItems(API, 'c')).map((i) => i.id)).toEqual(['1', '2', '3'])
  })
})

describe('fetchHazardCollections', () => {
  it('POSTs a search for tagged items with only collection + hazard fields', async () => {
    const calls = stubFetchSequence([{ features: [] }])
    await fetchHazardCollections(API)
    expect(calls[0].url).toBe(`${API}/search`)
    expect(calls[0].init?.method).toBe('POST')
    const body = JSON.parse(String(calls[0].init?.body))
    expect(body.filter).toEqual({ op: 'not', args: [{ op: 'isNull', args: [{ property: 'hazard' }] }] })
    expect(body.fields.include).toEqual(['collection', 'properties.hazard'])
  })

  it('groups collections by hazard across pages, following the next link body', async () => {
    const nextBody = { token: 'page2' }
    const calls = stubFetchSequence([
      {
        features: [
          item('1', { hazard: ['Flood', 'SevereWx'] }, 'ndvi'),
          item('2', { hazard: ['Flood'] }, 'ndvi'),
          item('3', { hazard: 'Fire' }, 'nbr'),
        ],
        links: [{ rel: 'next', href: `${API}/search`, method: 'POST', body: nextBody }],
      },
      { features: [item('4', { hazard: ['Flood'] }, 'mndwi'), item('5', { hazard: [42, null] }, 'odd')] },
    ])
    const byHazard = await fetchHazardCollections(API)
    expect(byHazard).toEqual({ Flood: ['ndvi', 'mndwi'], SevereWx: ['ndvi'], Fire: ['nbr'] })
    expect(JSON.parse(String(calls[1].init?.body))).toEqual(nextBody)
  })
})

describe('itemTime', () => {
  it('uses datetime, then start_datetime', () => {
    expect(itemTime(item('a', { datetime: '2024-10-12T00:00:00Z' }))).toBe(Date.UTC(2024, 9, 12))
    expect(itemTime(item('a', { datetime: null, start_datetime: '2024-01-01T00:00:00Z' }))).toBe(Date.UTC(2024, 0, 1))
  })

  it('is NaN when the item has no time', () => {
    expect(itemTime(item('a', {}))).toBeNaN()
  })
})

describe('itemLabel', () => {
  it('shows just the date for midnight items', () => {
    expect(itemLabel(item('a', { datetime: '2024-10-12T00:00:00Z' }))).toBe('2024-10-12')
  })

  it('adds the UTC time for sub-daily items', () => {
    expect(itemLabel(item('a', { datetime: '2024-11-23T23:49:10Z' }))).toBe('2024-11-23 23:49 UTC')
  })

  it('falls back to the id', () => {
    expect(itemLabel(item('scene-7', {}))).toBe('scene-7')
  })
})
