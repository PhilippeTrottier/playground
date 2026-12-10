# Playground

A playful public collection of independent, polished tools, games, and interactive art. Primarily a personal playground, with solid UX for anyone who visits. Experiments may have radically different visual styles; the shared navigation is the only mandatory visual language.

## Repository status

This repository currently contains the agreed product and engineering specification. The application, build scripts, tests, CI, hosting, and schedules have not been implemented yet. Commands and source layout below describe the implementation contract, not existing functionality.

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

## Intended layout

```text
AGENTS.md
README.md
CONTRIBUTING.md
NEWEXPERIMENT.MD
MAINTENANCE.MD
BACKLOG.md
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

Metadata will include title, slug, date added, description, tags, thumbnail, and supported devices. Define and validate the precise schema during scaffolding. File references resolve within the experiment. Slugs are unique and stable. Adding a folder must not require editing a central registry.

## Commands to implement

| Command | Contract |
| --- | --- |
| npm ci | Install the committed dependency graph |
| npm run dev | Generate/discover pages and serve the development site |
| npm run build | Run required checks and produce the static site in dist/ |
| npm run preview | Serve the production output locally |
| npm run check | Run strict type checking, zero-warning linting, tests, metadata/import-boundary checks, and production compilation |
| npm run test -- <path> | Run focused behavioral tests without a browser |

Implement a separate internal compilation command so build and check do not recurse. Development must discover newly added folders without manual registry edits. Document the chosen supported Node version when tooling is installed.

## Autonomous work

AGENTS.md establishes required reading. CONTRIBUTING.md defines engineering and release standards. NEWEXPERIMENT.MD is the complete creation-run prompt. MAINTENANCE.MD is the separate dependency-maintenance prompt. BACKLOG.md holds the user-reviewed, approved candidate list.

Creation runs may eventually occur about five times daily. Each run delivers exactly one complete, distinctive experiment, allowing substantial effort, including an hour when useful. Quality takes priority over speed. Prefer the backlog, then invent. Do not create duplicates or minor variants.

Successful runs commit and push to main, triggering deployment. Creation and maintenance runs must be serialized. Failed checks or unfinished work mean no push. CI independently validates before deployment. No remote, deployment provider, or automation schedule is configured by this documentation.

## Next implementation steps

1. Scaffold the tooling, generated multi-page shell, metadata schema, gallery, and validation commands.
2. Implement CI and static deployment after selecting a remote and hosting destination.
3. Use the reviewed and approved BACKLOG.md for experiment selection once the scaffold is ready.
4. Build a small initial collection to exercise utility, graphics, and game requirements.
5. Enable serialized creation and dependency-maintenance schedules when requested.
