import {
  breaksForCount,
  type ClassScheme,
  canUseLogBreaks,
  classLabels,
  isValidScheme,
  logBreaksFor,
  resamplePalette,
  splitPoint,
} from './classes'

interface ClassEditorProps {
  scheme: ClassScheme
  onChange: (scheme: ClassScheme) => void
  onReset: () => void
  /** Data range, used by the "log breaks" helper */
  range?: { min: number; max: number }
  units?: string
}

/**
 * Edit class breaks and colors. Doubles as the map legend.
 * Each row edits the lower bound of its class; the last row also edits the
 * top bound. Upper bounds are shown read-only (they're the next row's lower).
 */
export function ClassEditor({ scheme, onChange, onReset, range, units }: ClassEditorProps) {
  const { breaks, colors } = scheme
  const labels = classLabels(scheme)
  const valid = isValidScheme(scheme)

  const setBreak = (i: number, value: number) => {
    const next = [...breaks]
    next[i] = value
    onChange({ breaks: next, colors })
  }

  const setColor = (i: number, value: string) => {
    const next = [...colors]
    next[i] = value
    onChange({ breaks, colors: next })
  }

  const split = (i: number) => {
    const mid = splitPoint(breaks[i], breaks[i + 1])
    onChange({
      breaks: [...breaks.slice(0, i + 1), mid, ...breaks.slice(i + 1)],
      colors: [...colors.slice(0, i + 1), colors[i], ...colors.slice(i + 1)],
    })
  }

  const remove = (i: number) => {
    if (colors.length <= 1) return
    // Merge class i into its neighbour by dropping its upper boundary
    // (or its lower boundary for the last class).
    const dropBreak = i === colors.length - 1 ? i : i + 1
    onChange({
      breaks: breaks.filter((_, j) => j !== dropBreak),
      colors: colors.filter((_, j) => j !== i),
    })
  }

  const logOk = range !== undefined && canUseLogBreaks(range.min, range.max)
  const applyLogBreaks = () => {
    if (!range || !logOk) return
    onChange({ breaks: logBreaksFor(breaks, range), colors })
  }

  const setClassCount = (n: number) => {
    if (n < 1 || n > 12) return
    onChange({ breaks: breaksForCount(breaks, n, range), colors: resamplePalette(colors, n) })
  }

  return (
    <section className="panel">
      <header className="panel-header">
        <h2>Classes</h2>
        {units && <span className="muted">{units}</span>}
      </header>

      <table className="classes">
        <thead>
          <tr>
            <th aria-label="Color" />
            <th>From</th>
            <th>To</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {colors.map((color, i) => {
            const last = i === colors.length - 1
            const badRow = breaks[i + 1] <= breaks[i]
            return (
              <tr
                // biome-ignore lint/suspicious/noArrayIndexKey: Classes are positional (e.g., class 0, class 1), and split/merge operations re-render the entire list.
                key={i}
                className={badRow ? 'invalid' : undefined}
                title={labels[i]}
              >
                <td>
                  <input
                    type="color"
                    value={color}
                    aria-label={`Color for ${labels[i]}`}
                    onChange={(e) => setColor(i, e.target.value)}
                  />
                </td>
                <td>
                  <NumberInput
                    value={breaks[i]}
                    onChange={(v) => setBreak(i, v)}
                    label={`Lower bound of class ${i + 1}`}
                  />
                </td>
                <td>
                  {last ? (
                    <NumberInput
                      value={breaks[i + 1]}
                      onChange={(v) => setBreak(i + 1, v)}
                      label="Upper bound of top class"
                    />
                  ) : (
                    <span className="muted num">{breaks[i + 1].toLocaleString('en-US')}</span>
                  )}
                </td>
                <td className="row-actions">
                  <button type="button" onClick={() => split(i)} title="Split this class in two">
                    ＋
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    disabled={colors.length <= 1}
                    title="Merge into neighbour"
                  >
                    −
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {!valid && (
        <p className="warning">Breaks must increase from top to bottom. The map keeps the last valid version.</p>
      )}

      <div className="toolbar">
        <label>
          Classes{' '}
          <input
            type="number"
            min={1}
            max={12}
            value={colors.length}
            onChange={(e) => setClassCount(Number(e.target.value))}
          />
        </label>
        <button
          type="button"
          onClick={applyLogBreaks}
          disabled={!logOk}
          title={
            !range || logOk
              ? 'Geometrically spaced breaks across the data range'
              : 'Log breaks need non-negative data spanning at least 10×'
          }
        >
          Log breaks
        </button>
        <button type="button" onClick={onReset}>
          Reset
        </button>
      </div>
    </section>
  )
}

function NumberInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <input
      type="number"
      className="num"
      value={Number.isFinite(value) ? value : ''}
      aria-label={label}
      onChange={(e) => {
        const v = e.target.valueAsNumber
        if (!Number.isNaN(v)) onChange(v)
      }}
    />
  )
}
