import { lazy, Suspense, useEffect, useState } from 'react'
import { DropZone } from './components/DropZone'
import type { UpAxis } from './components/Viewer'
import type { LoadedMesh } from './mesh/convert'

// three.js is most of the bundle, so everything that uses it loads separately:
// the landing screen appears quickly and the 3D code arrives in the background.
const loadConvert = () => import('./mesh/convert')
const Viewer = lazy(() => import('./components/Viewer').then((m) => ({ default: m.Viewer })))
const ConvertPanel = lazy(() =>
  import('./components/ConvertPanel').then((m) => ({ default: m.ConvertPanel })),
)

const REPO_URL = 'https://github.com/0x008080/Mesh-Converter'
// TODO: replace with the portfolio's URL once it's deployed.
const PORTFOLIO_URL = '#'

function App() {
  const [mesh, setMesh] = useState<LoadedMesh | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [wireframe, setWireframe] = useState(false)
  const [upAxis, setUpAxis] = useState<UpAxis>('z')

  async function open(name: string, read: () => Promise<ArrayBuffer>) {
    setBusy(true)
    setError(null)
    try {
      const [buffer, { loadMesh }] = await Promise.all([read(), loadConvert()])
      // Let the "Reading…" state paint before parsing blocks the main thread.
      await new Promise((r) => setTimeout(r, 0))
      const loaded = loadMesh(buffer, name)
      setMesh(loaded)
      // CAD and 3D-printing tools (STL's home) are Z-up; PLY scans are usually Y-up.
      setUpAxis(loaded.format === 'stl' ? 'z' : 'y')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t open that file.')
    } finally {
      setBusy(false)
    }
  }

  const openFile = (file: File) => open(file.name, () => file.arrayBuffer())

  const openSample = (fileName: string) =>
    open(fileName, async () => {
      const res = await fetch(`${import.meta.env.BASE_URL}samples/${fileName}`)
      if (!res.ok) throw new Error('Couldn’t load the sample.')
      return res.arrayBuffer()
    })

  // Fetch the 3D code shortly after the page loads, so it's ready before it's needed.
  useEffect(() => {
    const id = setTimeout(() => {
      void loadConvert()
      void import('./components/Viewer')
      void import('./components/ConvertPanel')
    }, 1000)
    return () => clearTimeout(id)
  }, [])

  // Accept files dropped anywhere on the page.
  useEffect(() => {
    let depth = 0 // dragenter/leave fire for every child element crossed
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setDragging(true)
    }
    const leave = () => {
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const drop = (e: DragEvent) => {
      e.preventDefault()
      depth = 0
      setDragging(false)
      const file = e.dataTransfer?.files[0]
      if (file) void openFile(file)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
    // Registered once: openFile only uses state setters, which never change.
  }, [])

  return (
    <>
      <header className="site-header">
        <div className="brand">
          <span className="brand-name">Mesh Converter</span>
          <span className="brand-tag">STL ↔ PLY, right in your browser</span>
        </div>
        <nav className="header-links">
          <a className="header-link" href={PORTFOLIO_URL}>
            Beyond Bytecode
          </a>
          <a className="header-link" href={REPO_URL} target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
        </nav>
      </header>

      <main className={mesh ? 'workspace' : 'empty'}>
        {mesh ? (
          <Suspense fallback={<p className="loading">Loading 3D viewer…</p>}>
            <Viewer geometry={mesh.geometry} wireframe={wireframe} upAxis={upAxis} />
            <ConvertPanel
              key={`${mesh.name}.${mesh.format}.${mesh.byteSize}`} // fresh options per file
              mesh={mesh}
              wireframe={wireframe}
              onWireframe={setWireframe}
              upAxis={upAxis}
              onUpAxis={setUpAxis}
              onReset={() => {
                setMesh(null)
                setError(null)
              }}
            />
          </Suspense>
        ) : (
          <DropZone onFile={openFile} onSample={openSample} busy={busy} />
        )}
        {busy && mesh && (
          <p className="status toast" role="status">
            Reading…
          </p>
        )}
        {error && (
          <p className="error toast" role="alert">
            {error}
          </p>
        )}
      </main>

      <footer className="site-footer">
        Your files never leave your device: everything runs locally in the browser.
      </footer>

      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <span>Drop to open</span>
        </div>
      )}
    </>
  )
}

export default App
