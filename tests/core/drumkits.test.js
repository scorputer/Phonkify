import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import {
  DRUM_KITS,
  DRUM_PIECES,
  drumHit,
  drumKitUrls,
  getDrumKit,
} from '../../src/core/drumkits.js';
import { STYLE_IDS, getStyle } from '../../src/core/styles.js';

const samplesDir = new URL('../../samples/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', samplesDir), 'utf8'));
const listed = new Set(manifest.packs.flatMap((p) => p.files));

/** Channels, sample rate and seconds of a PCM WAV file. */
function wavInfo(url) {
  const bytes = readFileSync(new URL(url, samplesDir));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const channels = view.getUint16(22, true);
  const rate = view.getUint32(24, true);
  const bits = view.getUint16(34, true);
  const dataBytes = bytes.length - 44;
  return { channels, rate, seconds: dataBytes / (rate * channels * (bits / 8)) };
}

describe('drum kits', () => {
  it('record only known drums, each with a soft and a hard file', () => {
    for (const [id, kit] of Object.entries(DRUM_KITS)) {
      expect(kit.label, id).toBeTruthy();
      for (const [drum, piece] of Object.entries(kit.pieces)) {
        expect(DRUM_PIECES, `${id}/${drum}`).toContain(drum);
        expect(piece.soft).not.toBe(piece.hard);
        expect(piece.gain).toBeGreaterThan(0);
        expect(piece.gain).toBeLessThanOrEqual(2);
      }
    }
  });

  it('ship every file as a short mono 44.1 kHz WAV listed in the manifest', () => {
    for (const id of Object.keys(DRUM_KITS)) {
      for (const url of drumKitUrls(id)) {
        expect(listed.has(url), url).toBe(true);
        const { channels, rate, seconds } = wavInfo(url);
        expect(channels, url).toBe(1);
        expect(rate, url).toBe(44100);
        // Drum hits are short; the ride rings for up to a second.
        expect(seconds, url).toBeLessThanOrEqual(1);
      }
    }
  });

  it('are each used by a style, and every style kit exists', () => {
    const used = STYLE_IDS.map((s) => getStyle(s).drumKit).filter(Boolean);
    expect(new Set(used)).toEqual(new Set(Object.keys(DRUM_KITS)));
    expect(() => getDrumKit('cowbell')).toThrow(RangeError);
  });

  it('go only to Country, Death metal and Jazz; the other genres keep synth drums', () => {
    const withKit = STYLE_IDS.filter((s) => getStyle(s).drumKit);
    expect(withKit.sort()).toEqual(['country', 'deathmetal', 'jazz']);
  });

  it('leave the Death metal kick to the click-kick synth', () => {
    expect(getStyle('deathmetal').clickKick).toBe(true);
    expect(drumHit(getStyle('deathmetal').drumKit, 'kick', 0)).toBeNull();
  });
});

describe('drumKitUrls', () => {
  it('lists two files per recorded drum, without repeats', () => {
    const urls = drumKitUrls('country');
    expect(urls).toHaveLength(6);
    expect(new Set(urls).size).toBe(6);
    expect(drumKitUrls('metal')).toHaveLength(4);
  });

  it('is empty without a kit', () => {
    expect(drumKitUrls(undefined)).toEqual([]);
    expect(drumKitUrls(null)).toEqual([]);
  });
});

describe('drumHit', () => {
  it('plays the hard recording on the beat and the soft one between beats', () => {
    const { snare } = DRUM_KITS.country.pieces;
    expect(drumHit('country', 'snare', 4)).toEqual({ url: snare.hard, gain: snare.gain });
    expect(drumHit('country', 'snare', 12).url).toBe(snare.hard);
    for (const step of [1, 2, 3, 14, 15]) {
      expect(drumHit('country', 'snare', step).url, String(step)).toBe(snare.soft);
    }
  });

  it('accents by position in the beat, also past the first bar', () => {
    expect(drumHit('metal', 'hat', 32).url).toBe(DRUM_KITS.metal.pieces.hat.hard);
    expect(drumHit('metal', 'hat', 34).url).toBe(DRUM_KITS.metal.pieces.hat.soft);
  });

  it('is null without a kit or for a drum the kit leaves out', () => {
    expect(drumHit(undefined, 'kick', 0)).toBeNull();
    expect(drumHit('metal', 'kick', 0)).toBeNull();
    expect(drumHit('country', 'perc', 0)).toBeNull();
  });
});
