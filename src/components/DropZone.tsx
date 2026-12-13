import { useRef } from 'react'

const ACCEPT = '.stl,.ply'

const SAMPLES = [
  { label: 'Torus knot', file: 'torus-knot.stl', format: 'STL' },
  { label: 'Ripple sphere', file: 'ripple-sphere.ply', format: 'PLY, with colour' },
]

type Props = {
  onFile: (file: File) => void
  onSample: (fileName: string) => void
  busy: boolean
}

/** Empty-state card: browse for a file or load a sample. Dropping is handled page-wide by App. */
export function DropZone({ onFile, onSample, busy }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="dropzone">
      <button
        type="button"
        className="dropzone-target"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
      >
        <CubeIcon />
        <span className="dropzone-title">{busy ? 'Reading…' : 'Drop an STL or PLY file'}</span>
        <span className="dropzone-hint">or click to browse</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
          e.target.value = '' // allow choosing the same file again
        }}
      />
      <p className="samples">
        No file handy? Try a sample:{' '}
        {SAMPLES.map((s, i) => (
          <span key={s.file}>
            {i > 0 && ' · '}
            <button
              type="button"
              className="link-button"
              onClick={() => onSample(s.file)}
              disabled={busy}
            >
              {s.label}
            </button>{' '}
            <span className="muted">({s.format})</span>
          </span>
        ))}
      </p>
    </div>
  )
}

function CubeIcon() {
  return (
    <svg
      className="dropzone-icon"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M16 3 28 10v12l-12 7-12-7V10z" />
      <path d="M4 10l12 7 12-7M16 17v12" />
    </svg>
  )
}
