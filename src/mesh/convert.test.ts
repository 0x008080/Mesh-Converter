import { BoxGeometry, BufferAttribute, Mesh } from 'three'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { describe, expect, it } from 'vitest'
import {
  conversionWarnings,
  convertMesh,
  detectFormat,
  exportPly,
  formatBytes,
  loadMesh,
} from './convert'

const encoder = new TextEncoder()

function toBuffer(data: ArrayBuffer | string | DataView): ArrayBuffer {
  if (typeof data === 'string') return encoder.encode(data).buffer as ArrayBuffer
  if (data instanceof DataView) return data.buffer as ArrayBuffer
  return data
}

/** A unit cube: 12 triangles, 8 distinct corners. */
function cubeStl(binary: boolean): ArrayBuffer {
  return toBuffer(new STLExporter().parse(new Mesh(new BoxGeometry()), { binary }))
}

function colouredCubePly(binary: boolean): ArrayBuffer {
  const geometry = new BoxGeometry()
  const count = geometry.getAttribute('position').count
  const colours = new Float32Array(count * 3).fill(0.5)
  geometry.setAttribute('color', new BufferAttribute(colours, 3))
  return toBuffer(exportPly(new Mesh(geometry), { binary, littleEndian: true })!)
}

describe('loadMesh', () => {
  it.each([
    ['binary STL', cubeStl(true), 'cube.stl', 'stl', 'binary'],
    ['ASCII STL', cubeStl(false), 'cube.stl', 'stl', 'ascii'],
    ['binary PLY', colouredCubePly(true), 'cube.ply', 'ply', 'binary'],
    ['ASCII PLY', colouredCubePly(false), 'cube.ply', 'ply', 'ascii'],
  ] as const)('reads %s', (_, buffer, name, format, encoding) => {
    const mesh = loadMesh(buffer, name)
    expect(mesh.format).toBe(format)
    expect(mesh.encoding).toBe(encoding)
    expect(mesh.triangleCount).toBe(12)
    expect(mesh.name).toBe('cube')
  })

  it('detects binary STL whose header starts with "solid"', () => {
    const buffer = cubeStl(true)
    new Uint8Array(buffer).set(encoder.encode('solid exported by some CAD tool'))
    expect(loadMesh(buffer, 'part.stl').encoding).toBe('binary')
  })

  it('detects PLY from its contents even with the wrong extension', () => {
    expect(detectFormat(colouredCubePly(true), 'mislabelled.stl')).toBe('ply')
  })

  it('reports vertex colours', () => {
    expect(loadMesh(colouredCubePly(true), 'c.ply').hasColors).toBe(true)
    expect(loadMesh(cubeStl(true), 'c.stl').hasColors).toBe(false)
  })

  it('rejects a point cloud with no faces', () => {
    const ply = [
      'ply',
      'format ascii 1.0',
      'element vertex 3',
      'property float x',
      'property float y',
      'property float z',
      'end_header',
      '0 0 0',
      '1 0 0',
      '0 1 0',
      '',
    ].join('\n')
    expect(() => loadMesh(toBuffer(ply), 'cloud.ply')).toThrow(/no faces/)
  })

  it('rejects an empty file', () => {
    expect(() => loadMesh(new ArrayBuffer(0), 'empty.stl')).toThrow()
  })
})

describe('convertMesh', () => {
  it.each(['binary', 'ascii'] as const)('converts STL to %s PLY, welding shared corners', (encoding) => {
    const result = convertMesh(loadMesh(cubeStl(true), 'cube.stl'), { format: 'ply', encoding })
    expect(result.fileName).toBe('cube.ply')
    const back = loadMesh(toBuffer(result.data), result.fileName)
    expect(back.encoding).toBe(encoding)
    expect(back.triangleCount).toBe(12)
    expect(back.vertexCount).toBe(8) // 36 separate STL corners → 8 shared ones
  })

  it.each(['binary', 'ascii'] as const)('converts PLY to %s STL', (encoding) => {
    const result = convertMesh(loadMesh(colouredCubePly(true), 'cube.ply'), {
      format: 'stl',
      encoding,
    })
    expect(result.fileName).toBe('cube.stl')
    const back = loadMesh(toBuffer(result.data), result.fileName)
    expect(back.encoding).toBe(encoding)
    expect(back.triangleCount).toBe(12)
  })

  it('keeps vertex colours when re-encoding PLY', () => {
    const result = convertMesh(loadMesh(colouredCubePly(false), 'c.ply'), {
      format: 'ply',
      encoding: 'binary',
    })
    expect(loadMesh(toBuffer(result.data), 'c.ply').hasColors).toBe(true)
  })

  it('preserves geometry through a full STL → PLY → STL round trip', () => {
    const original = loadMesh(cubeStl(true), 'cube.stl')
    const ply = convertMesh(original, { format: 'ply', encoding: 'binary' })
    const stl = convertMesh(loadMesh(toBuffer(ply.data), 'cube.ply'), {
      format: 'stl',
      encoding: 'binary',
    })
    const final = loadMesh(toBuffer(stl.data), 'cube.stl')
    original.geometry.computeBoundingBox()
    final.geometry.computeBoundingBox()
    expect(final.triangleCount).toBe(original.triangleCount)
    expect(final.geometry.boundingBox).toEqual(original.geometry.boundingBox)
  })
})

describe('conversionWarnings', () => {
  it('warns that colours are lost when writing STL', () => {
    const mesh = loadMesh(colouredCubePly(true), 'c.ply')
    expect(conversionWarnings(mesh, { format: 'stl', encoding: 'binary' })).toHaveLength(1)
    expect(conversionWarnings(mesh, { format: 'ply', encoding: 'binary' })).toHaveLength(0)
  })
})

describe('formatBytes', () => {
  it.each([
    [512, '512 B'],
    [2048, '2.0 KB'],
    [5 * 1024 * 1024, '5.0 MB'],
    [250 * 1024, '250 KB'],
  ])('%i → %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text)
  })
})
