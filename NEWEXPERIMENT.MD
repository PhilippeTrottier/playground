# Create one experiment

Read and follow AGENTS.md. Deliver exactly one complete, distinctive new experiment.

Inspect existing experiments and BACKLOG.md. Prefer an unfinished, approved backlog item; otherwise invent an idea. Current selection priority: bring more substantial Three.js games and interactive 3D scenes into the collection. Favor the approved 3D candidates before another flat SVG/DOM game or illustration, while retaining variety. Avoid duplicates and minor variations. Mobile and desktop variants count as one experiment.

Aim for an impressive, polished result. Allocate substantial effort to design, implementation, verification, and refinement; an hour is acceptable when useful. Choose a complete, carefully bounded scope. An hour is neither a deadline nor a target to fill: do not rush quality or expand scope just to use time. Respect explicit execution limits. A working first draft is not completion. Existing experiments are optional engineering references, not visual templates. Critique and refine the result against its specific purpose; passing checks alone does not establish quality.

Fit the complete primary interface above the fold on supported screens, excluding footer/About; verify short desktop and phone viewport bounds without shrinking readability or clipping accessible content. Use the shared-header metadata title; do not duplicate it in the experiment body. Give games and toys colorful, lively palettes with readable contrast and their own visual identity. For games and toys, add purposeful hover/focus, activation, and outcome/restart feedback through animation and/or user-controlled sound; follow CONTRIBUTING.md for accessibility and verification.

For games, favor approachable, satisfying, replayable browser-game experiences and ideas that can be played deeply and quickly through code/simulation. Follow CONTRIBUTING.md's game direction while retaining creative freedom. Creative adaptations of hard-to-balance genres are welcome: make challenge, uncertain rewards, and the game loop measurable. Verify representative complete scenarios using production rules. Add strategy comparisons or statistical analysis when worthwhile; a comprehensive bot is not required. Refine from evidence without treating metrics as proof of fun.

For continuous motion, use a display-synchronized animation loop and smooth rendering between logical simulation steps; target fluid 60 fps or better on capable supported hardware. Verify actual animated frames and frame pacing briefly, and report headless/software-GPU limitations honestly. See CONTRIBUTING.md for rendering and performance guidance.

Keep implementation self-contained. Prefer local TypeScript for straightforward logic. Make behavior quickly testable through logical state and actions, keeping rendering separate where useful. Prefer code tests and simulations; use a few targeted browser interactions and screenshots to verify UI integration and appearance. Use the headless Playwright workflow in README.md; inspect its screenshots and use a few targeted interactions where useful. Do not take over the desktop. If browser execution is blocked, report the blocker rather than silently skipping required verification. Avoid extensive browser testing or spending most of the effort budget manipulating the UI.

Small, tested infrastructure improvements are allowed under CONTRIBUTING.md. For larger changes needing owner input, append a concrete proposal to feedback.md; never edit existing entries or treat a proposal as approval.

Follow CONTRIBUTING.md, verify the main behavior, and pass all required checks against the final integrated changes. Update the backlog when applicable. Commit and push to main only when complete and checks pass. Do not force-push. If blocked, unfinished, or unable to validate, report the issue and do not push.

Report the experiment, validation results, and material limitations. Do not create or change schedules during this run.
