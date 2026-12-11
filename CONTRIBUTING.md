# Contributing

Read README.md in full first. These requirements apply to human and agent contributions.

## Quality standard

An experiment is a finished experience, not a prototype excused by its name. Aim for distinctive, impressive, polished work. Spend substantial effort on design, implementation, verification, and refinement; an hour is acceptable when useful. A working first draft is not completion. Choose a complete, carefully bounded experience. An hour is permission to invest effort, not a deadline or a target to fill. Do not sacrifice quality to meet a presumed time limit or expand scope merely because time remains. Respect any explicit execution limits; unfinished work must not be pushed.

- Tools: correct results, clear labels, semantic controls, keyboard usability, useful errors, thoughtful empty states, and convenient copy/export/reset actions where relevant.
- Games: satisfying controls, coherent challenge or progression, clear feedback, and polished start, pause, restart, and end states where relevant.
- Games and toys: use colorful, lively palettes with distinct hues and confident accents. Choose colors that express the experiment's own mood; maintain readable contrast and reinforce important states with shapes, labels, or icons as well as color.
- Art: deliberate composition, color, motion, interaction, and performance. Provide an intentional initial scene rather than an empty canvas requiring discovery.
- All experiments: an intentional thumbnail, supported-device UX, loading/failure states where needed, legible focus and contrast, and a compact useful explanation. Sound should be user-initiated and controllable. Respect reduced-motion preferences where applicable.

Do not pad scope with features at the expense of finish. Avoid close duplicates and superficial variations of existing experiments. Choose layout and visual identity for the specific experience; existing experiments are optional references, not templates. Before finishing, critique and refine the actual experience against its purpose. Passing checks alone does not establish quality.

## Viewport layout and interaction feedback

Design the complete primary experience to fit within the available viewport on supported devices, with no page scrolling needed to play or perform the main task. The footer and collapsed About/details section may sit below the fold. Account for the shared header and available height, not only screen width. Keep essential controls, current state, and outcomes visible together throughout normal interaction, including win/loss and restart states. Large documents, lists, and canvases may scroll or pan within their working area; this must not hide essential controls.

Use the metadata title rendered by the shared header; do not repeat it or add an h1/title hero in the experiment body. Use h2/h3 for internal sections and compact spacing. Reduce decorative scenery and reorganize secondary information before shrinking text or touch targets. Avoid a large title/hero above the working interface. Do not enforce fit by clipping content, disabling page scrolling, or scaling the entire interface into unreadability. Preserve scrolling/reflow for accessibility zoom, enlarged text, and unusually small viewports. On phones, account for changing browser chrome; use dynamic viewport sizing where appropriate. Separate mobile layouts remain welcome.

Verify fit using actual viewport captures or element bounds, not only full-page screenshots. Include a short desktop viewport (for example 1366 by 768) and a representative supported phone (for example 390 by 844), plus smaller sizes when relevant. Check representative interaction/end states. These are reference sizes, not a restriction on supported screens or an excuse to clip at other sizes.

Games and toys should feel responsive and tactile: provide purposeful feedback for hover and keyboard focus, click/tap/keyboard activation, and relevant success, failure, and restart events. Use simple animation and/or short sound effects suited to the experiment's identity; not every event needs both. Hover-only effects must not carry information unavailable to touch or keyboard users. Feedback must not delay input, obscure state, or affect deterministic rules.

Keep sound user-initiated with an obvious mute control; do not play sound on page load or on hover before audio has been enabled by a user gesture. Avoid noisy repeated hover sounds and overlapping effect buildup. Respect reduced-motion preferences with immediate or restrained alternatives, and retain visible feedback when sound is muted. Test event wiring and cleanup in code where practical, then perform a brief browser check of the actual presentation; report any limits on verifying audible output.

## Three.js scenes and smooth motion

Give upcoming games and interactive art a strong preference for substantial Three.js scenes: intentional depth, colorful materials, lighting, camera composition, and responsive interaction. Use 3D where it shapes the experience, not just as a background behind another flat interface. Preserve creative freedom and useful tools; this is a direction for broadening the collection, not a requirement to render every interface in WebGL. Existing SVG/DOM work is not a mandatory visual template. Testable rules can support ambitious fluid presentation.

Install Three.js in the shared package.json when first needed and reuse that dependency thereafter, following the same dependency review and isolation rules as other libraries. Direct Three.js is appropriate; no extra React renderer, physics engine, or shared scene framework is required unless it provides concrete value. Keep scene setup and disposal inside the experiment, including geometry, materials, textures, controls, listeners, animation loops, and partial initialization failures. Provide a useful unsupported-GPU/error state.

Animate through requestAnimationFrame or the renderer's display-synchronized animation loop. Use elapsed time rather than frame counts so speed stays consistent across refresh rates. For fixed-step simulations, interpolate visual transforms between states; a low-rate simulation or replay must not impose visibly stepped movement. Avoid per-frame React rerenders, interval-driven rendering, and repeated DOM/SVG reconstruction for substantial animated scenes. Keep rules deterministic and exercise long runs through the production simulation without waiting for real time. Clamp resume deltas and bound catch-up work after hidden tabs or interruptions; respect pause and reduced motion.

Target stable 60 fps or better on capable supported hardware, following the display refresh rate instead of imposing an arbitrary low frame cap. Budget scene complexity, particle counts, shadows, and drawing-buffer resolution deliberately. Prefer instancing or batching where useful and cap pixel ratio when appropriate. Adapt visual quality to preserve smooth interaction; do not claim a universal frame-rate guarantee.

Screenshots alone cannot verify smoothness. Add a brief warmed-up headless animation check that confirms rendered state changes across frames and records frame-interval distribution and missed-frame estimates under a representative scene and interaction. Report viewport, pixel ratio, rendering environment, sample length, and limitations. requestAnimationFrame callbacks alone do not prove frames were drawn or presented smoothly. Headless/software GPU measurements are diagnostic, not proof of physical-device vsync or 60 fps; do not fake results, assume hardware acceleration, or take over the desktop to obtain them. Keep this check focused rather than building a large browser benchmark suite.

## Game direction

Favor fun, casual, replayable mini-games with the immediate appeal of classic browser games from the Newgrounds and Miniclip era: understandable rules, satisfying interactions, and enough depth or variation to invite another round. Card games, logic puzzles, construction challenges, and original ideas are all welcome.

Treat these references as inspiration, not a required aesthetic or genre checklist. Give each game a deliberate identity through mechanics, presentation, level design, or atmosphere. A beautifully executed familiar game is as valuable as an inventive concept; a novel twist is not mandatory. Avoid duplicating games already in this collection.

Prefer a focused, polished game loop over a large feature set. Encourage replay through challenge, discovery, mastery, and satisfying feedback. Avoid artificial waiting, compulsory daily streaks, and pressure mechanics. Respect the player's ability to pause, restart, and leave.

Favor game ideas that agents can quickly play in depth through code or simulation. This is an idea-selection preference as well as an implementation requirement: agents should be able to explore strategies, complete runs, and inspect progression without real-time UI interaction. Preserve creative freedom and visual ambition; do not limit the collection to turn-based or text games.

Creativity can come from making a traditionally hard-to-balance genre measurable. Adapt its mechanics, pacing, information, or action space so agents can reliably quantify and tune challenge, uncertain rewards, and the complete game loop while preserving its appeal. For example, a digging game could use discrete expeditions with measurable fuel risk and loot distributions; a bridge builder could use repeatable load scenarios and a clear material budget. These are inspiration, not required designs.

For such games, choose a few meaningful balance measures before tuning: completion rates across different strategies, decisions or simulated time per run, progression pace, resource pressure, reward distributions (including variance and unlucky streaks), and whether one strategy dominates. When meaningful and affordable, compare plausible novice, competent, and stronger play policies across reproducible seed sets; reserve fresh seeds to check the result. Automated strategy comparisons and statistical analysis are optional techniques, not a requirement to build a competent bot for every game. Policies must use the information and actions available to players. Distinguish player-facing uncertainty from implementation randomness, and assess risk/reward choices rather than only average payouts.

Keep representative scenarios reproducible through tests or a small simulation command. When measuring balance statistically, record assumptions, sample sizes, observed ranges, and limitations. Use results to find unfair spikes, dead ends, exploits, repetitive optimal play, and weak choices, then refine the design. Keep measurement proportional to the game. Simulated balance is evidence about the model and tested policies, not proof of human difficulty or fun; presentation, control feel, surprise, and judgment still matter. Do not optimize for compulsive engagement.

For generated puzzles, validate solvability and uniqueness when the rules require a unique solution. A smaller collection of carefully constructed, validated puzzles is preferable to an unreliable generator.

## Isolation and dependencies

Keep implementation, assets, relevant tests, and metadata inside the experiment folder. Never import another experiment's internals. Enforce this boundary with repository checks. Shared helpers must not import experiment code. Removing a folder must leave the full validation gate working, not just the application build. Generic infrastructure tests use fixtures or catalog discovery; keep experiment-specific assertions and commands with their owner.

Use CSS Modules by default. Do not leak selectors or resets into the shared top bar. Shared infrastructure changes should be minimal, justified, and validated across the repository. Do not perform unrelated refactors during a creation run.

Prefer straightforward local TypeScript over libraries for simple logic. Use mature, maintained libraries when they provide substantial value, such as a rendering engine or complex file-format implementation. Use vetted cryptographic implementations or appropriate platform cryptography; never invent cryptographic primitives or protocols. Check maintenance, security advisories, licensing, and browser suitability before adding a dependency. A dependency's reputation alone is not proof of security.

Use the shared package.json and lockfile. Experiments are independent in source, assets, and styles, but share a dependency graph and build. A failure anywhere blocks publishing: creation and maintenance runs must pass the full repository checks before pushing. CI is a second safeguard, not permission to push a known broken build or update. Bundle runtime libraries locally rather than fetching executable code from CDNs. Keep large dependencies out of other experiments' bundles. Avoid introducing a component library or state library without a concrete need. Zustand is optional live-state management, not a storage requirement.

## Readable source and React behavior

Optimize source for review and modification, not minimum line count. Format JSX and multi-step handlers across readable lines. Extract named handlers or small components when they clarify responsibility; avoid splitting code merely to satisfy a size target.

Use effects to synchronize with external systems. Derive values during rendering and handle user actions in event handlers when possible. Keep dependencies honest and setup/cleanup safe under Strict Mode. Do not add timers or microtasks solely to evade an effect lint warning. Guard asynchronous results so obsolete requests cannot replace newer edits or report stale errors. Dispose partial allocations when setup fails, as well as resources from successful setup.

The stable recommended React Hooks and type-aware TypeScript lint rules are enabled; warnings fail the build. Additional plugins need concrete coverage beyond the existing rules and mature, compatible maintenance. Lint does not replace behavior tests or lifecycle review.

## Improving the infrastructure

Agents may make small, focused infrastructure improvements when a legitimate implementation needs them. Preserve the intended guarantees, add an appropriate regression test, and pass the full repository checks. For example, teach a CSS checker to recognize another safely scoped selector rather than contorting the experiment around a false positive. This does not permit disabling checks, weakening isolation, unrelated refactors, or expanding the current task into a framework project.

For larger improvements that warrant the owner's input, append a concrete proposal to feedback.md before implementing the larger change. Read prior entries to avoid duplicates; include the observed problem, proposed change, tradeoffs, and the decision needed. Continue work that does not depend on the proposal. If blocked, report it and do not push incomplete or failing work.

feedback.md is append-only: never edit, delete, reorder, or rewrite existing content. Append corrections, decisions, and follow-ups as new entries referencing the original. A proposal is not approval.

## Page and navigation contract

Each folder provides validated metadata, about.md, and entry.tsx. Register pages through automatic discovery, not manual registry edits. Metadata must not import application code. Preserve initial-HTML SEO content and real gallery links.

Use the shared top bar. Games can enter fullscreen and hide navigation while there. Each experiment owns its remaining layout and visual identity. Use semantic HTML and native controls where suitable.

Keep helpful instructions in a compact, initially collapsed details element. Do not stuff keywords or write content solely for crawlers. Provide sensible titles, descriptions, and social metadata. Use the configured site URL for canonical URLs and the sitemap. State-bearing query URLs normally canonicalize to the experiment's base page.

Use ordinary navigation between experiments. Shareable settings must initialize from validated query parameters and stay synchronized with edits and browser history. Replace intermediate edits; push meaningful navigation steps when appropriate. Handle popstate and invalid values. Do not create a history entry for every keystroke. Never place private input, encryption keys, or bulky documents in URLs.

## State and files

- Temporary interaction: local React state or ordinary TypeScript.
- Small preferences: namespaced localStorage.
- Documents, images, or substantial game saves: IndexedDB.
- Portable data: import/export when useful.

Namespace storage by stable experiment ID. Persist only what improves UX. Provide appropriate reset/delete controls. Version persistent or exported formats when compatibility matters; handle corrupt or unsupported data gracefully. Do not clear another experiment's storage.

Keep processing on-device. Validate imported files, provide useful errors, and handle untrusted content without executing it. Establish compatible formats only when there is a concrete interoperability need. Do not over-engineer a universal interchange format.

## Quickly testable behavior

Make behavior easy for agents to verify directly. Keep substantial rules and state independent of React, canvas, WebGL, animation, and audio. Actions and time advance logical state; rendering presents it. Allow controlled time and seeded randomness where needed to reproduce scenarios.

For example, a digging game should expose its terrain, position, fuel, inventory, upgrades, and progression as inspectable data. Test movement, digging, collisions, costs, and progression without playing through the visual game. A textual snapshot or small simulation runner is useful when it accelerates verification. Do not build an elaborate simulation framework for a simple calculator.

For games, expose a small headless interface to start/reset a seeded session, submit the same actions used by the UI, advance simulated time when applicable, and inspect state and outcomes. Use the production rules, not a separate mock game. Provide concise textual snapshots or action traces where useful. Require reproducible actions, inspectable state, controlled time/randomness where relevant, and representative complete scenarios covering winning/losing, restart, progression, and relevant edge cases. Simulate long sequences quickly without waiting for animation or wall-clock time. Recorded input sequences may be sufficient for a platformer; exhaustive outcomes may be practical for a small dice game. Strategy bots, automated exploration, and statistical balance studies are optional when they provide enough value. Keep verification proportional to the mechanics; no universal agent framework or comprehensive bot is required.

Write meaningful tests for calculations, state transitions, file handling, URL restoration, persistence compatibility, and other consequential behavior. Avoid tests that merely mirror implementation. Use workers when expensive processing would otherwise block interaction, not by default.

Prefer direct code tests and simulations for behavior. For agent visual checks, use the owner-requested headless Playwright workflow in README.md with a fresh isolated context; do not fall back to desktop takeover or personal browser profiles. Use a few targeted browser interactions to check that the interface connects correctly to the logic: for example canvas input, a download, or user-initiated audio. Take a few purposeful screenshots for visual review. Avoid extensive browser-driven test suites and spending most of the effort budget on mouse movement, focus changes, or repeated animation screenshots. Logical tests cannot establish animation, sound, control feel, or visual quality. Inspect available visual output and report material verification limits honestly.

Clean up timers, listeners, workers, audio, and rendering resources. Pause unnecessary background work where appropriate. For reminder tools, state actual browser lifecycle limitations; do not promise alerts after closing the page or suspending the device unless implemented and verified.

## Validation and release

Strict TypeScript and React linting are mandatory, with lint warnings treated as failures. Do not weaken checks, add broad suppressions, or skip failing tests to ship an experiment.

Before publishing:

1. Verify the main behavior and relevant edge cases through focused tests or reproducible simulations.
2. Review the first-use experience, supported devices, thumbnail, metadata, and useful explanatory content.
3. Run npm run check against the final integrated working tree. It must include the production build and repository boundary validation.
4. Review the diff for unrelated changes, generated artifacts, secrets, and unexpected dependency changes.
5. Commit to main and push only when complete and all required checks pass.

Creation and dependency-maintenance jobs must be serialized by the scheduler or a shared lock covering the entire run. If main has advanced, integrate safely and rerun affected checks and the final gate before pushing. Never force-push or overwrite someone else's work. CI must independently validate before deployment. If blocked or unfinished, report the issue and do not push.

The scaffold and npm commands are implemented. Use the metadata and entry-point examples in README.md. Run npm run check for application or tooling changes; documentation-only changes may use git diff --check and manual review. Report exactly which checks ran. Do not mark a backlog item complete for scaffolding work or test fixtures.
