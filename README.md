# Playground

A playful public collection of independent, polished tools, games, and interactive art. Primarily a personal playground, with solid UX for anyone who visits. Experiments may have radically different visual styles; the shared navigation is the only mandatory visual language.

## Repository status

The application scaffold is implemented: a static gallery, generated experiment pages, shared navigation, metadata and isolation checks, strict TypeScript/React linting, behavioral and integration tests, and a GitHub Actions validation workflow. The initial collection includes Text diff desk, Liquid light, and Minesweeper. Remote hosting, deployment, and automation schedules are not configured.

## Product requirements

- A gallery sorted by date added, newest first, with optional tag filtering and lightweight thumbnails.
- Each experiment has a direct URL, useful initial HTML for search discovery, and working browser back, forward, and refresh behavior.
- One experiment runs at a time. Opening multiple browser windows is the way to use several at once.
- A small shared top bar contains the site name, basic navigation, and a return to the gallery. Games may hide it during fullscreen play.
- Experiments own their appearance. Utilities prioritize semantic HTML, usability, and accessibility; no shared component library is required.
- Explanations and instructions live in a compact, initially collapsed details element. They should help people as well as search discovery.
- User content is processed and stored on-device. No backend, accounts, analytics, or external processing services initially.
- Shareable settings synchronize with query parameters. Private or bulky content stays out of URLs.
- Persistence depends on the experiment. Games can start fresh, offer save slots, or restore progress when appropriate.
- Supported devices are explicit. Separate mobile and desktop interfaces are allowed within one experiment. Unsupported devices receive a useful explanation.
- File import/export is supported where useful. Compatible formats are shared when there is a real use case.
- Removing an experiment must not break other experiments. No retirement-page system is required.

## Architecture

Use Vite, React, and strict TypeScript in one npm project with one package.json and committed package-lock.json. Build a static multi-page site, not a required SPA. Ordinary links navigate between the gallery and experiment pages.

A small build script discovers experiment folders and generates HTML entry points from a shared template. Each experiment is served at /experiments/<slug>/. Its initial HTML includes its title, description, canonical URL, social metadata, top bar, interactive mounting point, and collapsed explanatory content. The site URL is configured centrally for canonical links and the generated sitemap.

The gallery reads metadata only, never experiment implementation imports. Each experiment page loads only its own application entry and dependencies. Expensive optional features can be dynamically imported. No global bundle should pull in all games or engines. Gallery thumbnails are static, lightweight, and loaded lazily where appropriate.

React handles ordinary UI and controls. Canvas, shaders, and engines may own rendering loops. Keep substantial behavior in ordinary TypeScript that can be exercised independently of rendering.

Shared infrastructure stays small: page generation, top bar, metadata validation, and useful URL/storage helpers. There is no global application store, mandatory design system, or shared game framework. Do not prepare abstractions for hypothetical multiplayer; revisit a backend only when needed.

## Source layout

```text
AGENTS.md
README.md
CONTRIBUTING.md
NEWEXPERIMENT.MD
MAINTENANCE.MD
BACKLOG.md
feedback.md
experiments/
  <slug>/
    meta.json
    about.md
    entry.tsx
    App.tsx
    styles.module.css
    core.ts
    core.test.ts
    assets/
      thumbnail.webp
src/
  gallery/
  shared/
scripts/
```

Only metadata, explanatory content, and entry-point conventions are mandatory. Internal files should fit the experiment rather than follow an unnecessary template. Mobile and desktop variants belong to the same folder, URL family, and gallery entry.

Metadata includes title, slug, date added, description, tags, thumbnail, and supported devices; the exact contract is below. File references resolve within the experiment. Slugs are unique and stable. Adding a folder does not require editing a central registry.

## Commands

| Command | Contract |
| --- | --- |
| npm ci | Install the committed dependency graph |
| npm run dev | Generate/discover pages and serve the development site |
| npm run build | Run required checks and produce the static site in dist/ |
| npm run preview | Serve the production output locally |
| npm run check | Run strict type checking, zero-warning linting, tests, metadata/import-boundary checks, and production compilation |
| npm run test -- <path> | Run focused behavioral tests without a browser |
| npm run simulate:minesweeper | Play 600 reproducible games through the production rules; append -- <seed> for a textual run |

Both build and check run the complete validation gate. The internal build:compile command performs Vite compilation without recursion; do not use it as the release gate. Development watches experiment metadata, entry points, explanatory text, and assets, so adding or removing folders updates pages without a restart. Use Node 24.11 or newer within Node 24, and npm 11 (.nvmrc pins the reference version). TypeScript stays on 6.0 until the lint tooling supports newer majors.

## Autonomous work

AGENTS.md establishes required reading. CONTRIBUTING.md defines engineering and release standards. NEWEXPERIMENT.MD is the complete creation-run prompt. MAINTENANCE.MD is the separate dependency-maintenance prompt. BACKLOG.md holds the user-reviewed, approved candidate list. feedback.md is an append-only log for larger improvement proposals requiring owner input; corrections and follow-ups are appended, never edited into earlier entries. Small, tested infrastructure improvements are allowed under CONTRIBUTING.md.

Creation runs may eventually occur about five times daily. Each successful run delivers exactly one complete, distinctive experiment, allowing substantial effort, including an hour when useful. Triggers are opportunities, not a production quota. Quality takes priority over speed; an hour is neither a deadline nor a target to fill. Prefer the backlog, then invent. Do not create duplicates or minor variants. The owner will edit or remove unsatisfying experiments asynchronously; no additional qualitative review or approval stage is required.

Successful runs commit and push to main, triggering deployment. Creation and maintenance runs must be serialized; skip or coalesce overlapping triggers instead of accumulating an unbounded queue. Source isolation does not imply independent builds: dependencies and the validation gate are shared. Failed checks or unfinished work mean no push, including dependency updates; CI is an additional safeguard. CI independently validates before deployment. No remote, deployment provider, or automation schedule is configured by this documentation.

## Next implementation steps

1. Choose a Git remote and static hosting destination.
2. Connect the existing validation workflow to deployment; publish only after checks pass.
3. Use the reviewed and approved BACKLOG.md for experiment selection.
4. Review the initial collection and refine future briefs from actual use.
5. Enable serialized creation and dependency-maintenance schedules when requested.

## Local setup

```sh
npm ci
npm run dev
```

Open the localhost address printed by Vite. The gallery contains the three initial experiments; test fixtures never enter the public collection.

```sh
npm run check
npm run preview
```

The preview serves the last production build. npm run generate regenerates HTML without compiling it. npm run typecheck, npm run lint, npm run validate, and npm run test are also available independently. Focused example: npm run test -- tests/metadata.test.ts.

## Add an experiment

Create experiments/<slug>/ with these files:

```json
{
  "slug": "example-tool",
  "title": "Example tool",
  "description": "A concise description of what someone can do here.",
  "added": "2026-12-10",
  "tags": ["tools", "text"],
  "thumbnail": "assets/thumbnail.webp",
  "devices": ["desktop", "mobile"]
}
```

Save that as meta.json. The date is the actual date added, not the last update. Slug must match the folder name, use lowercase kebab-case, and remain stable. Title is limited to 100 characters and description to 240. Provide 1-8 unique kebab-case tags and at least one of desktop/mobile. Thumbnails must live inside assets/, be at most 500 KB, and use WebP, PNG, JPEG, AVIF, or SVG. Aim for a 640 by 400 composition. Use trusted local assets; do not embed executable or externally fetched content in SVG thumbnails. Unknown metadata fields fail validation.

Write useful Markdown in about.md. It is rendered and sanitized at build time inside a compact, initially collapsed details element. Raw scripts, styling, embeds, and images are not supported there. Put the interactive UI in App.tsx with an accessible heading and clear supported-device behavior. Use CSS Modules, imported only by your own experiment.

Minimal entry.tsx:

```tsx
import { mountExperiment } from '../../src/shared/mount.tsx';
import { App } from './App.tsx';

mountExperiment(<App />);
```

The generated boot module lazily imports this entry and provides a load-failure message. mountExperiment adds React strict mode and a render-error boundary. The shared top bar and explanatory section sit outside the React root, so experiment failures do not remove navigation. Mount fullscreen game content using the browser Fullscreen API when appropriate.

Keep behavior in ordinary TypeScript, with tests alongside the experiment. Do not create nested package manifests. Import only local experiment files, npm packages, or src/shared helpers. Literal imports and literal new URL(..., import.meta.url) assets are checked; computed module paths and import globs are rejected. Shared code cannot import gallery or experiment code. Anchor experiment CSS selectors with a local class or ID (for example .root button); bare element/universal selectors, global document selectors, and :global escapes are rejected. Keyframe steps and nested rules inherit their enclosing scope. This is a maintainability boundary, not a security sandbox for untrusted JavaScript.

## URL and storage helpers

src/shared/query-state.ts provides useQueryString(), patchQuery(), and updateQuery(). Parse and validate experiment-specific values before using them. updateQuery defaults to replace for intermediate edits; use push for meaningful navigation. It preserves unrelated parameters and fragments, skips identical URLs, and notifies React subscribers. Browser back/forward is observed through popstate. SSR uses the unfiltered gallery, then reconciles query state after hydration.

src/shared/storage.ts provides storageKey(slug, key) and removeExperimentStorage(storage, slug). Storage errors, schemas, IndexedDB databases, and migrations remain experiment responsibilities. No storage or state library is required.

## Generated pages and production hosting

scripts/generator.ts creates .generated/index.html, one .generated/experiments/<slug>/index.html and lazy boot module per experiment, and hashed local thumbnails under .generated/public/previews/. Vite bundles these as independent HTML entries into dist/. The gallery is rendered to initial HTML with real links before client hydration. Metadata discovery never imports experiment implementations. Removing an experiment removes its generated entry; the next production build clears stale output.

Set SITE_URL to the real HTTPS origin before deployment, either in the environment or a local .env file (see .env.example). Only root-origin hosting is supported initially; do not deploy under a repository subpath. With SITE_URL configured, pages include canonical and social URLs and the build emits sitemap.xml and robots.txt. Without it, builds intentionally use noindex/nofollow, disallow crawling, and omit canonical URLs and the sitemap. No placeholder domain is published.

Serve dist/ with directory-index support, including /experiments/<slug>/index.html. Do not configure an SPA fallback: unknown paths should return 404. Serve HTML with revalidation and hashed assets with long-lived immutable caching. Preserve recently deployed assets where hosting supports it, to reduce failures in already-open pages. A load failure offers a manual reload rather than discarding local state automatically.

.github/workflows/check.yml runs npm ci and npm run check on pull requests and pushes to main. It validates only; no deployment destination or credentials are configured. Its cancellation setting is for validation jobs and does not serialize future creation/maintenance agents. Their scheduler must provide the whole-run mutual exclusion described in CONTRIBUTING.md.

## What the scaffold tests cover

Tests exercise malformed metadata, date and path validation, sanitization, static SEO content, query updates, storage isolation, forbidden imports/CSS, independent production chunk graphs, real HTTP direct routes and 404s, stale page removal, and live discovery without a server restart. Temporary experiments are created under ignored .test-tmp/ and cleaned after tests. No Playwright behavioral suite is used.

## Initial collection and architecture validation

- **Text diff desk** (`text-diff`): local paste/file comparison, line and word highlights, whitespace controls, change navigation, responsive layouts, and text report export. The mature `diff` package handles comparison inside a disposable worker with input limits, a timeout, and cancellation. Text never enters links or persistent storage.
- **Liquid light** (`liquid-light`): original WebGL2 art with three palettes, seeded formations, pointer response, motion controls, shareable stills, and PNG export. Rendering pauses in hidden tabs and starts paused when reduced motion is requested. No rendering-library dependency.
- **Minesweeper** (`minesweeper`): three classic board sizes, safe openings, flags/chording, keyboard and touch controls, pause, replay, and shared seeded openings. The UI and simulation use the same ordinary TypeScript rules. No game-engine dependency.

The collection integration test builds the actual experiments, checks their independent chunk graphs and static SEO, and removes each one in a disposable copy before rebuilding the survivors. The comparison library is isolated in its worker. Production output includes main-bundle dependency notices in `licenses.md`; the jsdiff worker license is included in the collapsed text-tool explanation.

Minesweeper's visible-information policy uses local deductions, then guesses; it does not inspect hidden mines. Across seeds 1–100 and a separate set 1001–1100, respectively, it won 91/89% on Meadow, 54/51% on Hillside, and 5/2% on Mountain (100 games per group, 600 total, none unfinished). These measure this limited policy, not human difficulty or fun. Classic boards can require guesses; there is no no-guess guarantee. Run `npm run simulate:minesweeper` to reproduce, or `npm run simulate:minesweeper -- 42` for a textual final board and run summary.