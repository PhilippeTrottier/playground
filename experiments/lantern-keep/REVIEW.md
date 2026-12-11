# Lantern Keep review

The promise is a readable, tactile tower-defense garden: choose placement and upgrades, watch each attack connect, and adapt before the next wave. Repeat play should reward different arrangements and a tighter optional challenge, while core consequences stay reproducible.

This review preserves the authored route and colorful island. It addresses missing combat sound, instantaneous deaths, identical action chimes, always-visible construction controls, and the absence of fullscreen immersion. Verification evidence follows after implementation.

## Result

- Combat events carry target positions, damage, and defeat records out of the rules. The renderer owns short projectile arcs, delayed health changes, contact rings, recoil, slowing rings, and shrinking/rising spirits. Final attacks survive wave transitions. Building rises, selling shrinks the lantern into its site, and leaks flash the destination. Pause preserves presentation time; restart clears it.
- User-enabled synthesized audio covers all three shots, contact, defeat, leaks, selection, placement, upgrades, sale, targeting, launch, pause/resume, speed, view, restart, wave clear, win, and loss. The game varies pitches lightly and limits combat event rate and active voices. Visible feedback remains when muted. Hidden tabs stop pending voices.
- Empty sites show the hovered/focused lantern's actual range. Occupied sites show a compact inspector; the unavailable shop disappears during combat. Target priorities can change during a wave or pause. The loss overlay no longer supplies a suggested solution.
- Fullscreen retains status, mute, pause, speed, restart, and an Exit control. A fixed expanded layout and Escape work when native fullscreen is unavailable.
- Garden watch retains the original balance. Optional Midnight watch reduces the initial budget from 110 to 90 and increases spirit health by 25%. These explicit constraints give experienced players less room for an inefficient opening, without time pressure or hidden randomness.

## Challenge review

The original mixed plan still wins Garden with eight lights; Ember-only at useful bends wins with ten. The same original mixed purchase order loses Midnight during wave five, and a peripheral Ember order loses during wave two. An upgrade-first mixed plan containing all three lantern types finishes Midnight with four lights. All-Ember at bends finishes with eight.

The simulation additionally compares 27 opening-three compositions at the same sites, followed by the same five later placements, always upgrading each before buying the next. Nine finish Midnight; surviving lights range from one to seven. This is a controlled comparison of deterministic visible-information policies, not random sampling, optimal search, or proof of human enjoyment. Upgrade timing and initial coverage now change results materially. Target priority adds a tactical decision when fast and armored spirits overlap; it is not necessary to win either watch.

The finite six-wave route remains learnable. A second play can improve placement and timing; later plays can explore the harder watch and alternate compositions. Ember is still the easiest general-purpose damage choice, and the game does not promise endless procedural replay. The 27 queues upgrade Tide before buying their second tower, which overstates the weakness of Tide-first openings compared with a more flexible player.

## Validation and limits

Focused production-rule tests cover priorities during combat/pause, Midnight spawning/economy, and final-wave splash defeat events. Presentation tests check intermediate projectile geometry and the distinct, restrained sound vocabulary. The browser helper checks the actual audio waveform and firing/defeat frequencies, rather than only the sound toggle; it records active voices, speed-change sounds, intermediate rendered projectiles, contact effects, and real spirit position changes.

Final command results, captured viewports, and motion metrics are recorded in `verification.md`. Headless audio analysis establishes non-silent output and level bounds; no human listening check or physical phone/GPU measurement was available. Software rendering under concurrent workstation load cannot establish hardware 60 fps or physical-device vsync.

## Scope and proposals

All implementation, tests, documentation, and browser diagnostics remain inside `experiments/lantern-keep/`; no dependency, shared-code, root-document, schedule, or deployment changes are needed. Existing shared bundle-size advisories and shell/theme proposals remain separate. A second route would be a larger content decision; it is not required for this focused feedback repair and has not been added.
