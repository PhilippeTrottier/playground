# Second Shift review

The promise is a responsive factory platformer: read each landing, keep momentum through jumps, collect cogs, and choose when reversing conveyors and lifts helps. Reversal must never be an unexplained door key. Repeat play should change platform composition and reward cleaner movement, with no countdown or retry limit.

Work is isolated to this experiment and the assigned review branch. No dependency or shared infrastructure changes are planned.

## Changes and decisions

- Removed direction-locked barriers entirely. Reversal now changes the visible conveyors and lifts; cargo alone opens the delivery door. Exits require a grounded arrival so the completion overlay does not freeze a jumping robot above the deck.
- Replaced the three fixed, very short routes with six seeded floors: 42 decks, 36 cargo cogs, and twelve optional aerial stamps. Heights, gaps, widths, and belt signs vary by seed. Standard and Overtime alter gap length, deck width, and height variation. Lift travel stays within a reachable envelope.
- Cargo lies on the main crossing route. Stamps reward earlier, higher jumps near ledges, independently of delivering cargo. A second play can pursue a full stamp book; later plays can trade precision, belt reversal, retries, and completion time. Same-seed replay and a session best preserve a useful comparison; New layout changes the course. There is no deadline or retry limit.
- Removed the progress map with collectible locations, direction-key instructions, slogans, external dashboard, and oversized control deck. A small in-scene HUD shows current cargo, floor, checkpoint, optional stamps, sound, and full view. Controls remain visible below the scene.
- Shallower decks, a more frontal camera, front-facing belt arrows, cog faces that never rotate edge-on, and a minimum phone sightline keep physical edges and targets readable. Coral lifts have rails and a travel arrow. Flags, door sockets, and particles communicate outcomes in the scene.
- Synthesized footsteps, jump, landing, reversal, collection, checkpoint, fall/retry, rejection, start, and delivery sounds start after activation. Mute persists locally. Pause, hidden state, and cleanup stop sound. Static meshes are batched by material and disposed between floors; player and lift transforms remain interpolated.

## Critical review

The course remains a focused left-to-right platformer, not a branching exploration game. Perfect control policies can cross it without retries, and the optional stamp route is more demanding than cargo delivery. Overtime narrows landing margins but does not add a different ruleset. Seed variation changes jump placement and composition; it does not invent new mechanics. These are deliberate limits of the scope, not claims that a generator proves human enjoyment.

There are no essential dependency or shared-infrastructure proposals. All changes and verification notes stay in this experiment. See verification.md for measured results and physical-device/listening limits.
