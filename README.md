# Playground

A playful public collection of independent, polished tools, games, and interactive art. Primarily a personal playground, with solid UX for anyone who visits. Experiments may have radically different visual styles; the shared navigation is the only mandatory visual language.

## Repository status

The application scaffold is implemented: a static gallery, generated experiment pages, shared navigation, metadata and isolation checks, strict TypeScript/React linting, behavioral and integration tests, and a GitHub Actions validation workflow. The initial collection is implemented. The public repository is https://github.com/PhilippeTrottier/playground. Main deploys to https://philippetrottier.github.io/playground/ through GitHub Pages after validation. Creation and maintenance schedules are not configured.

## Vision and quality

Build experiences worth returning to: useful tools, satisfying mini-games, and immersive interactive art. Technical correctness is necessary; completion also requires good feel, depth, a complete user workflow, and deliberate presentation. Existing experiments are references to inspect critically, not examples that automatically meet this standard.

Tools should fulfill their central promise from input through a useful result. Games should sustain interest across repeated plays through meaningful choices, skill, progression, or well-evaluated variation. A few valid levels or a list of implemented features is not evidence of depth. Art should reward interaction and immersion through composition, movement, sound where appropriate, and genuinely varied scenes.

Favor colorful, lively games and toys, with distinct identities and readable contrast. Continue exploring substantial Three.js experiences where spatial interaction adds value, while preserving variety and useful HTML tools. A rendering library does not establish visual quality. Inspect geometry, materials, occlusion, movement, and the coherence of the whole scene.

Keep production rules independently testable, but give presentation its own care and substance. A simulation can resolve an action instantly; players should see its movement, impact, transfer, or failure unfold. Games need contextual controls and a dominant playfield, not a dashboard of their test state. Sound effects are expected for core game actions and outcomes, with user activation and mute; animation is not a substitute for sound. Music is optional.

Use concise, concrete copy that helps the user act. Express personality through the experience; omit ornamental slogans, poetic footers, and self-congratulatory claims. CONTRIBUTING.md defines how to design, verify, and release work against these principles.

## Product contract

- A browsable gallery with tag filtering and lightweight thumbnails. Describe its actual ordering accurately; metadata dates do not guarantee a useful recency order when many entries share a date.
- Direct experiment URLs with useful initial HTML for search discovery, working back/forward navigation, and deliberate refresh behavior.
- One experiment at a time; multiple browser windows provide side-by-side use.
- A compact shared header supplies the site navigation and experiment title. Do not repeat the title in a hero. Visual art and suitable games offer an immersion/fullscreen mode with discoverable exit and essential controls.
- Fit the primary task or playfield and currently relevant controls within supported viewports, excluding footer/About. Reveal secondary controls when needed instead of squeezing every panel on screen. Preserve readable text, touch targets, zoom/reflow, and scrolling for unusually small windows.
- Experiments own their visual language. Use semantic HTML and accessible keyboard controls where appropriate; no shared component library is required. Keep extended instructions in a compact, initially collapsed details element.
- Data stays on-device: no backend, accounts, analytics, or external processing. Shareable settings synchronize with validated query parameters; private or bulky content stays out of URLs.
- Persistence fits the experience: fresh sessions, save slots, or restored documents as appropriate. State limitations clearly. File import/export and compatible formats are supported where useful.
- Declare supported devices. Separate desktop/mobile interfaces are allowed within one experiment; unsupported devices receive a useful explanation.
- Removing an experiment must leave the application and full validation gate working. No retirement-page system is required.

Shared-site follow-ups remain separate from creation runs: simplify the gallery by removing its large hero and correcting its sorting claim, and add light/dark support for the shell and HTML tools. These are planned improvements, not implemented features or instructions to refactor the shell during a new-experiment run.

## Architecture

Use Vite, React, and strict TypeScript in one npm project with one package.json and committed package-lock.json. Build a static multi-page site, not a required SPA. Ordinary links navigate between the gallery and experiment pages.

A small build script discovers experiment folders and generates HTML entry points from a shared template. Each experiment is served at /experiments/<slug>/. Its initial HTML includes its title, description, canonical URL, social metadata, top bar, interactive mounting point, and collapsed explanatory content. The site URL is configured centrally for canonical links and the generated sitemap.

The gallery reads metadata only, never experiment implementation imports. Each experiment page loads only its own application entry and dependencies. Expensive optional features can be dynamically imported. No global bundle should pull in all games or engines. Gallery thumbnails are static, lightweight, and loaded lazily where appropriate.

React handles ordinary UI and controls. Canvas, shaders, and engines may own rendering loops. Keep substantial behavior in ordinary TypeScript that can be exercised independently of rendering. Presentation can include interpolation, effects, audio, camera work, and interaction choreography without becoming the source of game rules.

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
| npm run browser:install | Install the pinned Playwright Chromium browser on this machine |
| npm run visual -- <slug\|gallery> | Capture the last production build headlessly at desktop and mobile sizes |

Both build and check run the complete validation gate. The internal build:compile command performs Vite compilation without recursion; do not use it as the release gate. Development watches experiment metadata, entry points, explanatory text, and assets, so adding or removing folders updates pages without a restart. Use Node 24.11 or newer within Node 24, and npm 11 (.nvmrc pins the reference version). TypeScript stays on 6.0 until the lint tooling supports newer majors.

## Autonomous work

AGENTS.md establishes required reading. CONTRIBUTING.md defines engineering and release standards. NEWEXPERIMENT.MD is the complete creation-run prompt. MAINTENANCE.MD is the separate dependency-maintenance prompt. BACKLOG.md holds the user-reviewed, approved candidate list. feedback.md is an append-only log for larger improvement proposals requiring owner input; corrections and follow-ups are appended, never edited into earlier entries. Small, tested infrastructure improvements are allowed under CONTRIBUTING.md.

Each successful creation run delivers exactly one distinctive, complete experiment. Prefer approved backlog ideas, then invent; avoid duplicates and minor variants. Backlog briefs suggest scope, but do not override the current quality standard: a short level set, optional sound, or an easy-to-test model is not permission to ship a shallow or lifeless experience. Existing implementations may also predate these standards.

Invest substantial effort in design, implementation, testing, and refinement; an hour or more is acceptable when useful. There is no implied one-hour deadline or level-count quota. Keep the feature scope focused while preserving the depth needed to fulfill the promise. Respect explicit execution limits and do not push unfinished work. The owner reviews published experiments asynchronously; this does not replace the creator's own critical review.

Creation and dependency-maintenance runs must be serialized for their entire duration by orchestration or a shared lock. Skip/coalesce overlapping triggers. Successful runs commit and push to main after the final integrated validation gate and experience review. Failed checks or unfinished work mean no push; CI independently validates before deployment. Schedules are not configured, and creation runs must not create or change them.

## Local setup

```sh
npm ci
npm run dev
```

Open the localhost address printed by Vite. The gallery discovers the current collection; test fixtures never enter the public collection.

```sh
npm run check
npm run preview
```

The preview serves the last production build. npm run generate regenerates HTML without compiling it. npm run typecheck, npm run lint, npm run validate, and npm run test are also available independently. Focused example: npm run test -- tests/metadata.test.ts.

## Headless visual checks

The owner has explicitly requested Playwright for agent and subagent visual checks. Use the repository-installed Playwright API in headless mode with a fresh browser context. Do not control the laptop, use a personal browser profile, attach to existing Chrome, or fall back to a visible desktop window for these checks.

After `npm ci`, run `npm run browser:install` once per machine or after Playwright updates. On Linux, Playwright may also require system packages (`npx playwright install --with-deps chromium`) during environment provisioning. Browser downloads are machine-local and are not committed. A future scheduled runner must already have its browser/system dependencies and permission to launch subprocesses and bind loopback ports. Do not assume an interactive approval applies to an unattended run.

Run `npm run check`, then `npm run visual -- <slug>` (or `gallery`). To select a reproducible scene with query parameters, use `node --import tsx scripts/visual-check.ts <slug> '?a=1&b=2'`; calling Node directly avoids Windows npm.cmd parsing ampersands as shell separators. The command detects the hosting path from the built HTML, starts its own loopback-only production preview and headless Chromium, captures desktop/mobile screenshots and accessibility snapshots, records console/runtime errors, and closes its browser and server. Results are in ignored `.visual-checks/`. Inspect the images with the available image viewer; a successful command does not prove visual quality or accessibility. Mobile is viewport/touch emulation, not a physical-device test. Reduced motion is requested for these initial captures; explicitly test animation when relevant.

Check meaningful transitions as well as still layouts: captures of only the initial and final state cannot establish movement, sound, or control feel. CONTRIBUTING.md describes the experience review and motion diagnostics. For focused interaction checks, write a temporary script in `.visual-checks/` using the installed `playwright` package. Launch with `chromium.launch({ headless: true })`, use semantic locators and bounded waits, and protect browser/server startup and teardown with `try/finally`, including partial startup failures. Use an owned loopback preview and stop it afterward. Keep valuable experiment-specific checks with their experiment; do not grow a gallery-wide browser suite or duplicate logical tests. This helper is separate from `npm run check` and CI, so normal builds need no browser installation.

If browser installation or launch is blocked by the runner, report that limitation and follow the no-push rule when required visual verification remains incomplete. Do not request laptop takeover as a fallback. No scheduled task is configured by this setup.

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

Write useful Markdown in about.md. It is rendered and sanitized at build time inside a compact, initially collapsed details element. Raw scripts, styling, embeds, and images are not supported there. The shared header renders the metadata title as the page's single h1 and labels the main landmark. Start the interactive UI in App.tsx with the working interface and clear supported-device behavior; use h2/h3 for internal sections, without repeating the title or adding a title hero. Use CSS Modules, imported only by your own experiment.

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

Set SITE_URL to the real HTTPS site URL before deployment, including a hosting path when applicable, either in the environment or a local .env file (see .env.example). Navigation, thumbnails, bundled assets, canonical URLs, and sitemap entries respect this path. The Pages workflow defaults to the repository Pages URL; a repository SITE_URL variable can override it for a configured custom domain. On project Pages sites, robots.txt is served beneath the project path and cannot control crawling for the entire github.io origin. With SITE_URL configured, pages include canonical and social URLs and the build emits sitemap.xml and robots.txt. Without it, builds intentionally use noindex/nofollow, disallow crawling, and omit canonical URLs and the sitemap. No placeholder domain is published.

Serve dist/ with directory-index support, including /experiments/<slug>/index.html. Do not configure an SPA fallback: unknown paths should return 404. Serve HTML with revalidation and hashed assets with long-lived immutable caching. Preserve recently deployed assets where hosting supports it, to reduce failures in already-open pages. A load failure offers a manual reload rather than discarding local state automatically.

.github/workflows/check.yml runs npm ci and npm run check on pull requests, pushes to main, and manual runs. Successful main runs upload dist/ and deploy that same artifact to the github-pages environment using the built-in GITHUB_TOKEN; no personal access token is stored. Pull requests only validate. Main workflows are serialized and deployments depend on successful checks. This does not serialize future creation/maintenance agents; their scheduler must provide the whole-run mutual exclusion described in CONTRIBUTING.md.

## What the scaffold tests cover

Tests exercise malformed metadata, date and path validation, sanitization, static SEO content, query updates, storage isolation, forbidden imports/CSS, independent production chunk graphs, real HTTP direct routes and 404s, stale page removal, and live discovery without a server restart. Temporary experiments are created under ignored .test-tmp/ and cleaned after tests. There is no required gallery-wide Playwright behavioral suite; experiments may retain focused browser checks locally.


## Engineering conventions

Experiments choose their own internal organization and visual identity. Existing code may be consulted, but it is not a template or a requirement to use a worker, simulation runner, particular layout, or library. Keep experiment-specific commands, measurements, and implementation notes inside its folder.

The lint gate uses the stable recommended React Hooks rules, React Refresh export checks, and type-aware TypeScript rules, including promise handling. Warnings fail the gate. These catch common mistakes but cannot prove race freedom, resource cleanup, interaction quality, or accessibility; focused tests and review remain necessary.

Generic infrastructure tests use disposable fixtures. Experiment-specific assertions live with their owner. Files named *.test.ts or *.test.tsx may use Node APIs; browser application modules cannot import them. Removing any experiment must leave the complete validation gate working, including an empty collection. Production output includes main-bundle dependency notices in `licenses.md`; verify license coverage separately for workers and other independently bundled code.
