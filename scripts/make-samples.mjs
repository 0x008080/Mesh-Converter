// Generates the sample meshes in public/samples/. Run: node scripts/make-samples.mjs
import { writeFileSync } from 'node:fs'
import { BufferAttribute, Color, Mesh, SphereGeometry, TorusKnotGeometry } from 'three'
import { PLYExporter } from 'three/addons/exporters/PLYExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'

const out = new URL('../public/samples/', import.meta.url)

// Binary STL: a torus knot, the classic test shape.
const knot = new TorusKnotGeometry(1, 0.32, 128, 24)
const stl = new STLExporter().parse(new Mesh(knot), { binary: true })
writeFileSync(new URL('torus-knot.stl', out), new Uint8Array(stl.buffer))

// Binary PLY with vertex colours: a rippled sphere, coloured by height,
// to show off what PLY can store and STL can't.
const sphere = new SphereGeometry(1, 96, 64)
sphere.deleteAttribute('normal')
sphere.deleteAttribute('uv')
const pos = sphere.getAttribute('position')
const colours = new Float32Array(pos.count * 3)
const c = new Color()
for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
  const ripple = 1 + 0.08 * Math.sin(8 * Math.atan2(z, x)) * Math.cos(6 * y)
  pos.setXYZ(i, x * ripple, y * ripple, z * ripple)
  c.setHSL(0.61 + 0.14 * y, 0.75, 0.6) // violet at the top, through blue, to teal
  c.toArray(colours, i * 3)
}
sphere.setAttribute('color', new BufferAttribute(colours, 3))
const ply = new PLYExporter().parse(new Mesh(sphere), undefined, { binary: true, littleEndian: true })
writeFileSync(new URL('ripple-sphere.ply', out), new Uint8Array(ply))

console.log('Wrote torus-knot.stl and ripple-sphere.ply')
