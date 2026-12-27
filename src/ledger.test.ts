import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';
import * as cp from 'child_process';
import {
  getInitDbSql,
  buildUpsertSql,
  initLedgerDb,
  recordSessionSpendAsync,
  querySpendStats,
  formatSpendStatsReport,
  type SpendStats
} from './ledger.js';
import type { ParsedMetrics } from './parser.js';

describe('SQLite Spend Ledger Engine (src/ledger.ts)', () => {
  const tmpDir = os.tmpdir();
  const testDbPath = path.join(tmpDir, `test_hud_ledger_${Date.now()}_${Math.random().toString(36).substring(2)}.db`);

  beforeEach(() => {
    if (fs.existsSync(testDbPath)) {
      try { fs.unlinkSync(testDbPath); } catch {}
    }
  });

  afterEach(() => {
    for (const ext of ['', '-wal', '-shm', '-journal']) {
      const p = `${testDbPath}${ext}`;
      if (fs.existsSync(p)) {
        try { fs.unlinkSync(p); } catch {}
      }
    }
  });

  it('generates valid initialization SQL', () => {
    const sql = getInitDbSql();
    expect(sql).toContain('PRAGMA journal_mode = WAL;');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS session_spend');
    expect(sql).toContain('idx_session_spend_updated');
  });

  it('builds upsert SQL correctly for valid metrics and returns null for zero/empty metrics', () => {
    const validMetrics: ParsedMetrics = {
      conversationId: 'conv-abc-123',
      sessionName: 'feature-session',
      workspace: 'lab/antigravity-cli-hud',
      model: 'Gemini 3.1 Pro',
      totalInputTokens: 50000,
      cacheTokens: 150000,
      stepCount: 10,
      cost: {
        totalUsd: 0.0425,
        subagentUsd: 0.012,
        estimated: true
      }
    } as any;

    const sql = buildUpsertSql(validMetrics);
    expect(sql).not.toBeNull();
    expect(sql).toContain('conv-abc-123');
    expect(sql).toContain('feature-session');
    expect(sql).toContain('lab/antigravity-cli-hud');
    expect(sql).toContain('Gemini 3.1 Pro');
    expect(sql).toContain('0.0425');
    expect(sql).toContain('0.012');
    expect(sql).toContain('ON CONFLICT(conversation_id) DO UPDATE SET');

    // Should return null if no conversationId
    const noConvId = { ...validMetrics, conversationId: undefined };
    expect(buildUpsertSql(noConvId as any)).toBeNull();

    // Should return null if cost is zero and subagentUsd is zero
    const zeroCost = { ...validMetrics, cost: { totalUsd: 0, subagentUsd: 0 } };
    expect(buildUpsertSql(zeroCost as any)).toBeNull();
  });

  it('initializes the SQLite ledger database file on disk with WAL mode', () => {
    const success = initLedgerDb(testDbPath);
    expect(success).toBe(true);
    expect(fs.existsSync(testDbPath)).toBe(true);

    const schemaOut = cp.execFileSync('sqlite3', [testDbPath, '.schema'], { encoding: 'utf8' });
    expect(schemaOut).toContain('CREATE TABLE session_spend');
  });

  it('records session spend and computes accurate analytics via querySpendStats', () => {
    initLedgerDb(testDbPath);

    // Insert 2 sample sessions
    const nowUnix = Math.floor(Date.now() / 1000);
    const sqlInsert = `
INSERT INTO session_spend (conversation_id, session_name, workspace, model, cost_usd, subagent_usd, is_estimated, input_tokens, cache_tokens, step_count, started_at, updated_at) VALUES ('c1', 'sess1', 'lab/hud', 'Gemini 3.1 Pro', 0.050, 0.010, 0, 40000, 160000, 8, ${nowUnix}, ${nowUnix});
INSERT INTO session_spend (conversation_id, session_name, workspace, model, cost_usd, subagent_usd, is_estimated, input_tokens, cache_tokens, step_count, started_at, updated_at) VALUES ('c2', 'sess2', 'lab/hud', 'Gemini 3.6 Flash', 0.015, 0.000, 1, 60000, 240000, 12, ${nowUnix}, ${nowUnix});
INSERT INTO session_spend (conversation_id, session_name, workspace, model, cost_usd, subagent_usd, is_estimated, input_tokens, cache_tokens, step_count, started_at, updated_at) VALUES ('c3', 'sess3', 'lab/other', 'Gemini 3.6 Flash', 0.020, 0.005, 0, 50000, 50000, 5, ${nowUnix}, ${nowUnix});
`;
    cp.execFileSync('sqlite3', [testDbPath, sqlInsert]);

    const stats = querySpendStats(testDbPath);
    expect(stats.todaySessions).toBe(3);
    expect(stats.todayUsd).toBeCloseTo(0.085, 4);
    expect(stats.todaySubagentUsd).toBeCloseTo(0.015, 4);
    expect(stats.weekUsd).toBeCloseTo(0.085, 4);
    expect(stats.allTimeUsd).toBeCloseTo(0.085, 4);

    expect(stats.totalInputTokens).toBe(150000);
    expect(stats.totalCacheTokens).toBe(450000);
    // 450k / (150k + 450k) = 75.0%
    expect(stats.cacheHitPercentage).toBe(75);

    expect(stats.models).toHaveLength(2);
    expect(stats.models[0]?.model).toBe('Gemini 3.1 Pro');
    expect(stats.models[0]?.costUsd).toBeCloseTo(0.050, 4);
    expect(stats.models[1]?.model).toBe('Gemini 3.6 Flash');
    expect(stats.models[1]?.costUsd).toBeCloseTo(0.035, 4);

    expect(stats.workspaces).toHaveLength(2);
    expect(stats.workspaces[0]?.workspace).toBe('lab/hud');
    expect(stats.workspaces[0]?.costUsd).toBeCloseTo(0.065, 4);
  });

  it('formats spend stats into a clean markdown report via formatSpendStatsReport', () => {
    const mockStats: SpendStats = {
      todayUsd: 0.085,
      todaySubagentUsd: 0.015,
      todaySessions: 3,
      weekUsd: 1.25,
      weekSessions: 12,
      allTimeUsd: 5.42,
      allTimeSessions: 45,
      totalInputTokens: 250000,
      totalCacheTokens: 750000,
      cacheHitPercentage: 75.0,
      models: [
        { model: 'Gemini 3.1 Pro', sessions: 20, tokens: 150000, costUsd: 3.50 },
        { model: 'Gemini 3.6 Flash', sessions: 25, tokens: 100000, costUsd: 1.92 }
      ],
      workspaces: [
        { workspace: 'lab/antigravity-cli-hud', sessions: 30, costUsd: 4.10 },
        { workspace: 'lab/authz-go', sessions: 15, costUsd: 1.32 }
      ]
    };

    const report = formatSpendStatsReport(mockStats);
    expect(report).toContain('# 📊 Antigravity AI Spend & Token Efficiency Report');
    expect(report).toContain('**Today\'s Spend**: $0.085 across 3 session(s) (subagents: $0.015)');
    expect(report).toContain('**Last 7 Days Spend**: $1.250 across 12 session(s)');
    expect(report).toContain('**Overall Cache Hit Rate**: **75%**');
    expect(report).toContain('| **Gemini 3.1 Pro** | 20 | 150.0k | $3.5000 |');
    expect(report).toContain('| `lab/antigravity-cli-hud` | 30 | $4.1000 |');
  });

  it('handles non-existent database file gracefully without throwing', () => {
    const fakePath = '/non/existent/path/never_created.db';
    const stats = querySpendStats(fakePath);
    expect(stats.allTimeUsd).toBe(0);
    expect(stats.todaySessions).toBe(0);
    expect(stats.models).toEqual([]);
  });

  it('migrates legacy 12-column databases idempotently and persists output_tokens & cache_creation_tokens', () => {
    // 1. Seed a legacy v1.7.0 12-column database
    const nowUnix = Math.floor(Date.now() / 1000);
    const legacySql = `
CREATE TABLE session_spend (
  conversation_id TEXT PRIMARY KEY,
  session_name TEXT,
  workspace TEXT,
  model TEXT,
  cost_usd REAL DEFAULT 0.0,
  subagent_usd REAL DEFAULT 0.0,
  is_estimated INTEGER DEFAULT 0,
  input_tokens INTEGER DEFAULT 0,
  cache_tokens INTEGER DEFAULT 0,
  step_count INTEGER DEFAULT 0,
  started_at INTEGER,
  updated_at INTEGER
);
INSERT INTO session_spend VALUES ('legacy-1', 'old-sess', 'lab/hud', 'Gemini 4 Neon', 0.10, 0.0, 0, 10000, 20000, 4, ${nowUnix}, ${nowUnix});
`;
    cp.execFileSync('sqlite3', [testDbPath, legacySql]);

    // 2. Run migration twice (must be idempotent) and record a v1.8.0 session with output & cache-creation tokens
    expect(initLedgerDb(testDbPath)).toBe(true);
    expect(initLedgerDb(testDbPath)).toBe(true);

    const metrics: ParsedMetrics = {
      conversationId: 'new-2',
      sessionName: 'new-sess',
      workspace: 'lab/hud',
      model: 'Gemini 4 Neon',
      totalInputTokens: 30000,
      totalOutputTokens: 7500,
      cacheTokens: 60000,
      cacheCreationTokens: 12000,
      stepCount: 6,
      cost: {
        totalUsd: 0.25,
        subagentUsd: 0.05,
        estimated: false
      }
    } as ParsedMetrics;
    recordSessionSpendAsync(metrics, testDbPath);

    // 3. Query stats and verify legacy row survived + new metrics aggregated
    const stats = querySpendStats(testDbPath);
    expect(stats.allTimeSessions).toBe(2);
    expect(stats.allTimeUsd).toBeCloseTo(0.35, 4);
    expect(stats.totalInputTokens).toBe(40000);
    expect(stats.totalCacheTokens).toBe(80000);
    expect(stats.totalOutputTokens).toBe(7500);
    expect(stats.totalCacheCreationTokens).toBe(12000);

    const report = formatSpendStatsReport(stats);
    expect(report).toContain('**Output Tokens**: 7.5k tokens');
    expect(report).toContain('**Cache Write Tokens**: 12.0k tokens');
  });

  it('migrates v1.8.0 databases to persist canonical model_id and surfaces it in spend stats', () => {
    const nowUnix = Math.floor(Date.now() / 1000);
    const v18Sql = `
CREATE TABLE session_spend (
  conversation_id TEXT PRIMARY KEY,
  session_name TEXT,
  workspace TEXT,
  model TEXT,
  cost_usd REAL DEFAULT 0.0,
  subagent_usd REAL DEFAULT 0.0,
  is_estimated INTEGER DEFAULT 0,
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  cache_tokens INTEGER DEFAULT 0,
  cache_creation_tokens INTEGER DEFAULT 0,
  step_count INTEGER DEFAULT 0,
  started_at INTEGER,
  updated_at INTEGER
);
INSERT INTO session_spend VALUES ('v18-1', 'old-v18', 'lab/hud', 'Gemini 4 Neon', 0.12, 0.0, 0, 10000, 2000, 30000, 1000, 4, ${nowUnix}, ${nowUnix});
`;
    cp.execFileSync('sqlite3', [testDbPath, v18Sql]);

    expect(initLedgerDb(testDbPath)).toBe(true);

    const metrics: ParsedMetrics = {
      conversationId: 'v19-1',
      sessionName: 'new-v19',
      workspace: 'lab/hud',
      model: 'Gemini 4 Neon',
      modelId: 'gemini-4-neon-medium',
      totalInputTokens: 20000,
      totalOutputTokens: 5000,
      cacheTokens: 40000,
      cacheCreationTokens: 3000,
      stepCount: 5,
      cost: {
        totalUsd: 0.18,
        subagentUsd: 0.02,
        estimated: false
      }
    } as ParsedMetrics;
    recordSessionSpendAsync(metrics, testDbPath);

    const stats = querySpendStats(testDbPath);
    expect(stats.models).toHaveLength(1);
    expect(stats.models[0]?.model).toBe('Gemini 4 Neon');
    expect(stats.models[0]?.modelId).toBe('gemini-4-neon-medium');
    expect(stats.models[0]?.sessions).toBe(2);

    const report = formatSpendStatsReport(stats);
    expect(report).toContain('| **Gemini 4 Neon** (`gemini-4-neon-medium`) | 2 | 30.0k | $0.3000 |');
  });
});
