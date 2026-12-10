/**
 * Assemble the static site for GitHub Pages into `_site/`.
 *
 * Only the files the app needs are published: no tests, tooling or legacy code.
 * Usage: node scripts/build-site.js [outDir]
 */
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Paths (relative to the repo root) that make up the published site. */
export const SITE_FILES = Object.freeze([
  'index.html',
  'styles.css',
  'src',
  'phonkify',
  'samples',
  'LICENSE',
]);

/**
 * Copy the site files into `outDir`, replacing anything already there.
 * @param {string} outDir - Absolute or root-relative output directory.
 * @param {string} [root=ROOT] - Repository root to copy from.
 * @returns {string} The absolute output directory.
 */
export function buildSite(outDir, root = ROOT) {
  const out = resolve(root, outDir);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const file of SITE_FILES) {
    const from = join(root, file);
    if (!existsSync(from)) throw new Error(`Missing site file: ${file}`);
    cpSync(from, join(out, file), { recursive: true });
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = buildSite(process.argv[2] ?? '_site');
  console.log(`Site assembled in ${out}`);
}
