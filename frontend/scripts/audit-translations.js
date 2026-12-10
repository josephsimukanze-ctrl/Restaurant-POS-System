#!/usr/bin/env node
/**
 * Audit translation coverage across the codebase.
 *
 * Usage:
 *   node scripts/audit-translations.js               # dry run (report only)
 *   node scripts/audit-translations.js --fix         # append missing keys
 *   node scripts/audit-translations.js --fix --lang=am
 *   node scripts/audit-translations.js --write-report
 */

const fs = require('fs');
const path = require('path');

/* -------------------------------------------------------------------------- */
/*                                   Config                                   */
/* -------------------------------------------------------------------------- */

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const LANG_FILE = path.join(SRC, 'context', 'LanguageContext.js');
const REPORT_FILE = path.join(ROOT, 'translation-audit-report.txt');

const SOURCE_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx'];
const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'build',
  'dist',
  'coverage',
  '.next',
  '.cache',
]);

const args = process.argv.slice(2);
const FIX = args.includes('--fix');
const WRITE_REPORT = args.includes('--write-report');
const LANG_ARG = (args.find((a) => a.startsWith('--lang=')) || '').split('=')[1];

/* -------------------------------------------------------------------------- */
/*                                   Colors                                   */
/* -------------------------------------------------------------------------- */

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
};

const log = (...a) => console.log(...a);

/* -------------------------------------------------------------------------- */
/*                            Extract t() keys                                */
/* -------------------------------------------------------------------------- */

/**
 * Finds all `t('...')` / `t("...")` calls in a source file.
 * Handles:
 *   t('key')
 *   t("key")
 *   t(`key`)          → literal template
 *   t('key', {...})   → ignores second arg
 *   multiline
 * Escaped quotes inside strings are preserved literally.
 */
function extractTKeys(source) {
  const keys = new Set();
  // Match t( followed by a quoted string literal
  const re = /\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`)/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    const key = m[1] ?? m[2] ?? m[3];
    if (key !== undefined && key.length > 0) {
      // Skip keys that look like interpolated templates
      if (key.includes('${')) continue;
      keys.add(key);
    }
  }
  return keys;
}

/**
 * Walks a directory recursively, yielding file paths matching the extensions.
 */
function* walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.') continue;
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(full);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name);
      if (SOURCE_EXTENSIONS.includes(ext)) {
        yield full;
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                       Extract keys from LanguageContext                    */
/* -------------------------------------------------------------------------- */

/**
 * Extracts the keys of the `am` and `ti` object literals from
 * LanguageContext.js using a bracket-depth scanner.
 * Returns { am: Set, ti: Set, rawFile, replacements }.
 */
function extractTranslationKeys(langFile) {
  if (!fs.existsSync(langFile)) {
    throw new Error(`LanguageContext not found at ${langFile}`);
  }
  const src = fs.readFileSync(langFile, 'utf8');

  function sliceObject(varName) {
    const startRe = new RegExp(`const\\s+${varName}\\s*=\\s*\\{`);
    const match = startRe.exec(src);
    if (!match) return null;
    const startIdx = match.index + match[0].length - 1; // position of `{`
    let depth = 0;
    let inString = null;
    let inLineComment = false;
    let inBlockComment = false;
    let i = startIdx;
    while (i < src.length) {
      const ch = src[i];
      const next = src[i + 1];
      if (inLineComment) {
        if (ch === '\n') inLineComment = false;
        i++;
        continue;
      }
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i += 2;
          continue;
        }
        i++;
        continue;
      }
      if (inString) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === inString) inString = null;
        i++;
        continue;
      }
      if (ch === '/' && next === '/') {
        inLineComment = true;
        i += 2;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 2;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        inString = ch;
        i++;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          return { start: startIdx, end: i + 1, text: src.slice(startIdx, i + 1) };
        }
      }
      i++;
    }
    return null;
  }

  const amSlice = sliceObject('am');
  const tiSlice = sliceObject('ti');

  function parseKeys(objectText) {
    const keys = new Set();
    // Match `'key':` or `"key":` or `key:` at top level
    // We use a similar scanner to avoid picking up nested object keys
    let depth = 0;
    let inString = null;
    let i = 0;
    while (i < objectText.length) {
      const ch = objectText[i];
      if (inString) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === inString) inString = null;
        i++;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        // Capture key candidate at depth 1
        const quote = ch;
        let j = i + 1;
        let buf = '';
        while (j < objectText.length) {
          const cj = objectText[j];
          if (cj === '\\') {
            buf += objectText[j + 1] ?? '';
            j += 2;
            continue;
          }
          if (cj === quote) break;
          buf += cj;
          j++;
        }
        // Look ahead for `:` — must be at depth 1
        let k = j + 1;
        while (k < objectText.length && /\s/.test(objectText[k])) k++;
        if (depth === 1 && objectText[k] === ':') {
          keys.add(buf);
        }
        i = j + 1;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    return keys;
  }

  // The object text includes the outer `{` — we need to parse at depth 1
  const amKeys = amSlice ? parseKeys(amSlice.text) : new Set();
  const tiKeys = tiSlice ? parseKeys(tiSlice.text) : new Set();

  return { am: amKeys, ti: tiKeys, amSlice, tiSlice, src };
}

/* -------------------------------------------------------------------------- */
/*                              Scan all source                               */
/* -------------------------------------------------------------------------- */

function scanAll() {
  const used = new Map(); // key -> [files]
  for (const file of walk(SRC)) {
    const src = fs.readFileSync(file, 'utf8');
    const keys = extractTKeys(src);
    for (const key of keys) {
      if (!used.has(key)) used.set(key, []);
      used.get(key).push(path.relative(ROOT, file));
    }
  }
  return used;
}

/* -------------------------------------------------------------------------- */
/*                                   Report                                   */
/* -------------------------------------------------------------------------- */

function pad(str, len) {
  return str.length >= len ? str : str + ' '.repeat(len - str.length);
}

function buildReport({ used, am, ti }) {
  const usedKeys = new Set(used.keys());
  const missingAm = [...usedKeys].filter((k) => !am.has(k)).sort();
  const missingTi = [...usedKeys].filter((k) => !ti.has(k)).sort();
  const orphanAm = [...am].filter((k) => !usedKeys.has(k)).sort();
  const orphanTi = [...ti].filter((k) => !usedKeys.has(k)).sort();

  const lines = [];
  const hr = '─'.repeat(72);

  lines.push(hr);
  lines.push(`${C.bold}Translation Coverage Audit${C.reset}`);
  lines.push(hr);
  lines.push(`Total t() keys used in source:  ${C.bold}${usedKeys.size}${C.reset}`);
  lines.push(`Keys in am:                     ${am.size}`);
  lines.push(`Keys in ti:                     ${ti.size}`);
  lines.push('');

  lines.push(hr);
  lines.push(`${C.red}${C.bold}Missing from am (${missingAm.length})${C.reset}`);
  lines.push(hr);
  if (missingAm.length === 0) {
    lines.push(`${C.green}✓ All keys are covered.${C.reset}`);
  } else {
    for (const key of missingAm) {
      const files = used.get(key) || [];
      const where = files.slice(0, 3).join(', ') + (files.length > 3 ? ` (+${files.length - 3})` : '');
      lines.push(`  ${C.red}✗${C.reset} ${JSON.stringify(key)}  ${C.gray}— ${where}${C.reset}`);
    }
  }
  lines.push('');

  lines.push(hr);
  lines.push(`${C.red}${C.bold}Missing from ti (${missingTi.length})${C.reset}`);
  lines.push(hr);
  if (missingTi.length === 0) {
    lines.push(`${C.green}✓ All keys are covered.${C.reset}`);
  } else {
    for (const key of missingTi) {
      const files = used.get(key) || [];
      const where = files.slice(0, 3).join(', ') + (files.length > 3 ? ` (+${files.length - 3})` : '');
      lines.push(`  ${C.red}✗${C.reset} ${JSON.stringify(key)}  ${C.gray}— ${where}${C.reset}`);
    }
  }
  lines.push('');

  if (orphanAm.length > 0 || orphanTi.length > 0) {
    lines.push(hr);
    lines.push(`${C.yellow}${C.bold}Orphan keys (defined but never used)${C.reset}`);
    lines.push(hr);
    if (orphanAm.length > 0) {
      lines.push(`  ${C.yellow}am${C.reset} (${orphanAm.length}): ${orphanAm.map((k) => JSON.stringify(k)).join(', ')}`);
    }
    if (orphanTi.length > 0) {
      lines.push(`  ${C.yellow}ti${C.reset} (${orphanTi.length}): ${orphanTi.map((k) => JSON.stringify(k)).join(', ')}`);
    }
    lines.push('');
  }

  lines.push(hr);
  lines.push(`${C.bold}Coverage${C.reset}`);
  lines.push(hr);
  const amPct = usedKeys.size ? ((usedKeys.size - missingAm.length) / usedKeys.size) * 100 : 100;
  const tiPct = usedKeys.size ? ((usedKeys.size - missingTi.length) / usedKeys.size) * 100 : 100;
  lines.push(`  am: ${bar(amPct)} ${amPct.toFixed(1)}%`);
  lines.push(`  ti: ${bar(tiPct)} ${tiPct.toFixed(1)}%`);
  lines.push('');

  return {
    text: lines.join('\n'),
    missingAm,
    missingTi,
    orphanAm,
    orphanTi,
  };
}

function bar(pct) {
  const width = 30;
  const filled = Math.round((pct / 100) * width);
  return `${C.green}${'█'.repeat(filled)}${C.gray}${'░'.repeat(width - filled)}${C.reset}`;
}

/* -------------------------------------------------------------------------- */
/*                               Auto-fix                                     */
/* -------------------------------------------------------------------------- */

/**
 * Appends the missing keys just before the closing `}` of the am / ti object.
 * Uses the English key as the value placeholder, so nothing ever renders as
 * a raw key.
 */
function fixLanguageFile({ src, amSlice, tiSlice, missingAm, missingTi }) {
  // Process in reverse order so earlier offsets stay valid
  let out = src;

  if (missingAm.length > 0 && amSlice) {
    const insertion = buildInsertion(missingAm, 'am');
    out = out.slice(0, amSlice.end - 1) + insertion + out.slice(amSlice.end - 1);
  }

  if (missingTi.length > 0 && tiSlice) {
    // Recompute offsets since the string changed
    const amDelta = missingAm.length > 0
      ? buildInsertion(missingAm, 'am').length
      : 0;
    const insertion = buildInsertion(missingTi, 'ti');
    const adjustedEnd = tiSlice.end - 1 + amDelta;
    out = out.slice(0, adjustedEnd) + insertion + out.slice(adjustedEnd);
  }

  return out;
}

function buildInsertion(keys, lang) {
  const header = `\n\n  // ── Auto-added by audit-translations (${new Date().toISOString().slice(0, 10)}) ──\n`;
  const body = keys
    .map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(`[${lang}] ${k}`)},`)
    .join('\n');
  return `${header}${body}\n`;
}

/* -------------------------------------------------------------------------- */
/*                                   Main                                     */
/* -------------------------------------------------------------------------- */

function main() {
  log(`${C.cyan}${C.bold}▶ Scanning translations…${C.reset}`);

  const { am, ti, amSlice, tiSlice, src } = extractTranslationKeys(LANG_FILE);
  log(`  ${C.gray}am:${C.reset} ${am.size} keys   ${C.gray}ti:${C.reset} ${ti.size} keys`);

  const used = scanAll();
  log(`  ${C.gray}Found t() calls in ${new Set([...used.values()].flat()).size} files, ${used.size} unique keys${C.reset}`);
  log('');

  const report = buildReport({ used, am, ti });
  log(report.text);

  if (WRITE_REPORT) {
    fs.writeFileSync(REPORT_FILE, report.text.replace(/\x1b\[[0-9;]*m/g, ''));
    log(`${C.green}✓ Report written to ${path.relative(ROOT, REPORT_FILE)}${C.reset}\n`);
  }

  if (FIX && (report.missingAm.length > 0 || report.missingTi.length > 0)) {
    log(`${C.cyan}${C.bold}▶ Applying fix…${C.reset}`);
    const fixed = fixLanguageFile({
      src,
      amSlice,
      tiSlice,
      missingAm: LANG_ARG === 'ti' ? [] : report.missingAm,
      missingTi: LANG_ARG === 'am' ? [] : report.missingTi,
    });
    fs.writeFileSync(LANG_FILE, fixed);
    log(
      `  ${C.green}✓ Added ${report.missingAm.length} keys to am, ${report.missingTi.length} keys to ti${C.reset}`
    );
    log(`  ${C.yellow}⚠ Placeholders are "${C.bold}[am] key${C.reset}${C.yellow}" / "${C.bold}[ti] key${C.reset}${C.yellow}" — translate before shipping.${C.reset}\n`);
  } else if (FIX) {
    log(`${C.green}✓ Nothing to fix — coverage is complete.${C.reset}\n`);
  }

  const hasMissing = report.missingAm.length > 0 || report.missingTi.length > 0;
  process.exit(hasMissing ? 1 : 0);
}

try {
  main();
} catch (err) {
  console.error(`${C.red}✗ ${err.message}${C.reset}`);
  if (process.env.DEBUG) console.error(err.stack);
  process.exit(2);
}