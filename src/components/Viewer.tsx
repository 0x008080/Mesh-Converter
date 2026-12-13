import { useEffect, useRef, useState } from 'react'
import {
  BufferGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export type UpAxis = 'z' | 'y'

type Props = {
  geometry: BufferGeometry
  wireframe: boolean
  upAxis: UpAxis
}

type Stage = {
  renderer: WebGLRenderer
  scene: Scene
  camera: PerspectiveCamera
  controls: OrbitControls
  model: Group // holds the mesh; rotated to match the file's up axis
  material: MeshStandardMaterial
}

const VIEW_DIRECTION = new Vector3(1, 0.65, 1.2).normalize()

/** Interactive 3D preview: drag to rotate, scroll or pinch to zoom, right-drag to pan. */
export function Viewer({ geometry, wireframe, upAxis }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [webglError] = useState(() => !supportsWebGL())

  // One-time scene setup.
  useEffect(() => {
    if (webglError) return
    const container = containerRef.current!
    const renderer = new WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    container.appendChild(renderer.domElement)

    const scene = new Scene()
    const camera = new PerspectiveCamera(40, 1, 0.01, 1000)
    scene.add(camera)
    scene.add(new HemisphereLight(0xffffff, 0x2a2440, 1.4))
    // A light attached to the camera keeps whatever faces the viewer well lit.
    const key = new DirectionalLight(0xffffff, 2.2)
    key.position.set(1, 1.5, 2)
    camera.add(key)

    const material = new MeshStandardMaterial({ color: 0xd9ccf5, roughness: 0.55, metalness: 0.1 })
    const model = new Group()
    scene.add(model)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    // Slowly turn the model until the visitor grabs it.
    controls.autoRotate = true
    controls.autoRotateSpeed = 1.2
    controls.addEventListener('start', () => (controls.autoRotate = false))

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = container
      if (w === 0 || h === 0) return
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    resize()

    // requestAnimationFrame under the hood, so it pauses in background tabs.
    renderer.setAnimationLoop(() => {
      controls.update()
      renderer.render(scene, camera)
    })

    stageRef.current = { renderer, scene, camera, controls, model, material }
    return () => {
      observer.disconnect()
      renderer.setAnimationLoop(null)
      controls.dispose()
      material.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      stageRef.current = null
    }
  }, [webglError])

  // Swap in the mesh whenever the geometry changes, centred and framed.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    // Work on a copy so display-only changes (centring, normals) never leak
    // into what gets exported.
    const display = geometry.clone()
    if (!display.hasAttribute('normal')) display.computeVertexNormals()
    display.computeBoundingBox()
    display.translate(...display.boundingBox!.getCenter(new Vector3()).negate().toArray())
    display.computeBoundingSphere()

    stage.material.vertexColors = display.hasAttribute('color')
    stage.material.color.set(stage.material.vertexColors ? 0xffffff : 0xd9ccf5)
    stage.material.needsUpdate = true

    const mesh = new Mesh(display, stage.material)
    stage.model.add(mesh)
    frame(stage, display.boundingSphere!)
    stage.controls.autoRotate = true

    return () => {
      stage.model.remove(mesh)
      display.dispose()
    }
  }, [geometry])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    stage.material.wireframe = wireframe
  }, [wireframe])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    // three.js is Y-up; most CAD/3D-printing STL files are Z-up.
    stage.model.rotation.x = upAxis === 'z' ? -Math.PI / 2 : 0
  }, [upAxis])

  return (
    <div className="viewer" ref={containerRef}>
      {webglError && (
        <p className="viewer-message">
          3D preview needs WebGL, which isn’t available in this browser. Converting still works.
        </p>
      )}
    </div>
  )
}

function supportsWebGL(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

/** Points the camera at the mesh from a fixed angle, far enough back to fit it. */
function frame(stage: Stage, sphere: Sphere) {
  const { camera, controls } = stage
  const radius = sphere.radius || 1
  const distance = (radius / Math.sin(((camera.fov / 2) * Math.PI) / 180)) * 1.15
  camera.position.copy(VIEW_DIRECTION).multiplyScalar(distance)
  camera.near = distance / 100
  camera.far = distance * 100
  camera.updateProjectionMatrix()
  controls.target.set(0, 0, 0)
  controls.minDistance = radius * 0.2
  controls.maxDistance = distance * 6
  controls.update()
}
