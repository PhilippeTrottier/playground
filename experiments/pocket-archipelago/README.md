# Pocket archipelago

Approved backlog A03. A seeded, orbitable Three.js diorama with instanced block terrain and foliage, three cottages, a striped lighthouse, a pier, animated sailboat, waves, clouds, and birds. Four seasons, three lighting setups, terrain relief and grove density; validated shareable query state and 1600 × 1100 postcard export.

`core.ts` owns deterministic generation and settings validation; `scene.ts` owns GPU resources, camera interaction and elapsed-time animation. React only updates controls and settings. No per-frame React updates. Geometry is bounded to a 29 × 29 generation grid; terrain, foliage, and small scenery objects use instancing. The renderer caps DPR at 1.5 and reduces the drawing-buffer resolution (down to 0.6 pixels per CSS pixel) when sustained frame intervals exceed 26 ms. UI text stays at native resolution and exported postcards retain full resolution. Static shadows update only when the landscape/light changes. Reduced motion starts paused; camera controls remain interactive. Hidden documents freeze world time and resume deltas are clamped to 50 ms.

## Verification

- `npm run test -- experiments/pocket-archipelago/core.test.ts`
- `npm run check`
- `npm run visual -- pocket-archipelago`
- `node --import tsx experiments/pocket-archipelago/verify-ui.ts`

The optional UI check owns a loopback preview and a fresh headless Chromium context. It verifies viewport bounds, setting/history integration, keyboard camera controls, paused frames, actual changed WebGL pixels, postcard dimensions, context-loss feedback, and a brief warmed animation sample. Results and screenshots go under ignored `.visual-checks/pocket-archipelago/`. Headless GPU timing is diagnostic rather than proof of physical-device frame presentation.

## Dependency review (2026-12-10)

Three.js 0.187.0 is MIT licensed, has no runtime dependencies, and is locally bundled only into this experiment. Its [current npm release](https://www.npmjs.com/package/three) and [maintained upstream](https://github.com/mrdoob/three.js) were reviewed. [Snyk's published advisory listing](https://security.snyk.io/package/npm/three) listed no known issues affecting this version; npm install's audit reported zero vulnerabilities in the complete graph. The matching MIT-licensed `@types/three` declarations are a development dependency. [WebGLRenderer requires WebGL 2](https://threejs.org/docs/pages/WebGLRenderer); initialization and context-loss errors present useful local messages. No fetched models, textures, CDNs, external input, or executable exports.
