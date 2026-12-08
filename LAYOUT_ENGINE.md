# Dynamic HUD Matrix Engine

The Antigravity CLI HUD plugin uses a highly optimized, dynamically-rendered Matrix Engine to paint your status line. Rather than hardcoding terminal text strings, you can fully configure what information is displayed and exactly where it renders based on the width of your active terminal window.

## Configuration

To customize your HUD, open `src/formatter.ts` and locate the `HUD_CONFIG` object at the top of the file:

```typescript
export const HUD_CONFIG = {
  breakpoints: {
    large: 135,
    medium: 105,
    small: 0
  },
  layouts: {
    large: [
      ['state', 'model', 'sandbox', 'ctx', '5h', 'weekly'],
      ['workspace', 'tasks', 'subagents']
    ],
    // ...
  }
};
```

### 1. Breakpoints
Breakpoints define the terminal width (in columns/characters) at which a specific layout becomes active. The engine measures your live terminal width during streaming and automatically routes the display to the appropriate layout array. 
- `large`: Activates when `width >= 135`
- `medium`: Activates when `width >= 105`
- `small`: Activates when `width < 105`

### 2. Available Blocks
You can drag and drop these string keys into any layout array:
- `'state'`: (🟢 IDLE, 🔵 WORKING, etc.)
- `'mode'`: The active CLI execution mode (e.g., ⚡ auto, 🟡 request-review, 🟢 accept-edits, 🔵 plan)
- `'model'`: The active AI model.
- `'sandbox'`: The sandbox security indicator.
- `'permissions'`: The Danger Mode indicator.
- `'workspace'`: The current `$PWD` directory name or actively chained repository roots.
- `'artifacts'`: The list of active session artifacts. (Stacked block, MUST be the last item on a row or its own row).
- `'ctx'`: The token context window percentage.
- `'cache'`: Context cache token reads for Gemini 1.5/2.0 API.
- `'credits'`: AI Credits balance block.
- `'cost'`: Running session token spend telemetry (e.g. `💲 Cost: ~$0.042 (sub: $0.012)`). Automatically hidden when 0/absent.
- `'voice'`: Experimental voice dictation & microphone server indicator (e.g., `🎙️ Voice: Ready [F5]`, `🔴 🎙️ REC`, `🎙️ Mic: 4713`).
- `'5h'`: The 5-hour rolling Gemini token quota.
- `'weekly'`: The weekly rolling Gemini token quota.
- `'resets'`: Banked quota resets indicator (e.g., `🔋 Resets: 1/3 ready`). Automatically hidden when no banked resets exist.
- `'apiKey'`: Direct API key badge indicator.
- `'mcp'`: Active MCP Tool Servers block (e.g. `🔌 MCP: 3 active`).
- `'rules'`: Active Rules counter block (e.g. `📜 Rules: 3 active`).
- `'plugins'`: Active Loaded Plugins block (e.g. `🧩 Plugins: hud, looper`).
- `'session_time'`: Session Elapsed Wall-Clock Timer (e.g. `⏱️ 14m 22s`).
- `'tasks'`: The active background task count.
- `'swarm'`: The active Native Swarm progress indicator (e.g. `🐝 Swarm: [Fix layout] 3/5 done [1 blocked]`). Automatically hidden when no swarm is active.
- `'git'`: The list of Active Git Branches with diff stats. (Stacked block, MUST be the last item on a row or its own row).
- `'subagents'`: The list of active subagents and their roles with cost breakdown. (Stacked block, MUST be the last item on a row or its own row).
- `'tool'`: The active tool execution block with elapsed timer (e.g. `🛠️ run_command (git status) [⏱️ 8s]`). Automatically hidden when no tool is active.
- `'looper'`: The active Looper missions and epics tree. (Stacked block, MUST be the last item on a row or its own row).
- `'version'`: The active Antigravity CLI version (e.g. 📦 v1.1.21).
- `'email'`: Your authenticated Google account email.
- `'plan'`: Your active billing tier (e.g. 💎 Google AI Pro).

### 3. Rules of the Matrix
- **Row Mapping**: Every sub-array you define inside a layout size becomes a physical horizontal row in the terminal. The engine automatically calculates and prepends the correct `┌─`, `├─`, and `└─` brackets.
- **Subagents Caveat**: Because subagents dynamically multiply and stretch to fill horizontal space, the `'subagents'` key behaves uniquely. If there are too many subagents to fit on the current row, it will automatically overflow and generate new rows beneath it. **Therefore, `'subagents'` should always be the LAST item inside its respective array.**

## Recompiling

After editing `HUD_CONFIG` inside `formatter.ts`, you must rebuild the plugin for changes to take effect:

```bash
cd antigravity-cli-hud
npm run build
agy plugin install .
```
