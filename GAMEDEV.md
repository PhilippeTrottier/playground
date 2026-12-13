# Developing a complete game

## Design for the second hour or the next run

Identify the central pleasure, the skill players learn, a hard choice and a memorable payoff. Describe the simplest version that delivers that pleasure and how play changes after the opening. Try it before adding secondary goals, currencies or changing rules. Keep a layer only if it improves a decision without erasing a discovery the player expected to use. If the concept needs padding to fit the requested format, pick another concept. Plan how to assess challenge and pacing before tuning. Use the simplest technology that delivers the intended experience.

Keep production rules independently executable with reproducible inputs, state and time where practical. Preserve a replay or checkpoint for hard decisions, busy scenes and late play. A reviewer should be able to reach these situations without seeing a solution.

## Test the player promise

Time normal-speed play. Separate observed human play, unaided agent decisions, scripted input, known solutions and assumed thinking time. State what was timed and which build was used. Track where players decide, act, anticipate a consequence or simply wait. Examine long animations and opponent turns for meaningful involvement. Shorten dead time.

When extrapolating, anchor assumptions in unfamiliar early, middle and late samples. Show how plausible faster and slower play changes the result. If a credible estimate puts typical play outside the promised range, investigate the discrepancy, refine the game and sample again. Keep the draft open while that uncertainty remains. Never tune assumptions, delays or repetitive content to reach a target.

### Try to bypass the intended skill

Use the checks that fit the game, including for linear campaigns. Compare with deliberate play on the same unfamiliar situations under equal move or time budgets. Record the strongest shortcut you found and what happened.

- **Deduction.** Try probing every legal move, reading feedback and undoing. Immediate input feedback must preserve uncertainty. Flag visible rule conflicts without revealing whether a plausible move can lead to a solution. Let players work out a few steps at a time with reversible marks and useful local milestones. Compare small and large puzzles at similar difficulty. Check that experienced players can sustain a chain of deductions without losing the overview or room to take notes.
- **Strategy and action.** Try holding every repeatable action, triggering abilities as soon as possible and ignoring one major system at a time. Automate routine input when timing offers no real tradeoff. Compare outcomes and actual contributions across early, middle and late play. Check that players can see which decisions made the difference.
- **Familiar rules.** Sample ordinary player expectations, including borderline accepted and rejected inputs. Verify content against those expectations as well as the underlying data. Keep the playfield predictable when the skill is remembering or searching it.

### Replayable rounds

Target 10–45 minutes for a typical complete round. Measure a distribution including early losses and full wins. Compare the first, second and tenth runs. Show a decision that changes with mastery, opponents, discoveries or layout. Check where a familiar strategy stops working and whether players can recognize why.

Compare credible strategies with comparable execution using information available to the player. Try a repetitive plan. Remove a mechanic or change one decision at a time to probe dominant choices. Test progression, fairness and variety on fresh seeds held apart from tuning. Verify puzzle uniqueness when promised and inspect the deductions required. Separate retrospective searches from first attempts. Simulated win rates are proxies for human play.

### Linear puzzles and adventures

Deliver at least three hours of meaningful first-play content on the main path. Introduce ideas, develop them, combine them in surprising ways and give the ending a payoff. Describe each chapter's new demand and pacing. Exclude optional detours, compulsory retries, grinding, idle time and repeated traversal.

Verify a continuous start-to-ending route and sample representative sections at normal speed. A known solution establishes reachability only. Compare unfamiliar solves with the chapter estimates, including late combinations. Check for long stretches solved by repeating the same deduction. Provide durable on-device saves, clear resume and reset, and recoverable checkpoints. Test reloads, invalid saves, failed attempts, missed items, backtracking and potential soft locks.

## Refine the experience

- **Choices.** Find the first repetitive stretch. Change what players must consider there. Try a different opponent, terrain, puzzle constraint or combination. Check that new content changes decisions.
- **Teaching.** Make the range of useful actions discoverable through the opening interaction. Try both extremes of variable controls. Show consequences without disclosing hidden answers. Teach techniques with examples outside the current challenge. Omit next-move and solution hints by default. An exception needs a specific design justification, deliberate opt-in and a check that repeated use cannot walk players through the game. Test challenge unaided.
- **Payoff.** Play out a close win and a loss where applicable. Give round results and the final outcome distinct visual and sound cues. Show what decided the result before offering the next action. Check the moment with sound off and motion reduced.
- **Art.** Inspect motion and stills in the busiest scene. Compare two treatments of a weak asset or moment. Check silhouette, composition, character, hierarchy, camera and occlusion. Preserve a distinctive visual identity.
- **Feel and sound.** Exercise valid, blocked, rapid, interrupted and repeated actions. Check anticipation, movement, contact, recovery, layering and fatigue. Listen to recorded output where supported and state limitations. Keep feedback effective when muted or motion is reduced.

Use most of a substantial budget while worthwhile improvements remain. After review one, go beyond fixes. Develop the most promising idea further and compare alternatives in the same situation. Then test unfamiliar content for variety. Reassess the remaining time after each pass. Reserve time for the second reviewer and any ensuing changes. Avoid passive waiting, filler and arbitrary content quotas.

## Independent playtests for new games

Use two different fresh-context reviewers in sequence. Give each the local build, player-facing instructions and their brief below. Keep the build stable during play. Withhold developer explanations, solutions, simulations, target times and earlier feedback. After an unaided start, supply neutral checkpoints or seeds for coverage. Use fresh headless browser contexts. Separate any scripted navigation from real decisions. State when something could only be inspected or simulated.

**Review one follows the complete first version.** Start cold. Describe the goal and possible actions from the playfield before opening instructions. Show how to vary each important control before committing the first move. Make a mistake, recover and try again. Inspect art, motion, sound and input feel during consequential actions. Sample unfamiliar early, middle and late situations at normal speed. Identify what to preserve and the most valuable direction for further development.

**Review two follows the second development phase.** Start independently on the revised build. Spend most of the review beyond onboarding. Play a sustained stretch and sample unfamiliar early, middle and late situations, including revised content. For replayable games, try another run with a different approach. For linear games, play consecutive challenges and test a late combination. Try to bypass the intended skill using only player feedback. Experience the ending and a setback, using neutral checkpoints if needed. Judge whether escalation, variety and payoff hold up. Report the experience before seeing prior findings.

Ask both reviewers for concrete moments and timings. Where did attention first drift? Which choices became automatic? What changed between opening and late play? What would bring you back or keep you going? What could be removed without loss? What would most improve the game with another hour? Name what worked, what was confusing and what remains untested. Avoid inventing reactions or claiming human timing.

## Release evidence

Keep a brief record in the game folder. Include each review's build, coverage, findings and resulting decisions, a comparison that changed the design, timing assumptions and sensitivity, representative outcomes, remaining weaknesses and what another hour would improve. Keep temporary captures out of the production bundle.

Resolve material findings and replay the same scenarios. Recheck changed sections and the full arc after substantial late changes. If revisions invalidate independent evidence, repeat the affected review on the revised build before release. Follow CONTRIBUTING.md for the final gate.
