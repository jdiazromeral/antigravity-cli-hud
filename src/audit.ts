import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as cp from 'child_process';
import * as crypto from 'crypto';
import { fileURLToPath } from 'url';
import { SKILL_ICONS } from './formatter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface TelemetryGap {
  field: string;
  status: 'implemented' | 'experimental' | 'missing';
  note?: string;
}

export interface ReflectedStructField {
  name: string;
  goType: string;
  jsonTag?: string | undefined;
  jsonName?: string | undefined;
}

export interface ReflectedStruct {
  name: string;
  fields: ReflectedStructField[];
}

export interface MissingSkillIcon {
  name: string;
  declaredIcon?: string | undefined;
  location: string;
}

export interface Recommendation {
  priority: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
}

export interface AuditResult {
  binaryPath: string;
  binaryVersion: string;
  binaryHash: string;
  changelogSnippet: string;
  discoveredSubcommands: string[];
  discoveredFlags: string[];
  telemetryStructs: string[];
  telemetryJsonTags: string[];
  reflectedStructs?: ReflectedStruct[] | undefined;
  telemetryGaps: TelemetryGap[];
  missingSkillIcons: MissingSkillIcon[];
  recommendations: Recommendation[];
}

export function findAgyBinaryPath(): string {
  if (process.env.AGY_BIN_PATH && fs.existsSync(process.env.AGY_BIN_PATH)) {
    return path.resolve(process.env.AGY_BIN_PATH);
  }

  const commonPaths = [
    path.join(os.homedir(), '.local', 'bin', 'agy'),
    '/usr/local/bin/agy',
    '/opt/homebrew/bin/agy',
    '/usr/bin/agy'
  ];

  for (const p of commonPaths) {
    if (fs.existsSync(p)) return p;
  }

  try {
    const whichOut = cp.execSync('which agy', { encoding: 'utf8' }).trim();
    if (whichOut && fs.existsSync(whichOut)) return whichOut;
  } catch {}

  return commonPaths[0]!;
}

export function extractBinaryStrings(binPath: string): string[] {
  if (!fs.existsSync(binPath)) return [];
  try {
    const out = cp.execFileSync('strings', [binPath], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024
    });
    return out.split('\n').map(s => s.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

export function extractSubcommandsAndFlags(binPath: string): { subcommands: string[], flags: string[] } {
  const subcommands: string[] = [];
  const flags: string[] = [];

  if (!fs.existsSync(binPath)) return { subcommands, flags };

  try {
    const res = cp.spawnSync(binPath, ['--help'], { encoding: 'utf8' });
    const helpOut = (res.stdout || '') + '\n' + (res.stderr || '');
    const lines = helpOut.split('\n');

    let inSubcommands = false;
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('Available subcommands:')) {
        inSubcommands = true;
        continue;
      }
      if (inSubcommands) {
        if (!trimmed) continue;
        const match = trimmed.match(/^([a-z0-9-]+)\s+/);
        if (match && match[1]) {
          subcommands.push(match[1]);
        }
      } else {
        const flagMatch = trimmed.match(/^--([a-z0-9-]+)/);
        if (flagMatch && flagMatch[1]) {
          flags.push(`--${flagMatch[1]}`);
        }
      }
    }
  } catch {}

  return {
    subcommands: Array.from(new Set(subcommands)).sort(),
    flags: Array.from(new Set(flags)).sort()
  };
}

export function extractTelemetryStructsAndTags(stringsList: string[]): { structs: string[], tags: string[] } {
  const structSet = new Set<string>();
  const tagSet = new Set<string>();

  for (const s of stringsList) {
    // Go statusline structs & symbols
    const structMatches = s.match(/(StatusLine[A-Za-z0-9_]+)/g);
    if (structMatches) {
      for (const m of structMatches) structSet.add(m);
    }

    // Go JSON tags (e.g. json:"tag_name", json:"tag_name,omitempty", json:"tag_name,omitzero")
    const tagMatches = s.matchAll(/json:"([a-z0-9_]+)(?:,[^"]*)?"/g);
    for (const match of tagMatches) {
      if (match[1]) {
        tagSet.add(match[1]);
      }
    }
  }

  return {
    structs: Array.from(structSet).sort(),
    tags: Array.from(tagSet).sort()
  };
}

interface MachOSection {
  name: string;
  addr: bigint;
  size: bigint;
  foff: number;
}

function readUvarint(buf: Buffer, offset: number): { value: number; next: number } | null {
  let value = 0;
  let shift = 0;
  let idx = offset;
  while (idx < buf.length && shift < 35) {
    const b = buf[idx++]!;
    value |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return { value, next: idx };
    }
    shift += 7;
  }
  return null;
}

function readGoAbiName(buf: Buffer, foff: number | null): { name: string; tag?: string | undefined } | null {
  if (foff === null || foff < 0 || foff >= buf.length) return null;
  const flags = buf[foff]!;
  const nameLenRes = readUvarint(buf, foff + 1);
  if (!nameLenRes || nameLenRes.value < 0 || nameLenRes.value > 512 || nameLenRes.next + nameLenRes.value > buf.length) {
    return null;
  }
  const name = buf.subarray(nameLenRes.next, nameLenRes.next + nameLenRes.value).toString('utf8');
  let idx = nameLenRes.next + nameLenRes.value;
  let tag: string | undefined = undefined;
  if ((flags & 0x02) !== 0) {
    const tagLenRes = readUvarint(buf, idx);
    if (tagLenRes && tagLenRes.value >= 0 && tagLenRes.value <= 512 && tagLenRes.next + tagLenRes.value <= buf.length) {
      tag = buf.subarray(tagLenRes.next, tagLenRes.next + tagLenRes.value).toString('utf8');
    }
  }
  return { name, tag };
}

function normalizeGoTypeName(rawName: string, tflag: number): string {
  // Go abi.TFlagExtraStar (1 << 1) prefixes type names with a synthetic '*'
  if ((tflag & 0x02) !== 0 && rawName.startsWith('*')) {
    return rawName.slice(1);
  }
  return rawName;
}

function parseJsonNameFromTag(tag?: string): string | undefined {
  if (!tag) return undefined;
  const m = tag.match(/json:"([^"]*)"/);
  if (!m || !m[1]) return undefined;
  const first = m[1].split(',')[0]?.trim();
  if (!first || first === '-') return undefined;
  return first;
}

export function reflectGoStatusLineStructs(binPath: string): ReflectedStruct[] {
  if (!binPath || !fs.existsSync(binPath)) return [];

  let buf: Buffer;
  try {
    buf = fs.readFileSync(binPath);
  } catch {
    return [];
  }

  // Require 64-bit little-endian Mach-O header (MH_MAGIC_64 = 0xfeedfacf)
  if (buf.length < 32 || buf.readUInt32LE(0) !== 0xfeedfacf) {
    return [];
  }

  const ncmds = buf.readUInt32LE(16);
  const sections: MachOSection[] = [];
  let off = 32;

  for (let i = 0; i < ncmds && off + 8 <= buf.length; i++) {
    const cmd = buf.readUInt32LE(off);
    const cmdsize = buf.readUInt32LE(off + 4);
    if (cmdsize < 8 || off + cmdsize > buf.length) break;

    // LC_SEGMENT_64 = 0x19
    if (cmd === 0x19 && off + 72 <= buf.length) {
      const nsects = buf.readUInt32LE(off + 64);
      let sectOff = off + 72;
      for (let s = 0; s < nsects && sectOff + 80 <= off + cmdsize; s++) {
        const sname = buf.subarray(sectOff, sectOff + 16).toString('utf8').replace(/\0+$/, '');
        const addr = buf.readBigUInt64LE(sectOff + 32);
        const size = buf.readBigUInt64LE(sectOff + 40);
        const foff = buf.readUInt32LE(sectOff + 48);
        sections.push({ name: sname, addr, size, foff });
        sectOff += 80;
      }
    }
    off += cmdsize;
  }

  const goTypeSec = sections.find(s => s.name === '__go_type');
  const rodataSec = sections.find(s => s.name === '__rodata');
  if (!goTypeSec || !rodataSec) return [];

  const v2f = (vaddr: bigint): number | null => {
    for (const s of sections) {
      if (vaddr >= s.addr && vaddr < s.addr + s.size) {
        return s.foff + Number(vaddr - s.addr);
      }
    }
    return null;
  };

  const f2v = (foff: number): bigint | null => {
    for (const s of sections) {
      const sSize = Number(s.size);
      if (foff >= s.foff && foff < s.foff + sSize) {
        return s.addr + BigInt(foff - s.foff);
      }
    }
    return null;
  };

  const gtStart = goTypeSec.foff;
  const gtEnd = Math.min(buf.length, goTypeSec.foff + Number(goTypeSec.size));
  const candidateBases: bigint[] = [goTypeSec.addr, rodataSec.addr];

  const needle = Buffer.from('*types.StatusLine', 'utf8');
  const seenStructNames = new Set<string>();
  const results: ReflectedStruct[] = [];

  let searchPos = 0;
  while (searchPos < buf.length) {
    const matchPos = buf.indexOf(needle, searchPos);
    if (matchPos === -1) break;
    searchPos = matchPos + 1;

    // Locate the Go abi.Name header 2 bytes before the string (1 byte flags + 1 byte len for names < 128 bytes)
    if (matchPos < 2) continue;
    const nameFoff = matchPos - 2;
    const abiName = readGoAbiName(buf, nameFoff);
    if (!abiName || !/^\*types\.StatusLine[A-Za-z0-9_]+$/.test(abiName.name)) continue;

    const cleanStructName = abiName.name.slice(1);
    if (seenStructNames.has(cleanStructName)) continue;

    const nameVaddr = f2v(nameFoff);
    if (nameVaddr === null) continue;

    let decoded = false;
    for (const baseAddr of candidateBases) {
      const rel = nameVaddr - baseAddr;
      if (rel < -0x7fffffffn || rel > 0x7fffffffn) continue;

      const relBuf = Buffer.alloc(4);
      relBuf.writeInt32LE(Number(rel), 0);

      let scan = gtStart;
      while (scan < gtEnd) {
        const hit = buf.indexOf(relBuf, scan);
        if (hit === -1 || hit >= gtEnd) break;
        scan = hit + 1;

        const typeFoff = hit - 40;
        if (typeFoff < gtStart || typeFoff + 80 > buf.length) continue;

        const kind = buf[typeFoff + 23]! & 0x1f;
        if (kind !== 25) continue; // reflect.Struct = 25

        const fieldsPtr = buf.readBigUInt64LE(typeFoff + 56);
        const fieldsLen = Number(buf.readBigUInt64LE(typeFoff + 64));
        const fieldsCap = Number(buf.readBigUInt64LE(typeFoff + 72));
        if (fieldsLen <= 0 || fieldsLen > 128 || fieldsLen !== fieldsCap) continue;

        const fieldsFoff = v2f(fieldsPtr);
        if (fieldsFoff === null || fieldsFoff + fieldsLen * 24 > buf.length) continue;

        const fields: ReflectedStructField[] = [];
        let validFields = true;
        for (let j = 0; j < fieldsLen; j++) {
          const fNamePtr = buf.readBigUInt64LE(fieldsFoff + j * 24);
          const fTypPtr = buf.readBigUInt64LE(fieldsFoff + j * 24 + 8);

          const fNameObj = readGoAbiName(buf, v2f(fNamePtr));
          const fTypFoff = v2f(fTypPtr);
          if (!fNameObj || fTypFoff === null || fTypFoff + 44 > buf.length) {
            validFields = false;
            break;
          }

          const fTFlag = buf[fTypFoff + 20]!;
          const fTypStrOff = buf.readInt32LE(fTypFoff + 40);
          const fTypNameObj = readGoAbiName(buf, v2f(baseAddr + BigInt(fTypStrOff)));
          const goType = fTypNameObj ? normalizeGoTypeName(fTypNameObj.name, fTFlag) : 'unknown';

          fields.push({
            name: fNameObj.name,
            goType,
            jsonTag: fNameObj.tag,
            jsonName: parseJsonNameFromTag(fNameObj.tag)
          });
        }

        if (validFields && fields.length > 0) {
          seenStructNames.add(cleanStructName);
          results.push({ name: cleanStructName, fields });
          decoded = true;
          break;
        }
      }
      if (decoded) break;
    }
  }

  return results.sort((a, b) => a.name.localeCompare(b.name));
}

export function auditMissingSkillIcons(searchDirsOverride?: string[]): MissingSkillIcon[] {
  const missing: MissingSkillIcon[] = [];
  const searchDirs = searchDirsOverride || [
    path.join(os.homedir(), '.gemini', 'config', 'plugins'),
    path.join(os.homedir(), '.gemini', 'config', 'skills'),
    path.join(os.homedir(), '.gemini', 'skills'),
    path.join(os.homedir(), '.agents', 'skills'),
    path.join(os.homedir(), '.gemini', 'antigravity-cli', 'builtin', 'skills')
  ];

  const registeredSkills = new Set(Object.keys(SKILL_ICONS).map(s => s.toLowerCase()));
  const seenMissingSkills = new Set<string>();

  for (const baseDir of searchDirs) {
    if (!fs.existsSync(baseDir)) continue;
    try {
      const visited = new Set<string>();
      const walkSkills = (dir: string) => {
        let realDir = dir;
        try {
          realDir = fs.realpathSync(dir);
        } catch {}
        if (visited.has(realDir)) return;
        visited.add(realDir);

        let entries: fs.Dirent[] = [];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }

        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          let isDir = entry.isDirectory();
          if (!isDir && entry.isSymbolicLink()) {
            try {
              isDir = fs.statSync(fullPath).isDirectory();
            } catch {
              isDir = false;
            }
          }

          if (isDir) {
            const skillFile = path.join(fullPath, 'SKILL.md');
            if (fs.existsSync(skillFile)) {
              const skillName = entry.name.toLowerCase();
              let icon: string | undefined = undefined;
              try {
                const content = fs.readFileSync(skillFile, 'utf8');
                const match = content.match(/icon:\s*([^\r\n]+)/);
                if (match && match[1]) icon = match[1].trim();
              } catch {}

              if (!registeredSkills.has(skillName) && !seenMissingSkills.has(skillName)) {
                seenMissingSkills.add(skillName);
                missing.push({
                  name: entry.name,
                  declaredIcon: icon,
                  location: skillFile
                });
              }
            } else {
              walkSkills(fullPath);
            }
          }
        }
      };
      walkSkills(baseDir);
    } catch {}
  }

  return missing;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\r\n]*/g, '');
}

function extractAntigravityPayloadBody(source: string): string | null {
  const marker = 'export interface AntigravityPayload';
  const startIdx = source.indexOf(marker);
  if (startIdx === -1) return null;
  const openBrace = source.indexOf('{', startIdx);
  if (openBrace === -1) return null;

  let depth = 0;
  for (let i = openBrace; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(openBrace + 1, i);
      }
    }
  }
  return null;
}

export function isFieldDeclaredInParser(parserContent: string, key: string): boolean {
  if (!parserContent || !key) return false;
  const escaped = escapeRegExp(key);
  const payloadBody = extractAntigravityPayloadBody(parserContent);
  if (payloadBody !== null) {
    const cleanBody = stripComments(payloadBody);
    const propRegex = new RegExp(`(?:^|[\\s{;])["']?${escaped}["']?\\s*\\??:`);
    return propRegex.test(cleanBody);
  }
  // Fallback for bundled JS (e.g., dist/index.js) where TypeScript interfaces are erased
  const cleanJs = stripComments(parserContent);
  const jsAccessRegex = new RegExp(`(?:\\.${escaped}\\b|\\[['"]${escaped}['"]\\])`);
  return jsAccessRegex.test(cleanJs);
}

export function auditTelemetryGaps(
  discoveredTags: string[],
  reflectedStructs?: ReflectedStruct[],
  parserContentOverride?: string
): TelemetryGap[] {
  // Read parser.ts / index.js to inspect active known payload keys
  let parserContent = parserContentOverride ?? '';
  if (parserContentOverride === undefined) {
    const candidateParserPaths = [
      path.resolve(__dirname, 'parser.ts'),
      path.resolve(__dirname, 'parser.js'),
      path.resolve(__dirname, '../src/parser.ts'),
      path.resolve(process.cwd(), 'src/parser.ts'),
      path.resolve(process.cwd(), 'src/parser.js'),
      path.join(os.homedir(), '.gemini', 'config', 'plugins', 'hud', 'dist', 'index.js')
    ];
    for (const p of candidateParserPaths) {
      if (fs.existsSync(p)) {
        parserContent = fs.readFileSync(p, 'utf8');
        break;
      }
    }
  }

  const candidateTelemetryKeys = [
    'agent_state', 'conversation_title', 'model', 'context_window', 'cost', 'total_usd', 'subagent_usd',
    'estimated', 'quota', 'subagents', 'vcs', 'vim', 'voice', 'audio', 'mic_serve',
    'credits', 'dangerously_skip_permissions', 'task_count', 'plan_tier', 'editor_mode',
    'tool_confirmation_pending', 'cycle_mode', 'pending_input_count', 'battle',
    'banked_resets', 'product', 'total_output_tokens', 'cache_creation_input_tokens',
    'remaining_percentage', 'reset_time', 'memory'
  ];

  const gaps: TelemetryGap[] = [];
  const seenFields = new Set<string>();

  for (const key of candidateTelemetryKeys) {
    const inBinary = discoveredTags.includes(key);
    const inParser = isFieldDeclaredInParser(parserContent, key);

    if (inBinary && inParser) {
      seenFields.add(key);
      if (key === 'voice' || key === 'mic_serve' || key === 'audio') {
        gaps.push({ field: key, status: 'experimental', note: 'Implemented via experimental block & forward-compatible schema' });
      } else {
        gaps.push({ field: key, status: 'implemented', note: 'Fully parsed and rendered in HUD' });
      }
    } else if (inBinary && !inParser) {
      seenFields.add(key);
      gaps.push({ field: key, status: 'missing', note: 'Discovered in binary JSON tags but missing from AntigravityPayload' });
    }
  }

  if (reflectedStructs && reflectedStructs.length > 0) {
    const excludedConfigStructs = new Set(['types.StatusLineConfig']);
    for (const st of reflectedStructs) {
      if (excludedConfigStructs.has(st.name)) continue;
      for (const field of st.fields) {
        const key = field.jsonName;
        if (!key || seenFields.has(key)) continue;
        seenFields.add(key);
        const inParser = isFieldDeclaredInParser(parserContent, key);
        if (inParser) {
          gaps.push({
            field: key,
            status: 'implemented',
            note: `Reflected in ${st.name} (${field.goType}) — parsed in HUD`
          });
        } else {
          gaps.push({
            field: key,
            status: 'missing',
            note: `Reflected in ${st.name} (${field.goType}) — missing from AntigravityPayload`
          });
        }
      }
    }
  }

  return gaps;
}

export function auditAgy(binPath: string = findAgyBinaryPath()): AuditResult {
  const binaryExists = fs.existsSync(binPath);
  let version = 'unknown';
  let hash = '';
  let changelog = '';

  if (binaryExists) {
    try {
      const verOut = cp.execFileSync(binPath, ['--version'], { encoding: 'utf8' }).trim();
      version = verOut || 'unknown';
    } catch {}

    try {
      const buf = fs.readFileSync(binPath);
      hash = crypto.createHash('sha256').update(buf).digest('hex').substring(0, 12);
    } catch {}

    try {
      const clOut = cp.execFileSync(binPath, ['changelog'], { encoding: 'utf8', timeout: 2000 });
      changelog = clOut.split('\n').slice(0, 20).join('\n').trim();
    } catch {}
  }

  const { subcommands, flags } = extractSubcommandsAndFlags(binPath);
  const stringsList = extractBinaryStrings(binPath);
  const { structs, tags } = extractTelemetryStructsAndTags(stringsList);
  const reflectedStructs = reflectGoStatusLineStructs(binPath);
  const telemetryGaps = auditTelemetryGaps(tags, reflectedStructs);
  const missingSkillIcons = auditMissingSkillIcons();

  const recommendations: Recommendation[] = [];

  const missingFields = telemetryGaps.filter(g => g.status === 'missing');
  if (missingFields.length > 0) {
    recommendations.push({
      priority: 'high',
      title: `Implement Missing Telemetry Fields (${missingFields.map(f => f.field).join(', ')})`,
      detail: `New telemetry fields discovered in ${binPath} should be added to AntigravityPayload in src/parser.ts.`
    });
  }

  if (missingSkillIcons.length > 0) {
    recommendations.push({
      priority: 'medium',
      title: `Brand Missing Skills in SKILL_ICONS (${missingSkillIcons.length} skills)`,
      detail: `Add icon mappings in src/formatter.ts for: ${missingSkillIcons.map(s => s.name).join(', ')}.`
    });
  }

  if (subcommands.includes('mic-serve') && !telemetryGaps.some(g => g.field === 'mic_serve' && g.status === 'implemented')) {
    recommendations.push({
      priority: 'low',
      title: 'Maintain Remote Audio Streaming Support',
      detail: 'Keep /hud:voice skill up-to-date with agy mic-serve flags and port configurations.'
    });
  }

  return {
    binaryPath: binPath,
    binaryVersion: version,
    binaryHash: hash,
    changelogSnippet: changelog,
    discoveredSubcommands: subcommands,
    discoveredFlags: flags,
    telemetryStructs: structs,
    telemetryJsonTags: tags,
    reflectedStructs: reflectedStructs.length > 0 ? reflectedStructs : undefined,
    telemetryGaps,
    missingSkillIcons,
    recommendations
  };
}

export function formatAuditReport(res: AuditResult): string {
  const lines: string[] = [];

  lines.push('# 🔍 Antigravity CLI vs HUD Telemetry Audit Report');
  lines.push('');
  lines.push(`- **Target Binary**: \`${res.binaryPath}\``);
  lines.push(`- **Detected Version**: **${res.binaryVersion}** (SHA: \`${res.binaryHash || 'unknown'}\`)`);
  lines.push(`- **Audit Timestamp**: ${new Date().toISOString()}`);
  lines.push('');

  lines.push('## 1. 📡 Telemetry Payload & Schema Gaps');
  if (res.reflectedStructs && res.reflectedStructs.length > 0) {
    lines.push(`*Reflected **${res.reflectedStructs.length}** Go \`StatusLine*\` structs directly from binary ABI metadata.*`);
    lines.push('');
  }
  lines.push('| Field / Struct | Status in HUD | Details / Action |');
  lines.push('| :--- | :---: | :--- |');
  for (const g of res.telemetryGaps) {
    const icon = g.status === 'implemented' ? '✅ Implemented' : (g.status === 'experimental' ? '🧪 Experimental' : '❌ Missing');
    lines.push(`| \`${g.field}\` | ${icon} | ${g.note || ''} |`);
  }
  lines.push('');

  if (res.missingSkillIcons.length > 0) {
    lines.push('## 2. 🎨 Unregistered Skill Icons');
    lines.push('| Skill Name | Declared Icon | Location |');
    lines.push('| :--- | :---: | :--- |');
    for (const s of res.missingSkillIcons) {
      lines.push(`| **${s.name}** | ${s.declaredIcon || '*(none)*'} | \`${s.location}\` |`);
    }
    lines.push('');
  } else {
    lines.push('## 2. 🎨 Skill Icon Branding');
    lines.push('✅ All installed and ecosystem skills have mapped emoji branding in `SKILL_ICONS`.');
    lines.push('');
  }

  lines.push('## 3. 🧩 Discovered CLI Subcommands & Flags');
  lines.push(`- **Available Subcommands (${res.discoveredSubcommands.length})**: ${res.discoveredSubcommands.map(s => `\`${s}\``).join(', ')}`);
  lines.push(`- **Key CLI Flags (${res.discoveredFlags.length})**: ${res.discoveredFlags.map(f => `\`${f}\``).join(', ')}`);
  lines.push('');

  if (res.recommendations.length > 0) {
    lines.push('## 4. 🎯 Actionable Upgrade Plan');
    for (let i = 0; i < res.recommendations.length; i++) {
      const r = res.recommendations[i]!;
      const badge = r.priority === 'high' ? '🔴 High Priority' : (r.priority === 'medium' ? '🟡 Medium Priority' : '🟢 Low Priority');
      lines.push(`### Option ${i + 1}: ${r.title} (${badge})`);
      lines.push(r.detail);
      lines.push('');
    }
  } else {
    lines.push('## 4. 🎯 Actionable Upgrade Plan');
    lines.push('🎉 **HUD is 100% in parity with the active Antigravity CLI binary! No telemetry gaps detected.**');
    lines.push('');
  }

  if (res.changelogSnippet) {
    lines.push('## 📜 Latest CLI Changelog');
    lines.push('```text');
    lines.push(res.changelogSnippet);
    lines.push('```');
    lines.push('');
  }

  return lines.join('\n');
}
