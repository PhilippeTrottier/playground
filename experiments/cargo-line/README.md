# Cargo line

Six handcrafted conveyor puzzles with fixed belts, configurable junctions, and alternating switches. No dependencies were added. Rules, campaign controls, and rendering are separate local modules.

## Verification

From the repository root:

```sh
npm run test -- experiments/cargo-line
npm run check
npm run visual -- cargo-line
node --import tsx experiments/cargo-line/verify-ui.ts
```

The last command is an optional headless production smoke check, separate from the browser-free validation gate. It creates fresh isolated contexts and an owned loopback preview, then closes both. If the last build used a hosting path, pass it as the final argument, for example `/playground/`. Install the pinned browser with `npm run browser:install` if needed. Screenshots go to ignored `.visual-checks/cargo-line/`.

### Rules and puzzle analysis

The core exposes `createGame`, `act`, `output`, `simulate`, and `snapshot`. UI playback and single stepping both submit these production actions. Sources have explicit departure beats; each tick moves existing parcels simultaneously and spawns scheduled parcels. Matching docks receive parcels only after collision and wrong-dock checks. Alternators change on departure, not on empty beats. A 64-beat bound stops recirculation.

The tests exhaust all **112 switch configurations** across the shipped boards. Seven configurations win; the other 105 stop with a visible jam. Every successful configuration delivers exactly its manifest. The defaults intentionally require revision. Reference solutions, alternate solutions, complete campaign progression, hints, pause/resume, edits, reset, invalid settings, close following, simultaneous arrivals, head-on traffic, wrong docks, broken routes, and bounded loops are covered by 15 focused tests.

| Shift | Configurations | Clear routes | Reference beats |
| --- | ---: | ---: | ---: |
| First delivery | 4 | 1 | 18 |
| Taking turns | 8 | 1 | 23 |
| Merge window | 4 | 1 | 28 |
| Three addresses | 16 | 1 | 29 |
| Double sorting | 32 | 2 | 30 |
| Priority lane | 48 | 1 | 30 |

The two timing shifts exercise opposite choices. In Merge window, taking the detour causes two parcels to meet at D3 on beat 9. In Priority lane, the direct route collides at C3 on beat 5; the four-beat detour creates an alternating stream that can be sorted. These are exact configuration counts and reproducible rule checks, not claims about human difficulty or proof of fun. There is no unique-solution promise.

### Presentation checks

The full repository gate passes with 101 tests, strict type checking, zero-warning lint, metadata/assets/import boundaries, and production compilation. The thumbnail and desktop/phone screenshots were rendered and visually inspected.

Headless checks cover keyboard Enter activation, touch activation, dispatch, pause/resume and step, win and jam states, revision, reset, hints, next-shift progression, normal parcel transitions, the production visibility listener, and zero-duration transitions under reduced motion. Fixed-belt directions and scheduled parcel names are present in the accessibility snapshot. Hover/focus, junction activation, result animations, and reset feedback were reviewed; the experiment has no audio.

Actual viewport bounds were checked at 1440 × 1000, 1366 × 768, 1280 × 720, 390 × 844, and 360 × 780. The complete working interface fits these sizes. On the 360px phone, the secondary board-key footer can sit below the fold; all working controls remain visible and junction targets exceed 44px. At 320 × 568, content remains available through page scrolling and internal floor panning, with no page-level horizontal overflow.

The initial review caught phone overflow, a pale primary-button hover state, and reduced-motion rules losing to more specific selectors. Final captures and computed-style checks confirm those corrections.

## Limits

- This is a finite authored puzzle collection, not a generated level system or a free-form conveyor editor.
- Progress is held for the current visit and resets on reload.
- Phone testing uses browser touch emulation, not a physical device.
- The visibility-pause check dispatches a controlled visibility signal against the real listener; it does not establish behavior under every mobile suspension policy.
