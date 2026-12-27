# Changelog

All notable changes to the **Antigravity HUD Plugin** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.10.0] - 2026-12-27

### Added
- **Responsive Compact Formatting & Soft-Wrap Safety Net (`src/formatter.ts`)**:
  - Added `visibleLength()` (ANSI/OSC-8-aware, emoji-width-aware) and `truncateMiddle()` utilities.
  - Below `115` columns, automatically switches to compact `' | '` dividers, deduplicates the `effort` block when the model label already includes `(Medium)` / `(High)` / etc., compacts idle `voice` (`🎙️ F5`) and `ctx` (`138k/200k`), and inlines single-branch `git` onto 1 line (`🌱 repo (branch)`).
  - Middle-truncates long `transcript` display paths to fit within `termWidth` while preserving the full clickable OSC-8 `file://` URL.
  - Split `small` (`<75` cols) Row 1 into two cleaner rows and added a greedy width-aware soft-wrap pass so no row overflows or clips even on ultra-narrow split panes.

## [1.9.0] - 2026-12-27

### Added
- **Antigravity CLI v1.6.4 `memory` Telemetry & Block (`src/parser.ts`, `src/formatter.ts`)**: Added `memory` (`StatusLineData.Memory`) parsing into `AntigravityPayload` and `ParsedMetrics`, plus an auto-hidden `memory` HUD block (`💾 Memory: <value>`) in default layouts.
- **Canonical `model_id` Persistence in SQLite Ledger (`src/ledger.ts`)**: Added idempotent `ALTER TABLE` migration for `model_id` (with `idx_session_spend_model_id` index) in `~/.gemini/hud_ledger.db` to capture `agy 1.6.4`'s canonical `model.id`, surfacing it alongside model display names in `/hud:stats`.
- **AGY 1.6.4 Skill Icon Branding (`src/formatter.ts`)**: Added `SKILL_ICONS` mappings for `document_deliverables` (`📑`), `memory` (`💾`), `native_swarm_sizing` (`🐝`), and `theme` (`🎨`).

### Fixed
- **Audit Scanner False-Negative Bug (`src/audit.ts`)**: Replaced file-wide substring matching (`parserContent.includes(key)`) with `isFieldDeclaredInParser()`, which inspects actual `AntigravityPayload` property declarations (stripping comments) so comment words like `"memory"` no longer mask genuinely missing telemetry fields.
- **`--effort none` Rendering Drift (`src/parser.ts`, `src/formatter.ts`)**: Added `'none'` to `effortColors` (`gray` `󰾆 none`) and `(none)` suffix parsing so `--effort none` no longer falls back to rendering `normal`.

## [1.8.0] - 2026-12-08

### Added
- **Native Go Mach-O Struct Reflection in Auditor (`src/audit.ts`)**: Added `reflectGoStatusLineStructs()` to parse 64-bit Mach-O `__go_type` / `__rodata` sections directly from the `agy` binary (zero external dependencies, `BigInt` virtual-address math, automatic `TFlagExtraStar` normalization, and graceful fallback on non-Mach-O binaries). `auditTelemetryGaps()` now automatically discovers any new fields added to `types.StatusLine*` structs (excluding `StatusLineConfig`) without relying solely on a static allowlist.
- **SQLite Spend Ledger Token Expansion (`src/ledger.ts`)**: Added idempotent `ALTER TABLE` schema migration (`migrateLedgerSchema()`) for `output_tokens` and `cache_creation_tokens` on existing `~/.gemini/hud_ledger.db` databases. `querySpendStats()` now aggregates `totalOutputTokens` and `totalCacheCreationTokens`, and `formatSpendStatsReport()` surfaces Output Tokens and Cache Write Tokens in `/hud:stats`.

## [1.7.0] - 2026-12-08

### Added
- **Antigravity CLI v1.5.26 Telemetry Schema Parity**: Added full parsing support for `banked_resets` (`StatusLineBankedResets`), `product`, `subagents[].model`, `context_window.total_output_tokens`, `context_window.remaining_percentage`, `context_window.current_usage.{input_tokens, output_tokens, cache_creation_input_tokens}`, `workspace.current_dir`, and `quota[].reset_time`.
- **Banked Resets Block (`'resets'`)**: Added auto-hiding `'resets'` statusline block (`🔋 Resets: N/M ready`) to `DEFAULT_HUD_CONFIG` layouts when banked quota resets are available.
- **Official `agy usage --json` Quota Hydration**: Upgraded background fallback quota fetching from `agy -p /quota --output-format json` to `agy usage --json` (introduced in `agy 1.5.22`), with `extractQuotaBucketFromCache()` supporting both `command.data.groups[].buckets[]` and legacy flat quota caches plus ISO `reset_time` countdown calculation.
- **Expanded Mode & Effort Badges**: Added `'auto'` mode (`⚡ auto`), wired `cycle_mode` fallback into `executionMode`, and expanded reasoning effort badges to cover `low`, `medium`/`normal`, `high`, `xhigh`, and `max`/`epic`.
- **Subagent Model Badges**: Displays active subagent model names (`[Gemini 4 Flash]`) alongside roles on wide terminals.
- **Skill Icon Branding & Cross-Tool Discovery**: Branded `native_swarm_coordination` (`🐝`), `orca-cli` (`🐋`), and `orchestration` (`🎼`) in `SKILL_ICONS`. Extended `auditMissingSkillIcons()` to scan `~/.gemini/config/skills` and `~/.agents/skills` with cross-directory deduplication, and expanded `auditTelemetryGaps()` to track all new `1.5.26` fields.

### Fixed
- **`StatusLineAgent` Object Parsing**: Fixed `agent` payload parsing to accept Go's `{ name: string }` struct in addition to legacy string values (previously fell back to default agent name on object payloads).
- **Numeric `battle.focused_arm` Parsing**: Fixed `battle.focused_arm` to accept Go's `int` wire type as well as strings (previously dropped numeric arm indices).

## [1.6.0] - 2026-11-21

### Added
- **Native Swarm Telemetry & Status Block**: Added `'swarm'` block to Matrix layout engine and telemetry parser. Detects live swarm board state from `swarm_view/view.json` and `.system_generated/swarm/plan.json`, rendering real-time task progress, goal titles, and blocked/failed badges (`🐝 Swarm: [Goal] N/M done [K blocked]`). Automatically hidden when no swarm is active.
- **AGY 1.5.14 Skill Branding Alignment**: Added emoji icon mappings in `SKILL_ICONS` for all 7 newly discovered built-in Antigravity skills:
  - `conversations`: `🗂️`
  - `mcp-app-development`: `🧰`
  - `migrate-agent-settings`: `🚚`
  - `native_swarm` / `swarm`: `🐝`
  - `swarm_monitor`: `⏱️`
  - `swarm_narrator`: `🎙️`
  - `swarm_pane`: `🖼️`

### Verified
- **Antigravity CLI v1.5.14 Compatibility**: Audited and confirmed 100% telemetry schema parity across all 21 Go statusline payload fields, subcommands, and flags.

## [1.5.7] - 2026-10-23

### Changed
- **Antigravity CLI Compatibility**: Audited and verified full compatibility with Antigravity CLI v1.4.6 (`cab004f3c5c6`). All 21 Go statusline payload fields, CLI flags, subcommands, and skill icon brandings are fully verified with 0 schema gaps.
- **Documentation**: Updated `README.md` latest updates section to reflect v1.5.7 validation, Melon performance optimizations (v1.5.6), and Antigravity CLI v1.4.2 / skill icon additions (v1.5.5).

## [1.5.6] - 2026-10-19

### Performance (Melon Streamlining)
- **Zero-Disk Terminal Width**: Eliminated synchronous reads and writes to `~/.gemini/hud_width.cache`, resolving terminal width in-memory directly from `parsed.terminal_width` or stdout columns.
- **Active Rules TTL Throttling**: Wrapped hierarchical rules discovery and git directory scans with a 5-second session cache (`hud_rules.cache`), eliminating redundant `git rev-parse` subprocess spawns and recursive directory walks on high-frequency keystroke pulses.

## [1.5.5] - 2026-10-18

### Added
- **Skill Branding Alignment**: Added dedicated emoji mappings for `track` (`🕒`) and `run-workflow` (`⚡`) in `SKILL_ICONS`.
- **Plugin Validation Script**: Added `npm run validate:plugin` to run `agy plugin validate ~/.gemini/config/plugins/hud --strict`.

### Fixed
- **Antigravity CLI v1.4.2 Compatibility**: Cleaned `plugin.json` by removing unrecognized `hooks` field.
- **Sync Guardrails**: Excluded repository `AGENTS.md` from installed plugin payload (`scripts/sync_installed_plugin.js`) and added automatic strict validation on sync completion.

## [1.5.4] - 2026-10-03

### Fixed
- **Counter Spacing**: Enhanced visual air between microbars and counters to prevent glyph collisions.


### Added
- **Conversation Title Telemetry (`conversation_title`)**: Full support for upstream Antigravity CLI's `conversation_title` payload field. Terminal window titles via `hooks/title.sh` (`src/title.ts`) now display the human-readable conversation name prominently.
- **Optional `'title'` Statusline Block**: Added `title` block to statusline layout matrix (`🏷️  <Title>`) with auto-hiding when title is undefined.
- **Audit Engine Update**: Added `conversation_title` to `candidateTelemetryKeys` in `src/audit.ts` to maintain 100% schema parity with `agy 1.2.6`.

## [1.5.1] - 2026-08-27

### Changed
- **Antigravity CLI Compatibility**: Audited and verified full compatibility with `agy 1.1.22`. The telemetry schema and payload structures have zero gaps against the new binary. Both the `cost` field and the experimental `voice` block introduced in `1.1.21` are fully operational and have been tested against `1.1.22`.

## [1.5.0] - 2026-08-26

### Added
- **Running Session Cost Telemetry (`'cost'` Block):** Full support for Antigravity CLI 1.1.21's new `cost` telemetry model (`types.StatusLineCost`), displaying unrounded real-time spend (`total_usd`, `subagent_usd`, `estimated`) with adaptive micro-cent precision (`$0.0042`, `~$0.042`, `(sub: $0.012)`).
- **Subagent Cost Attribution:** Parses and renders individual subagent cost spend badges directly within the subagents hierarchy tree view.
- **Hierarchical & Multi-Directory Rules Discovery:** Scans standard project-level `.agents/rules/*.md` and `.agent/rules/*.md`, walks ancestor directories to repository roots, and scans global rules (`~/.gemini/config/rules/*.md`).
- **Expanded Skill Branding:** Added comprehensive icon mappings across modern official and plugin skills (`melon 🍉`, `agy-customizations ⚙️`, `antigravity-guide 🪐`, `address-review 💬`, `code-review 🧐`, `codebase-design 🏗️`, `diagnosing-bugs 🩺`, `domain-modeling 🏛️`, `grilling 🔥`, `prototype 🛠️`, `research 📚`, `wizard 🧙`, `writing-for-agents ✍️`, `migrate-to-shoehorn 👞`, `setup-pre-commit 🪝`, `git-guardrails-claude-code 🛡️`, `scaffold-exercises 📋`, `resolving-merge-conflicts ⚔️`).
- **Autonomous SQLite Spend Ledger (`~/.gemini/hud_ledger.db`):** High-performance WAL-mode historical ledger automatically tracking session spend, subagent slices, prompt cache tokens, and turn step counts asynchronously with zero latency impact on the statusline render loop.
- **Interactive Spend Analytics Skill (`/hud:stats`):** Built-in financial inspector and token analytics dashboard providing daily/weekly spend summaries, prompt cache savings percentages, and breakdowns by model and workspace.
- **Standalone CLI Stats Reporter (`dist/stats.js`):** Bundled standalone script support for `npm run stats` and `--summary` / `--json` flags for custom block integration.
- **Experimental Voice & Audio Dictation (`'voice'` Block):** Added support for `/voice` prompt dictation, `[F5]` keybinding badge, and `agy mic-serve` remote microphone status (`🎙️ Voice: Ready [F5]`, `🔴 🎙️ REC`, `🎙️ Mic: 4713`), accompanied by the `/hud:voice` assistant skill.
- **Automated CLI Telemetry Auditor (`/hud:audit-agy` & `dist/audit.js`):** Programmatically inspects the local `agy` Go binary to extract internal `StatusLine*` structs, flags schema gaps against `src/parser.ts`, audits missing skill icons, and generates instant upgrade roadmaps (`npm run audit:agy`).
- **Dynamic Cost Culling:** Automatically hides empty or zero-value cost telemetry when `autoHideEmptyBlocks: true` without leaving orphaned whitespace.

### Fixed
- **Statusline Hook Stdout Isolation:** Decoupled the standalone CLI auditor (`src/audit_cli.ts`) from library exports (`src/audit.ts`) to eliminate accidental stdout output leaks inside `dist/index.js` during statusline hook ticks.
- **Accurate Terminal Width Resolution:** Corrected `src/index.ts` to prioritize `metrics.terminalWidth` from incoming Antigravity CLI stdin telemetry over `process.stdout.columns` (which resolves to `undefined` inside piped subshells).

---

## [1.4.1] - 2026-08-25

### Added
- **Antigravity CLI 1.1.20 Skill Icon Visual Branding:** Added `metadata.icon` frontmatter declarations (`🎛️` and `📜`) to bundled skills (`hud-config` and `rules`) for visual branding in the `/skills` catalog list.
- **Skill Visual Branding in HUD Statusline:** Enriched `skill` telemetry block with iconic badges mapped across ecosystem skills (`looper 🔄`, `tdd 🧪`, `mapper 🗺️`, `hud-config 🎛️`, `rules 📜`, `code-review 🧐`, etc.) with namespace-aware fallback.
- **Windows PowerShell Title Hook Parity:** Added `hooks/title.ps1` for native UTF-8 dynamic window title progress on Windows environments.
- **Extended Subagent & Task Action Streaming:** Synthesizes `manage_subagents` lifecycle actions (`kill`, `kill_all`, `list`) and `manage_task` (`kill_all`) in the in-flight tool telemetry block.

### Tooling
- **Oxlint Script Standardization:** Updated `npm run lint` in `package.json` to `npx oxlint --deny-warnings` for environment resilience.

---

## [1.4.0] - 2026-08-24

### Added
- **TrueColor 24-Bit Theming Engine:** 7 built-in themes (`default`, `catppuccin`, `tokyo-night`, `dracula`, `nord`, `solarized`, `monochrome`) configured via `"theme"` in `~/.gemini/hud_config.json`.
- **Nerd Font Separator Styles:** 4 interchangeable layout styles (`modern` UTF-8 bar, `powerline` chevron arrows ``, `bubble` rounded pills ``/``, and `minimal` whitespace/bullets) configured via `"style"` in `~/.gemini/hud_config.json`.
- **Interactive OSC 8 Terminal Hyperlinks:** Cmd+Clickable terminal hyperlinks on transcript paths, artifacts, MCP config, rules, and git branches, with zero-width regex strip ANSI hardening.
- **Stateful In-Flight Tool Execution Timer:** Caches tool execution start timestamps across ephemeral hook process ticks via `~/.gemini/hud_tool_${conversationId}.json` to display live elapsed seconds (`🛠️ run_command (npm test) [⏱️ 8s]`).
- **Extended Developer Telemetry Blocks:** Added `mcp` (active tool servers), `rules` (active behavioral mandates), `plugins` (loaded CLI plugins), `session_time` (wall-clock elapsed timer), and enriched `git` diff statistics (`+42/-10, 3 files ↑1 ↓0`).
- **Windows PowerShell Support:** Added native UTF-8 PowerShell hook wrapper `hooks/status-line.ps1`.
- **Dynamic Terminal Title Progress:** Terminal window title dynamically displays active tool name and step progress (`[🛠️ run_command] agy - work (main) [Gemini 3.6 Flash] [👟 14/20] 🔵 WORKING`).
- **Rules Inspector Skill:** Added `/hud:rules` for scanning and summarizing active behavioral mandates.

### Fixed
- **OSC 8 Regex Width Bug:** Extended `stripAnsi` in `src/formatter.ts` to strip both SGR and OSC 8 sequences, preventing skewed column width calculations and unintended line wrapping.
- **Hyperlink URI Encoding:** Encoded path segments with `encodeURIComponent` to prevent broken `file://` hyperlinks when workspace directories contain spaces or `#` characters.
- **Accurate Branch Hyperlinks & Plain-Text Fallback:** Tracks verified absolute filesystem paths for git branches, opening the exact directory on Cmd+Click when present on disk and falling back cleanly to plain text with zero broken links.

### Tooling & Build Engine
- **TypeScript 7.0 in Go:** Upgraded core compiler to native multi-threaded Go (`typescript@7.0.2`), adding `npm run typecheck` (`tsc --noEmit` runs in ~0.3s).
- **Native Rust Linter (`oxlint`):** Migrated from Node-bound ESLint to `oxlint` (runs in 5ms across the entire test & source tree with 0 errors).
- **Strict Typing & Module Syntax:** Enforced `verbatimModuleSyntax`, `exactOptionalPropertyTypes`, and `noUncheckedIndexedAccess`.

---

## [1.3.1] - 2026-08-15

### Security & Privacy Hardening
- **Identifier Validation & Path Traversal Protections:** Added strict alphanumeric validation (`isSafeIdentifier`) on `conversation_id`, `session_id`, and `blockKey` to prevent directory traversal outside `~/.gemini/antigravity-cli/brain/`.
- **Restricted Custom Block Permissions:** Pre-creates temporary cache files with `0o600` (user-only read/write) permissions, preventing sensitive command outputs from leaking via permissive shell umask redirection.
- **Zero-Disk DoS Prevention:** Enforces a 2MB maximum read ceiling (`MAX_READ_BYTES`) in `countTranscriptSteps` to eliminate Node event-loop blocking and memory allocation crashes during real-time rendering on multi-megabyte agent logs.
- **Precise Flag Detection:** Replaced naive substring matching in `hooks/status-line.sh` with word-bounded regex (`(^|[[:space:]])--dangerously-skip-permissions([[:space:]]|$)`) to prevent false-positive Danger Mode display when the flag name appears in prompts or arguments.
- **Symlink Containment:** Disabled link dereferencing (`dereference: false`) in `scripts/sync_installed_plugin.js` to prevent accidental copying of external files.

### Fixed
- **Session-Scoped Caching & Context Isolation:** Scoped `hud_looper.cache` and `hud_git.cache` per session (`hud_looper_${conversationId}.cache`), preventing telemetry from leaking across concurrent or past sessions sharing the same root workspace `cwd`.
- **Strict Repository Discovery:** Restricts Looper mission and epic discovery at root `cwd` strictly to repositories declared in the active session's `hud_context.json`.

---

## [1.3.0] - 2026-08-14

### Added
- **Declarative Custom Executable Blocks Engine:** Define `customBlocks` in `~/.gemini/hud_config.json` with background execution and caching to display bespoke workspace scripts without modifying core plugin code.
- **Direct GEMINI_API_KEY & Null Quota Safety:** Automatically renders a styled `🔑 [API Key]` badge and omits broken 0% quota bars for API key execution modes.
- **In-Flight Tool Summary Streaming:** Captures progressive query strings (such as streaming `search_web` queries) and synthesized lifecycle actions (`Killed task X`, `Checked task X`) with responsive truncation.
- **Looper Block Hierarchy & De-duplication:** Renders autonomous Looper missions hierarchically nested under their matching epics with tree indicators (`↳ [M1] [IN_PROGRESS]`), removing redundant repo/epic echoes.

### Fixed
- **Incremental Stat-Cached Step Counter:** Fixed the `Steps: 0/20` bug by using an ultra-fast `mtimeMs` (<0.02ms) stat-cached incremental counter on `transcript_path` when `step_count` is absent in telemetry payload streams.

---

## [1.2.1] - 2026-08-09

### Fixed
- **Danger Mode Detection:** Restored fast 1-hop parent PID check (`ps -o args= -p $PPID`) in `hooks/status-line.sh` and payload property extraction (`dangerously_skip_permissions`, `skip_permissions`) in `src/parser.ts`, ensuring the `☢️ Danger Mode` badge displays whenever Antigravity CLI is launched with recursive permissions.
- **Process Optimization:** Converted `hooks/status-line.sh` and `hooks/title.sh` to use `exec node` to eliminate lingering subshell processes.

---

## [1.2.0] - 2026-08-09

### Added
- **Declarative Runtime Configuration (`hud_config.json`):** Matrix layouts, responsive breakpoints, and step/context budget ceilings can now be customized at runtime via `~/.gemini/hud_config.json` with safe fallbacks, eliminating the need for TypeScript source edits and esbuild recompilations.
- **Modernized Config Wizard Skill (`/hud-config`):** Interactive AI wizard now directly generates and validates `~/.gemini/hud_config.json`.

### Performance & Optimization
- **Zero Disk I/O Statusline Engine:** Completely eliminated synchronous multi-megabyte `transcript.jsonl` disk reads and in-memory line-splitting on the render path, extracting `stepCount` directly from real-time telemetry payload streams.
- **Streamlined Shell Execution:** Removed process-tree walking `while ps` subshell loops from `hooks/status-line.sh`, achieving consistent `<2ms` hook render latency.

### Removed
- **Dead & Ghost Subsystems:** Purged unused legacy mock modules (`quota.ts`, `subagents.ts`, `doctor.ts`) and repository clutter (`diff.txt`, `log.txt`), reducing bundle size and maintenance overhead.

---

## [1.1.11] - 2026-08-07

### Added
- **Vim Mode Badge**: Parses the Vim editing mode state from the telemetry payload and displays a styled mode badge (e.g., `[N]`, `[I]`, `[V]`) alongside the execution mode.
- **AI Credits Block**: Dynamically parses AI credit balances from the telemetry payload and adds a new visual layout block with Nerd Font icons, overriding quota bars when credits are present.

---

## [1.1.10] - 2026-08-04

### Added
- **Default Large Layout Update**: Added `version` and `plan` blocks to the default `large` matrix layout in `src/formatter.ts`.

---

## [1.1.9] - 2026-08-01

### Added
- **3-Tier Hybrid Ceiling Resolution Order:** Implemented ceiling resolution priority for context window and step budgets: Environment Variables (`AGY_MAX_CONTEXT_TOKENS`, `AGY_MAX_STEPS`) > `/hud-config` settings (`HUD_CONFIG.budget`) > Physical Telemetry (`context_window_size`).
- **Session Step Budget Block (`steps`):** Visual 5-character step progress bar (`👟 Steps: ▰▰▰▰▱ 14/20`) tracking session step ceilings.
- **Bundled Token Evaluation Hook:** Included `scripts/token_eval_hook.py` executable script for session token ledger tracking and 20-step / 75k token budget ceiling enforcement.
- **Multi-Skill Telemetry Block (`skill`):** Real-time tracking of single (`🧠 Skill: looper`) or multiple (`🧠 Skills: looper & tdd & mapper`) active skills aggregated across main agent tool usage, subagent roles, and looper missions. Auto-culls when no skills are active.
- **Micro Progress Bars:** Integrated 5-character micro progress bars (`▰▰▱▱▱`) with Traffic Light color coding for `Ctx`, `5h`, `Weekly` quotas, and Looper Epics.
- **Active Tool Telemetry Block (`tool`):** Displays real-time tool execution status (e.g. `🛠️ run_command (git status)`), powered by `agy` 1.1.8/1.1.9 `tool_info` telemetry stream. Auto-culls when no tool is active.
- **Subagent Conversation ID Display:** Subagent entries now surface truncated conversation IDs (`[id:sub-88]`), parsed from enriched `subagents` telemetry.

### Fixed
- **Physical Model Capacity Formatting:** `Ctx` block now parses physical model context window capacity (`context_window_size`) from telemetry (e.g. `128k/1M`) using `formatTokenCount` helper.
- **Real-Time Step Count Resolution:** Resolved active `transcript.jsonl` log file path via `conversation_id` (`~/.gemini/antigravity-cli/brain/<conversationId>/.system_generated/logs/transcript.jsonl`) when `transcript_path` is omitted in heartbeat telemetry, ensuring live step count updates.

### Changed
- **Cache Before Context:** Positioned `cache` token read block before `ctx` saturation block across all statusline layouts.
- **Dedicated Quotas & Steps Row:** Organized `steps`, `5h`, and `weekly` quota blocks onto a dedicated line directly below workspace and context saturation.
- **Modern Accent Bar UI:** Replaced repetitive `┌─`, `├─`, `└─` comb brackets with a state-colored accent bar (`▌`) and clean guide line (`│`).
- **Strict Session Memory Scoping:** Removed greedy auto-scan of `lab/` and `worktrees/` when `hud_context.json` is missing or empty. Git branches are now strictly scoped to `hud_context.json` or direct `cwd` git repos.
- **Contextual Terminal Window Titles:** Window titles now explicitly include repository name prefixes (`repo:branch`) when multiple repos or root workspace paths are active.

---

## [1.1.8] - 2026-07-28

### Added
- **Cache Token Reads Block (`cache`):** Displays context cache token hits (`⚡ Cache: 70k`).
- **3-Tier Traffic Light Color Coding:** Color codes percentage-based metrics (`Ctx`, `5h`, `Weekly`) as Green (<60%), Yellow (60-84%), and Red (>=85%).

---

## [1.1.7] - 2026-07-15

### Added
- **Grandchild Subagent Nesting:** Visually nests deep subagents using tree hierarchy indentation (`↳`).
- **Looper Epic Progress Tracking:** Integrates `.looper/epics/` progress bars directly into statusline.
