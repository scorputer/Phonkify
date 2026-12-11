import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(import.meta.dirname, '..', '.github', 'workflows');

/**
 * The first major of each action that runs on Node 24. GitHub deprecated
 * Node 20 for actions in 2025; older majors print a warning and will fail
 * once runners drop Node 20.
 */
const NODE24_MAJORS = Object.freeze({
  'actions/checkout': 5,
  'actions/setup-node': 5,
  'actions/configure-pages': 6,
  'actions/upload-pages-artifact': 5,
  'actions/deploy-pages': 5,
});

/** Every `uses: owner/name@vN` in a workflow file, as { action, major }. */
function actionRefs(text) {
  return [...text.matchAll(/uses:\s*([\w.-]+\/[\w.-]+)@v(\d+)/g)].map((m) => ({
    action: m[1],
    major: Number(m[2]),
  }));
}

describe('GitHub workflows', () => {
  const files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f));

  it('finds the CI and Pages workflows', () => {
    expect(files.sort()).toEqual(['ci.yml', 'pages.yml']);
  });

  it('parses action references', () => {
    expect(actionRefs('- uses: actions/checkout@v7\n  - uses: a/b-c@v12')).toEqual([
      { action: 'actions/checkout', major: 7 },
      { action: 'a/b-c', major: 12 },
    ]);
  });

  it('uses only known actions, at majors that run on Node 24', () => {
    for (const f of files) {
      const refs = actionRefs(readFileSync(join(DIR, f), 'utf8'));
      expect(refs.length, f).toBeGreaterThan(0);
      for (const { action, major } of refs) {
        expect(NODE24_MAJORS, `${f}: ${action}`).toHaveProperty([action]);
        expect(major, `${f}: ${action}@v${major}`).toBeGreaterThanOrEqual(NODE24_MAJORS[action]);
      }
    }
  });

  it('tests on the Node versions package.json supports', () => {
    const ci = readFileSync(join(DIR, 'ci.yml'), 'utf8');
    const pkg = JSON.parse(readFileSync(join(DIR, '..', '..', 'package.json'), 'utf8'));
    const min = Number(pkg.engines.node.match(/\d+/)[0]);
    const matrix = ci
      .match(/node-version:\s*\[([^\]]+)\]/)[1]
      .split(',')
      .map(Number);
    expect(Math.min(...matrix)).toBe(min);
  });
});
