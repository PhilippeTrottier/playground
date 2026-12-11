# Sunroom solitaire

Golf solitaire on a Three.js table: seven columns of five face-up cards, an initial discard and sixteen stock draws. Rank neighbors wrap A–K. Random deals are not guaranteed solvable. Unlimited undo and same-shuffle replay support exploring alternative lines. The UI offers no hints or automatic move outlines.

`core.ts` owns deterministic shuffling, immutable actions, status, and chains. `createGame(seed)`, `act(game, action)`, `legalColumns(game)`, and `snapshot(game)` are the headless interface. The exported `hint` is retained solely for the visible-information policy comparison in tests/simulation; the player UI does not import it.

`scene.ts` owns projection, dragging, interruptible card flights, rendering and resource disposal. `motion.ts` supplies tested interpolation. `audio.ts` maps actual rule transitions to action/outcome cues and manages activated Web Audio voices. No music loop, dependency change, external assets, URL state, or persistence is needed.

```sh
npm run test -- experiments/sunroom-solitaire/core.test.ts experiments/sunroom-solitaire/presentation.test.ts
node --import tsx experiments/sunroom-solitaire/simulate.ts
npm run check
npm run visual -- sunroom-solitaire
node --import tsx experiments/sunroom-solitaire/verify-ui.ts
```

Native projected buttons provide tap/click/keyboard alternatives to pointer dragging. The same continuous transfer is used for these alternatives and undo. Invalid/off-target drops return to their source; Escape cancels. Pause, hidden tabs and reset cancel held gestures. Reduced motion uses immediate automatic placement, preserving direct manipulation. Full view uses browser fullscreen with an expanded fallback.

See REVIEW.md for the design review and verification.md for evidence and limits.
