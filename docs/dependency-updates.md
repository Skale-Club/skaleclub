# Dependency upgrade verification

Integrate dependency updates on a branch from `dev`, preserving their original
commits. If adjacent JSON edits conflict, combine independent keys and stop for
review if the same semantic value diverges. Validate the complete dependency
set before releasing `dev` to `main`.

## Compatibility checks

- Use Node 24.12 or newer. Firebase 13 requires it; CI and Docker use Node 24.
- Firebase Auth and the Firebase entry points must resolve the same internal
  `@firebase/app` version required by the SDK. A stale hoisted app package can
  cause missing private exports such as `_setTrustedScriptSrc`. Preserve the
  registry integrity metadata when repairing a deduplicated lock tree.
- XYFlow 13 exposes separate stores through `useReactFlowStoreApi`. Keep the
  board document and undo handling as the source of truth when converting its
  iterable node/edge changesets.
- Preserve camera, presentation and thumbnail framing: the old relative fit
  ratio `r` corresponds to per-side padding `50 * r / (1 + r)%` in XYFlow 13.
  The regression test checks the library's viewport output at phone, desktop
  and thumbnail dimensions.
- Preserve explicit board themes with `forceColorMode`, the previous selected
  edge stacking, pane cursor overrides and the CSS layer order
  `theme, base, xyflow, components, utilities`.

## Release checks and measured timing

Use the GitHub CI for typecheck, unit tests, disposable PostgreSQL tests, build
and dependency audit; use the parallel E2E workflow for Chromium, Firefox and
WebKit. Never run PostgreSQL tests against the production database. Release
through the existing Coolify workflow and verify the exact commit, health,
public page shell and JavaScript assets. Probe a generated proposal preview to
exercise the native image dependency in the production Alpine container.

Measured baselines on GitHub/Coolify:

| Check | Duration | Evidence |
| --- | --- | --- |
| Integrated dependency CI | 1m50s | Run 48038638214, 2026-12-08: 501 unit, 24 PostgreSQL, build/typecheck, audit 0 |
| Three-engine E2E, including browser installation | 9m03s | Run 47978660108, 2026-12-07: 240 passed |
| Coolify deployment, including public probes | 1m50s | Run 47978895072, 2026-12-07 |

Record the current release SHA, final workflow results and any rollout or local
cleanup exceptions in the app Journal. Dependency publication does not activate
proposal analytics or apply its production migration.
