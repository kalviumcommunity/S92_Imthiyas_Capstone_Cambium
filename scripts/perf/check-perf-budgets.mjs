#!/usr/bin/env node
/**
 * Advisory client JS bundle budget check for P2 Programme 006.
 * Inspects client/.next/static/chunks after `npm --prefix client run build`.
 * Exits 0 in advisory mode (default); pass `--strict` to fail on budget exceedance.
 */
import fs from 'node:fs';
import path from 'node:path';

const strict = process.argv.includes('--strict');
const repoRoot = process.cwd();
const chunksDir = path.join(repoRoot, 'client', '.next', 'static', 'chunks');

const BUDGET_TOTAL_JS_BYTES = 4_000_000; // ~3.81 MiB advisory ceiling (baseline 3,606,782 B)
const BUDGET_MAX_SINGLE_CHUNK_BYTES = 300_000; // ~293 KiB advisory ceiling (baseline 234,535 B)

if (!fs.existsSync(chunksDir)) {
  console.log(JSON.stringify({ ok: false, reason: 'client/.next/static/chunks missing — run client build first' }));
  process.exit(strict ? 1 : 0);
}

function walkJs(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkJs(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

const files = walkJs(chunksDir).map((file) => ({
  file: path.relative(chunksDir, file),
  bytes: fs.statSync(file).size,
}));
const totalBytes = files.reduce((acc, f) => acc + f.bytes, 0);
files.sort((a, b) => b.bytes - a.bytes);
const largest = files[0] || { file: '', bytes: 0 };

const warnings = [];
if (totalBytes > BUDGET_TOTAL_JS_BYTES) {
  warnings.push(`Total emitted client JS (${totalBytes} B) exceeds budget (${BUDGET_TOTAL_JS_BYTES} B)`);
}
if (largest.bytes > BUDGET_MAX_SINGLE_CHUNK_BYTES) {
  warnings.push(`Largest chunk ${largest.file} (${largest.bytes} B) exceeds budget (${BUDGET_MAX_SINGLE_CHUNK_BYTES} B)`);
}

console.log(
  JSON.stringify(
    {
      ok: warnings.length === 0,
      mode: strict ? 'strict' : 'advisory',
      chunkCount: files.length,
      totalBytes,
      largestChunk: largest,
      budgets: {
        totalBytes: BUDGET_TOTAL_JS_BYTES,
        maxSingleChunkBytes: BUDGET_MAX_SINGLE_CHUNK_BYTES,
      },
      warnings,
      top5: files.slice(0, 5),
    },
    null,
    2,
  ),
);

if (strict && warnings.length > 0) {
  process.exit(1);
}
