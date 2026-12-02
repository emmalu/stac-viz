import type { ReactNode } from 'react'
import type { LayerConfig } from '../catalog/layers'
import type { StacItem } from '../catalog/stac'
import type { ClassScheme } from '../classes/classes'
import { statisticsUrl, viewerUrl } from '../tiles/raster'
import { exampleTile, prettyJson } from './format'

interface ApiDetailsProps {
  layer: LayerConfig
  item: StacItem | undefined
  /** Tile URL template the map is drawing, colormap included */
  tiles: string | undefined
  /** Classes currently sent to the tile server */
  scheme: ClassScheme | undefined
}

/** The STAC and titiler requests behind the current view, for learning / checking the APIs. */
export function ApiDetails({ layer, item, tiles, scheme }: ApiDetailsProps) {
  const collectionUrl = `${layer.stacApi}/collections/${layer.collection}`
  const assetHref = item?.assets[layer.asset]?.href
  const previewHref = item?.assets[`rendered_preview_${layer.renderName}`]?.href
  return (
    <details className="panel api-details">
      <summary>API details</summary>

      <Entry title="STAC catalog" note="Where the dataset, its time steps and how to draw it come from.">
        <Links>
          <Link href={collectionUrl}>Collection</Link>
          {item && <Link href={`${collectionUrl}/items/${encodeURIComponent(item.id)}`}>Item</Link>}
        </Links>
        {assetHref && (
          <p className="small">
            Asset “{layer.asset}”: <code className="url">{assetHref}</code>
          </p>
        )}
        <p className="small">renders.{layer.renderName ?? '?'}:</p>
        <pre>{layer.render ? prettyJson(layer.render) : 'none'}</pre>
      </Entry>

      {item && (
        <Entry title="Catalog preset" note="titiler drawing this item with the render above, without this app.">
          <Links>
            {previewHref && <Link href={previewHref}>Preview PNG</Link>}
            <Link href={viewerUrl(layer, item.id)}>Map viewer</Link>
          </Links>
        </Entry>
      )}

      {item && tiles && (
        <Entry
          title="This app"
          note={scheme ? 'Requests carrying the classes from the editor.' : 'The tiles the map draws.'}
        >
          <Links>
            {item.bbox && <Link href={exampleTile(tiles, item.bbox)}>One map tile</Link>}
            {scheme && <Link href={statisticsUrl(layer, item.id, scheme.breaks)}>Class statistics</Link>}
          </Links>
        </Entry>
      )}
    </details>
  )
}

function Entry({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section>
      <h3>{title}</h3>
      <p className="muted small">{note}</p>
      {children}
    </section>
  )
}

function Links({ children }: { children: ReactNode }) {
  return <p className="links">{children}</p>
}

/** Short label; the full (decoded) URL shows on hover. */
function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} title={readable(href)} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

/** Decoded for reading (the link itself stays encoded). */
function readable(href: string) {
  try {
    return decodeURIComponent(href)
  } catch {
    return href
  }
}
