# Type B v5 walkthrough

The site is static. The existing `typeb-v5.glb` preserves the exported materials
and textures. The viewer uses Three.js r187, a prefiltered indoor environment
and directional/room lights with shadows. On capable desktop GPUs it also
captures a small kitchen reflection probe for reflective metal finishes.

Walk mode uses a fixed 120 Hz character controller with acceleration, gravity,
jumping, and collision proxies derived from the original v5 scene. It does not
simulate movable furniture. The avatar is procedural; its stride is driven by
actual movement speed. Room buttons reposition the camera in orbit mode or the
character in walk mode.

To rebuild with Node.js, run the following from this directory. Do not commit
`node_modules`.

```sh
npm install --no-save --no-package-lock three@0.187.0 esbuild@0.28.2
npx --no-install esbuild walk-engine.mjs --bundle --format=esm --target=es2022 --minify --legal-comments=eof --outfile=walk-runtime.mjs
```

Serve the repository root with an HTTP server and open `/home/`; the model
cannot load directly from a `file:` URL.
