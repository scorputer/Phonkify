/**
 * Guards for the published GitHub Pages site. Pages is served from a
 * case-sensitive Linux host under the /Phonkify/ sub-path, so every
 * reference must be relative and match the file name exactly.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { buildSite, SITE_FILES, ROOT } from '../scripts/build-site.js';

/** List all files under a directory, recursively. */
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

/** True when `path` exists with exactly this letter case at every level. */
function existsExactCase(root, rel) {
  let dir = root;
  for (const part of rel.split('/')) {
    if (!readdirSync(dir).includes(part)) return false;
    dir = join(dir, part);
  }
  return true;
}

/** Relative import specifiers in a JS module. */
function importsOf(source) {
  const specs = [];
  const re = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const m of source.matchAll(re)) specs.push(m[1] ?? m[2]);
  return specs;
}

describe('site build', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'phonkify-site-'));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it('copies exactly the site files', () => {
    const out = buildSite(join(tmp, 'out'));
    expect(readdirSync(out).sort()).toEqual([...SITE_FILES].sort());
    expect(existsSync(join(out, 'src', 'ui', 'app.js'))).toBe(true);
    expect(existsSync(join(out, 'tests'))).toBe(false);
  });

  it('replaces a previous build', () => {
    const out = buildSite(join(tmp, 'again'));
    rmSync(join(out, 'styles.css'));
    buildSite(join(tmp, 'again'));
    expect(statSync(join(out, 'styles.css')).isFile()).toBe(true);
  });

  it('fails clearly when a site file is missing', () => {
    expect(() => buildSite(join(tmp, 'x'), join(tmp, 'empty-root'))).toThrow(/Missing site file/);
  });
});

describe('site references', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

  it('index.html links only relative files that exist with exact case', () => {
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      if (/^https?:/.test(ref)) continue;
      expect(ref.startsWith('/'), `${ref} must be relative for the /Phonkify/ sub-path`).toBe(
        false,
      );
      expect(existsExactCase(ROOT, ref), `${ref} not found`).toBe(true);
    }
  });

  it('every relative import in src resolves with exact case', () => {
    const files = walk(join(ROOT, 'src')).filter((f) => f.endsWith('.js'));
    let checked = 0;
    for (const file of files) {
      for (const spec of importsOf(readFileSync(file, 'utf8'))) {
        checked++;
        expect(spec.startsWith('.'), `${file}: bare import "${spec}" will not load`).toBe(true);
        const target = relative(ROOT, join(dirname(file), spec))
          .split(sep)
          .join('/');
        expect(existsExactCase(ROOT, target), `${file}: ${spec}`).toBe(true);
      }
    }
    // Guard against the import regex silently matching nothing.
    expect(checked).toBeGreaterThan(20);
  });

  it('loads no third-party scripts or styles', () => {
    expect(html).not.toMatch(/(?:src|href)="https?:/);
  });

  it('has every element the app looks up by id, once', () => {
    const app = readFileSync(join(ROOT, 'src/ui/app.js'), 'utf8');
    const ids = new Set([...app.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]));
    expect(ids.size).toBeGreaterThan(20);
    for (const id of ids) {
      const count = html.split(`id="${id}"`).length - 1;
      expect(count, `#${id} in index.html`).toBe(1);
    }
  });

  it('leaves the genre buttons to the skin', () => {
    expect(html).toContain('id="style-buttons"');
    expect(html).not.toContain('data-style=');
  });

  it('sends /phonkify/ to the Phonkify skin, keeping a shared code', () => {
    const page = readFileSync(join(ROOT, 'phonkify', 'index.html'), 'utf8');
    expect(page).toContain("location.replace('../?skin=phonkify' + extra + location.hash)");
    expect(page).toContain('content="0; url=../?skin=phonkify"');
    expect(page).toContain('href="../?skin=phonkify"');
  });

  it('lets the genre buttons wrap on narrow screens', () => {
    const css = readFileSync(join(ROOT, 'styles.css'), 'utf8');
    const rule = css.match(/\.segmented \{([^}]*)\}/)[1];
    expect(rule).toMatch(/flex-wrap:\s*wrap/);
    expect(rule).toMatch(/max-width:\s*100%/);
  });

  it('offers the clip dropdown and Save recording instead of a demo button', () => {
    expect(html).toContain('id="clip-select"');
    expect(html).toMatch(/id="btn-save-recording"[^>]*disabled/);
    expect(html).not.toContain('btn-demo');
  });
});

describe('version', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const changelog = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

  it('is a semantic version', () => {
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('matches the latest changelog release, which has a compare link', () => {
    const latest = changelog.match(/^## \[(\d+\.\d+\.\d+)\]/m)?.[1];
    expect(latest).toBe(pkg.version);
    expect(changelog).toContain(`[${pkg.version}]: https://github.com/`);
  });

  it('gives every release a heading and a compare link, newest first', () => {
    const headings = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map((m) => m[1]);
    const links = [...changelog.matchAll(/^\[(\d+\.\d+\.\d+)\]: https:\/\//gm)].map((m) => m[1]);
    expect(links).toEqual(headings);
    const order = headings.map((v) => v.split('.').map(Number));
    for (let i = 1; i < order.length; i++) {
      const [a, b] = [order[i - 1], order[i]];
      expect(a[0] * 1e6 + a[1] * 1e3 + a[2]).toBeGreaterThan(b[0] * 1e6 + b[1] * 1e3 + b[2]);
    }
  });

  it('matches the header badge', () => {
    const [major, minor] = pkg.version.split('.');
    expect(html).toContain(`<span class="version">v${major}.${minor}</span>`);
  });
});
