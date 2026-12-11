# Sunroom Solitaire review

The promise is a readable, tactile Golf solitaire table. Players choose which exposed neighbor to remove, decide when to spend one of sixteen stock cards, and undo to explore a different line. Open columns expose future choices; each seeded shuffle changes that planning problem. Replaying a deal rewards learning its branches, while a new deal changes the composition. Random deals are not guaranteed solvable.

## Findings and changes

The baseline's deterministic rules, finite stock, unlimited undo and seeded replay already support a substantial game. They were preserved. Visible-information policy comparisons still show a planning advantage across fresh seeds; the shipped UI no longer supplies the lookahead policy to the player.

The automatic move outlines, Hint button, generated next-rank answers and matching-card counts made too much of the decision for the player. These are removed. Hover and keyboard focus identify the card being considered, without identifying legal moves. Invalid attempts explain the rule after the attempt.

The coffee and plant were weak filler props. They are removed, and the composition now concentrates on the felt, wood, cards and their shadows. The card field is larger on desktop, and portrait columns spread vertically so more of each face-up card can be read. A compact in-table HUD replaces the separate progress/answer dashboard. Copy is limited to controls, rules and consequences. The thumbnail matches the simpler table.

Exposed and stock cards can be dragged onto the discard. Stock stays face down until a draw is committed. Click/tap and Enter/Space use the same rules and visible transfer. Cards accelerate and decelerate through a restrained arc; undo and interrupted transfers begin at the actual rendered position. Replay/new deals retarget the current cards. Invalid/off-target drops return to their source, and Escape cancels. Normal input stays available during flights. The outcome panel and chime wait for the final transfer to land; undo clears a pending outcome. Pointer capture, pause, hidden tabs, reset and fullscreen exit have explicit cancellation/lifecycle handling.

The final continuity review also keeps the last landed discard face visible while an incoming card is in flight, including rapid successive moves.

The initial gesture offers Play with sound or Play quietly. Short, bounded cues cover pickup, play, draw, undo, rejection, restart, clear and stuck. Mute stops active voices; pause/hidden/unmount stop sound. There is no music loop. The browser checks verify exact event voice counts and a nonzero output signal, but do not constitute listening on speakers.

Full view uses native fullscreen when available, with an expanded fallback and visible exit. Reduced motion makes automatic placement immediate while preserving direct dragging. The still table does not repeatedly draw to the GPU. Hidden tabs, scene allocations, listeners, observers, audio nodes and partial failures are cleaned up or stopped.

## Remaining limits

Random Golf deals can be unwinnable; no exact solver or solvability guarantee is introduced. Unlimited undo and partial-clear scoring make failed deals useful to revisit, but policy metrics cannot establish human enjoyment. The opening seed remains 2, while New deal uses fresh random seeds. A reload does not retain the deal.

The seven-column view necessarily uses small cards on phones; inspected 390- and 360-pixel captures preserve distinct ranks/suits and at least 44-pixel action targets. Physical phone ergonomics and real speaker sound were not assessed. Software SwiftShader is the available renderer and concurrent review work can affect timing. The measured animation remains slower than 60 fps in that environment; no hardware performance claim is made.

## Dependencies and infrastructure proposals

None. Existing dependencies are sufficient. All tracked changes are confined to this experiment, with independent local node_modules and ignored build/capture output. No shared infrastructure, root documentation, package manifest, lockfile, other experiment, main branch, or schedule is changed.
