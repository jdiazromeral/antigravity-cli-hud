import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Readable } from 'stream';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { parseStream, formatToolActionSummary, type AntigravityPayload } from './parser.js';

const mockHome = path.join(os.tmpdir(), `tmp-dir-${Math.random().toString(36).substring(2)}`);

vi.mock('os', async (importOriginal) => {
  const actual = await importOriginal<typeof import('os')>();
  return {
    ...actual,
    homedir: () => mockHome,
  };
});

describe('parseStream', () => {
  it('should parse valid JSON payload and extract metrics', async () => {
    const payload: AntigravityPayload = {
      agent_state: 'Thinking',
      context_window: {
        total_input_tokens: 45000,
        used_percentage: 45,
        current_usage: {
          cache_read_input_tokens: 12000
        }
      },
      quota: {
        '3p-weekly': { remaining_fraction: 0.67, reset_in_seconds: 62917 },
        '3p-5h': { remaining_fraction: 1.0, reset_in_seconds: 17758 }
      },
      task_count: 2,
      session_id: '123',
      model: { display_name: 'Other Model' },
      cwd: '/path/to/project_dir',
      sandbox: { enabled: false },
      version: '1.0.8',
      email: 'user@example.com',
      plan_tier: 'Pro',
      terminal_width: 105,
      transcript_path: '/path/to/my/transcript.txt',
      effort: 'high',
      mode: 'plan',
      agent: 'MyCustomAgent',
      editor_mode: "I",
      credits: { balance: 1250 }
    };

    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);

    expect(result).toEqual({
      agentState: 'THINKING',
      contextUsage: 45,
      totalInputTokens: 45000,
      cacheTokens: 12000,
      contextWindowSize: 1048576,
      exceeds200k: false,
      quotaWeekly: 33, // Math.round((1 - 0.67) * 100)
      quotaWeeklyResetSeconds: 62917,
      quota5h: 0, // Math.round((1 - 1.0) * 100)
      quota5hResetSeconds: 17758,
      quotaType: '3rd-Party',
      subagents: [],
      activeTool: undefined,
      activeSkills: [],
      taskCount: 2,
      sessionName: '123',
      model: 'Other Model',
      workspace: 'project_dir',
      isSandboxed: false,
      version: '1.0.8',
      email: 'user@example.com',
      planTier: 'Pro',
      terminalWidth: 105,
      skipPermissions: false,
      gitBranches: [],
      artifactCount: 0,
      artifacts: [],
      conversationId: '123',
      looperMissions: [],
      looperEpics: [],
      stepCount: 0,
      maxSteps: 20,
      maxContextTokens: 0,
      executionMode: 'plan',
      transcriptPath: '/path/to/my/transcript.txt',
      effort: 'high',
      agentName: 'MyCustomAgent',
      editorMode: 'I',
      credits: 1250,
      isApiKey: false,
      customBlocks: {},
      mcpServers: undefined,
      mcpConfigPath: undefined,
      activeRules: undefined,
      activePlugins: undefined,
      sessionElapsedSeconds: undefined,
      toolElapsedSeconds: 0,
      gitStats: undefined
    });
  });

  it('should parse subagents depth correctly', async () => {
    const payload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      subagents: [
        { name: 'parent', role: 'Manager', status: 'working', depth: 0, conversation_id: 'sub-123456', log_uri: '/path/to/log.txt' },
        { name: 'child', role: 'Worker', status: 'working', depth: 1 }
      ]
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.subagents).toEqual([
      { name: 'parent', role: 'Manager', status: 'working', depth: 0, conversationId: 'sub-123456', logUri: '/path/to/log.txt' },
      { name: 'child', role: 'Worker', status: 'working', depth: 1, conversationId: undefined, logUri: undefined }
    ]);
  });

  it('should parse tool_info correctly when present', async () => {
    const payload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'run_command', summary: 'git status', status: 'running' }
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.activeTool).toEqual({
      name: 'run_command',
      summary: 'git status',
      status: 'running',
      query: undefined,
      action: undefined
    });
  });

  it('should parse progressive search_web query when query field is present', async () => {
    const payload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'search_web', query: 'vitest mock os.homedir', status: 'running' }
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.activeTool).toEqual({
      name: 'search_web',
      summary: 'vitest mock os.homedir',
      status: 'running',
      query: 'vitest mock os.homedir',
      action: undefined
    });
  });

  it('should combine summary and query for search_web when both are present', async () => {
    const payload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'search_web', summary: 'Searching the web', query: 'antigravity cli 1.1.13', status: 'running' }
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.activeTool).toEqual({
      name: 'search_web',
      summary: 'Searching the web: antigravity cli 1.1.13',
      status: 'running',
      query: 'antigravity cli 1.1.13',
      action: undefined
    });
  });

  it('should synthesize summaries for task actions (kill, status, list, send_input)', async () => {
    const killPayload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_task', action: 'kill', taskId: 'task-123', status: 'running' }
    };
    let result = await parseStream(Readable.from([JSON.stringify(killPayload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_task',
      summary: 'Killed task task-123',
      status: 'running',
      query: undefined,
      action: 'kill'
    });

    const checkPayload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_task', action: 'status', task_id: 'task-456', status: 'running' }
    };
    result = await parseStream(Readable.from([JSON.stringify(checkPayload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_task',
      summary: 'Checked task task-456',
      status: 'running',
      query: undefined,
      action: 'status'
    });

    const listPayload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_task', action: 'list', status: 'running' }
    };
    result = await parseStream(Readable.from([JSON.stringify(listPayload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_task',
      summary: 'Listed tasks',
      status: 'running',
      query: undefined,
      action: 'list'
    });

    const sendPayload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_task', action: 'send_input', taskId: 'task-789', status: 'running' }
    };
    result = await parseStream(Readable.from([JSON.stringify(sendPayload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_task',
      summary: 'Sent input to task task-789',
      status: 'running',
      query: undefined,
      action: 'send_input'
    });

    const killAllTasksPayload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_task', action: 'kill_all', status: 'running' }
    };
    result = await parseStream(Readable.from([JSON.stringify(killAllTasksPayload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_task',
      summary: 'Killed all tasks',
      status: 'running',
      query: undefined,
      action: 'kill_all'
    });

    const subagentsListPayload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_subagents', action: 'list', status: 'running' }
    };
    result = await parseStream(Readable.from([JSON.stringify(subagentsListPayload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_subagents',
      summary: 'Listed subagents',
      status: 'running',
      query: undefined,
      action: 'list'
    });

    const subagentsKillPayload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_subagents', action: 'kill', taskId: 'sub-1', status: 'running' }
    };
    result = await parseStream(Readable.from([JSON.stringify(subagentsKillPayload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_subagents',
      summary: 'Killed subagent sub-1',
      status: 'running',
      query: undefined,
      action: 'kill'
    });

    const subagentsKillAllPayload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_subagents', action: 'kill_all', status: 'running' }
    };
    result = await parseStream(Readable.from([JSON.stringify(subagentsKillAllPayload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_subagents',
      summary: 'Killed all subagents',
      status: 'running',
      query: undefined,
      action: 'kill_all'
    });
  });

  it('should preserve explicit summary when present alongside action', async () => {
    const payload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: { name: 'manage_task', summary: 'Killed task custom-999', action: 'kill', status: 'completed' }
    };
    const result = await parseStream(Readable.from([JSON.stringify(payload)]));
    expect(result.activeTool).toEqual({
      name: 'manage_task',
      summary: 'Killed task custom-999',
      status: 'completed',
      query: undefined,
      action: 'kill'
    });
  });

  describe('formatToolActionSummary helper', () => {
    it('formats manage_subagents actions correctly', () => {
      expect(formatToolActionSummary('manage_subagents', 'kill', 'sub-123')).toBe('Killed subagent sub-123');
      expect(formatToolActionSummary('manage_subagents', 'kill')).toBe('Killed subagent');
      expect(formatToolActionSummary('manage_subagents', 'kill_all')).toBe('Killed all subagents');
      expect(formatToolActionSummary('manage_subagents', 'list')).toBe('Listed subagents');
      expect(formatToolActionSummary('manage_subagents', 'status', 'sub-456')).toBe('Checked subagent sub-456');
      expect(formatToolActionSummary('manage_subagents', 'send_input', 'sub-456')).toBe('Sent input to subagent sub-456');
      expect(formatToolActionSummary('manage_subagents', 'restart', 'sub-789')).toBe('restart subagent sub-789');
      expect(formatToolActionSummary('manage_subagents', 'restart')).toBe('restart subagents');
    });

    it('formats manage_task and generic task manager actions correctly', () => {
      expect(formatToolActionSummary('manage_task', 'kill', 'task-1')).toBe('Killed task task-1');
      expect(formatToolActionSummary('manage_task', 'kill')).toBe('Killed task');
      expect(formatToolActionSummary('manage_task', 'kill_all')).toBe('Killed all tasks');
      expect(formatToolActionSummary('manage_task', 'list')).toBe('Listed tasks');
      expect(formatToolActionSummary('manage_task', 'status', 'task-2')).toBe('Checked task task-2');
      expect(formatToolActionSummary('manage_task', 'check', 'task-3')).toBe('Checked task task-3');
      expect(formatToolActionSummary('manage_task', 'send_input', 'task-4')).toBe('Sent input to task task-4');
      expect(formatToolActionSummary('manage_task', 'pause', 'task-5')).toBe('pause task task-5');
      expect(formatToolActionSummary('manage_task', 'pause')).toBe('pause');
    });
  });

  describe('executionMode parsing', () => {
    const settingsDir = path.join(os.homedir(), '.gemini', 'antigravity-cli');
    const settingsPath = path.join(settingsDir, 'settings.json');

    beforeEach(() => {
      fs.mkdirSync(settingsDir, { recursive: true });
    });

    afterEach(() => {
      fs.rmSync(os.homedir(), { recursive: true, force: true });
    });

    it('should parse executionMode from settings.json', async () => {
      fs.writeFileSync(settingsPath, JSON.stringify({ mode: 'accept-edits' }));
      
      const payload = { agent_state: 'Idle', editor_mode: "N", credits: undefined };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.executionMode).toBe('accept-edits');
    });

    it('should default to request-review if mode is missing in settings.json', async () => {
      fs.writeFileSync(settingsPath, JSON.stringify({}));
      
      const payload = { agent_state: 'Idle', editor_mode: "N", credits: undefined };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.executionMode).toBe('request-review');
    });
    it('should use mode from payload if present, bypassing settings.json', async () => {
      fs.writeFileSync(settingsPath, JSON.stringify({ mode: 'accept-edits' }));
      
      const payload = { agent_state: 'Idle', mode: 'plan', editor_mode: "N", credits: undefined };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.executionMode).toBe('plan');
    });
  });

  it('should leverage vcs payload if present to avoid OS blocking', async () => {
    const payload: AntigravityPayload = {
      agent_state: 'Idle',
      editor_mode: "N", credits: undefined,
      cwd: '/path/to/project',
      vcs: { branch: 'feature-branch', dirty: true }
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.gitBranches).toEqual([{ name: 'project', branch: 'feature-branch*', path: '/path/to/project' }]);
  });

  it('should not append * if not dirty', async () => {
    const payload: AntigravityPayload = {
      agent_state: 'idle',
      cwd: '/path/to/project',
      vcs: { branch: 'main', dirty: false }
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.gitBranches).toEqual([{ name: 'project', branch: 'main', path: '/path/to/project' }]);
  });

  it('should handle invalid JSON gracefully by throwing an error', async () => {
    const stream = Readable.from(['{ invalid json']);
    await expect(parseStream(stream)).rejects.toThrow('Failed to parse JSON');
  });

  it('should fallback to defaults if missing required fields', async () => {
    const oldAgent = process.env.AGENT_NAME;
    const oldAgyAgent = process.env.AGY_AGENT_NAME;
    process.env.AGENT_NAME = 'TARS';
    process.env.AGY_AGENT_NAME = '';
    const payload = {
      agent_state: 'idle',
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.agentState).toBe('IDLE');
    expect(result.contextUsage).toBe(0);
    expect(result.model).toBe('Unknown Model');
    expect(result.skipPermissions).toBe(false);
    expect(result.gitBranches).toEqual([]);
    expect(result.artifactCount).toBe(0);
    expect(result.exceeds200k).toBe(false);
    expect(result.effort).toBe('normal');
    expect(result.agentName).toBe('TARS');
    expect(result.executionMode).toBe('request-review');
    expect(result.editorMode).toBeUndefined();
    expect(result.isApiKey).toBe(true);
    process.env.AGENT_NAME = oldAgent;
    process.env.AGY_AGENT_NAME = oldAgyAgent;
  });

  it('should correctly parse dangerously_skip_permissions and skip_permissions from payload', async () => {
    const payload1 = {
      agent_state: 'working',
      dangerously_skip_permissions: true
    };
    const res1 = await parseStream(Readable.from([JSON.stringify(payload1)]));
    expect(res1.skipPermissions).toBe(true);

    const payload2 = {
      agent_state: 'working',
      skip_permissions: true
    };
    const res2 = await parseStream(Readable.from([JSON.stringify(payload2)]));
    expect(res2.skipPermissions).toBe(true);
  });

  it('should correctly parse exceeds_200k_tokens', async () => {
    const payload = {
      agent_state: 'Idle',
      editor_mode: "N", credits: undefined,
      exceeds_200k_tokens: true
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.exceeds200k).toBe(true);
  });

  it('should correctly parse editor_mode', async () => {
    const payload = {
      agent_state: 'Idle',
      editor_mode: "N", credits: undefined
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);
    expect(result.editorMode).toBe('N');
  });

  it('should detect active skills from tool_info, subagents, and looper', async () => {
    const payload = {
      agent_state: 'Working',
      editor_mode: "N", credits: undefined,
      tool_info: {
        name: 'view_file',
        summary: '/Users/javidiaz/.gemini/config/plugins/looper/skills/looper/SKILL.md'
      },
      subagents: [
        { name: 'worker1', role: 'TDD Red-Green Refactor', status: 'working' }
      ]
    };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);

    expect(result.activeSkills).toContain('looper');
    expect(result.activeSkills).toContain('tdd');
  });

  it('should respect AGY_MAX_CONTEXT_TOKENS and AGY_MAX_STEPS env vars when defined', async () => {
    process.env.AGY_MAX_CONTEXT_TOKENS = '75000';
    process.env.AGY_MAX_STEPS = '30';

    const payload = { agent_state: 'Working', editor_mode: "N", credits: undefined };
    const stream = Readable.from([JSON.stringify(payload)]);
    const result = await parseStream(stream);

    expect(result.maxContextTokens).toBe(75000);
    expect(result.maxSteps).toBe(30);

    delete process.env.AGY_MAX_CONTEXT_TOKENS;
    delete process.env.AGY_MAX_STEPS;
  });

  describe('stepCount parsing', () => {
    it('should parse step_count directly from payload', async () => {
      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        step_count: 14
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.stepCount).toBe(14);
    });

    it('should fallback to step_index if step_count is absent', async () => {
      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        step_index: 8
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.stepCount).toBe(8);
    });

    it('should prioritize step_count over step_index when both are provided', async () => {
      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        step_count: 12,
        step_index: 5
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.stepCount).toBe(12);
    });

    it('should default stepCount to 0 when neither step_count nor step_index is provided', async () => {
      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.stepCount).toBe(0);
    });

    it('should not read transcript file if step_count is present', async () => {
      const tmpTranscript = path.join(os.tmpdir(), `test-transcript-${Date.now()}.jsonl`);
      fs.writeFileSync(tmpTranscript, '{"type":"USER_INPUT"}\n{"type":"USER_INPUT"}\n{"type":"USER_INPUT"}\n');
      
      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        transcript_path: tmpTranscript,
        step_count: 1
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      
      // stepCount should be 1 (from payload), not 3 (from transcript user turns)
      expect(result.stepCount).toBe(1);
      
      fs.unlinkSync(tmpTranscript);
    });

    it('should compute stepCount as user turns (USER_INPUT / USER_EXPLICIT) from transcript_path', async () => {
      const tmpTranscript = path.join(os.tmpdir(), `test-transcript-${Date.now()}-count.jsonl`);
      // 2 user turns with multiple tool and planner events
      fs.writeFileSync(tmpTranscript, [
        '{"type":"USER_INPUT","source":"USER_EXPLICIT"}',
        '{"type":"PLANNER_RESPONSE","source":"MODEL"}',
        '{"type":"RUN_COMMAND","source":"MODEL"}',
        '{"type":"TOOL_RESULT","source":"SYSTEM"}',
        '{"type":"USER_INPUT","source":"USER_EXPLICIT"}',
        '{"type":"PLANNER_RESPONSE","source":"MODEL"}'
      ].join('\n') + '\n');

      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        transcript_path: tmpTranscript
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      // Should be 2 user turns, NOT 6 raw lines
      expect(result.stepCount).toBe(2);
      fs.unlinkSync(tmpTranscript);
    });

    it('should cache stepCount based on mtime and recompute when mtime changes', async () => {
      const tmpTranscript = path.join(os.tmpdir(), `test-transcript-${Date.now()}-cache.jsonl`);
      fs.writeFileSync(tmpTranscript, '{"type":"USER_INPUT"}\n{"type":"PLANNER_RESPONSE"}\n');

      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        transcript_path: tmpTranscript
      };

      const result1 = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result1.stepCount).toBe(1);

      // Verify cached result returns the same value
      const result2 = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result2.stepCount).toBe(1);

      // Update file with new mtime and more user turns
      const futureTime = new Date(Date.now() + 2000);
      fs.appendFileSync(tmpTranscript, '{"type":"USER_INPUT"}\n{"type":"PLANNER_RESPONSE"}\n');
      fs.utimesSync(tmpTranscript, futureTime, futureTime);

      const result3 = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result3.stepCount).toBe(2);

      fs.unlinkSync(tmpTranscript);
    });

    it('should compute stepCount from resolved transcript path via conversationId when transcript_path is omitted', async () => {
      const convId = `test-conv-${Date.now()}`;
      const brainDir = path.join(mockHome, '.gemini', 'antigravity-cli', 'brain', convId, '.system_generated', 'logs');
      fs.mkdirSync(brainDir, { recursive: true });
      const transcriptFile = path.join(brainDir, 'transcript.jsonl');
      fs.writeFileSync(transcriptFile, '{"type":"USER_INPUT"}\n{"type":"USER_INPUT"}\n');

      const payload = {
        agent_state: 'Working',
        conversation_id: convId
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.stepCount).toBe(2);
    });

    it('should fallback to 0 when transcript file is empty or corrupted', async () => {
      const tmpTranscript = path.join(os.tmpdir(), `test-transcript-${Date.now()}-empty.jsonl`);
      fs.writeFileSync(tmpTranscript, '');

      const payload = {
        agent_state: 'Working',
        transcript_path: tmpTranscript
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.stepCount).toBe(0);
      fs.unlinkSync(tmpTranscript);
    });
  });

  describe('fuzzing and resilience guard-rails', () => {
    it('should ignore unknown and experimental top-level/nested payload fields without crashing', async () => {
      const payload = {
        agent_state: 'Thinking',
        editor_mode: "N", credits: undefined,
        unknown_experimental_flag: true,
        nested_future_struct: {
          quantum_tokens: 999999,
          deep_mind_vector: [0.1, 0.2, 0.3]
        },
        future_subagent_field: 'unrecognized'
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.agentState).toBe('THINKING');
      expect(result.contextUsage).toBe(0);
    });

    it('should handle malformed subagents array items (null, non-object, invalid role/name types)', async () => {
      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        subagents: [
          null,
          123,
          'string-subagent',
          { name: null, role: 456, status: 'working' },
          { name: 'valid', role: 'Worker', status: 'working', depth: -5 },
          { name: 'malformed-role', role: null, status: 'working' }
        ] as unknown as AntigravityPayload['subagents']
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(Array.isArray(result.subagents)).toBe(true);
      expect(result.subagents).toContainEqual(
        expect.objectContaining({ name: 'valid', role: 'Worker', status: 'working' })
      );
    });

    it('should handle 2M+ context window and extreme token usage gracefully', async () => {
      const payload = {
        agent_state: 'Thinking',
        editor_mode: "N", credits: undefined,
        context_window: {
          total_input_tokens: 1850000,
          used_percentage: 88.2,
          context_window_size: 2097152,
          current_usage: {
            cache_read_input_tokens: 450000
          }
        },
        exceeds_200k_tokens: true
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.totalInputTokens).toBe(1850000);
      expect(result.contextUsage).toBe(88);
      expect(result.contextWindowSize).toBe(2097152);
      expect(result.cacheTokens).toBe(450000);
      expect(result.exceeds200k).toBe(true);
    });

    it('should handle invalid/out-of-bounds context window values (NaN, negative, >100)', async () => {
      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        context_window: {
          total_input_tokens: -500,
          used_percentage: 150,
          current_usage: {
            cache_read_input_tokens: -10
          }
        }
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.totalInputTokens).toBe(0);
      expect(result.contextUsage).toBe(100);
      expect(result.cacheTokens).toBe(0);
    });

    it('should handle non-object or malformed tool_info', async () => {
      const payload = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        tool_info: 'invalid-string-tool-info' as unknown as AntigravityPayload['tool_info']
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.activeTool).toBeUndefined();

      const payload2 = {
        agent_state: 'Working',
        editor_mode: "N", credits: undefined,
        tool_info: { name: 12345, summary: { invalid: 'object' }, status: null } as unknown as AntigravityPayload['tool_info']
      };
      const stream2 = Readable.from([JSON.stringify(payload2)]);
      const result2 = await parseStream(stream2);
      expect(result2.activeTool).toBeUndefined();
    });

    it('should handle malformed model, session_id, and cwd fields gracefully', async () => {
      const payload = {
        agent_state: 'Idle',
        editor_mode: "N", credits: undefined,
        model: { display_name: 12345 } as unknown as AntigravityPayload['model'],
        session_id: 999999 as unknown as AntigravityPayload['session_id'],
        cwd: 123 as unknown as AntigravityPayload['cwd']
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.model).toBe('Unknown Model');
      expect(result.sessionName).toBe('Unknown');
      expect(result.workspace).toBe('Unknown Workspace');
    });

    it('should handle non-object root JSON payloads (array, string, number, boolean, null)', async () => {
      const arrayStream = Readable.from(['[1, 2, 3]']);
      await expect(parseStream(arrayStream)).rejects.toThrow('Missing required metrics in payload');

      const stringStream = Readable.from(['"just a string"']);
      await expect(parseStream(stringStream)).rejects.toThrow('Missing required metrics in payload');

      const nullStream = Readable.from(['null']);
      await expect(parseStream(nullStream)).rejects.toThrow('Missing required metrics in payload');
    });

    it('should handle malformed quota structures and unknown quota types', async () => {
      const payload = {
        agent_state: 'Idle',
        editor_mode: "N", credits: undefined,
        quota: {
          'gemini-weekly': 'invalid-quota-string' as unknown as { remaining_fraction: number },
          '3p-weekly': { remaining_fraction: 'invalid' as unknown as number, reset_in_seconds: -100 },
          'future-quota-model': { remaining_fraction: 0.5, reset_in_seconds: 1000 }
        }
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.quotaWeekly).toBe(0);
      expect(result.quotaWeeklyResetSeconds).toBe(0);
    });

    it('should gracefully handle malformed credits payload', async () => {
      const payload = {
        agent_state: 'Idle',
        credits: 'invalid-credits-string' as unknown as { balance: number }
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.credits).toBeUndefined();
    });

    it('should handle malformed sandbox and vcs objects', async () => {
      const payload = {
        agent_state: 'Idle',
        sandbox: 'not-an-object' as unknown as AntigravityPayload['sandbox'],
        vcs: 12345 as unknown as AntigravityPayload['vcs']
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);

      expect(result.isSandboxed).toBe(false);
      expect(result.gitBranches).toEqual([]);
    });

    describe('API key mode parsing', () => {
      it('should parse direct GEMINI_API_KEY payload when is_api_key or api_key_mode is true', async () => {
        const payload1 = {
          agent_state: 'Working',
          is_api_key: true,
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const res1 = await parseStream(Readable.from([JSON.stringify(payload1)]));
        expect(res1.isApiKey).toBe(true);

        const payload2 = {
          agent_state: 'Working',
          api_key_mode: true,
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const res2 = await parseStream(Readable.from([JSON.stringify(payload2)]));
        expect(res2.isApiKey).toBe(true);
      });

      it('should detect API key mode when plan_tier or email indicates API key', async () => {
        const payload1 = {
          agent_state: 'Working',
          plan_tier: 'API Key',
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const res1 = await parseStream(Readable.from([JSON.stringify(payload1)]));
        expect(res1.isApiKey).toBe(true);

        const payload2 = {
          agent_state: 'Working',
          email: '<api-key>',
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const res2 = await parseStream(Readable.from([JSON.stringify(payload2)]));
        expect(res2.isApiKey).toBe(true);

        const payload3 = {
          agent_state: 'Working',
          email: 'api_key',
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const res3 = await parseStream(Readable.from([JSON.stringify(payload3)]));
        expect(res3.isApiKey).toBe(true);
      });

      it('should detect API key mode when quota is absent or null', async () => {
        const payload1 = {
          agent_state: 'Working',
          quota: null,
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const res1 = await parseStream(Readable.from([JSON.stringify(payload1)]));
        expect(res1.isApiKey).toBe(true);

        const payload2 = {
          agent_state: 'Working',
          quota: {},
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const res2 = await parseStream(Readable.from([JSON.stringify(payload2)]));
        expect(res2.isApiKey).toBe(true);
      });

      it('should not detect API key mode when standard quota is present', async () => {
        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          quota: {
            'gemini-5h': { remaining_fraction: 0.8, reset_in_seconds: 3600 }
          }
        };
        const res = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(res.isApiKey).toBe(false);
      });
    });

    describe('Custom Executable Blocks', () => {
      const configDir = path.join(mockHome, '.gemini');
      const configFile = path.join(configDir, 'hud_config.json');

      beforeEach(() => {
        if (!fs.existsSync(configDir)) fs.mkdirSync(configDir, { recursive: true });
      });

      afterEach(() => {
        if (fs.existsSync(configFile)) fs.unlinkSync(configFile);
      });

      it('reads cached custom block outputs into ParsedMetrics', async () => {
        const customConfig = {
          customBlocks: {
            custom_1: {
              title: 'Project',
              command: 'echo "lab/test (main)"',
              intervalMs: 5000
            }
          }
        };
        fs.writeFileSync(configFile, JSON.stringify(customConfig), 'utf8');

        const cacheFile = path.join(mockHome, '.gemini', 'hud_custom_custom_1.cache');
        const metaFile = path.join(mockHome, '.gemini', 'hud_custom_custom_1.meta');
        fs.writeFileSync(cacheFile, 'lab/test (main)', 'utf8');
        fs.writeFileSync(metaFile, JSON.stringify({ timestamp: Date.now() }), 'utf8');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.customBlocks).toBeDefined();
        expect(result.customBlocks?.custom_1).toBe('lab/test (main)');
      });

      it('returns empty customBlocks when no custom blocks are configured', async () => {
        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.customBlocks).toEqual({});
      });

      it('ignores custom blocks with invalid or unsafe block keys', async () => {
        const customConfig = {
          customBlocks: {
            'safe_block': { command: 'echo safe' },
            '../traversal': { command: 'echo bad' },
            'inject;rm -rf': { command: 'echo bad' },
            'inject"quote': { command: 'echo bad' },
            'with spaces': { command: 'echo bad' }
          }
        };
        fs.writeFileSync(configFile, JSON.stringify(customConfig), 'utf8');

        const cacheSafe = path.join(mockHome, '.gemini', 'hud_custom_safe_block.cache');
        const metaSafe = path.join(mockHome, '.gemini', 'hud_custom_safe_block.meta');
        fs.writeFileSync(cacheSafe, 'safe value', 'utf8');
        fs.writeFileSync(metaSafe, JSON.stringify({ timestamp: Date.now() }), 'utf8');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' }
        };
        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.customBlocks).toBeDefined();
        expect(result.customBlocks?.['safe_block']).toBe('safe value');
        expect(result.customBlocks?.['../traversal']).toBeUndefined();
        expect(result.customBlocks?.['inject;rm -rf']).toBeUndefined();
        expect(result.customBlocks?.['inject"quote']).toBeUndefined();
        expect(result.customBlocks?.['with spaces']).toBeUndefined();
      });
    });

    describe('Security Hardening & Path Traversal Protections', () => {
      it('rejects path traversal in conversation_id for artifact lookup', async () => {
        const externalDir = path.join(mockHome, 'external-secret-dir');
        fs.mkdirSync(externalDir, { recursive: true });
        fs.writeFileSync(path.join(externalDir, 'secret_artifact.md'), 'secret');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: '../../external-secret-dir'
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.artifacts).toEqual([]);
        expect(result.conversationId).toBeUndefined();
      });

      it('rejects path traversal in session_id for context file loading', async () => {
        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          session_id: '../../../etc/passwd'
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.conversationId).toBeUndefined();
        expect(result.sessionName).toBe('Unknown');
      });

      it('allows valid safe conversation IDs', async () => {
        const validId = '9630c763-fda0-4f71-aa15-dcd5ef14c4d3';
        const brainDir = path.join(mockHome, '.gemini', 'antigravity-cli', 'brain', validId);
        fs.mkdirSync(brainDir, { recursive: true });
        fs.writeFileSync(path.join(brainDir, 'valid_artifact.md'), 'valid');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: validId
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.conversationId).toBe(validId);
        expect(result.artifacts).toContain('valid_artifact.md');
      });
    });

    describe('Session Isolation for Looper & Git Telemetry', () => {
      it('does not leak looper missions across different sessions sharing the same root cwd', async () => {
        const rootWork = path.join(mockHome, 'workspace', 'work');
        fs.mkdirSync(rootWork, { recursive: true });

        // Simulate Session A writing a cached looper mission
        const sessionA = 'session-alpha-111';
        const sessionB = 'session-beta-222';

        // Legacy/Session A cache file with authz-go mission
        const legacyLooperCache = path.join(mockHome, '.gemini', 'hud_looper.cache');
        fs.writeFileSync(legacyLooperCache, JSON.stringify({
          cwd: rootWork,
          conversationId: sessionA,
          looperMissions: [{ repo: 'authz-go', epic: 'authz-go', mission: 'M4', status: 'PENDING' }],
          timestamp: Date.now()
        }), 'utf8');

        // Session B runs at the same root cwd
        const payloadB = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: sessionB,
          cwd: rootWork
        };

        const resultB = await parseStream(Readable.from([JSON.stringify(payloadB)]));
        expect(resultB.looperMissions).toEqual([]);
        expect(resultB.activeSkills).not.toContain('looper');
      });

      it('restricts looper discovery at root cwd strictly to repos in session hud_context.json', async () => {
        const rootWork = path.join(mockHome, 'workspace', 'work2');
        const repoActive = path.join(rootWork, 'lab', 'active-app');
        const repoUnrelated = path.join(rootWork, 'lab', 'unrelated-app');

        // Create looper missions in both repos
        const activeEpicDir = path.join(repoActive, '.looper', 'epics', 'active-epic');
        fs.mkdirSync(activeEpicDir, { recursive: true });
        fs.writeFileSync(path.join(activeEpicDir, 'M1_purpose.md'), 'status: IN_PROGRESS\nmax_iterations: 5\n', 'utf8');

        const unrelatedEpicDir = path.join(repoUnrelated, '.looper', 'epics', 'unrelated-epic');
        fs.mkdirSync(unrelatedEpicDir, { recursive: true });
        fs.writeFileSync(path.join(unrelatedEpicDir, 'M9_purpose.md'), 'status: PENDING\nmax_iterations: 8\n', 'utf8');

        const sessionId = 'session-gamma-333';
        const brainDir = path.join(mockHome, '.gemini', 'antigravity-cli', 'brain', sessionId);
        fs.mkdirSync(brainDir, { recursive: true });
        fs.writeFileSync(path.join(brainDir, 'hud_context.json'), JSON.stringify(['lab/active-app']), 'utf8');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: sessionId,
          cwd: rootWork
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.looperMissions).toHaveLength(1);
        expect(result.looperMissions?.[0]?.repo).toBe('active-app');
        expect(result.activeSkills).toContain('looper');
      });
    });

    describe('v1.4.0 Extended Telemetry (Tool Elapsed Timer, MCP, Rules, Session Time, Git Stats)', () => {
      it('persists tool execution start timestamp across ticks in hud_tool_${convId}.json', async () => {
        const convId = 'session-tool-timer-123';
        const payload1 = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: convId,
          tool_info: { name: 'run_command', summary: 'npm test', status: 'running' }
        };

        const result1 = await parseStream(Readable.from([JSON.stringify(payload1)]));
        expect(result1.toolElapsedSeconds).toBe(0);

        // Manually adjust the timestamp in hud_tool_${convId}.json backwards by 8 seconds
        const toolCache = path.join(mockHome, '.gemini', `hud_tool_${convId}.json`);
        expect(fs.existsSync(toolCache)).toBe(true);
        const state = JSON.parse(fs.readFileSync(toolCache, 'utf8'));
        state.startedAt = Date.now() - 8000;
        fs.writeFileSync(toolCache, JSON.stringify(state), 'utf8');

        // Next tick with same tool
        const payload2 = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: convId,
          tool_info: { name: 'run_command', summary: 'npm test', status: 'running' }
        };
        const result2 = await parseStream(Readable.from([JSON.stringify(payload2)]));
        expect(result2.toolElapsedSeconds).toBe(8);

        // Tool finishes / changes
        const payload3 = {
          agent_state: 'Idle',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: convId
        };
        const result3 = await parseStream(Readable.from([JSON.stringify(payload3)]));
        expect(result3.toolElapsedSeconds).toBe(0);
        expect(fs.existsSync(toolCache)).toBe(false);
      });

      it('parses active MCP servers and config path from ~/.gemini/config/mcp_config.json', async () => {
        const mcpDir = path.join(mockHome, '.gemini', 'config');
        fs.mkdirSync(mcpDir, { recursive: true });
        const mcpConfigPath = path.join(mcpDir, 'mcp_config.json');
        fs.writeFileSync(mcpConfigPath, JSON.stringify({
          mcpServers: {
            github: { command: 'node', args: ['github-server.js'] },
            postgres: { command: 'node', args: ['pg-server.js'] },
            chrome: { command: 'npx', args: ['chrome-server'] }
          }
        }), 'utf8');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: 'conv-mcp-1'
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.mcpServers).toEqual(['github', 'postgres', 'chrome']);
        expect(result.mcpConfigPath).toBe(mcpConfigPath);
      });

      it('discovers active rules in cwd and global directory', async () => {
        const testCwd = path.join(mockHome, 'my-repo');
        fs.mkdirSync(testCwd, { recursive: true });
        fs.writeFileSync(path.join(testCwd, 'AGENTS.md'), '# Agent Rules', 'utf8');

        const globalGemini = path.join(mockHome, '.gemini');
        fs.mkdirSync(globalGemini, { recursive: true });
        fs.writeFileSync(path.join(globalGemini, 'GEMINI.md'), '# Gemini Rules', 'utf8');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: 'conv-rules-1',
          cwd: testCwd
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.activeRules).toBeDefined();
        const ruleNames = result.activeRules?.map(r => r.name);
        expect(ruleNames).toContain('AGENTS.md');
        expect(ruleNames).toContain('GEMINI.md');
      });

      it('detects deprecated unsandboxed rules in config files and sets deprecatedRulesCount', async () => {
        const testCwd = path.join(mockHome, 'test-project-with-deprecated-rules');
        fs.mkdirSync(path.join(testCwd, '.gemini'), { recursive: true });
        fs.writeFileSync(path.join(testCwd, 'AGENTS.md'), '# Project Rules', 'utf8');
        fs.writeFileSync(path.join(testCwd, '.gemini', 'settings.json'), JSON.stringify({
          permissions: {
            allow: ['unsandboxed(git commit)', 'unsandboxed(docker build)']
          }
        }), 'utf8');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: 'conv-rules-deprecated-1',
          cwd: testCwd
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.activeRules).toBeDefined();
        expect(result.deprecatedRulesCount).toBe(2);

        const settingsRule = result.activeRules?.find(r => r.name === 'settings.json');
        expect(settingsRule).toBeDefined();
        expect(settingsRule?.hasDeprecatedRules).toBe(true);
        expect(settingsRule?.deprecatedRules).toEqual(['unsandboxed(git commit)', 'unsandboxed(docker build)']);
      });

      it('hydrates git stats (+/- lines, ahead/behind) from session git cache', async () => {
        const testCwd = path.join(mockHome, 'my-git-repo');
        fs.mkdirSync(testCwd, { recursive: true });
        const convId = 'session-git-stats-99';

        const gitCacheFile = path.join(mockHome, '.gemini', `hud_git_${convId}.cache`);
        fs.writeFileSync(gitCacheFile, JSON.stringify({
          cwd: testCwd,
          conversationId: convId,
          gitBranches: [{ name: 'my-git-repo', branch: 'feat/v1.4' }],
          gitStats: { added: 42, deleted: 10, filesModified: 3, ahead: 1, behind: 0 },
          timestamp: Date.now()
        }), 'utf8');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: convId,
          cwd: testCwd
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.gitStats).toEqual({
          added: 42,
          deleted: 10,
          filesModified: 3,
          ahead: 1,
          behind: 0
        });
      });

      it('does not create or write hud_width.cache to disk when terminal_width is provided', async () => {
        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          terminal_width: 120
        };
        const widthFile = path.join(mockHome, '.gemini', 'hud_width.cache');
        if (fs.existsSync(widthFile)) fs.unlinkSync(widthFile);

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.terminalWidth).toBe(120);
        expect(fs.existsSync(widthFile)).toBe(false);
      });

      it('caches discovered activeRules so subsequent calls within TTL reuse cache without disk re-walk', async () => {
        const testCwd = path.join(mockHome, 'test-project-rules-cache');
        fs.mkdirSync(testCwd, { recursive: true });
        const ruleFile = path.join(testCwd, 'AGENTS.md');
        fs.writeFileSync(ruleFile, '# Temporary Rule', 'utf8');

        const convId = 'conv-rules-cache-1';
        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          conversation_id: convId,
          cwd: testCwd
        };

        const result1 = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result1.activeRules?.map(r => r.name)).toContain('AGENTS.md');

        // Delete the rule file from disk
        fs.unlinkSync(ruleFile);

        // Within TTL, it should still return the cached activeRules
        const result2 = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result2.activeRules?.map(r => r.name)).toContain('AGENTS.md');
      });
    });

    describe('v1.5.0 Extended Telemetry (Running Cost & Hierarchical Rules)', () => {
      it('parses scalar number cost from payload', async () => {
        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.1 Pro' },
          cost: 0.04235
        };
        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.cost).toBeDefined();
        expect(result.cost?.totalUsd).toBe(0.04235);
        expect(result.cost?.subagentUsd).toBeUndefined();
        expect(result.cost?.estimated).toBeUndefined();
      });

      it('parses structured cost object with total_usd, subagent_usd, and estimated', async () => {
        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.1 Pro' },
          cost: {
            total_usd: 0.085,
            subagent_usd: 0.021,
            estimated: true
          }
        };
        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.cost).toBeDefined();
        expect(result.cost?.totalUsd).toBe(0.085);
        expect(result.cost?.subagentUsd).toBe(0.021);
        expect(result.cost?.estimated).toBe(true);
      });

      it('falls back to top-level total_usd or session_cost if cost field is omitted', async () => {
        const payload1 = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.1 Pro' },
          total_usd: 0.125
        };
        const result1 = await parseStream(Readable.from([JSON.stringify(payload1)]));
        expect(result1.cost?.totalUsd).toBe(0.125);

        const payload2 = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.1 Pro' },
          session_cost: 0.033
        };
        const result2 = await parseStream(Readable.from([JSON.stringify(payload2)]));
        expect(result2.cost?.totalUsd).toBe(0.033);
      });

      it('parses total_usd on individual subagents', async () => {
        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.1 Pro' },
          subagents: [
            { name: 'worker-1', role: 'Dev', status: 'working', depth: 0, total_usd: 0.015 },
            { name: 'worker-2', role: 'Reviewer', status: 'working', depth: 1 }
          ]
        };
        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.subagents).toHaveLength(2);
        expect(result.subagents[0]?.totalUsd).toBe(0.015);
        expect(result.subagents[1]?.totalUsd).toBeUndefined();
      });

      it('discovers hierarchical rules in .agents/rules/*.md and ancestor directories', async () => {
        const projectRoot = path.join(mockHome, 'monorepo');
        const subPkg = path.join(projectRoot, 'packages', 'web');
        fs.mkdirSync(path.join(subPkg, '.agents', 'rules'), { recursive: true });
        fs.mkdirSync(path.join(projectRoot, '.agents', 'rules'), { recursive: true });

        fs.writeFileSync(path.join(projectRoot, 'AGENTS.md'), '# Root Agents', 'utf8');
        fs.writeFileSync(path.join(projectRoot, '.agents', 'rules', 'security.md'), '# Security', 'utf8');
        fs.writeFileSync(path.join(subPkg, 'AGENTS.md'), '# Subpackage Agents', 'utf8');
        fs.writeFileSync(path.join(subPkg, '.agents', 'rules', 'react.md'), '# React Rules', 'utf8');

        // Global rule
        const globalRulesDir = path.join(mockHome, '.gemini', 'config', 'rules');
        fs.mkdirSync(globalRulesDir, { recursive: true });
        fs.writeFileSync(path.join(globalRulesDir, 'global-mandate.md'), '# Global Mandates', 'utf8');

        const payload = {
          agent_state: 'Working',
          model: { display_name: 'Gemini 3.6 Flash' },
          cwd: subPkg
        };

        const result = await parseStream(Readable.from([JSON.stringify(payload)]));
        expect(result.activeRules).toBeDefined();
        const ruleNames = result.activeRules?.map(r => r.name);
        expect(ruleNames).toContain('AGENTS.md');
        expect(ruleNames).toContain('react.md');
        expect(ruleNames).toContain('security.md');
        expect(ruleNames).toContain('global-mandate.md');
      });

      it('parses experimental voice telemetry (boolean, structured, flags, and mic_serve)', async () => {
        // 1. Boolean voice
        const resBool = await parseStream(Readable.from([JSON.stringify({
          agent_state: 'WORKING',
          voice: true
        })]));
        expect(resBool.voice).toEqual({
          enabled: true,
          isRecording: false,
          status: 'ready',
          keybinding: 'F5'
        });

        // 2. String status voice
        const resRecStr = await parseStream(Readable.from([JSON.stringify({
          agent_state: 'WORKING',
          voice: 'recording'
        })]));
        expect(resRecStr.voice?.isRecording).toBe(true);
        expect(resRecStr.voice?.status).toBe('recording');

        // 3. Structured voice with recording
        const resObj = await parseStream(Readable.from([JSON.stringify({
          agent_state: 'WORKING',
          voice: {
            is_recording: true,
            status: 'recording',
            keybinding: 'F5'
          }
        })]));
        expect(resObj.voice?.isRecording).toBe(true);
        expect(resObj.voice?.status).toBe('recording');
        expect(resObj.voice?.keybinding).toBe('F5');

        // 4. Structured voice serving microphone
        const resServing = await parseStream(Readable.from([JSON.stringify({
          agent_state: 'WORKING',
          voice: {
            status: 'serving',
            addr: '127.0.0.1:4713'
          }
        })]));
        expect(resServing.voice?.status).toBe('serving');
        expect(resServing.voice?.addr).toBe('127.0.0.1:4713');

        // 5. Top-level is_recording flag
        const resFlag = await parseStream(Readable.from([JSON.stringify({
          agent_state: 'WORKING',
          is_recording: true
        })]));
        expect(resFlag.voice?.isRecording).toBe(true);

        // 6. Top-level mic_serve object
        const resMicServe = await parseStream(Readable.from([JSON.stringify({
          agent_state: 'WORKING',
          mic_serve: { addr: '0.0.0.0:4713', active: true }
        })]));
        expect(resMicServe.voice?.status).toBe('serving');
        expect(resMicServe.voice?.addr).toBe('0.0.0.0:4713');
      });

      it('parses voice state from ~/.gemini/hud_voice_state.cache', async () => {
        const geminiDir = path.join(mockHome, '.gemini');
        fs.mkdirSync(geminiDir, { recursive: true });
        const cacheFile = path.join(geminiDir, 'hud_voice_state.cache');
        fs.writeFileSync(cacheFile, JSON.stringify({
          enabled: true,
          status: 'recording',
          isRecording: true,
          keybinding: 'F5'
        }), 'utf8');

        const result = await parseStream(Readable.from([JSON.stringify({
          agent_state: 'WORKING'
        })]));
        expect(result.voice).toBeDefined();
        expect(result.voice?.isRecording).toBe(true);
        expect(result.voice?.status).toBe('recording');
      });
    });

    describe('conversation_title parsing', () => {
      it('parses valid conversation_title correctly', async () => {
        const payload = {
          agent_state: 'IDLE',
          conversation_id: 'c123456',
          conversation_title: 'My Custom Conversation Title'
        };
        const stream = Readable.from([JSON.stringify(payload)]);
        const result = await parseStream(stream);
        expect(result.conversationTitle).toBe('My Custom Conversation Title');
      });

      it('sanitizes newlines and extra whitespace in conversation_title', async () => {
        const payload = {
          agent_state: 'IDLE',
          conversation_id: 'c123456',
          conversation_title: '  Line 1\nLine 2\twith tabs  '
        };
        const stream = Readable.from([JSON.stringify(payload)]);
        const result = await parseStream(stream);
        expect(result.conversationTitle).toBe('Line 1 Line 2 with tabs');
      });

      it('treats empty or whitespace-only conversation_title as undefined', async () => {
        const payload = {
          agent_state: 'IDLE',
          conversation_id: 'c123456',
          conversation_title: '   \n\t  '
        };
        const stream = Readable.from([JSON.stringify(payload)]);
        const result = await parseStream(stream);
        expect(result.conversationTitle).toBeUndefined();
      });

      it('treats omitted conversation_title as undefined', async () => {
        const payload = {
          agent_state: 'IDLE',
          conversation_id: 'c123456'
        };
        const stream = Readable.from([JSON.stringify(payload)]);
        const result = await parseStream(stream);
        expect(result.conversationTitle).toBeUndefined();
      });
    });
  });

  describe('agy 1.2.12 telemetry alignment', () => {
    it('parses tool_confirmation_pending boolean', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'WAITING',
        tool_confirmation_pending: true
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.tool_confirmation_pending).toBe(true);
      expect(result.toolConfirmationPending).toBe(true);
    });

    it('parses pending_input_count number', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'WAITING',
        pending_input_count: 5
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.pending_input_count).toBe(5);
      expect(result.pendingInputCount).toBe(5);
    });

    it('parses cycle_mode string', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'WORKING',
        cycle_mode: 'autonomous'
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.cycle_mode).toBe('autonomous');
      expect(result.cycleMode).toBe('autonomous');
    });

    it('parses battle mode status and focused_arm', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'WORKING',
        battle: {
          status: 'active',
          focused_arm: 'arm_b'
        }
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.battle).toEqual({
        status: 'active',
        focused_arm: 'arm_b'
      });
    });

    it('parses model id and reasoning effort', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'WORKING',
        model: {
          id: 'gemini-3.8-flash',
          display_name: 'Gemini 3.8 Flash',
          effort: 'medium'
        }
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.model).toBe('Gemini 3.8 Flash');
      expect(result.modelId).toBe('gemini-3.8-flash');
      expect(result.modelEffort).toBe('medium');
    });

    it('parses vcs client and type metadata', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'WORKING',
        cwd: '/path/to/project',
        vcs: {
          branch: 'feat/test',
          dirty: false,
          client: 'git',
          type: 'worktree'
        }
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.vcsClient).toBe('git');
      expect(result.vcsType).toBe('worktree');
    });

    it('parses sandbox allow_network flag', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'WORKING',
        sandbox: {
          enabled: true,
          allow_network: true
        }
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.isSandboxed).toBe(true);
      expect(result.allowNetwork).toBe(true);
    });

    it('parses quota remaining_amount and disabled state', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'WORKING',
        quota: {
          'gemini-weekly': {
            remaining_fraction: 0.8,
            reset_in_seconds: 3600,
            remaining_amount: 1500,
            disabled: false
          },
          'gemini-5h': {
            remaining_fraction: 0.5,
            reset_in_seconds: 1800,
            remaining_amount: 250,
            disabled: true
          }
        }
      };
      const stream = Readable.from([JSON.stringify(payload)]);
      const result = await parseStream(stream);
      expect(result.quotaWeeklyRemainingAmount).toBe(1500);
      expect(result.quotaWeeklyDisabled).toBe(false);
      expect(result.quota5hRemainingAmount).toBe(250);
      expect(result.quota5hDisabled).toBe(true);
    });

    it('detects native swarm state from swarm_view/view.json and adds swarm to activeSkills', async () => {
      const convId = 'test-conv-swarm-123';
      const brainDir = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', convId);
      const swarmViewDir = path.join(brainDir, 'swarm_view');
      fs.mkdirSync(swarmViewDir, { recursive: true });

      const mockView = {
        version: 1,
        as_of_seq: 42,
        goal: { title: 'Fix Hub split pane layouts', line: 'Audit and fix' },
        workstreams: [
          { id: 'ws-1', title: 'Audit', owners: ['auditor'], state: 'done' },
          { id: 'ws-2', title: 'Fixer', owners: ['fixer'], state: 'active' },
          { id: 'ws-3', title: 'Tester', owners: ['tester'], state: 'blocked' }
        ],
        threads: [{ id: 't-1', title: 'Split pane cards' }]
      };
      fs.writeFileSync(path.join(swarmViewDir, 'view.json'), JSON.stringify(mockView));

      try {
        const payload: AntigravityPayload = {
          agent_state: 'WORKING',
          conversation_id: convId
        };
        const stream = Readable.from([JSON.stringify(payload)]);
        const result = await parseStream(stream);

        expect(result.swarm).toBeDefined();
        expect(result.swarm?.goalTitle).toBe('Fix Hub split pane layouts');
        expect(result.swarm?.totalTasks).toBe(3);
        expect(result.swarm?.doneTasks).toBe(1);
        expect(result.swarm?.activeTasks).toBe(1);
        expect(result.swarm?.blockedTasks).toBe(1);
        expect(result.activeSkills).toContain('swarm');
      } finally {
        fs.rmSync(brainDir, { recursive: true, force: true });
      }
    });

    it('detects native swarm state from .system_generated/swarm/plan.json fallback', async () => {
      const convId = 'test-conv-swarm-plan-456';
      const brainDir = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', convId);
      const swarmDir = path.join(brainDir, '.system_generated', 'swarm');
      fs.mkdirSync(swarmDir, { recursive: true });

      const mockPlan = {
        goal: { title: 'CLI Protocol Upgrade', line: 'Upgrade CLI specs' },
        tasks: {
          auditor: 'Audit Go struct schemas',
          implementer: 'Add parser structs'
        },
        threads: [{ id: 't-1', title: 'Protocol' }]
      };
      fs.writeFileSync(path.join(swarmDir, 'plan.json'), JSON.stringify(mockPlan));

      try {
        const payload: AntigravityPayload = {
          agent_state: 'WORKING',
          conversation_id: convId
        };
        const stream = Readable.from([JSON.stringify(payload)]);
        const result = await parseStream(stream);

        expect(result.swarm).toBeDefined();
        expect(result.swarm?.goalTitle).toBe('CLI Protocol Upgrade');
        expect(result.swarm?.totalTasks).toBe(2);
        expect(result.swarm?.threadsCount).toBe(1);
        expect(result.activeSkills).toContain('swarm');
      } finally {
        fs.rmSync(brainDir, { recursive: true, force: true });
      }
    });
  });

  describe('agy 1.5.26 telemetry alignment & bug fixes', () => {
    it('parses StatusLineAgent object { name } as well as legacy string agent', async () => {
      const payload = {
        agent_state: 'WORKING',
        agent: { name: 'Orchestrator' }
      };
      const result = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result.agentName).toBe('Orchestrator');
    });

    it('parses numeric StatusLineBattle.focused_arm without dropping it', async () => {
      const payload = {
        agent_state: 'WORKING',
        battle: {
          status: 'active',
          focused_arm: 1
        }
      };
      const result = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result.battle).toEqual({
        status: 'active',
        focused_arm: '1'
      });
    });

    it('parses banked_resets struct (StatusLineBankedResets)', async () => {
      const payload = {
        agent_state: 'IDLE',
        banked_resets: {
          total_remaining: 3,
          claimable_count: 1,
          soonest_expire_time: '2026-12-15T12:00:00Z'
        }
      };
      const result = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result.bankedResets).toEqual({
        totalRemaining: 3,
        claimableCount: 1,
        soonestExpireTime: '2026-12-15T12:00:00Z'
      });
    });

    it('parses product, subagent model, extended context_window fields, and workspace.current_dir', async () => {
      const payload = {
        agent_state: 'WORKING',
        product: 'cli',
        workspace: {
          current_dir: '/repo/packages/app',
          project_dir: '/repo'
        },
        context_window: {
          total_input_tokens: 50000,
          total_output_tokens: 8500,
          context_window_size: 1000000,
          used_percentage: 5,
          remaining_percentage: 95,
          current_usage: {
            input_tokens: 12000,
            output_tokens: 1500,
            cache_creation_input_tokens: 4000,
            cache_read_input_tokens: 30000
          }
        },
        subagents: [
          { name: 'research', role: 'Scout', model: 'Gemini 4 Flash', status: 'working' }
        ]
      };
      const result = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result.product).toBe('cli');
      expect(result.workspaceCurrentDir).toBe('/repo/packages/app');
      expect(result.totalOutputTokens).toBe(8500);
      expect(result.remainingContextPercentage).toBe(95);
      expect(result.cacheCreationTokens).toBe(4000);
      expect(result.subagents[0]?.model).toBe('Gemini 4 Flash');
    });

    it('wires cycle_mode into executionMode when mode is omitted and resolves model.effort', async () => {
      const payload = {
        agent_state: 'WORKING',
        cycle_mode: 'auto',
        model: {
          id: 'gemini-4-neon',
          display_name: 'Gemini 4 Neon',
          effort: 'xhigh'
        }
      };
      const result = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result.executionMode).toBe('auto');
      expect(result.effort).toBe('xhigh');
    });

    it('hydrates quota buckets from agy usage --json cache format and computes reset seconds from reset_time', async () => {
      const geminiDir = path.join(os.homedir(), '.gemini');
      fs.mkdirSync(geminiDir, { recursive: true });
      const futureReset = new Date(Date.now() + 3600 * 1000).toISOString();
      const cacheFile = path.join(geminiDir, 'hud_quota.cache');
      fs.writeFileSync(cacheFile, JSON.stringify({
        status: 'SUCCESS',
        command: {
          name: 'usage',
          data: {
            groups: [
              {
                name: 'Gemini Models',
                buckets: [
                  {
                    id: 'gemini-weekly',
                    remaining_fraction: 0.75,
                    reset_time: futureReset
                  },
                  {
                    id: 'gemini-5h',
                    remaining_fraction: 0.9,
                    reset_time: futureReset
                  }
                ]
              }
            ]
          }
        }
      }), 'utf8');

      // Include credits so isApiKey stays false while quota is absent and hydrated from cache
      const payload = {
        agent_state: 'IDLE',
        model: { display_name: 'Gemini 4 Neon' },
        credits: { balance: 100 }
      };
      const result = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result.quotaWeekly).toBe(25);
      expect(result.quota5h).toBe(10);
      expect(result.quota5hResetSeconds).toBeGreaterThan(3500);
    });
  });

  describe('agy 1.6.4 telemetry alignment (memory & none effort)', () => {
    it('parses StatusLineData.memory and sanitizes whitespace', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'IDLE',
        memory: '  on\t(global)\n '
      };
      const result = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result.memory).toBe('on (global)');
    });

    it('leaves memory undefined when absent or blank', async () => {
      const payload: AntigravityPayload = {
        agent_state: 'IDLE',
        memory: '   '
      };
      const result = await parseStream(Readable.from([JSON.stringify(payload)]));
      expect(result.memory).toBeUndefined();
    });

    it('resolves none effort from model.effort and model display_name suffix', async () => {
      const resFromField = await parseStream(Readable.from([JSON.stringify({
        agent_state: 'IDLE',
        model: { id: 'gemini-3-flash', display_name: 'Gemini 3 Flash', effort: 'none' }
      })]));
      expect(resFromField.effort).toBe('none');
      expect(resFromField.modelId).toBe('gemini-3-flash');

      const resFromSuffix = await parseStream(Readable.from([JSON.stringify({
        agent_state: 'IDLE',
        model: { id: 'gemini-3-flash', display_name: 'Gemini 3 Flash (None)' }
      })]));
      expect(resFromSuffix.effort).toBe('none');
    });
  });
});




