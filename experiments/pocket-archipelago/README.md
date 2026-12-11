# Pocket archipelago

The central promise is a miniature landscape worth turning in your hands: discover a different settlement, change its atmosphere, interact with the water, and keep or share the result. Repeated visits should change meaningful composition, rather than only tree colors. This improvement retains query sharing and postcard export while replacing fixed building coordinates and overlapping leaf blocks.

`core.ts` owns seeded geography, flat settlement terraces, a connected path network, harbor clearance, and planting occupancy. Main islands and satellite landforms vary; houses and lighthouse have separated sites, cottage doors face their routes, and harbors can occupy all four shores. Trees use a single closed faceted crown, conservative crown spacing, and clearance from cliffs, paths and buildings.

`scene.ts` owns GPU resources, camera transitions, input and elapsed-time animation. Terrain columns, shoreline foam, stairs, flowers, cottage details and pier components use instancing. Static rotated details are baked into a common batch. Water, birds, moored sailboat, tree sway and an evening lighthouse supply ambient movement. Tapping open water creates bounded rings that stop before the coast; the weakest floating cloud decoration was removed after multi-angle inspection. Postcards preserve the current camera and export at full resolution.

React renders a dominant scene, compact camera/sound/immersion controls and an initially closed landscape editor. Native fullscreen has a usable expanded fallback and Escape exit. Reduced motion starts ambient movement paused, makes camera controls immediate and restrains ripple expansion. The renderer caps DPR at 1.5, adapts down to 0.7 on sustained slow frames, and updates static shadow maps only on scene/light changes. Hidden documents freeze world time, and resume deltas are bounded. No per-frame React state.

`audio.ts` uses the browser Web Audio API with no fetched recordings: filtered surf, sparse birds and related soft tones for water, season, light, terrain, discovery and postcard actions. It initializes only from the sound button, suspends on pause/mute/hidden, and releases nodes and timers on disposal.

## Verification

- `npm run test -- experiments/pocket-archipelago/core.test.ts`
- `npm run check`
- `npm run visual -- pocket-archipelago`
- `node --import tsx experiments/pocket-archipelago/verify-ui.ts`

The optional UI check owns a dynamic loopback preview and fresh headless Chromium contexts. It checks layout, real rendered movement and water feedback, submitted camera matrices through transitions, query/history/keyboard controls, clipboard, actual postcard downloads, fullscreen/fallback, audio graph output and suspension, and graphics failure states. Results stay in ignored `.visual-checks/pocket-archipelago/`. See `verification.md` for observed results and limits.

No dependencies were added or changed. The existing Three.js dependency is MIT licensed and bundled locally. No external assets or independently bundled workers are introduced.
