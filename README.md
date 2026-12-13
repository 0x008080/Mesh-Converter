# Mesh Converter

Convert 3D meshes between **STL** and **PLY** in the browser, with a live 3D preview.
Everything runs locally, so your files are never uploaded.

## Features

- Drag and drop (or browse for) an `.stl` or `.ply` file
- Interactive 3D preview: rotate, zoom, pan, wireframe, Z-up / Y-up toggle
- Reads binary and ASCII versions of both formats; writes either
- Shows triangle and vertex counts, file size and whether the mesh has colours
- STL → PLY merges duplicate corners into a compact indexed mesh
- Warns when converting would lose data (e.g. PLY vertex colours → STL)
- Sample models to try it without your own files

## Development

```sh
npm install
npm run dev      # start the dev server
npm test         # run the unit tests
npm run lint
npm run build    # type-check and build to dist/
```

Built with React, TypeScript, Vite and [three.js](https://threejs.org/). The
conversion logic lives in `src/mesh/convert.ts`, kept free of UI code so it can be
unit-tested on its own. `scripts/make-samples.mjs` regenerates the sample meshes.
