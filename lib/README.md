# Vendored dependencies

`three.module.min.js` — [Three.js](https://threejs.org) r160, minified ES module build,
downloaded from `https://unpkg.com/three@0.160.0/build/three.module.min.js`.
MIT-licensed (license header preserved at the top of the file). Vendored locally
because Manifest V3 extensions can't load scripts from a CDN at runtime.

To upgrade: download the same build from a newer version's unpkg URL and replace the
file. No build step or bundler involved.
