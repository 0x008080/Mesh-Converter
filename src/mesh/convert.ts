// Reading and writing STL / PLY meshes. Pure logic with no DOM or React, so it
// can be unit-tested in Node. Parsing and writing are delegated to three.js's
// loaders and exporters; this module adds format detection, stats and the
// clean-up needed to move between the two formats.

import { BufferGeometry, Mesh } from 'three'
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { PLYExporter } from 'three/addons/exporters/PLYExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export type MeshFormat = 'stl' | 'ply'
export type Encoding = 'binary' | 'ascii'

export type LoadedMesh = {
  name: string // file name without extension
  format: MeshFormat
  encoding: Encoding
  byteSize: number
  geometry: BufferGeometry
  vertexCount: number
  triangleCount: number
  hasColors: boolean
}

const decoder = new TextDecoder()

function headerText(buffer: ArrayBuffer, bytes = 512): string {
  return decoder.decode(new Uint8Array(buffer, 0, Math.min(bytes, buffer.byteLength)))
}

/** Works out the format from the file contents, falling back to the extension. */
export function detectFormat(buffer: ArrayBuffer, fileName = ''): MeshFormat {
  if (headerText(buffer, 4).startsWith('ply')) return 'ply'
  const ext = fileName.split('.').pop()?.toLowerCase()
  if (ext === 'stl' || ext === 'ply') return ext
  // Anything else that isn't PLY is treated as STL: binary STL has no magic number.
  return 'stl'
}

/**
 * Binary STL is an 80-byte header, a uint32 triangle count, then 50 bytes per
 * triangle. Some binary files start their header with "solid" like ASCII ones,
 * so the size check comes first.
 */
function stlEncoding(buffer: ArrayBuffer): Encoding {
  if (buffer.byteLength >= 84) {
    const triangles = new DataView(buffer).getUint32(80, true)
    if (84 + triangles * 50 === buffer.byteLength) return 'binary'
  }
  const head = headerText(buffer)
  return /^\s*solid/.test(head) && /facet|endsolid/.test(head) ? 'ascii' : 'binary'
}

function plyEncoding(buffer: ArrayBuffer): Encoding {
  return /format\s+ascii/.test(headerText(buffer)) ? 'ascii' : 'binary'
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '') || 'mesh'
}

export function triangleCount(geometry: BufferGeometry): number {
  const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count
  return Math.floor(count / 3)
}

export function loadMesh(buffer: ArrayBuffer, fileName: string): LoadedMesh {
  const format = detectFormat(buffer, fileName)
  let geometry: BufferGeometry
  let encoding: Encoding
  try {
    if (format === 'ply') {
      encoding = plyEncoding(buffer)
      geometry = new PLYLoader().parse(buffer)
    } else {
      encoding = stlEncoding(buffer)
      geometry = new STLLoader().parse(buffer)
    }
  } catch (err) {
    throw new Error(`Couldn't read this ${format.toUpperCase()} file. It may be damaged.`, {
      cause: err,
    })
  }

  const position = geometry.getAttribute('position')
  if (!position || position.count === 0) {
    throw new Error('This file contains no geometry.')
  }
  // PLYLoader only sets an index when the file has faces; without one it's a
  // point cloud (its vertices would otherwise be miscounted as triangles).
  if (triangleCount(geometry) === 0 || (format === 'ply' && !geometry.index)) {
    throw new Error('This file has vertices but no faces, so there is no surface to convert.')
  }

  return {
    name: stripExtension(fileName),
    format,
    encoding,
    byteSize: buffer.byteLength,
    geometry,
    vertexCount: position.count,
    triangleCount: triangleCount(geometry),
    hasColors: geometry.hasAttribute('color'),
  }
}

export type ConvertOptions = { format: MeshFormat; encoding: Encoding }

export type ConvertResult = {
  data: ArrayBuffer | string
  fileName: string
  mimeType: string
}

/** Things the user should know before converting, e.g. data the target can't hold. */
export function conversionWarnings(mesh: LoadedMesh, options: ConvertOptions): string[] {
  const warnings: string[] = []
  if (options.format === 'stl' && mesh.hasColors) {
    warnings.push('STL can’t store colour, so the vertex colours will be dropped.')
  }
  if (options.format === 'stl' && options.encoding === 'ascii' && mesh.triangleCount > 200_000) {
    warnings.push('ASCII STL is very large for a mesh this size; binary is about 5× smaller.')
  }
  return warnings
}

/**
 * Prepares geometry for PLY: STL stores every triangle's three corners
 * separately, plus a flat normal per face. Dropping those normals and welding
 * shared corners gives a proper indexed mesh, typically ~6× fewer vertices.
 */
function geometryForPly(mesh: LoadedMesh): BufferGeometry {
  if (mesh.format !== 'stl') return mesh.geometry
  const geometry = mesh.geometry.clone()
  geometry.deleteAttribute('normal')
  return mergeVertices(geometry)
}

export function convertMesh(mesh: LoadedMesh, options: ConvertOptions): ConvertResult {
  const binary = options.encoding === 'binary'
  const fileName = `${mesh.name}.${options.format}`

  if (options.format === 'stl') {
    const output = new STLExporter().parse(new Mesh(mesh.geometry), { binary })
    const data = typeof output === 'string' ? output : (output.buffer as ArrayBuffer)
    return { data, fileName, mimeType: binary ? 'model/stl' : 'model/stl; charset=utf-8' }
  }

  const output = exportPly(new Mesh(geometryForPly(mesh)), {
    binary,
    littleEndian: true, // what nearly all modern tools write and expect
  })
  if (output === null) throw new Error('Nothing to export.')
  return { data: output, fileName, mimeType: binary ? 'application/octet-stream' : 'text/plain' }
}

/**
 * PLYExporter returns its result synchronously; the callback is optional at
 * runtime (and passing one schedules a requestAnimationFrame, which Node lacks),
 * but three's types demand it. This wrapper drops it.
 */
export function exportPly(
  object: Mesh,
  options: { binary: boolean; littleEndian?: boolean },
): string | ArrayBuffer | null {
  const parse = PLYExporter.prototype.parse as unknown as (
    this: PLYExporter,
    object: Mesh,
    onDone: undefined,
    options: { binary: boolean; littleEndian?: boolean },
  ) => string | ArrayBuffer | null
  return parse.call(new PLYExporter(), object, undefined, options)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`
}
