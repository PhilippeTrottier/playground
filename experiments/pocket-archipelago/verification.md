# Verification — 2026-12-11

## Intent and review

The improvement makes a coherent miniature settlement the focus: a readable shoreline and harbor, separated cottages and lighthouse, continuous routes, seasonal groves, responsive water, and a useful postcard. The original fixed building positions and intersecting three-block crowns were replaced. Static details are batched, roof geometry is closed, crowns are single closed meshes, planting observes spatial clearance, and water/shore layers have separated surfaces. Floating clouds were removed after they obscured silhouettes from side views.

Reviewed the initial spring composition, autumn/evening, summer/morning, winter, rotated side views, a low-relief regression seed, the phone editor, fullscreen, restrained water feedback, and the actual 1600 × 1100 postcard. The refreshed 640 × 400 thumbnail comes from the production scene. House windows, flower boxes, benches, steps and the landing remain readable at closer zoom. Buildings may naturally hide behind terrain at particular angles; orbiting is part of exploring the composition.

## Rules and variety

Seven focused tests cover bounded settings and sharing, repeatable geometry across seasons/light, distinct seeds, flat terraces over 200 extreme-relief worlds, grove controls and building exclusions, connected village/pier routes, crown/path separation and a clear mooring over 360 additional worlds, all four harbor sides, and paused/hidden/clamped time. A fresh full-range sweep sampled 1,000 seed numbers at relief 0, 55 and 100: **3,000 complete worlds**, **3,000 distinct village layouts**, 200–312 land cells, 4–33 trees at full grove, and all four harbor directions. Grove occupancy varies with available flat land and circulation.

The full-range sweep found seed 50976 at relief 0 crowding itself under random greedy site selection. The generator now retries seeded alternatives using farthest-point selection, preserving the 4.8-unit site spacing. That exact case has a retained regression. No missing sites remained in the repeated fresh sweep. This is evidence over a broad sample, not an exhaustive proof over every possible seed.

## Commands and integration

- `npm.cmd ci` — committed dependencies installed; no dependency changes, audit reported zero vulnerabilities.
- `npm.cmd run browser:install` — pinned Chromium available.
- `npm.cmd run check` — strict types, zero-warning lint, metadata/import/CSS boundaries, all repository tests, production compilation.
- `npm.cmd run visual -- pocket-archipelago` — desktop/mobile production captures and accessibility snapshots.
- `node --import tsx experiments/pocket-archipelago/verify-ui.ts` — focused production experience review.
- `git diff --check` — no whitespace errors.

The browser helper owns a dynamic loopback preview and fresh headless contexts. Initial and changed primary-interface bottoms are 750 / 768, 826 / 844 and 722 / 740 at desktop, phone and small-phone sizes. No horizontal overflow. Native fullscreen fills the desktop viewport; an explicitly unavailable Fullscreen API exercises the expanded fallback and Escape on both phones. These are touch/viewport emulations, not physical-device tests.

Verified direct mouse/touch orbit and an exact reset after dragging, query/history/reload, keyboard orbit and grove control, a submitted island number, discovery, clipboard content, download filename and PNG dimensions, graphics-context loss and unsupported-WebGL feedback. Reduced motion produces identical paused pixel captures. Water taps change rendered pixels, settle back to the base image and leave sound uninitialized. Normal motion changes real WebGL pixels; Pause freezes them.

## Motion and audio evidence

A warmed 121-frame WebGL sample at 1366 × 768, DPR 1, adaptive buffer 908 × 426 took 6.62 s. Submitted-frame intervals were median **55.1 ms**, p95 **59.2 ms**, maximum **61.1 ms**; all 120 measured intervals exceeded 25 ms. Renderer: ANGLE/Vulkan **SwiftShader software GPU**. Other isolated worktrees were running concurrently. A later concurrent sample took 11.40 s with median 92.6 ms, p95 113.5 ms and max 115.5 ms, showing how strongly the software-GPU run varies with contention. These results do not establish hardware smoothness, physical vsync or 60 fps. Adaptive resolution and batching are present, but hardware-GPU and physical-phone performance remain unverified.

The camera transition submitted **seven distinct view matrices** through actual WebGL uniforms and changed scene pixels. Screenshot latency on this software GPU missed the short intermediate pose; the check reports that explicitly rather than treating endpoint captures as proof of continuity. The tween uses elapsed time, supports interruption/rapid inputs, and is immediate under reduced motion. A direct-drag regression exposed residual OrbitControls momentum at reset; camera actions now flush that momentum before choosing their destination.

Audio is uninitialized before activation. After enabling and playing, the instrumented real output graph measured surf RMS about **0.017** and a season-cue peak about **0.027**. The action scheduled its two tone voices and produced output; pause, mute and a visibility-change probe suspended the context, with resume restoring it. Sources, gains, timers and contexts are disposed by their owner. This checks signal and lifecycle, not perceived quality: **no physical listening review was possible**. The volume and timbre should still receive a listening pass on real speakers/headphones.

No shared infrastructure or dependency change is proposed. Existing Vite large-chunk advisories remain; no check thresholds were relaxed. Generator changes alter the scene produced by older seed links while retaining the validated settings format. Camera and audio choices remain visit-local.
