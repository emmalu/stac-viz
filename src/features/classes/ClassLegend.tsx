import { type ClassScheme, classLabels } from './classes'

/** The map's legend: one swatch + value range per class, collapsible. */
export function ClassLegend({ title, scheme }: { title: string; scheme: ClassScheme }) {
  const labels = classLabels(scheme)
  return (
    <details className="legend" open>
      <summary>{title}</summary>
      <ul>
        {scheme.colors.map((color, i) => (
          <li key={`${color}-${labels[i]}`}>
            <span className="swatch" style={{ background: color }} />
            {labels[i]}
          </li>
        ))}
      </ul>
    </details>
  )
}
