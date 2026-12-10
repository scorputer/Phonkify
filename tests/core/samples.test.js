import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import {
  nearestZone,
  uncoveredNotes,
  manifestProblems,
  manifestFiles,
  ALLOWED_SAMPLE_LICENSES,
  MAX_STRETCH_SEMITONES,
} from '../../src/core/samplemap.js';
import { ROOT } from '../../scripts/build-site.js';

const ZONES = [
  { midi: 48, url: 'c3.ogg' },
  { midi: 60, url: 'c4.ogg' },
];

describe('nearestZone', () => {
  it('plays the nearest recording at the rate that reaches the note', () => {
    expect(nearestZone(ZONES, 60)).toEqual({ zone: ZONES[1], rate: 1, semitones: 0 });
    const up = nearestZone(ZONES, 62);
    expect(up.zone).toBe(ZONES[1]);
    expect(up.rate).toBeCloseTo(Math.pow(2, 2 / 12));
    const down = nearestZone(ZONES, 45);
    expect(down.zone).toBe(ZONES[0]);
    expect(down.rate).toBeCloseTo(Math.pow(2, -3 / 12));
  });

  it('breaks ties towards the lower recording', () => {
    expect(nearestZone(ZONES, 54).zone).toBe(ZONES[0]);
    expect(nearestZone([...ZONES].reverse(), 54).zone).toBe(ZONES[0]);
  });

  it('returns null with no zones', () => {
    expect(nearestZone([], 60)).toBeNull();
  });
});

describe('uncoveredNotes', () => {
  it('lists notes too far from any recording', () => {
    expect(uncoveredNotes(ZONES, 41, 67)).toEqual([]);
    expect(uncoveredNotes(ZONES, 40, 68)).toEqual([40, 68]);
    expect(uncoveredNotes([], 60, 61)).toEqual([60, 61]);
    expect(MAX_STRETCH_SEMITONES).toBe(7);
  });
});

describe('manifestProblems', () => {
  const pack = {
    id: 'drums',
    name: 'Some Drums',
    author: 'Someone',
    license: 'CC0-1.0',
    source: 'https://example.org/drums',
    files: ['drums/kick.ogg', 'drums/snare.ogg'],
  };

  it('accepts a complete CC0 pack and an empty manifest', () => {
    expect(manifestProblems({ packs: [pack] })).toEqual([]);
    expect(manifestProblems({ packs: [] })).toEqual([]);
    expect(ALLOWED_SAMPLE_LICENSES).toEqual(['CC0-1.0']);
  });

  it('rejects a manifest without packs', () => {
    for (const bad of [null, 42, {}, { packs: 'x' }]) {
      expect(manifestProblems(bad)).toEqual(['manifest must have a "packs" array']);
    }
  });

  it('requires every field, an allowed licence and an https source', () => {
    const p = manifestProblems({
      packs: [{ ...pack, author: '', license: 'GPL-3.0', source: 'http://x' }],
    });
    expect(p).toEqual([
      'pack drums: missing author',
      'pack drums: licence GPL-3.0 is not allowed',
      'pack drums: source must be an https:// address',
    ]);
  });

  it('rejects duplicate packs and files, empty packs and unsafe names', () => {
    expect(manifestProblems({ packs: [pack, pack] })).toEqual(
      expect.arrayContaining([
        'pack drums: duplicate id',
        'pack drums: drums/kick.ogg is listed twice',
      ]),
    );
    expect(manifestProblems({ packs: [{ ...pack, files: [] }] })).toEqual(['pack drums: no files']);
    expect(
      manifestProblems({ packs: [{ ...pack, files: ['../secret', 'Bad Name.ogg', 3] }] }),
    ).toHaveLength(3);
    expect(manifestProblems({ packs: [{}] })[0]).toBe('pack 0: missing id');
  });

  it('lists every file', () => {
    expect(manifestFiles({ packs: [pack, { files: ['x.ogg'] }] })).toEqual([
      'drums/kick.ogg',
      'drums/snare.ogg',
      'x.ogg',
    ]);
  });
});

describe('the shipped samples/manifest.json', () => {
  const dir = join(ROOT, 'samples');
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));

  /** Every file under samples/, relative and with forward slashes. */
  function filesOnDisk(at = dir) {
    return readdirSync(at).flatMap((name) => {
      const full = join(at, name);
      if (statSync(full).isDirectory()) return filesOnDisk(full);
      return [relative(dir, full).split(sep).join('/')];
    });
  }

  it('is valid', () => {
    expect(manifestProblems(manifest)).toEqual([]);
    expect(manifest.allowedLicenses).toEqual(ALLOWED_SAMPLE_LICENSES);
  });

  it('lists exactly the sample files that are shipped', () => {
    const onDisk = filesOnDisk().filter((f) => f !== 'manifest.json' && f !== 'README.md');
    expect(onDisk.sort()).toEqual(manifestFiles(manifest).sort());
  });
});
