export interface AntigravityPayload {
  agent_state: string;
  conversation_id?: string | undefined;
  conversation_title?: string | undefined;
  tool_confirmation_pending?: boolean | undefined;
  pending_input_count?: number | undefined;
  cycle_mode?: string | undefined;
  battle?: { status: string; focused_arm?: number | string | undefined; } | undefined;
  banked_resets?: {
    total_remaining?: number | undefined;
    claimable_count?: number | undefined;
    soonest_expire_time?: string | undefined;
  } | undefined;
  context_window?: {
    used_percentage: number;
    total_input_tokens: number;
    total_output_tokens?: number | undefined;
    context_window_size?: number | undefined;
    remaining_percentage?: number | undefined;
    current_usage?: {
      input_tokens?: number | undefined;
      output_tokens?: number | undefined;
      cache_creation_input_tokens?: number | undefined;
      cache_read_input_tokens: number;
    } | undefined;
  } | undefined;
  quota?: {
    "gemini-weekly"?: { remaining_fraction: number; reset_in_seconds?: number | undefined; reset_time?: string | undefined; remaining_amount?: number | undefined; disabled?: boolean | undefined } | undefined;
    "gemini-5h"?: { remaining_fraction: number; reset_in_seconds?: number | undefined; reset_time?: string | undefined; remaining_amount?: number | undefined; disabled?: boolean | undefined } | undefined;
    "3p-weekly"?: { remaining_fraction: number; reset_in_seconds?: number | undefined; reset_time?: string | undefined; remaining_amount?: number | undefined; disabled?: boolean | undefined } | undefined;
    "3p-5h"?: { remaining_fraction: number; reset_in_seconds?: number | undefined; reset_time?: string | undefined; remaining_amount?: number | undefined; disabled?: boolean | undefined } | undefined;
    [key: string]: { remaining_fraction?: number | undefined; reset_in_seconds?: number | undefined; reset_time?: string | undefined; remaining_amount?: number | undefined; disabled?: boolean | undefined } | undefined;
  } | undefined;
  subagents?: Array<{ name: string; role?: string | undefined; model?: string | undefined; status: string; depth?: number | undefined; conversation_id?: string | undefined; log_uri?: string | undefined }> | undefined;
  tool_info?: {
    name: string;
    summary?: string | undefined;
    status?: string | undefined;
    query?: string | undefined;
    action?: string | undefined;
    taskId?: string | undefined;
    task_id?: string | undefined;
  } | undefined;
  task_count?: number | undefined;
  sandbox?: { enabled: boolean; allow_network?: boolean | undefined } | undefined;
  model?: { id?: string | undefined; display_name: string; effort?: string | undefined } | undefined;
  workspace?: { current_dir?: string | undefined; project_dir?: string | undefined } | undefined;
  exceeds_200k_tokens?: boolean | undefined;
  version?: string | undefined;
  email?: string | undefined;
  plan_tier?: string | undefined;
  terminal_width?: number | undefined;
  session_id?: string | undefined;
  cwd?: string | undefined;
  artifact_count?: number | undefined;
  artifacts?: unknown[] | undefined;
  vcs?: { branch?: string | undefined; dirty?: boolean | undefined; client?: string | undefined; type?: string | undefined } | undefined;
  transcript_path?: string | undefined;
  effort?: string | undefined;
  mode?: string | undefined;
  agent?: string | { name?: string | undefined } | undefined;
  product?: string | undefined;
  step_count?: number | undefined;
  step_index?: number | undefined;
  max_steps?: number | undefined;
  max_context_tokens?: number | undefined;
  editor_mode?: string | undefined;
  vim?: { mode?: string | undefined } | undefined;
  credits?: { balance: number } | undefined;
  dangerously_skip_permissions?: boolean | undefined;
  skip_permissions?: boolean | undefined;
  is_api_key?: boolean | undefined;
  api_key_mode?: boolean | undefined;
  is_api_key_mode?: boolean | undefined;
  cost?: number | {
    total_usd?: number | undefined;
    subagent_usd?: number | undefined;
    estimated?: boolean | undefined;
    total?: number | undefined;
    cost?: number | undefined;
  } | undefined;
  total_usd?: number | undefined;
  session_cost?: number | undefined;
  voice?: boolean | string | {
    enabled?: boolean | undefined;
    is_recording?: boolean | undefined;
    recording?: boolean | undefined;
    active?: boolean | undefined;
    status?: string | undefined;
    state?: string | undefined;
    addr?: string | undefined;
    keybinding?: string | undefined;
    source?: string | undefined;
  } | undefined;
  is_recording?: boolean | undefined;
  audio_state?: string | undefined;
  mic_serve?: {
    addr?: string | undefined;
    active?: boolean | undefined;
  } | undefined;
  memory?: string | undefined;
}

export function formatToolActionSummary(toolName: string, action: string, taskId?: string): string {
  const actLower = action.toLowerCase();
  const isSubagent = toolName.toLowerCase() === 'manage_subagents';
  const entitySingular = isSubagent ? 'subagent' : 'task';
  const entityPlural = isSubagent ? 'subagents' : 'tasks';

  switch (actLower) {
    case 'kill':
      return taskId ? `Killed ${entitySingular} ${taskId}` : `Killed ${entitySingular}`;
    case 'kill_all':
      return `Killed all ${entityPlural}`;
    case 'list':
      return `Listed ${entityPlural}`;
    case 'status':
    case 'check':
      return taskId ? `Checked ${entitySingular} ${taskId}` : `Checked ${entitySingular}`;
    case 'send_input':
      return taskId ? `Sent input to ${entitySingular} ${taskId}` : `Sent input to ${entitySingular}`;
    default:
      if (isSubagent) {
        return taskId ? `${action} subagent ${taskId}` : `${action} subagents`;
      }
      return taskId ? `${action} task ${taskId}` : action;
  }
}

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as cp from 'child_process';
import { findDeprecatedUnsandboxedRules } from './rules.js';

export interface CostInfo {
  totalUsd: number;
  subagentUsd?: number | undefined;
  estimated?: boolean | undefined;
}

export interface VoiceInfo {
  enabled: boolean;
  isRecording?: boolean | undefined;
  status: 'ready' | 'recording' | 'serving' | 'limit' | 'disabled';
  addr?: string | undefined;
  keybinding?: string | undefined;
}

export interface SwarmInfo {
  goalTitle?: string | undefined;
  totalTasks: number;
  doneTasks: number;
  activeTasks: number;
  blockedTasks: number;
  failedTasks: number;
  threadsCount: number;
}

export interface BankedResetsInfo {
  totalRemaining: number;
  claimableCount: number;
  soonestExpireTime?: string | undefined;
}

export interface SubagentInfo {
  name: string;
  role: string;
  model?: string | undefined;
  status: string;
  depth?: number | undefined;
  conversationId?: string | undefined;
  logUri?: string | undefined;
  totalUsd?: number | undefined;
}

export interface ActiveToolInfo {
  name: string;
  summary?: string | undefined;
  status?: string | undefined;
  query?: string | undefined;
  action?: string | undefined;
}

export interface ActiveRuleInfo {
  name: string;
  path: string;
  scope: 'project' | 'workspace' | 'global';
  hasDeprecatedRules?: boolean | undefined;
  deprecatedRules?: string[] | undefined;
}

export interface GitStats {
  added: number;
  deleted: number;
  filesModified: number;
  ahead: number;
  behind: number;
}

export interface ParsedMetrics {
  agentState: string;
  contextUsage: number;
  totalInputTokens: number;
  cacheTokens: number;
  exceeds200k: boolean;
  quotaWeekly: number;
  quotaWeeklyResetSeconds: number;
  quota5h: number;
  quota5hResetSeconds: number;
  quotaType: string;
  subagents: SubagentInfo[];
  activeTool?: ActiveToolInfo | undefined;
  activeSkills: string[];
  taskCount: number;
  sessionName: string;
  model: string;
  workspace: string;
  isSandboxed: boolean;
  terminalWidth: number;
  version: string;
  email: string;
  planTier: string;
  skipPermissions: boolean;
  gitBranches: { name: string, branch: string, path?: string | undefined }[];
  artifactCount: number;
  conversationId?: string | undefined;
  conversationTitle?: string | undefined;
  artifacts?: string[] | undefined;
  looperMissions?: {repo: string, epic: string, mission: string, status: string, iteration?: number | undefined, maxIterations?: number | undefined, reason?: string | undefined}[] | undefined;
  looperEpics?: {repo: string, epic: string, total: number, done: number}[] | undefined;
  stepCount: number;
  maxSteps: number;
  maxContextTokens: number;
  contextWindowSize?: number | undefined;
  executionMode: string;
  transcriptPath?: string | undefined;
  effort: string;
  agentName: string;
  editorMode?: string | undefined;
  credits?: number | undefined;
  isApiKey?: boolean | undefined;
  customBlocks?: Record<string, string> | undefined;
  mcpServers?: string[] | undefined;
  mcpConfigPath?: string | undefined;
  activeRules?: ActiveRuleInfo[] | undefined;
  deprecatedRulesCount?: number | undefined;
  activePlugins?: string[] | undefined;
  sessionElapsedSeconds?: number | undefined;
  toolElapsedSeconds?: number | undefined;
  gitStats?: GitStats | undefined;
  clickableLinks?: boolean | undefined;
  cost?: CostInfo | undefined;
  voice?: VoiceInfo | undefined;
  toolConfirmationPending?: boolean | undefined;
  tool_confirmation_pending?: boolean | undefined;
  pendingInputCount?: number | undefined;
  pending_input_count?: number | undefined;
  cycleMode?: string | undefined;
  cycle_mode?: string | undefined;
  battle?: { status: string; focused_arm?: string | undefined; } | undefined;
  swarm?: SwarmInfo | undefined;
  modelId?: string | undefined;
  modelEffort?: string | undefined;
  vcsClient?: string | undefined;
  vcsType?: string | undefined;
  allowNetwork?: boolean | undefined;
  quotaWeeklyRemainingAmount?: number | undefined;
  quotaWeeklyDisabled?: boolean | undefined;
  quota5hRemainingAmount?: number | undefined;
  quota5hDisabled?: boolean | undefined;
  product?: string | undefined;
  bankedResets?: BankedResetsInfo | undefined;
  totalOutputTokens?: number | undefined;
  cacheCreationTokens?: number | undefined;
  remainingContextPercentage?: number | undefined;
  workspaceCurrentDir?: string | undefined;
  memory?: string | undefined;
}

interface TranscriptCacheEntry {
  mtimeMs: number;
  count: number;
}

const transcriptStepCache = new Map<string, TranscriptCacheEntry>();

interface QuotaBucketCandidate {
  remaining_fraction?: number | undefined;
  reset_in_seconds?: number | undefined;
  reset_time?: string | undefined;
  remaining_amount?: number | undefined;
  disabled?: boolean | undefined;
}

export function extractQuotaBucketFromCache(cacheData: unknown, key: string): QuotaBucketCandidate | undefined {
  if (!cacheData || typeof cacheData !== 'object' || Array.isArray(cacheData)) {
    return undefined;
  }
  const obj = cacheData as Record<string, unknown>;

  // 1. agy 1.5.22+ `agy usage --json` structure: command.data.groups[].buckets[]
  const command = obj.command;
  if (command && typeof command === 'object' && !Array.isArray(command)) {
    const dataObj = (command as Record<string, unknown>).data;
    if (dataObj && typeof dataObj === 'object' && !Array.isArray(dataObj)) {
      const groups = (dataObj as Record<string, unknown>).groups;
      if (Array.isArray(groups)) {
        for (const group of groups) {
          if (!group || typeof group !== 'object' || Array.isArray(group)) continue;
          const buckets = (group as Record<string, unknown>).buckets;
          if (!Array.isArray(buckets)) continue;
          for (const bucket of buckets) {
            if (bucket && typeof bucket === 'object' && !Array.isArray(bucket)) {
              const b = bucket as Record<string, unknown>;
              if (b.id === key) {
                return b as QuotaBucketCandidate;
              }
            }
          }
        }
      }
    }
  }

  // 2. Legacy flat `{ quota: { [key]: ... } }` structure
  const legacyQuota = obj.quota;
  if (legacyQuota && typeof legacyQuota === 'object' && !Array.isArray(legacyQuota)) {
    const candidate = (legacyQuota as Record<string, unknown>)[key];
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      return candidate as QuotaBucketCandidate;
    }
  }

  return undefined;
}

function isSafeIdentifier(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id) && !id.includes('..') && !id.includes('/') && !id.includes('\\');
}

function countTranscriptSteps(filePath: string): number {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size === 0) {
      return 0;
    }
    const cached = transcriptStepCache.get(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.count;
    }

    // Zero-disk DoS prevention: Cap memory read to 2MB on real-time render path
    const MAX_READ_BYTES = 2 * 1024 * 1024;
    let content = '';
    if (stat.size > MAX_READ_BYTES) {
      const fd = fs.openSync(filePath, 'r');
      const buffer = Buffer.alloc(MAX_READ_BYTES);
      fs.readSync(fd, buffer, 0, MAX_READ_BYTES, stat.size - MAX_READ_BYTES);
      fs.closeSync(fd);
      content = buffer.toString('utf8');
    } else {
      content = fs.readFileSync(filePath, 'utf8');
    }

    // Count user turns specifically ("type":"USER_INPUT" or "type":"USER_EXPLICIT")
    const userTurns = (content.match(/"type"\s*:\s*"USER_(?:INPUT|EXPLICIT)"/g) || []).length;

    transcriptStepCache.set(filePath, {
      mtimeMs: stat.mtimeMs,
      count: userTurns
    });

    return userTurns;
  } catch (e) {
    return 0;
  }
}

export async function parseStream(stream: NodeJS.ReadableStream): Promise<ParsedMetrics> {
  let data = '';
  let bytesRead = 0;
  const MAX_PAYLOAD_BYTES = 500 * 1024; // 500 KB limit
  
  for await (const chunk of stream) {
    data += chunk;
    bytesRead += chunk.length;
    if (bytesRead > MAX_PAYLOAD_BYTES) {
      throw new Error('Payload exceeded maximum size limit');
    }
  }

  if (!data.trim()) throw new Error('Empty or invalid payload');

  let parsed: Partial<AntigravityPayload>;
  try {
    parsed = JSON.parse(data) as Partial<AntigravityPayload>;
  } catch (e) {
    throw new Error('Failed to parse JSON');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Missing required metrics in payload');

  const rawConvId = typeof parsed.conversation_id === 'string' ? parsed.conversation_id : (typeof parsed.session_id === 'string' ? parsed.session_id : undefined);
  const conversationId = isSafeIdentifier(rawConvId) ? rawConvId : undefined;
  const conversationTitle = (typeof parsed.conversation_title === 'string' && parsed.conversation_title.trim())
    ? parsed.conversation_title.replace(/[\r\n\t]+/g, ' ').trim()
    : undefined;

  const rawPlanTier = typeof parsed.plan_tier === 'string' ? parsed.plan_tier : '';
  const rawEmail = typeof parsed.email === 'string' ? parsed.email : '';
  const planTierLower = rawPlanTier.toLowerCase();
  const emailLower = rawEmail.toLowerCase();

  const hasApiKeyIndicator = !!(
    parsed.is_api_key ||
    parsed.api_key_mode ||
    parsed.is_api_key_mode ||
    planTierLower.includes('api_key') ||
    planTierLower.includes('api-key') ||
    planTierLower.includes('api key') ||
    planTierLower.includes('gemini_api_key') ||
    emailLower.includes('api_key') ||
    emailLower.includes('api-key') ||
    emailLower.includes('api key') ||
    emailLower.includes('gemini_api_key') ||
    emailLower === '<api-key>'
  );

  let hasValidQuotaInPayload = false;
  if (parsed.quota && typeof parsed.quota === 'object' && !Array.isArray(parsed.quota)) {
    const quotaEntries = Object.values(parsed.quota);
    for (const qVal of quotaEntries) {
      if (qVal && typeof qVal === 'object' && !Array.isArray(qVal)) {
        if (typeof (qVal as any).remaining_fraction === 'number' || typeof (qVal as any).reset_in_seconds === 'number') {
          hasValidQuotaInPayload = true;
          break;
        }
      }
    }
  }

  const isApiKey = !!(hasApiKeyIndicator || (!hasValidQuotaInPayload && !parsed.credits));

  const getQuotaObj = (key: string) => {
    if (isApiKey) {
      return { percent: 0, resetSeconds: 0, remainingAmount: undefined, disabled: undefined };
    }
    let q: any;
    if (parsed.quota && typeof parsed.quota === 'object' && !Array.isArray(parsed.quota)) {
      q = (parsed.quota as Record<string, any>)[key];
    }
    
    // Instant Hydration Fallback: If quota is missing, try to read from our headless cache
    const quotaCacheFile = path.join(os.homedir(), '.gemini', 'hud_quota.cache');
    if (!q) {
      try {
        if (fs.existsSync(quotaCacheFile)) {
          const cacheRaw = fs.readFileSync(quotaCacheFile, 'utf8');
          const cacheData: unknown = JSON.parse(cacheRaw);
          q = extractQuotaBucketFromCache(cacheData, key);
        }
      } catch (e) {
        // Silently ignore cache read errors
      }
      
      // Asynchronously fetch quota using the agy 1.5.22+ `agy usage --json` subcommand
      try {
         const fileStat = fs.existsSync(quotaCacheFile) ? fs.statSync(quotaCacheFile) : null;
         const isStale = !fileStat || (Date.now() - fileStat.mtimeMs > 60000); // 1 minute cache
         
         if (isStale) {
           // touch the file immediately to prevent concurrent spawns
           fs.writeFileSync(quotaCacheFile, fs.existsSync(quotaCacheFile) ? fs.readFileSync(quotaCacheFile, 'utf8') : '{}', { mode: 0o600 });
           
           const outFd = fs.openSync(quotaCacheFile, 'w');
           const subprocess = cp.spawn('agy', ['usage', '--json'], {
             detached: true,
             stdio: ['ignore', outFd, 'ignore']
           });
           subprocess.unref();
         }
      } catch (e) {}
    }

    if (!q || typeof q !== 'object' || Array.isArray(q)) return { percent: 0, resetSeconds: 0 };
    let resetSeconds = typeof q.reset_in_seconds === 'number' && q.reset_in_seconds > 0 ? q.reset_in_seconds : 0;
    if (resetSeconds <= 0 && typeof q.reset_time === 'string' && q.reset_time.trim()) {
      const parsedResetMs = Date.parse(q.reset_time);
      if (!isNaN(parsedResetMs)) {
        resetSeconds = Math.max(0, Math.round((parsedResetMs - Date.now()) / 1000));
      }
    }
    const remFrac = typeof q.remaining_fraction === 'number' ? q.remaining_fraction : 1;
    const percent = resetSeconds <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((1 - remFrac) * 100)));
    const remainingAmount = typeof q.remaining_amount === 'number' ? q.remaining_amount : undefined;
    const disabled = typeof q.disabled === 'boolean' ? q.disabled : undefined;
    return { percent, resetSeconds, remainingAmount, disabled };
  };

  const rawSessId = isSafeIdentifier(parsed.session_id) ? parsed.session_id : (isSafeIdentifier(parsed.conversation_id) ? parsed.conversation_id : '');
  const sessName = rawSessId ? rawSessId.substring(0, 6) : 'Unknown';
  let modelName = (parsed.model && typeof parsed.model === 'object' && !Array.isArray(parsed.model) && typeof parsed.model.display_name === 'string') ? parsed.model.display_name : 'Unknown Model';
  const rawModelId = (parsed.model && typeof parsed.model === 'object' && !Array.isArray(parsed.model) && typeof parsed.model.id === 'string') ? parsed.model.id : undefined;
  const rawModelEffort = (parsed.model && typeof parsed.model === 'object' && !Array.isArray(parsed.model) && typeof parsed.model.effort === 'string') ? parsed.model.effort : undefined;
  if (modelName.length > 25) modelName = modelName.substring(0, 22) + '...';

  const hasGeminiQuota = !!(parsed.quota && (parsed.quota['gemini-weekly'] || parsed.quota['gemini-5h']));
  const has3pQuota = !!(parsed.quota && (parsed.quota['3p-weekly'] || parsed.quota['3p-5h']));
  const isGemini = hasGeminiQuota ? true : (has3pQuota ? false : modelName.toLowerCase().includes('gemini'));
  const qWeeklyObj = isGemini ? getQuotaObj('gemini-weekly') : getQuotaObj('3p-weekly');
  const q5hObj = isGemini ? getQuotaObj('gemini-5h') : getQuotaObj('3p-5h');

  // In-memory terminal width resolution (zero disk reads/writes on render loop)
  const termWidth = (parsed.terminal_width && parsed.terminal_width > 0)
    ? parsed.terminal_width
    : (process.stdout?.columns || 80);

  const cwd = typeof parsed.cwd === 'string' ? parsed.cwd : undefined;
  const vcsObj = (parsed.vcs && typeof parsed.vcs === 'object' && !Array.isArray(parsed.vcs)) ? parsed.vcs : undefined;
  const vcsClient = (vcsObj && typeof vcsObj.client === 'string') ? vcsObj.client : undefined;
  const vcsType = (vcsObj && typeof vcsObj.type === 'string') ? vcsObj.type : undefined;

  let gitBranches: {name: string, branch: string, path?: string}[] = [];
  let gitStats: GitStats | undefined = undefined;

  const activeWorkspaceRepos: string[] = [];
  
  if (cwd) {
    if (vcsObj && typeof vcsObj.branch === 'string') {
      const b = vcsObj.dirty ? `${vcsObj.branch}*` : vcsObj.branch;
      gitBranches.push({ name: path.basename(cwd), branch: b, path: cwd });
    } else {
      const sessionSuffix = conversationId ? `_${conversationId}` : '';
      const gitCacheFile = path.join(os.homedir(), '.gemini', `hud_git${sessionSuffix}.cache`);
      let useCache = false;

    let previousCacheBranches: {name: string, branch: string, path?: string}[] | null = null;

    if (conversationId) {
       const sessionContextFile = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', conversationId, 'hud_context.json');
       if (fs.existsSync(sessionContextFile)) {
          try {
            const targetDirs = JSON.parse(fs.readFileSync(sessionContextFile, 'utf8'));
            if (Array.isArray(targetDirs)) {
               for (const d of targetDirs) {
                 const p = path.join(cwd, d);
                 if (!activeWorkspaceRepos.includes(p)) activeWorkspaceRepos.push(p);
               }
            }
          } catch(err) {}
       }
    }

    try {
      if (fs.existsSync(gitCacheFile)) {
        const cacheRaw = fs.readFileSync(gitCacheFile, 'utf8');
        const cacheData = JSON.parse(cacheRaw);
        previousCacheBranches = cacheData.gitBranches || [];
        if (cacheData.gitStats) {
          gitStats = cacheData.gitStats;
        }
        // Use cache if it's less than 5 seconds old, cwd matches, and session matches
        if (cacheData.cwd === parsed.cwd && (!conversationId || cacheData.conversationId === conversationId) && (Date.now() - cacheData.timestamp) < 5000) {
          gitBranches = previousCacheBranches || [];
          useCache = true;
        }
      }
    } catch(e) {}

    if (!useCache) {
      try {
        const targetDir = parsed.cwd;
        if (targetDir) {
          // Check if current dir is a git repo
          try {
            cp.execSync('git rev-parse --is-inside-work-tree', { cwd: targetDir, stdio: 'ignore', timeout: 200 });
            // If it is, just use it
            const b = cp.execSync('git rev-parse --abbrev-ref HEAD', { cwd: targetDir, stdio: 'pipe', timeout: 200 }).toString().trim();
            const gitCommonDir = cp.execSync('git rev-parse --git-common-dir', { cwd: targetDir, stdio: 'pipe', timeout: 200 }).toString().trim();
            if (gitCommonDir) {
              const r = path.basename(path.dirname(path.resolve(targetDir, gitCommonDir)));
              gitBranches.push({ name: r, branch: b, path: path.resolve(targetDir) });
            }
          } catch (e) {
            // If not inside a git repo, use the activeWorkspaceRepos
            for (const p of activeWorkspaceRepos) {
              try {
                const b = cp.execSync('git rev-parse --abbrev-ref HEAD', { cwd: p, stdio: 'pipe', timeout: 200 }).toString().trim();
                const cDir = cp.execSync('git rev-parse --git-common-dir', { cwd: p, stdio: 'pipe', timeout: 200 }).toString().trim();
                const r = path.basename(path.dirname(path.resolve(p, cDir)));
                gitBranches.push({ name: r, branch: b, path: path.resolve(p) });
              } catch(err) {}
            }
          }
        }
      } catch (e) {
        gitBranches = previousCacheBranches || [];
      }

      // Write to cache safely
      try {
        fs.writeFileSync(gitCacheFile, JSON.stringify({
          cwd: parsed.cwd,
          conversationId,
          gitBranches,
          gitStats,
          timestamp: Date.now()
        }), { mode: 0o600 });
      } catch (e) {}
    }
    }
  }

  let looperMissions: {repo: string, epic: string, mission: string, status: string, iteration?: number | undefined, maxIterations?: number | undefined, reason?: string | undefined}[] = [];
  let looperEpics: {repo: string, epic: string, total: number, done: number}[] = [];
  if (cwd) {
    const sessionSuffix = conversationId ? `_${conversationId}` : '';
    const looperCacheFile = path.join(os.homedir(), '.gemini', `hud_looper${sessionSuffix}.cache`);
    let useLooperCache = false;
    let prevLooperCache: any[] | null = null;
    let prevEpicsCache: any[] | null = null;
    try {
      if (fs.existsSync(looperCacheFile)) {
        const cRaw = fs.readFileSync(looperCacheFile, 'utf8');
        const cData = JSON.parse(cRaw);
        prevLooperCache = cData.looperMissions || [];
        prevEpicsCache = cData.looperEpics || [];
        if (cData.cwd === cwd && (!conversationId || cData.conversationId === conversationId) && (Date.now() - cData.timestamp) < 5000) {
          looperMissions = prevLooperCache || [];
          looperEpics = prevEpicsCache || [];
          useLooperCache = true;
        }
      }
    } catch(e) {}

    if (!useLooperCache) {
      try {
        const repoRoots: string[] = [];
        const targetDir = parsed.cwd;

        if (activeWorkspaceRepos.length > 0) {
           for (const p of activeWorkspaceRepos) {
              if (!repoRoots.includes(p)) repoRoots.push(p);
           }
        } else if (targetDir) {
          try {
            const root = cp.execSync('git rev-parse --show-toplevel', { cwd: targetDir, stdio: 'pipe', timeout: 200 }).toString().trim();
            if (root && fs.existsSync(path.join(root, '.looper'))) {
              repoRoots.push(root);
            }
          } catch(e) {}

          if (repoRoots.length === 0 && fs.existsSync(path.join(targetDir, '.looper'))) {
            repoRoots.push(targetDir);
          }
        }

        for (const r of repoRoots) {
          const repoName = path.basename(r);
          const looperDir = path.join(r, '.looper', 'epics');
          if (fs.existsSync(looperDir)) {
            const epics = fs.readdirSync(looperDir, { withFileTypes: true });
            for (const ep of epics) {
              if (ep.isDirectory() && !ep.name.startsWith('.')) {
                const epicPath = path.join(looperDir, ep.name);
                const epicMdPath = path.join(epicPath, 'epic.md');
                if (fs.existsSync(epicMdPath)) {
                  try {
                    const content = fs.readFileSync(epicMdPath, 'utf8');
                    const totalMissions = (content.match(/^##\s+\[[A-Za-z0-9_-]+\]/gm) || []).length;
                    if (totalMissions > 0) {
                      const doneMissions = (content.match(/^-\s+\*\*Status\*\*:\s*DONE/gim) || []).length;
                      if (doneMissions < totalMissions) {
                        looperEpics.push({ repo: repoName, epic: ep.name, total: totalMissions, done: doneMissions });
                      }
                    }
                  } catch(e) {}
                }
                const files = fs.readdirSync(epicPath);
                for (const f of files) {
                  if (f.endsWith('_purpose.md')) {
                    const content = fs.readFileSync(path.join(epicPath, f), 'utf8');
                    const statusMatch = content.match(/^status:\s*([A-Z_]+)/m);
                    if (statusMatch && statusMatch[1] && statusMatch[1] !== 'DONE') {
                      const missionId = f.replace('_purpose.md', '');
                      const status = statusMatch[1];
                      
                      const maxMatch = content.match(/^max_iterations:\s*(\d+)/m);
                      const maxIterations = maxMatch && maxMatch[1] ? parseInt(maxMatch[1], 10) : 8;
                      
                      let iteration = 0;
                      let reason: string | undefined = undefined;
                      
                      const recordsPath = path.join(epicPath, 'records');
                      if (fs.existsSync(recordsPath)) {
                        try {
                          const recordFiles = fs.readdirSync(recordsPath).filter((rf: string) => rf.startsWith(missionId + '_') && rf.endsWith('_record_file.md'));
                          if (recordFiles.length > 0 && recordFiles[recordFiles.length - 1]) {
                            recordFiles.sort();
                            const lastRecordFile = recordFiles[recordFiles.length - 1]!;
                            const recordContent = fs.readFileSync(path.join(recordsPath, lastRecordFile), 'utf8');
                            iteration = (recordContent.match(/^## Iteration/gm) || []).length;
                            
                            if (status === 'BLOCKED' || status === 'FAILED') {
                               const verdictMatch = recordContent.match(/-\s+Verdict:\s*(.*)/i);
                               const validatorMatch = recordContent.match(/-\s+Validator:\s*(.*)/i);
                               if (verdictMatch && verdictMatch[1] && verdictMatch[1].toLowerCase().includes('blocked')) {
                                 const r = verdictMatch[1].match(/blocked\((.*?)\)/i);
                                 if (r && r[1]) reason = r[1].trim();
                               } else if (validatorMatch && validatorMatch[1] && validatorMatch[1].toLowerCase().includes('fail')) {
                                 let raw = validatorMatch[1].replace(/fail/i, '').trim();
                                 if (raw.startsWith('(')) raw = raw.substring(1);
                                 if (raw.endsWith(')')) raw = raw.substring(0, raw.length - 1);
                                 reason = raw.trim();
                               }
                               if (reason && reason.length > 30) reason = reason.substring(0, 27) + '...';
                            }
                          }
                        } catch(e) {}
                      }
                      
                      looperMissions.push({ repo: repoName, epic: ep.name, mission: missionId, status, iteration, maxIterations, reason });
                    }
                  } else if (f.endsWith('.json')) {
                    try {
                      const content = fs.readFileSync(path.join(epicPath, f), 'utf8');
                      const state = JSON.parse(content);
                      if (state.status && state.status !== 'DONE') {
                        const missionId = state.mission_id || f.replace('.json', '');
                        looperMissions.push({ repo: repoName, epic: ep.name, mission: missionId, status: state.status, iteration: state.iteration, maxIterations: state.max_iterations });
                      }
                    } catch(e) {}
                  }
                }
              }
            }
          }
        }
      } catch (e) {
        looperMissions = prevLooperCache || [];
        looperEpics = prevEpicsCache || [];
      }

      try {
        fs.writeFileSync(looperCacheFile, JSON.stringify({
          cwd,
          conversationId,
          looperMissions,
          looperEpics,
          timestamp: Date.now()
        }), { mode: 0o600 });
      } catch(e) {}
    }
  }

  let executionMode = typeof parsed.mode === 'string'
    ? parsed.mode
    : (typeof parsed.cycle_mode === 'string' && parsed.cycle_mode.trim() ? parsed.cycle_mode.trim() : 'request-review');
  if (!parsed.mode && !parsed.cycle_mode) {
    try {
      const settingsFile = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'settings.json');
      if (fs.existsSync(settingsFile)) {
        const settingsContent = fs.readFileSync(settingsFile, 'utf8');
        const settingsParsed = JSON.parse(settingsContent);
        if (settingsParsed && typeof settingsParsed.mode === 'string') {
          executionMode = settingsParsed.mode;
        }
      }
    } catch (e) {
      // Ignore errors and default to request-review
    }
  }
  
  const workspaceName = cwd ? path.basename(cwd) : 'Unknown Workspace';

  const artifactCount = typeof parsed.artifact_count === 'number' ? parsed.artifact_count : 0;
  
  const artifactList: string[] = [];
  if (conversationId) {
    const brainDir = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', conversationId);
    if (fs.existsSync(brainDir)) {
      try {
        const files = fs.readdirSync(brainDir, { withFileTypes: true });
        for (const f of files) {
          if (f.isFile() && f.name.endsWith('.md')) {
             artifactList.push(f.name);
          }
        }
      } catch(e) {}
    }
  }

  let effort = typeof parsed.effort === 'string' ? parsed.effort : (rawModelEffort || 'normal');
  const lModel = modelName.toLowerCase();
  if (lModel.includes('(max)')) effort = 'max';
  else if (lModel.includes('(xhigh)')) effort = 'xhigh';
  else if (lModel.includes('(epic)')) effort = 'epic';
  else if (lModel.includes('(high)')) effort = 'high';
  else if (lModel.includes('(medium)')) effort = 'medium';
  else if (lModel.includes('(normal)')) effort = 'normal';
  else if (lModel.includes('(low)')) effort = 'low';
  else if (lModel.includes('(none)')) effort = 'none';
  const defaultAgent = process.env.AGY_AGENT_NAME || process.env.AGENT_NAME || 'TARS';
  let agentName = defaultAgent;
  if (typeof parsed.agent === 'string' && parsed.agent.trim()) {
    agentName = parsed.agent;
  } else if (parsed.agent && typeof parsed.agent === 'object' && !Array.isArray(parsed.agent) && typeof parsed.agent.name === 'string' && parsed.agent.name.trim()) {
    agentName = parsed.agent.name.trim();
  }

  const toolInfoObj = (parsed.tool_info && typeof parsed.tool_info === 'object' && !Array.isArray(parsed.tool_info) && typeof parsed.tool_info.name === 'string') ? parsed.tool_info : undefined;

  let activeTool: ActiveToolInfo | undefined = undefined;
  if (toolInfoObj) {
    let summary = typeof toolInfoObj.summary === 'string' && toolInfoObj.summary.trim() ? toolInfoObj.summary.trim() : undefined;
    const query = typeof toolInfoObj.query === 'string' && toolInfoObj.query.trim() ? toolInfoObj.query.trim() : undefined;
    const action = typeof toolInfoObj.action === 'string' && toolInfoObj.action.trim() ? toolInfoObj.action.trim() : undefined;
    const taskId = (typeof toolInfoObj.taskId === 'string' && toolInfoObj.taskId.trim())
      ? toolInfoObj.taskId.trim()
      : ((typeof toolInfoObj.task_id === 'string' && toolInfoObj.task_id.trim()) ? toolInfoObj.task_id.trim() : undefined);

    if (!summary) {
      if (query) {
        summary = query;
      } else if (action) {
        summary = formatToolActionSummary(toolInfoObj.name || '', action, taskId);
      }
    } else if (query && !summary.includes(query)) {
      summary = `${summary}: ${query}`;
    }

    activeTool = {
      name: toolInfoObj.name,
      summary,
      status: typeof toolInfoObj.status === 'string' ? toolInfoObj.status : undefined,
      query,
      action
    };
  }

  const skillsSet = new Set<string>();
  if (activeTool && typeof activeTool.summary === 'string') {
    const skillMatch = activeTool.summary.match(/skills\/([a-zA-Z0-9_-]+)\/SKILL\.md/i);
    if (skillMatch && skillMatch[1]) {
      skillsSet.add(skillMatch[1]);
    }
  }

  const rawSubagents = Array.isArray(parsed.subagents) ? parsed.subagents : [];
  for (const sub of rawSubagents) {
    if (!sub || typeof sub !== 'object' || Array.isArray(sub)) continue;
    if (sub.status === 'completed') continue;
    const roleLower = (typeof sub.role === 'string' ? sub.role : '').toLowerCase();
    const nameLower = (typeof sub.name === 'string' ? sub.name : '').toLowerCase();
    
    if (roleLower.includes('tdd') || nameLower.includes('tdd')) skillsSet.add('tdd');
    if (roleLower.includes('cartographer') || roleLower.includes('mapper') || nameLower.includes('mapper')) skillsSet.add('mapper');
    if (roleLower.includes('looper') || roleLower.includes('mission worker') || nameLower.includes('looper')) skillsSet.add('looper');
    if (roleLower.includes('retro') || nameLower.includes('retro')) skillsSet.add('retro');
    if (roleLower.includes('epic planner') || roleLower.includes('planner')) skillsSet.add('epic-planner');
    if (roleLower.includes('epic runner') || roleLower.includes('runner')) skillsSet.add('epic-runner');
    if (roleLower.includes('hud-config') || roleLower.includes('hud config')) skillsSet.add('hud-config');
    if (roleLower.includes('swarm') || nameLower.includes('swarm')) skillsSet.add('swarm');
    
    if (typeof sub.role === 'string') {
      const roleMatch = sub.role.match(/skill:\s*([a-zA-Z0-9_-]+)/i);
      if (roleMatch && roleMatch[1]) skillsSet.add(roleMatch[1]);
    }
  }
  if (looperMissions.length > 0 || looperEpics.length > 0) {
    skillsSet.add('looper');
  }

  let swarmInfo: SwarmInfo | undefined = undefined;
  if (conversationId) {
    const candidateDirs = [
      path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', conversationId),
      ...(process.env.ANTIGRAVITY_APP_DATA_DIR ? [path.join(process.env.ANTIGRAVITY_APP_DATA_DIR, 'brain', conversationId)] : [])
    ];
    let brainDir = candidateDirs[0]!;
    for (const d of candidateDirs) {
      if (fs.existsSync(d)) {
        brainDir = d;
        break;
      }
    }
    const viewFile = path.join(brainDir, 'swarm_view', 'view.json');
    const planFile = path.join(brainDir, '.system_generated', 'swarm', 'plan.json');

    if (fs.existsSync(viewFile)) {
      try {
        const raw = fs.readFileSync(viewFile, 'utf8');
        const viewData = JSON.parse(raw);
        if (viewData && typeof viewData === 'object') {
          const workstreams = Array.isArray(viewData.workstreams) ? viewData.workstreams : [];
          let doneTasks = 0;
          let activeTasks = 0;
          let blockedTasks = 0;
          let failedTasks = 0;
          for (const w of workstreams) {
            const st = typeof w?.state === 'string' ? w.state.toLowerCase() : '';
            if (st === 'done') doneTasks++;
            else if (st === 'blocked') blockedTasks++;
            else if (st === 'failed') failedTasks++;
            else activeTasks++;
          }
          swarmInfo = {
            goalTitle: typeof viewData.goal?.title === 'string' ? viewData.goal.title : undefined,
            totalTasks: workstreams.length,
            doneTasks,
            activeTasks,
            blockedTasks,
            failedTasks,
            threadsCount: Array.isArray(viewData.threads) ? viewData.threads.length : 0
          };
          skillsSet.add('swarm');
        }
      } catch (e) {}
    } else if (fs.existsSync(planFile)) {
      try {
        const raw = fs.readFileSync(planFile, 'utf8');
        const planData = JSON.parse(raw);
        if (planData && typeof planData === 'object') {
          const tasksObj = (planData.tasks && typeof planData.tasks === 'object' && !Array.isArray(planData.tasks)) ? planData.tasks : {};
          const totalTasks = Object.keys(tasksObj).length;
          swarmInfo = {
            goalTitle: typeof planData.goal?.title === 'string' ? planData.goal.title : undefined,
            totalTasks,
            doneTasks: 0,
            activeTasks: totalTasks,
            blockedTasks: 0,
            failedTasks: 0,
            threadsCount: Array.isArray(planData.threads) ? planData.threads.length : 0
          };
          skillsSet.add('swarm');
        }
      } catch (e) {}
    }
  }

  const activeSkills = Array.from(skillsSet);

  const parsedSubagents: SubagentInfo[] = [];
  for (const s of rawSubagents) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) continue;
    if (s.status === 'completed') continue;
    const rawTotalUsd = (s as any).total_usd;
    const totalUsd = typeof rawTotalUsd === 'number' && !isNaN(rawTotalUsd) && rawTotalUsd >= 0 ? rawTotalUsd : undefined;
    parsedSubagents.push({
      name: typeof s.name === 'string' ? s.name : 'Unknown Subagent',
      role: typeof s.role === 'string' ? s.role : 'Worker',
      model: typeof s.model === 'string' && s.model.trim() ? s.model.trim() : undefined,
      status: typeof s.status === 'string' ? s.status : 'working',
      depth: typeof s.depth === 'number' && s.depth >= 0 ? s.depth : 0,
      conversationId: typeof s.conversation_id === 'string' ? s.conversation_id : undefined,
      logUri: typeof s.log_uri === 'string' ? s.log_uri : undefined,
      totalUsd
    });
  }

  let resolvedTranscriptPath = typeof parsed.transcript_path === 'string' ? parsed.transcript_path : undefined;
  if (resolvedTranscriptPath) {
    if (!fs.existsSync(resolvedTranscriptPath)) {
      const normalized = resolvedTranscriptPath.replace('/.gemini/antigravity/', '/.gemini/antigravity-cli/');
      if (fs.existsSync(normalized)) {
        resolvedTranscriptPath = normalized;
      }
    }
  }

  if (!resolvedTranscriptPath && conversationId) {
    const candidate1 = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', conversationId, '.system_generated', 'logs', 'transcript.jsonl');
    const candidate2 = path.join(os.homedir(), '.gemini', 'antigravity', 'brain', conversationId, '.system_generated', 'logs', 'transcript.jsonl');
    if (fs.existsSync(candidate1)) {
      resolvedTranscriptPath = candidate1;
    } else if (fs.existsSync(candidate2)) {
      resolvedTranscriptPath = candidate2;
    }
  }

  let stepCount = 0;
  if (typeof parsed.step_count === 'number') {
    stepCount = parsed.step_count;
  } else if (typeof parsed.step_index === 'number') {
    stepCount = parsed.step_index;
  } else if (resolvedTranscriptPath && fs.existsSync(resolvedTranscriptPath)) {
    stepCount = countTranscriptSteps(resolvedTranscriptPath);
  }

  const envMaxSteps = process.env.AGY_MAX_STEPS ? parseInt(process.env.AGY_MAX_STEPS, 10) : undefined;
  const envMaxCtx = process.env.AGY_MAX_CONTEXT_TOKENS ? parseInt(process.env.AGY_MAX_CONTEXT_TOKENS, 10) : undefined;

  const maxSteps = (envMaxSteps && !isNaN(envMaxSteps)) ? envMaxSteps : (typeof parsed.max_steps === 'number' ? parsed.max_steps : 20);
  const maxContextTokens = (envMaxCtx && !isNaN(envMaxCtx)) ? envMaxCtx : (typeof parsed.max_context_tokens === 'number' ? parsed.max_context_tokens : 0);

  const rawTotalTokens = parsed.context_window?.total_input_tokens;
  const totalInputTokens = typeof rawTotalTokens === 'number' && rawTotalTokens > 0 ? rawTotalTokens : 0;

  const rawUsedPct = parsed.context_window?.used_percentage;
  const contextUsage = typeof rawUsedPct === 'number' && !isNaN(rawUsedPct) ? Math.max(0, Math.min(100, Math.round(rawUsedPct))) : 0;

  const rawCacheTokens = parsed.context_window?.current_usage?.cache_read_input_tokens;
  const cacheTokens = typeof rawCacheTokens === 'number' && rawCacheTokens > 0 ? rawCacheTokens : 0;

  const rawOutputTokens = parsed.context_window?.total_output_tokens;
  const totalOutputTokens = typeof rawOutputTokens === 'number' && rawOutputTokens > 0 ? rawOutputTokens : undefined;

  const rawCacheCreationTokens = parsed.context_window?.current_usage?.cache_creation_input_tokens;
  const cacheCreationTokens = typeof rawCacheCreationTokens === 'number' && rawCacheCreationTokens > 0 ? rawCacheCreationTokens : undefined;

  const rawRemainingPct = parsed.context_window?.remaining_percentage;
  const remainingContextPercentage = typeof rawRemainingPct === 'number' && !isNaN(rawRemainingPct)
    ? Math.max(0, Math.min(100, Math.round(rawRemainingPct)))
    : undefined;

  const workspaceCurrentDir = (parsed.workspace && typeof parsed.workspace === 'object' && !Array.isArray(parsed.workspace) && typeof parsed.workspace.current_dir === 'string' && parsed.workspace.current_dir.trim())
    ? parsed.workspace.current_dir.trim()
    : undefined;

  const product = typeof parsed.product === 'string' && parsed.product.trim() ? parsed.product.trim() : undefined;
  const memory = typeof parsed.memory === 'string' && parsed.memory.trim()
    ? parsed.memory.replace(/[\r\n\t]+/g, ' ').trim()
    : undefined;

  let bankedResets: BankedResetsInfo | undefined = undefined;
  if (parsed.banked_resets && typeof parsed.banked_resets === 'object' && !Array.isArray(parsed.banked_resets)) {
    const br = parsed.banked_resets;
    const hasTotal = typeof br.total_remaining === 'number' && !isNaN(br.total_remaining);
    const hasClaimable = typeof br.claimable_count === 'number' && !isNaN(br.claimable_count);
    if (hasTotal || hasClaimable) {
      bankedResets = {
        totalRemaining: hasTotal ? Math.max(0, br.total_remaining!) : 0,
        claimableCount: hasClaimable ? Math.max(0, br.claimable_count!) : 0,
        soonestExpireTime: typeof br.soonest_expire_time === 'string' && br.soonest_expire_time.trim()
          ? br.soonest_expire_time.trim()
          : undefined
      };
    }
  }

  const rawCtxSize = parsed.context_window?.context_window_size;
  const contextWindowSize = (typeof rawCtxSize === 'number' && rawCtxSize > 0) ? rawCtxSize : ((typeof parsed.max_context_tokens === 'number' && parsed.max_context_tokens > 0) ? parsed.max_context_tokens : 1048576);

  const isSandboxed = !!(parsed.sandbox && typeof parsed.sandbox === 'object' && !Array.isArray(parsed.sandbox) && parsed.sandbox.enabled);
  const allowNetwork = (parsed.sandbox && typeof parsed.sandbox === 'object' && !Array.isArray(parsed.sandbox) && typeof parsed.sandbox.allow_network === 'boolean') ? parsed.sandbox.allow_network : undefined;

  const customBlocks: Record<string, string> = {};
  const hudConfigFile = path.join(os.homedir(), '.gemini', 'hud_config.json');
  if (fs.existsSync(hudConfigFile)) {
    try {
      const configRaw = fs.readFileSync(hudConfigFile, 'utf8');
      const configParsed = JSON.parse(configRaw);
      const customBlocksConfig: Record<string, { title?: string; command: string; intervalMs?: number }> = {};
      
      if (configParsed && typeof configParsed === 'object' && !Array.isArray(configParsed)) {
        if (configParsed.customBlocks && typeof configParsed.customBlocks === 'object' && !Array.isArray(configParsed.customBlocks)) {
          Object.assign(customBlocksConfig, configParsed.customBlocks);
        }
        for (const [k, v] of Object.entries(configParsed)) {
          if (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as any).command === 'string' && k !== 'customBlocks' && k !== 'budget' && k !== 'breakpoints' && k !== 'layouts') {
            customBlocksConfig[k] = v as any;
          }
        }
      }

      for (const [blockKey, blockDef] of Object.entries(customBlocksConfig)) {
        if (!isSafeIdentifier(blockKey)) continue;
        if (!blockDef || typeof blockDef !== 'object' || typeof blockDef.command !== 'string') continue;
        const cacheFile = path.join(os.homedir(), '.gemini', `hud_custom_${blockKey}.cache`);
        const metaFile = path.join(os.homedir(), '.gemini', `hud_custom_${blockKey}.meta`);
        
        if (fs.existsSync(cacheFile)) {
          try {
            customBlocks[blockKey] = fs.readFileSync(cacheFile, 'utf8').trim();
          } catch (e) {}
        }

        const intervalMs = typeof blockDef.intervalMs === 'number' && blockDef.intervalMs > 0 ? blockDef.intervalMs : 5000;
        let isStale = true;
        try {
          if (fs.existsSync(metaFile)) {
            const metaStat = fs.statSync(metaFile);
            if (Date.now() - metaStat.mtimeMs < intervalMs) {
              isStale = false;
            }
          }
        } catch (e) {}

        if (isStale) {
          try {
            if (!fs.existsSync(path.dirname(metaFile))) {
              fs.mkdirSync(path.dirname(metaFile), { recursive: true });
            }
            fs.writeFileSync(metaFile, JSON.stringify({ timestamp: Date.now() }), { mode: 0o600 });
            const cacheTmp = `${cacheFile}.tmp`;
            fs.writeFileSync(cacheTmp, '', { mode: 0o600 });
            const cmd = `(${blockDef.command}) > "${cacheTmp}" 2>/dev/null && mv "${cacheTmp}" "${cacheFile}"`;
            const subprocess = cp.spawn(cmd, {
              shell: true,
              cwd: parsed.cwd || process.cwd(),
              detached: true,
              stdio: 'ignore'
            });
            subprocess.unref();
          } catch (e) {}
        }
      }
    } catch (e) {}
  }

  // 1. Tool Elapsed Timer persistence
  let toolElapsedSeconds = 0;
  if (conversationId) {
    const toolCacheFile = path.join(os.homedir(), '.gemini', `hud_tool_${conversationId}.json`);
    if (activeTool && activeTool.name) {
      try {
        const now = Date.now();
        if (fs.existsSync(toolCacheFile)) {
          const cachedState = JSON.parse(fs.readFileSync(toolCacheFile, 'utf8'));
          if (cachedState.toolName === activeTool.name && cachedState.action === activeTool.action && cachedState.query === activeTool.query) {
            toolElapsedSeconds = Math.max(0, Math.round((now - cachedState.startedAt) / 1000));
          } else {
            fs.writeFileSync(toolCacheFile, JSON.stringify({
              toolName: activeTool.name,
              action: activeTool.action,
              query: activeTool.query,
              startedAt: now
            }), { mode: 0o600 });
          }
        } else {
          fs.writeFileSync(toolCacheFile, JSON.stringify({
            toolName: activeTool.name,
            action: activeTool.action,
            query: activeTool.query,
            startedAt: now
          }), { mode: 0o600 });
        }
      } catch (e) {}
    } else {
      if (fs.existsSync(toolCacheFile)) {
        try { fs.unlinkSync(toolCacheFile); } catch (e) {}
      }
    }
  }

  // 2. MCP Server Configuration Reader
  let mcpServers: string[] | undefined = undefined;
  let mcpConfigPath: string | undefined = undefined;
  const mcpFile = path.join(os.homedir(), '.gemini', 'config', 'mcp_config.json');
  if (fs.existsSync(mcpFile)) {
    mcpConfigPath = mcpFile;
    try {
      const mcpContent = fs.readFileSync(mcpFile, 'utf8');
      const mcpParsed = JSON.parse(mcpContent);
      if (mcpParsed && mcpParsed.mcpServers && typeof mcpParsed.mcpServers === 'object' && !Array.isArray(mcpParsed.mcpServers)) {
        mcpServers = Object.keys(mcpParsed.mcpServers);
      }
    } catch (e) {}
  }

  // 3. Active Rules Discovery (Hierarchical .agents/rules, ancestor traversal, and global)
  let activeRules: ActiveRuleInfo[] = [];
  const sessionRulesSuffix = conversationId ? `_${conversationId}` : '';
  const rulesCacheFile = path.join(os.homedir(), '.gemini', `hud_rules${sessionRulesSuffix}.cache`);
  let useRulesCache = false;

  try {
    if (fs.existsSync(rulesCacheFile)) {
      const cRaw = fs.readFileSync(rulesCacheFile, 'utf8');
      const cData = JSON.parse(cRaw);
      if (cData.cwd === cwd && (Date.now() - cData.timestamp) < 5000) {
        activeRules = cData.activeRules || [];
        useRulesCache = true;
      }
    }
  } catch (e) {}

  if (!useRulesCache) {
    const checkedRuleFiles = new Set<string>();

    const registerRuleFile = (filePath: string, name: string, scope: 'project' | 'workspace' | 'global') => {
      if (!fs.existsSync(filePath) || checkedRuleFiles.has(filePath)) return;
      checkedRuleFiles.add(filePath);
      const deprecated = findDeprecatedUnsandboxedRules(filePath);
      activeRules.push({
        name,
        path: filePath,
        scope,
        hasDeprecatedRules: deprecated.length > 0 ? true : undefined,
        deprecatedRules: deprecated.length > 0 ? deprecated : undefined
      });
    };

    if (cwd) {
      let currentScanDir = path.resolve(cwd);
      const rootBoundary = path.parse(currentScanDir).root;
      let gitRootDir: string | null = null;
      try {
        gitRootDir = cp.execSync('git rev-parse --show-toplevel', { cwd, stdio: 'pipe', timeout: 200 }).toString().trim();
      } catch (e) {}

      while (currentScanDir && currentScanDir !== rootBoundary) {
        const isCwd = currentScanDir === path.resolve(cwd);
        const scope: 'project' | 'workspace' = isCwd ? 'project' : 'workspace';

        for (const fname of ['AGENTS.md', 'GEMINI.md', 'CLAUDE.md']) {
          const filePath = path.join(currentScanDir, fname);
          registerRuleFile(filePath, fname, scope);
        }

        for (const dotAgentDirName of ['.agents', '.agent']) {
          const rulesSubDir = path.join(currentScanDir, dotAgentDirName, 'rules');
          if (fs.existsSync(rulesSubDir)) {
            try {
              const rFiles = fs.readdirSync(rulesSubDir);
              for (const rf of rFiles) {
                if (rf.endsWith('.md')) {
                  const fullRulePath = path.join(rulesSubDir, rf);
                  registerRuleFile(fullRulePath, rf, scope);
                }
              }
            } catch (e) {}
          }
        }

        const configCandidates = [
          path.join(currentScanDir, '.gemini', 'settings.json'),
          path.join(currentScanDir, '.gemini', 'permissions.json'),
          path.join(currentScanDir, '.agents', 'settings.json')
        ];
        for (const cfg of configCandidates) {
          if (fs.existsSync(cfg)) {
            const deprecated = findDeprecatedUnsandboxedRules(cfg);
            if (deprecated.length > 0) {
              registerRuleFile(cfg, path.basename(cfg), scope);
            }
          }
        }

        if (gitRootDir && currentScanDir === path.resolve(gitRootDir)) {
          break;
        }
        const parentDir = path.dirname(currentScanDir);
        if (parentDir === currentScanDir) break;
        currentScanDir = parentDir;
      }
    }

    const globalAgents = path.join(os.homedir(), '.gemini', 'AGENTS.md');
    registerRuleFile(globalAgents, 'AGENTS.md', 'global');

    const globalGemini = path.join(os.homedir(), '.gemini', 'GEMINI.md');
    registerRuleFile(globalGemini, 'GEMINI.md', 'global');

    const globalRuleDirs = [
      path.join(os.homedir(), '.gemini', 'config', 'rules'),
      path.join(os.homedir(), '.gemini', 'rules'),
      path.join(os.homedir(), '.agents', 'rules'),
      path.join(os.homedir(), '.agent', 'rules')
    ];

    for (const gDir of globalRuleDirs) {
      if (fs.existsSync(gDir)) {
        try {
          const gFiles = fs.readdirSync(gDir);
          for (const gf of gFiles) {
            if (gf.endsWith('.md')) {
              const fullPath = path.join(gDir, gf);
              registerRuleFile(fullPath, gf, 'global');
            }
          }
        } catch (e) {}
      }
    }

    const globalConfigCandidates = [
      path.join(os.homedir(), '.gemini', 'settings.json'),
      path.join(os.homedir(), '.gemini', 'permissions.json'),
      path.join(os.homedir(), '.agents', 'settings.json')
    ];
    for (const gcfg of globalConfigCandidates) {
      if (fs.existsSync(gcfg)) {
        const deprecated = findDeprecatedUnsandboxedRules(gcfg);
        if (deprecated.length > 0) {
          registerRuleFile(gcfg, path.basename(gcfg), 'global');
        }
      }
    }

    try {
      fs.writeFileSync(rulesCacheFile, JSON.stringify({
        cwd,
        activeRules,
        timestamp: Date.now()
      }), { mode: 0o600 });
    } catch (e) {}
  }

  // 4. Active Plugins Discovery
  let activePlugins: string[] | undefined = undefined;
  const pluginsDir = path.join(os.homedir(), '.gemini', 'config', 'plugins');
  if (fs.existsSync(pluginsDir)) {
    try {
      const entries = fs.readdirSync(pluginsDir, { withFileTypes: true });
      const names = entries.filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name);
      if (names.length > 0) activePlugins = names;
    } catch (e) {}
  }

  // 5. Session Elapsed Seconds
  let sessionElapsedSeconds: number | undefined = undefined;
  if (resolvedTranscriptPath && fs.existsSync(resolvedTranscriptPath)) {
    try {
      const stat = fs.statSync(resolvedTranscriptPath);
      const birthtime = stat.birthtimeMs || stat.ctimeMs || stat.mtimeMs;
      if (birthtime > 0) {
        sessionElapsedSeconds = Math.max(0, Math.round((Date.now() - birthtime) / 1000));
      }
    } catch (e) {}
  }

  // 6. Running Cost Telemetry (agy 1.1.21+)
  let costInfo: CostInfo | undefined = undefined;
  if (parsed.cost !== undefined) {
    if (typeof parsed.cost === 'number' && !isNaN(parsed.cost) && parsed.cost >= 0) {
      costInfo = {
        totalUsd: parsed.cost,
        subagentUsd: undefined,
        estimated: undefined
      };
    } else if (parsed.cost && typeof parsed.cost === 'object' && !Array.isArray(parsed.cost)) {
      const costObj = parsed.cost as Record<string, any>;
      const rawTotal = typeof costObj.total_usd === 'number' ? costObj.total_usd : (typeof costObj.total === 'number' ? costObj.total : (typeof costObj.cost === 'number' ? costObj.cost : 0));
      const totalUsd = !isNaN(rawTotal) && rawTotal >= 0 ? rawTotal : 0;
      const subagentUsd = typeof costObj.subagent_usd === 'number' && !isNaN(costObj.subagent_usd) && costObj.subagent_usd >= 0 ? costObj.subagent_usd : undefined;
      const estimated = typeof costObj.estimated === 'boolean' ? costObj.estimated : undefined;
      if (totalUsd > 0 || subagentUsd !== undefined || estimated !== undefined) {
        costInfo = {
          totalUsd,
          subagentUsd,
          estimated
        };
      }
    }
  } else if (typeof parsed.total_usd === 'number' && !isNaN(parsed.total_usd) && parsed.total_usd >= 0) {
    costInfo = {
      totalUsd: parsed.total_usd,
      subagentUsd: undefined,
      estimated: undefined
    };
  } else if (typeof parsed.session_cost === 'number' && !isNaN(parsed.session_cost) && parsed.session_cost >= 0) {
    costInfo = {
      totalUsd: parsed.session_cost,
      subagentUsd: undefined,
      estimated: undefined
    };
  }

  // 7. Experimental Voice & Audio Dictation Telemetry (agy 1.1.21+)
  let voiceInfo: VoiceInfo | undefined = undefined;
  if (parsed.voice !== undefined) {
    if (typeof parsed.voice === 'boolean') {
      if (parsed.voice) {
        voiceInfo = {
          enabled: true,
          isRecording: false,
          status: 'ready',
          keybinding: 'F5'
        };
      }
    } else if (typeof parsed.voice === 'string') {
      const st = parsed.voice.toLowerCase();
      voiceInfo = {
        enabled: st !== 'disabled' && st !== 'off',
        isRecording: st === 'recording' || st === 'rec',
        status: (st === 'recording' || st === 'rec') ? 'recording' : (st === 'serving' ? 'serving' : (st === 'limit' ? 'limit' : 'ready')),
        keybinding: 'F5'
      };
    } else if (parsed.voice && typeof parsed.voice === 'object' && !Array.isArray(parsed.voice)) {
      const vObj = parsed.voice as Record<string, any>;
      const isRec = !!vObj.is_recording || !!vObj.recording || vObj.status === 'recording' || vObj.state === 'recording';
      const statusStr = typeof vObj.status === 'string' ? vObj.status.toLowerCase() : (typeof vObj.state === 'string' ? vObj.state.toLowerCase() : (isRec ? 'recording' : 'ready'));
      voiceInfo = {
        enabled: vObj.enabled !== false,
        isRecording: isRec,
        status: isRec ? 'recording' : (statusStr === 'serving' ? 'serving' : (statusStr === 'limit' ? 'limit' : 'ready')),
        addr: typeof vObj.addr === 'string' ? vObj.addr : undefined,
        keybinding: typeof vObj.keybinding === 'string' ? vObj.keybinding : 'F5'
      };
    }
  } else if (parsed.is_recording || parsed.audio_state === 'recording') {
    voiceInfo = {
      enabled: true,
      isRecording: true,
      status: 'recording',
      keybinding: 'F5'
    };
  } else if (parsed.mic_serve && typeof parsed.mic_serve === 'object') {
    voiceInfo = {
      enabled: true,
      isRecording: false,
      status: 'serving',
      addr: typeof (parsed.mic_serve as any).addr === 'string' ? (parsed.mic_serve as any).addr : '127.0.0.1:4713',
      keybinding: 'F5'
    };
  } else if (process.env.AGY_VOICE_STATE) {
    const envSt = process.env.AGY_VOICE_STATE.toLowerCase();
    voiceInfo = {
      enabled: true,
      isRecording: envSt === 'recording' || envSt === 'rec',
      status: (envSt === 'recording' || envSt === 'rec') ? 'recording' : (envSt === 'serving' ? 'serving' : (envSt === 'limit' ? 'limit' : 'ready')),
      addr: process.env.AGY_MIC_SERVE_ADDR,
      keybinding: 'F5'
    };
  } else if (process.env.AGY_VOICE_ENABLED === '1' || process.env.AGY_VOICE_ENABLED === 'true') {
    voiceInfo = {
      enabled: true,
      isRecording: false,
      status: 'ready',
      keybinding: 'F5'
    };
  }

  // Defensive local state cache probe (~/.gemini/hud_voice_state.cache)
  if (!voiceInfo) {
    const voiceCacheFile = path.join(os.homedir(), '.gemini', 'hud_voice_state.cache');
    if (fs.existsSync(voiceCacheFile)) {
      try {
        const raw = fs.readFileSync(voiceCacheFile, 'utf8').trim();
        if (raw) {
          const vData = JSON.parse(raw);
          if (vData && typeof vData === 'object') {
            voiceInfo = {
              enabled: vData.enabled !== false,
              isRecording: !!vData.isRecording || !!vData.recording || vData.status === 'recording',
              status: vData.status || (vData.isRecording ? 'recording' : 'ready'),
              addr: vData.addr,
              keybinding: vData.keybinding || 'F5'
            };
          }
        }
      } catch (e) {}
    }
  }

  const toolConfirmationPending = typeof parsed.tool_confirmation_pending === 'boolean' ? parsed.tool_confirmation_pending : undefined;
  const pendingInputCount = typeof parsed.pending_input_count === 'number' ? parsed.pending_input_count : undefined;
  const cycleMode = typeof parsed.cycle_mode === 'string' ? parsed.cycle_mode : undefined;
  const rawFocusedArm = parsed.battle && typeof parsed.battle === 'object' && !Array.isArray(parsed.battle)
    ? parsed.battle.focused_arm
    : undefined;
  const normalizedFocusedArm = typeof rawFocusedArm === 'string' && rawFocusedArm.trim()
    ? rawFocusedArm
    : (typeof rawFocusedArm === 'number' && !isNaN(rawFocusedArm) ? String(rawFocusedArm) : undefined);
  const battle = (parsed.battle && typeof parsed.battle === 'object' && !Array.isArray(parsed.battle) && typeof parsed.battle.status === 'string')
    ? {
        status: parsed.battle.status,
        focused_arm: normalizedFocusedArm
      }
    : undefined;

  return {
    agentState: (typeof parsed.agent_state === 'string' ? parsed.agent_state : 'UNKNOWN').toUpperCase(),
    contextUsage,
    totalInputTokens,
    cacheTokens,
    exceeds200k: !!parsed.exceeds_200k_tokens,
    quotaWeekly: qWeeklyObj.percent,
    quotaWeeklyResetSeconds: qWeeklyObj.resetSeconds,
    quota5h: q5hObj.percent,
    quota5hResetSeconds: q5hObj.resetSeconds,
    quotaType: isGemini ? 'Gemini' : '3rd-Party',
    subagents: parsedSubagents,
    activeTool,
    activeSkills,
    taskCount: typeof parsed.task_count === 'number' && parsed.task_count > 0 ? parsed.task_count : 0,
    sessionName: sessName,
    model: modelName,
    workspace: workspaceName,
    isSandboxed,
    version: typeof parsed.version === 'string' ? parsed.version : 'unknown',
    email: typeof parsed.email === 'string' ? parsed.email : 'unknown',
    planTier: typeof parsed.plan_tier === 'string' ? parsed.plan_tier : (hasApiKeyIndicator ? 'API Key' : 'Unknown Tier'),
    terminalWidth: termWidth,
    skipPermissions: process.env.AGY_SKIP_PERMISSIONS === 'true' || !!parsed.dangerously_skip_permissions || !!parsed.skip_permissions,
    gitBranches,
    artifactCount,
    conversationId,
    conversationTitle,
    artifacts: artifactList,
    looperMissions,
    looperEpics,
    stepCount,
    maxSteps,
    maxContextTokens,
    contextWindowSize,
    executionMode,
    transcriptPath: resolvedTranscriptPath,
    effort,
    agentName,
    editorMode: typeof parsed.editor_mode === 'string' ? parsed.editor_mode : (typeof parsed.vim?.mode === 'string' ? parsed.vim.mode : undefined),
    credits: (parsed.credits && typeof parsed.credits === 'object' && !Array.isArray(parsed.credits) && typeof parsed.credits.balance === 'number') ? parsed.credits.balance : undefined,
    isApiKey,
    customBlocks,
    mcpServers,
    mcpConfigPath,
    activeRules: activeRules.length > 0 ? activeRules : undefined,
    deprecatedRulesCount: (() => {
      const count = activeRules.reduce((sum, r) => sum + (r.deprecatedRules?.length || 0), 0);
      return count > 0 ? count : undefined;
    })(),
    activePlugins,
    sessionElapsedSeconds,
    toolElapsedSeconds,
    gitStats,
    cost: costInfo,
    voice: voiceInfo,
    toolConfirmationPending,
    tool_confirmation_pending: toolConfirmationPending,
    pendingInputCount,
    pending_input_count: pendingInputCount,
    cycleMode,
    cycle_mode: cycleMode,
    battle,
    swarm: swarmInfo,
    modelId: rawModelId,
    modelEffort: rawModelEffort,
    vcsClient,
    vcsType,
    allowNetwork,
    quotaWeeklyRemainingAmount: qWeeklyObj.remainingAmount,
    quotaWeeklyDisabled: qWeeklyObj.disabled,
    quota5hRemainingAmount: q5hObj.remainingAmount,
    quota5hDisabled: q5hObj.disabled,
    product,
    bankedResets,
    totalOutputTokens,
    cacheCreationTokens,
    remainingContextPercentage,
    workspaceCurrentDir,
    memory
  };
}
