# Studio • master agent runbook

Studio is a manual, owner-led alternative to nightly creation. The master runs the commands and dispatches agents. The CLI records the experiment, creates real Git worktrees, assembles releases and guards the handoffs. It never calls a model, schedules work or pushes for you. Work from the main checkout. Read AGENTS.md and the required project docs first. Keep the current owner brief authoritative.

## Brainstorm and prepare

1. Follow BRAINSTORM.md with the owner. Run `npm run studio -- init PROJECT` once with a short, unique kebab-case slug. Complete the private `.studio/PROJECT/BRIEF.md`, replacing every [complete] tag. Keep owner notes, assignment keys, raw stimuli, reports and paths out of Git. Back up this ignored directory privately before moving machines. Use only the master for CLI writes.
2. Begin with clean, synchronized main and a free nightly gate. Check `node C:\Users\trott\playground-scheduler\gate.mjs status` and `git fetch origin`. Never bypass a busy gate or disturb an unfinished nightly draft. Candidate development happens entirely in private worktrees. Nightly can run during those long phases. Do not hold the main lock while waiting for owner feedback.
3. Run `npm run studio -- start PROJECT blind`. Generation one defaults to blind. See EXPERIMENT.md. The start command snapshots the brief, seed, exact stimuli and baseline. Later generations start from the recorded winner, with other candidates removed. All three get exactly the same starting commit. Once started, preserve the assignment even if a process restarts.
4. Run `npm run studio -- trees PROJECT`. For every printed absolute path, attach the Git-created checkout to this chat with Codex attach_worktree, polling if pending. Use create_attachment with type worktree if needed. Worktrees are under the user's .codex/worktrees/NAME/REPO. Install with `npm ci` inside each. Ports, browser contexts, caches and outputs stay separate. Use npm run browser:install once if needed.
5. Use `npm run studio -- status PROJECT` to resume. Private state lives in `.studio/PROJECT/gN/private.json`. Each tree gets only its own ignored .studio/INPUT.md. Never print the assignment map or review details into owner-facing messages during blind play. Avoid revealing treatments through progress updates. Do not inspect other candidates from a developer or reviewer context.

## Rapid owner playtests

For a manual session with the owner ready to play, target about 30 minutes including integration and deployment. Use the full process below for deep or overnight work. After start, run `npm run studio -- rapid PROJECT` before recording any work. The creative treatment stays independent of this choice. State the playable slice, time allowance and planned deferrals explicitly in the brief.

Give developers the same owner priorities, problems and success criteria. Keep other proposals, reports and examples from existing games out of their inputs. Apply this isolation to every development phase, including rapid runs.

In each lane have a fresh developer write a private commitment before coding. Record the concept against the shared starting point while developers continue directly to a playable prototype. Compare commitments, log overlaps and respect any owner request to leave agents uninterrupted. Record the comparison with approve. Run focused tests, check real play and supported inputs, and archive .studio/REPORT.md, .studio/COMMITMENT.md and .studio/card.json for each lane. Record final against each clean developer commit. The master checks the combined release as usual. Never fabricate independent reviews. Rapid builds can be compared and selected but require a subsequent deep pass before graduation.

Each private card is a JSON object with short player-facing strings for ready, issues and deferred, plus a try array of two or three specific things to try. The master reviews the four fields before recording final. The comparison page publishes those fields only. Keep deliberate deferrals separate from defects. Keep the method, report and previous assessments private.

For playtesting, make the scenario menu visible and offer immediate paused checkpoints where useful. A bookmark should pause and capture a testable state with an optional note for same-build replay. Keep scenario actions separate from real progress. Hide testing controls before graduation.

## Run three lanes in parallel

Use fresh-context Astra 6.3 High at regular speed throughout. Reserve one master and three worker slots. End each batch before starting the next. Reuse the same developer for that lane via follow-up tasks when possible. On recovery give a fresh developer only that lane's private handoff. Neither developers nor reviewers delegate. Each developer owns one worktree across phases. No changes to main, scheduling, common code or shared dependencies from a lane. If a dependency is needed, the master checks it and prepares the common baseline before starting. Stop and reconcile any unexpected dependency need rather than hiding it in a candidate.

The following are dispatch templates. Substitute the path, phase and entry point. Keep the prompt identical across lanes apart from necessary paths and private inputs.

> Work exclusively in WORKTREE. Read AGENTS.md, its required docs, studio/CREATE.md or studio/ITERATE.md as assigned, and .studio/INPUT.md. Perform only PHASE. Keep private notes under .studio/. Commit game code locally when required. No nested agents, publication, scheduling or other branches. Return the phase report and stop.

> Play LOCAL_URL in fresh headless Playwright as a read-only independent tester. Use studio/REVIEW.md section REVIEW_NUMBER and its common questions. No source, design notes, prior findings, other lanes, delegation, commits or desktop control. Start unaided. After the opening use these neutral checkpoints CHECKPOINTS. Return a report of what you tried and observed, including limits. Stop.

For each batch save the actual report in the master checkout, e.g. `.studio/PROJECT/g1/a/first.md`. Run `npm run studio -- record PROJECT a first AGENT_ID REPORT_FILE` and similarly for b and c. IDs must identify actual individual agents. Each report is bound to the clean candidate commit. Use lowercase phase names in this order.

| Phase | Master action |
| --- | --- |
| concept | Each developer writes a private commitment before coding. Compare the three using EXPERIMENT.md. Resolve duplicates before freezing reports. Run `npm run studio -- approve PROJECT DECISION_FILE` with a private rationale. |
| first | Developers build, test and commit complete games. Record the build reports. Serve each frozen dist with a separate loopback-only preview and verify the local URL. |
| review1 | Dispatch three new reviewers. Stop previews after review. Save the reports and privately give each developer only its own feedback. |
| second | Developers undertake a substantial second pass and commit it. Compare against the commitments and serve the revised builds. |
| review2 | Dispatch three different fresh reviewers. Stop previews, record findings and return them to the corresponding developers. |
| final | Address findings and validate. If later changes invalidate a review, repeat the affected playtest on the actual revision, including build IDs and evidence in the final report before recording. Confirm both reviews and the full release gate. |

Use the same effort allowance per candidate. Checkpoint unfinished work locally with commit, play state, next step and remaining risks. Leave that phase unrecorded. Keep the other candidates frozen. Never substitute a self-review or publish two of three. If a gate fails after recording, preserve history and resolve the cause before proceeding. Do not fabricate records.

## Compare in production

To correct a recorded phase before publication, cancel any pending integration, then use `npm run studio -- reopen PROJECT a second` (or first or final). This archives the old record and invalidates that lane from the named phase onward. Repeat the affected reviews with fresh agents. Reopen final alone only for changes that leave review evidence valid.

1. Fetch and fast-forward clean main. Review all candidate diffs for scope, licenses, storage keys, hardcoded paths and leaks. Check that durable tests work from renamed folders and the public copy contains only releasable material. Each game lives at experiments/PROJECT in its own tree. Integration remaps the folder and metadata, with no source rewrites. Read GAMEDEV.md and CONTRIBUTING.md for the release gate.
2. Run `npm run studio -- integrate PROJECT`. This exclusively claims the nightly active.json file without consuming a rotation turn, snapshots only each tracked game folder onto current main, and switches to a release branch. Existing game history stays in local branches. A busy lock stops integration. Do not call nightly finish or hold. The scheduler and checkout must share a local volume. No scheduler changes are required.
3. Inspect `git diff main...HEAD`, run `git diff --check main...HEAD`, `npm run check` and a production preview of the comparison page and all variants. Verify launch, refresh, return, save isolation and layouts. Use `npm run visual -- studio-PROJECT-gN-a` etc. Check both gallery and sitemap exclusion. Confirm the comparison labels and optional ?seed=123 routing. Never publish a failure.
4. Run `npm run studio -- verify PROJECT`, then `git switch main`, `git merge --ff-only RELEASE_BRANCH`, verify again and `git push origin main`. Use the printed branch or `studio/PROJECT/gN/release`. No force. Run `npm run studio -- complete PROJECT` to verify remote main and release the lock. Check GitHub Pages deployment and send just the /studio/PROJECT/ link for blind play. The page is public, unlisted and noindex. Source and Git history are public. This is a blind comparison, not confidentiality.
5. On an interrupted integration check status, ownership, branch and remote first. Before fast-forward, return to the original clean main and run `npm run studio -- cancel PROJECT` to park the integration branch and release. If already fast-forwarded, resolve publication and complete. Never erase a lock or discard unrelated work. Resolve divergent history with the owner if needed.

## Record the decision

Use REVIEW.md. Capture the owner's actual feedback privately, including a choice among a, b, c or the existing champion. Run `npm run studio -- choose PROJECT LETTER FEEDBACK_FILE`. This feedback goes verbatim to all three next developers. Keep it free of treatment identities. Then `npm run studio -- reveal PROJECT` shows the assignment. Optional final argument is the generation number. Record lessons privately using templates/GENERATION.md and discuss which should enter the brief, CREATE.md, ITERATE.md or shared guidance.

Archive any worktree .studio notes other than INPUT.md in the corresponding private gN/LETTER folder. Close servers and run `npm run studio -- retire PROJECT` before the next start. This removes verified, clean worktrees including ignored build outputs. Keep branch tips. Each subsequent start takes the selected game's committed code from that exact published generation. The champion stays playable alongside the next three candidates. Always choosing the incumbent is valid.

To iterate update the private brief, then start again (default natural). To finish, run `npm run studio -- graduate PROJECT` after choosing. Follow the same release, validation and lock procedure with branch `studio/PROJECT/gN/graduate`. Only the winning game enters the ordinary gallery. Studio URLs disappear for that project. Plan any requested save migration explicitly before graduation. The comparison history remains in Git. Revisit the game's quality and both development workflows separately with the owner.
