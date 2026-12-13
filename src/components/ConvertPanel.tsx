import { useState } from 'react'
import {
  conversionWarnings,
  convertMesh,
  formatBytes,
  type Encoding,
  type LoadedMesh,
  type MeshFormat,
} from '../mesh/convert'
import type { UpAxis } from './Viewer'

type Props = {
  mesh: LoadedMesh
  wireframe: boolean
  onWireframe: (on: boolean) => void
  upAxis: UpAxis
  onUpAxis: (axis: UpAxis) => void
  onReset: () => void
}

const ENCODING_LABEL: Record<Encoding, string> = { binary: 'Binary', ascii: 'ASCII' }

export function ConvertPanel({ mesh, wireframe, onWireframe, upAxis, onUpAxis, onReset }: Props) {
  // Default to the other format, since that's what people come here for.
  const [format, setFormat] = useState<MeshFormat>(mesh.format === 'stl' ? 'ply' : 'stl')
  const [encoding, setEncoding] = useState<Encoding>('binary')
  const [saved, setSaved] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const options = { format, encoding }
  const warnings = conversionWarnings(mesh, options)
  const outName = `${mesh.name}.${format}`

  function download() {
    setError(null)
    try {
      const result = convertMesh(mesh, options)
      const blob = new Blob([result.data], { type: result.mimeType })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = result.fileName
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setSaved(`Saved ${result.fileName} (${formatBytes(blob.size)})`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.')
    }
  }

  return (
    <aside className="panel">
      <section>
        <h2 className="panel-title" title={`${mesh.name}.${mesh.format}`}>
          {mesh.name}.{mesh.format}
        </h2>
        <dl className="stats">
          <dt>Format</dt>
          <dd>
            {ENCODING_LABEL[mesh.encoding]} {mesh.format.toUpperCase()}
          </dd>
          <dt>Size</dt>
          <dd>{formatBytes(mesh.byteSize)}</dd>
          <dt>Triangles</dt>
          <dd>{mesh.triangleCount.toLocaleString()}</dd>
          <dt>Vertices</dt>
          <dd>{mesh.vertexCount.toLocaleString()}</dd>
          <dt>Colours</dt>
          <dd>{mesh.hasColors ? 'Per-vertex' : 'None'}</dd>
        </dl>
      </section>

      <section>
        <h3 className="panel-heading">View</h3>
        <div className="row">
          <span className="row-label">Up axis</span>
          <Segmented
            label="Up axis"
            value={upAxis}
            options={[
              ['z', 'Z'],
              ['y', 'Y'],
            ]}
            onChange={onUpAxis}
          />
        </div>
        <label className="row checkbox">
          <span className="row-label">Wireframe</span>
          <input type="checkbox" checked={wireframe} onChange={(e) => onWireframe(e.target.checked)} />
        </label>
      </section>

      <section>
        <h3 className="panel-heading">Convert to</h3>
        <div className="row">
          <span className="row-label">Format</span>
          <Segmented
            label="Output format"
            value={format}
            options={[
              ['stl', 'STL'],
              ['ply', 'PLY'],
            ]}
            onChange={(v) => {
              setFormat(v)
              setSaved(null)
            }}
          />
        </div>
        <div className="row">
          <span className="row-label">Encoding</span>
          <Segmented
            label="Output encoding"
            value={encoding}
            options={[
              ['binary', 'Binary'],
              ['ascii', 'ASCII'],
            ]}
            onChange={(v) => {
              setEncoding(v)
              setSaved(null)
            }}
          />
        </div>
        <p className="hint">
          {encoding === 'binary'
            ? 'Compact and fast to load. Best for almost everything.'
            : 'Human-readable text. Larger, but easy to inspect or edit.'}
        </p>
        {warnings.map((w) => (
          <p key={w} className="warning" role="note">
            {w}
          </p>
        ))}
        <button type="button" className="primary" onClick={download}>
          Download {outName}
        </button>
        {saved && (
          <p className="status" role="status">
            {saved}
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>

      <button type="button" className="link-button reset" onClick={onReset}>
        ← Open another file
      </button>
    </aside>
  )
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: [T, string][]
  onChange: (value: T) => void
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === value}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
