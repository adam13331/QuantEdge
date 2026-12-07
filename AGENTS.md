# QuantEdge conventions

Trading journal. Next.js 16 App Router on a single route, Prisma + SQLite.
Read `MAP.md` first for the file list and symbol index, `CONTEXT.md` for the
current state; this file is the rules.

## Non-negotiables

- **All trading math lives in `app/lib/analytics.ts`.** The Analytics page and
  the PDF report both read it so the two can never disagree. Never recompute a
  ratio, drawdown or R-multiple inside a page or component.
- **Recommendations live in `app/lib/insights.ts` and stay pure.** Thresholds sit
  in the single `T` block; a new rule reads them from there rather than
  hardcoding a number inline.
- **Every finding names the figure it fired on.** `Insight.metric` carries the
  number so a trader can check it against the chart. A rule that only restates a
  metric is not a recommendation.
- **`QUANTEDGE_HEADER` in the exporter must match `QUANTEDGE_COLUMNS` in
  `parseMetaTraderCSV.ts`.** Changing one alone breaks import silently — the
  column count still parses and the rows shift.
- **Findings are ranked worst-first** and panels cap at 6 (8 on Process), stating
  how many are hidden rather than dropping them.
- **Small sample leads.** Under 30 trades every section is prefixed with the
  provisional caveat; do not bury it at the bottom.

- **`MAP.md` and `CONTEXT.md` stay current.** Any change that adds, deletes or
  moves a file, or shifts a symbol by ~50 lines, updates `MAP.md` in the same
  change. `CONTEXT.md` is refreshed at conversation start when the project
  state moved (commits, uncommitted work, changed known issues) — a
  no-change session adds one line to its session log. `REPO_MAP.md` is
  deleted; do not recreate it.

## Layout

- `app/lib/` is the only place domain logic goes. Pages render, they do not
  analyse.
- `app/pages/` one file per `PageId`. Adding a page touches three places:
  the `PageId` union in `types.ts`, `NAV_ITEMS` in `Sidebar.tsx`, and the
  conditional map in `app/page.tsx`.
- `app/api/*/route.ts` owns serialisation, including the JSON-in-TEXT columns.
  Stringify there, `JSON.parse` on the client — never the reverse.
- `app/components/` holds shared presentational pieces only. `InsightPanel`,
  `SectionCard` and `MetricCard` in `AnalyticsCards.tsx` are the primitives for
  anything Analytics-shaped.
- `scripts/` holds the MetaTrader exporter and the changelog CLI. Neither is
  app code and neither is imported by the app.

## Settings

`useSettings()` is localStorage-backed and merged over `DEFAULTS` on load, so a
new key only needs a field plus a default. `settings.guidance`
(`"off" | "benchmarks" | "full"`) gates the Analytics guidance — it hides the
reading, never the numbers. It migrates the old `showRecommendations` /
`showMetricGuides` booleans, so do not reintroduce them.

## Migration & data

- `npx prisma migrate dev` is manual. There is no seed script; do not assume one
  exists when a database looks empty.
- The local SQLite file is `prisma/prisma/quantedge.db` (Prisma resolves the
  `file:./prisma/quantedge.db` URL against the schema directory). Never read it,
  and when code needs it on disk, check both locations — see
  `findDatabasePath()` in `app/lib/backup.ts` (the updater keeps its own copy of
  the same two candidates; both must stay in step).
- `app/api/backup/route.ts` serves the file for download, lists the rolling
  copies, and restores an upload. A restore always writes a `pre-restore-*.db`
  copy first, disconnects Prisma, then drops the `-wal`/`-shm` of the replaced
  file. Keep that order — skipping any step corrupts or loses data.
- The in-app updater (`app/api/update/route.ts`) backs up the db before
  migrating and prunes to the 5 most recent. Keep that ordering intact.

## Verify

- `npx` is blocked by the PowerShell execution policy on this machine. Call the
  binaries directly:
  - typecheck: `& "$env:ProgramFiles\nodejs\node.exe" ".\node_modules\typescript\bin\tsc" --noEmit`
  - lint one file: `& "$env:ProgramFiles\nodejs\node.exe" ".\node_modules\eslint\bin\eslint.js" <file>`
  - build: `& "$env:ProgramFiles\nodejs\node.exe" ".\node_modules\next\dist\bin\next" build`
- The build prints a Node `DEP0205` deprecation warning on stderr. That is noise;
  judge success from `Compiled successfully` and `✓ Generating static pages`.
- `npm run lint` already fails on pre-existing errors in `JournalToolbar`,
  `Sidebar`, `TradePanel`, `PropFirmPanel`, `AnalyticsSections`, `AppContext`,
  `ExportPage`, `JournalEditorPage` and `PlaybookPage`. Lint your own files and
  report those separately; do not claim the tree is clean.
- Tests: `npm test` (vitest, `app/lib/**/*.test.ts`). Pure app/lib functions
  belong there rather than in a throwaway script; a new exported helper in
  `analytics.ts` should arrive with its cases. `npm test` must be green before
  you report a change as done.
- Money: format through `app/lib/money.ts` (`money`, `moneyRaw`, `moneyGrouped`,
  `currencySymbol`). Never write a literal `$` in front of an amount, and never
  re-implement the symbol — a EUR account would read as dollars everywhere.
  Sentences that go through `tr()` may contain the formatted amount because the
  i18n mask treats `$`, `€`, `£`, `CA$` and `A$` as part of one token.

## Style

- Comments explain *why* a rule exists, not what the line does.
- Style is inline `style={{}}` objects against CSS custom properties
  (`var(--accent-green)`, `--bg-card`, `--text-muted`). No CSS modules, no
  Tailwind utility classes in components.
- Colours: green `#00e57a`, red `#ff4d6a`, amber `#fbbf24`, blue `#4d9fff`.
  Severity maps live in `LEVEL_STYLE` — do not inline a second palette.
- Charts are Recharts inside `ResponsiveContainer`; sizing comes from the
  `SectionCard` wrapper, so set an explicit `height` on every chart.

Global rules: `~/.config/opencode/AGENTS.md`

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
