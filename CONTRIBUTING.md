# Contributing

Read README.md in full first. These standards apply to humans and agents. They supersede narrower quality suggestions in older backlog briefs; existing experiments are not automatic exemplars.

## Start with the experience

Before implementation, state the central promise, the user's meaningful actions or decisions, and what would make the result satisfying to use again. Keep this brief in working notes; retain useful design and verification evidence inside the experiment. For a tool, trace the workflow from input through a useful result. For a game, identify the source of challenge and replay value. For art, identify what interaction changes and why it rewards exploration.

Build a focused experience with substantial depth. A functioning first draft, feature list, fixed level count, attractive screenshot, or passing test suite is not completion. Invest time in critique and refinement; an hour or more is acceptable when useful, not a deadline or a target. Respect explicit execution limits and do not publish unfinished work. Avoid feature padding and unnecessary frameworks, but do not cut the defining behavior merely to finish quickly.

## Game depth and replay

Favor approachable, satisfying mini-games with the appeal of classic browser games: understandable rules, responsive controls, interesting decisions, and reasons to try again. Familiar genres are welcome. Make the experience testable without restricting it to turn-based mechanics or simplifying away the appeal.

Replay value is a design requirement. Provide it through evaluated procedural generation, rich combinatorial choices, developing skill, or sufficiently varied authored content. A few handcrafted rooms are useful development fixtures, not a default completion target. An authored campaign must earn its scope through meaningful progression and replay; adding near-identical levels is not depth. Construction games should permit alternative solutions and expressive choices rather than one prescribed assembly.

Specify what makes levels interesting and how challenge develops. For generated puzzles, verify validity, solvability, and uniqueness where required, then evaluate decision quality, logical techniques, difficulty distribution, repetitive structures, and tedious or trivial cases. New seeds should change the decisions or composition meaningfully. Neither a generator nor a large level count guarantees quality. If generation is unreliable, repair it or choose another credible replay mechanism; do not substitute a tiny demonstration and call the problem solved.

Use representative complete runs and, when useful, contrasting policies with only player-visible information. Measure meaningful outcomes such as completion, resource pressure, reward variance, progression, and dominant choices; reserve fresh seeds for validation. A near-idle or repetitive safe policy succeeding everywhere is a signal to inspect missing challenge, not automatically a success. Compare cautious and risky choices, distinguish luck from skill, and check whether nominally different resources or options actually change strategy. Record assumptions and limitations. Metrics expose design problems but cannot prove human fun or difficulty.

Teach rules and controls through concise contextual cues and readable consequences. Omit solution hints, auto-solving, and answer-revealing trajectory aids by default; they require an explicit product rationale rather than being routine polish. Keep accessible controls and clear information about current state. Avoid artificial waiting, compulsory streaks, and pressure mechanics; support pause, restart, and leaving.

## Presentation expresses the action

Logic determines what happens; presentation makes it continuous, understandable, and satisfying. Headless simulation may run instantly. During play, show the corresponding travel, impact, transfer, recoil, destruction, or recovery. Separation from rules is not a requirement for a trivial renderer. Presentation may have its own animation state, timing, particles, camera behavior, and audio.

Objects should move to their destination rather than disappear and reappear. Discrete logical moves still need coherent transitions. Trace a projectile over time, show transported items moving, and make structural failure visible at the point of failure with deformation, breakage, and falling parts as appropriate. A numerical result or status label alone does not fulfill a promise to watch an action. Intentional teleportation needs a clear cue. Reset, cancellation, pause, and rapid successive inputs must not leave stale effects or make results ambiguous.

Use direct manipulation where the object metaphor suggests it: dragging cards, pieces, or handles, with click/tap and keyboard alternatives. Animate those alternatives too. Interaction targets and collision boundaries must agree with the visible scene; avoid invisible walls, unexplained direction-dependent actions, or occluded goals. Keep feedback responsive and avoid unnecessarily locking input behind long animations.

Design a coherent sound vocabulary for games and interactive toys. Include sound effects for their core actions and meaningful consequences, not merely a mute button, menu click, or victory chime. Cover the relevant events: movement/engines, digging or material contact, firing, hits, collection, depositing, upgrades, rejection, failure, restart, and success. Related actions can share sounds; use variation or rate limits to prevent fatigue. Hover/focus and nearly every deliberate user action should produce an appropriate visible response; not every event needs a separate sound.

Sound starts only after user activation and has an obvious mute control. Manage levels and overlapping voices, stop loops on pause/hidden/unmount, and retain visible feedback when muted. Music is optional. For art, consider ambient or reactive audio when it strengthens immersion; silence should be a deliberate choice, not a blanket omission. Respect reduced motion with clear restrained alternatives, not an inaccessible or broken experience.

## Interface and visual direction

Make the playfield or artwork dominant. Logical/textual state representations belong in tests and diagnostics, not a player-facing dashboard. Prefer in-scene feedback and a small contextual HUD. HTML controls are welcome when they improve usability; show shops, inventories, build controls, or detailed results when relevant instead of exposing every panel at once. Use progressive disclosure rather than shrinking an entire dashboard to fit.

Keep the primary task and currently relevant controls above the fold on supported devices, excluding footer and collapsed About. Account for header height and mobile browser chrome. Check short desktop and supported phone viewports (for example 1366 by 768 and 390 by 844), including active, error, and end states. Documents and large work areas may scroll/pan internally. Preserve readable text, touch targets, keyboard focus, and zoom/reflow; never achieve fit through clipping or disabling needed scrolling.

Use the shared metadata title as the page's single h1; begin the body with the experience and use h2/h3 for sections. Visual art and suitable games should offer fullscreen immersion with discoverable exit, essential controls, and correct resizing; provide a usable expanded-view alternative where fullscreen is unavailable. Do not require fullscreen for basic usability.

Give games and toys colorful, lively palettes with distinct hues, confident accents, readable contrast, and redundant cues beyond color. Compose 3D scenes with intentional depth, lighting, materials, camera placement, and scale. Inspect intersections, z-fighting, transparency, occlusion, silhouettes, and distant detail at representative camera positions. Procedural scenes should vary meaningful placement and composition, not only superficial parameters. Use level of detail when beneficial. Remove weak decorative props rather than retaining them to fill space. A simpler, coherent scene is better than unpolished ornament.

Tools should fulfill their central workflow, with semantic controls, accurate previews, useful empty/error states, keyboard support, and relevant import/copy/export/reset actions. Confirm that the tool helps create or accomplish the promised result, not merely inspect one aspect of it. Do not substitute numerous settings for a complete workflow.

Write concise labels, actionable instructions, and specific feedback. Avoid ornamental slogans, poetic footers, filler descriptions, and claims of craftsmanship or curiosity. Let personality come through mechanics, art, interaction, and sound. Keep extended explanation in the initially collapsed About section; do not hide essential controls or rules there.

## Rendering and performance

Continue exploring substantial Three.js games and art where spatial interaction adds value; preserve variety and useful HTML tools. Reuse repository dependencies. An extra React renderer or physics engine is justified by concrete needs, not by a default template. A library choice is not evidence of polish.

Use requestAnimationFrame or a renderer's display-synchronized loop, elapsed time rather than frame counts, and interpolation between fixed simulation steps. Avoid per-frame React rerenders, interval-driven rendering, and repeated large DOM/SVG reconstruction. Bound catch-up after interruptions and pause unnecessary background work. Keep simulation speed independent of display refresh and diagnostic execution speed.

Target stable 60 fps or better on capable supported hardware without arbitrary low frame caps. Budget draw calls, geometry, shadows, particles, and drawing-buffer resolution. Use batching, instancing, level of detail, and adaptive quality where useful, while preserving legibility and art direction. Release GPU resources and partial allocations on failures; handle unavailable/lost graphics contexts with useful recovery or error UI.

Check animation continuity separately from frame rate: high callback counts can coexist with teleporting objects. A brief warmed-up diagnostic should confirm actual rendered changes during representative motion and record frame intervals, viewport, pixel ratio, rendering environment, and sample length. Software-GPU/headless results do not establish physical-device vsync or 60 fps. Report limits honestly and address observed issues; performance diagnostics must not consume most of the effort or replace experience review.

## Testable rules and experience review

Expose production rules as ordinary TypeScript with inspectable state, reproducible actions, controlled time, and seeded randomness where useful. UI and simulations must use the same rules. Keep representative complete scenarios for winning/losing, progression, reset, and important edge cases. Textual snapshots, recorded inputs, strategy comparisons, or small simulation commands are useful when proportional to the mechanics. Do not create a universal bot framework or mirror implementation with trivial assertions.

Use focused tests for calculations, file handling, URL restoration, persistence, event timing, and consequential transitions. Verify animation/event sequences against controlled time where practical, including intermediate positions and cancellation. Verify that expected game events actually trigger audio and visual responses; a sound toggle test alone is insufficient. Tests support presentation review, not replace it.

Use the owner-requested headless Playwright workflow in README.md, with a fresh context and owned local server. Do not use personal browser profiles or request desktop takeover. Keep browser checks purposeful: direct input, representative transitions, full outcomes where useful, downloads, and actual scene rendering. Inspect intermediate motion with a short capture or sampled rendered states, not just endpoint screenshots. Review actual audio output when available; wiring tests do not establish audible quality, and any listening limitation must be explicit. Avoid spending most effort on browser manipulation or building an extensive gallery-wide UI suite.

Before release, critically review the central promise against the actual result. For games, explain why a second and tenth play could remain interesting and inspect challenge, control feel, and meaningful choices. For tools, complete the real workflow. For art, inspect composition, interaction, variation, and immersion. Identify weak points, refine them, and record remaining limitations candidly. Do not turn this into marketing prose or claim simulations prove enjoyment. A known missing core behavior is unfinished work, not a limitation to excuse with passing tests.

## Isolation, dependencies, and maintainability

Keep implementation, assets, tests, and verification notes inside the experiment folder. Never import another experiment's internals. Shared code cannot import experiments. Removing any folder must leave the full validation gate working, including an empty collection; generic infrastructure tests use disposable fixtures. Use CSS Modules without leaking resets or selectors into the shell. Follow README's metadata, entry, import, and CSS contracts.

Prefer straightforward local TypeScript for simple logic. Use mature maintained packages for substantial needs, reviewing maintenance, advisories, licensing, and browser suitability. Never invent cryptographic primitives or protocols; use vetted implementations or appropriate platform cryptography. Use the shared package.json and committed lockfile, bundle runtime code locally, and keep large optional dependencies out of unrelated experiments. Verify licenses for independently bundled workers/assets as well as main bundles. Do not introduce a state library, component library, or framework without a concrete need.

Optimize code for review and modification. Use readable JSX and named handlers/components where they clarify responsibility. Effects synchronize external systems; derive values during render and handle user actions in handlers. Keep dependencies honest, cleanup safe under Strict Mode, and asynchronous work protected against stale results. Do not evade lint with timers, microtasks, broad suppressions, or disabled checks. Dispose timers, listeners, workers, audio, rendering resources, and partial startup allocations.

Small focused infrastructure improvements are allowed when required by an experiment: preserve guarantees, add appropriate regression coverage, and validate the repository. Do not weaken isolation or perform unrelated refactors. Propose larger changes in feedback.md before implementing them. It is append-only: never edit, delete, or reorder previous entries, and append corrections or decisions separately. Read existing proposals to avoid duplication. A proposal is not approval; continue independent work or report a blocker.

## Navigation, state, and files

Keep real links, initial-HTML SEO content, accurate metadata, and the shared header. Shareable settings initialize from validated query parameters and track edits and back/forward navigation. Replace intermediate edits and push meaningful navigation; never expose private input, keys, or bulky documents in URLs. State-bearing pages normally canonicalize to the base experiment URL.

Keep processing on-device. Use local React/TypeScript state for temporary interaction, namespaced localStorage for small preferences, and IndexedDB for substantial documents or saves. Persist what benefits the experience and provide appropriate reset/delete controls. Version stored/exported formats and handle corrupt data gracefully; never clear another experiment's storage. Validate imported files without executing their content. Share formats only for concrete interoperability needs. For timers or background features, describe actual lifecycle limits rather than promising alerts after page closure or device suspension.

## Release

Creation and maintenance must be serialized for the whole run by orchestration or a shared lock. Do not overwrite others' work. If main advances, integrate safely and rerun affected checks and the final gate. Never force-push.

Before publishing:

1. Fulfill the central promise and refine the experience using the reviews above; verify meaningful behavior and edge cases.
2. Review supported-device layouts, representative transitions, sound coverage, thumbnail, instructions, and metadata. Record material verification limits.
3. Run npm run check on the final integrated working tree: strict TypeScript, zero-warning lint, tests, metadata/isolation validation, and production build must pass.
4. Review the diff for unrelated changes, generated artifacts, secrets, and dependency changes. Update the backlog only for a completed experiment.
5. Commit and push to main only when complete and all required checks pass. CI independently validates before deployment; it is not permission to push a known failure.

Report what was delivered, what supports its quality and replay/workflow claims, exactly which checks ran, and remaining weaknesses or verification limits. If blocked, unfinished, or unable to perform required verification, do not push. Documentation-only changes may use manual review and git diff --check instead of the full build gate. Do not create or modify schedules during a creation run.
