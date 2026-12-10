import { describe, it, expect } from 'vitest';
import {
  addClip,
  clipLabel,
  createClipList,
  DEMO_CLIP_ID,
  findClip,
  MAX_SESSION_CLIPS,
  recordingFileName,
  recordingName,
} from '../../src/core/clips.js';

const clip = (n, kind = 'file') => ({ id: `clip-${n}`, name: `Clip ${n}`, kind, data: n });

describe('session clip list', () => {
  it('starts with just the demo clip', () => {
    const list = createClipList('demo-audio');
    expect(list).toEqual([
      { id: DEMO_CLIP_ID, name: 'Demo clip', kind: 'demo', data: 'demo-audio' },
    ]);
  });

  it('adds clips after the demo, newest first, without changing the input', () => {
    const start = createClipList(0);
    const one = addClip(start, clip(1));
    const two = addClip(one, clip(2, 'recording'));
    expect(start).toHaveLength(1);
    expect(two.map((c) => c.id)).toEqual([DEMO_CLIP_ID, 'clip-2', 'clip-1']);
  });

  it('keeps only the last five, and always the demo', () => {
    let list = createClipList(0);
    for (let n = 1; n <= MAX_SESSION_CLIPS + 2; n++) list = addClip(list, clip(n));
    expect(list).toHaveLength(MAX_SESSION_CLIPS + 1);
    expect(list[0].id).toBe(DEMO_CLIP_ID);
    expect(list.map((c) => c.data)).toEqual([0, 7, 6, 5, 4, 3]);
  });

  it('moves a re-added clip to the top instead of duplicating it', () => {
    let list = addClip(addClip(createClipList(0), clip(1)), clip(2));
    list = addClip(list, clip(1));
    expect(list.map((c) => c.id)).toEqual([DEMO_CLIP_ID, 'clip-1', 'clip-2']);
  });

  it('honours a custom cap and refuses a second demo', () => {
    const list = addClip(addClip(createClipList(0), clip(1), 1), clip(2), 1);
    expect(list.map((c) => c.id)).toEqual([DEMO_CLIP_ID, 'clip-2']);
    expect(addClip(list, clip(3), -1)).toHaveLength(1);
    expect(() => addClip(list, { ...clip(4), kind: 'demo' })).toThrow(RangeError);
  });

  it('finds clips by id', () => {
    const list = addClip(createClipList(0), clip(1));
    expect(findClip(list, 'clip-1').data).toBe(1);
    expect(findClip(list, 'nope')).toBeNull();
  });
});

describe('clip names and labels', () => {
  it('numbers recordings from 1', () => {
    expect(recordingName(0)).toBe('Recording 1');
    expect(recordingName(4)).toBe('Recording 5');
  });

  it('labels clips with an icon and, when known, their length', () => {
    expect(clipLabel({ name: 'Demo clip', kind: 'demo' }, 2.04)).toBe('★ Demo clip (2.0 s)');
    expect(clipLabel({ name: 'Recording 2', kind: 'recording' }, 3.45)).toBe(
      '🎤 Recording 2 (3.5 s)',
    );
    expect(clipLabel({ name: 'song.mp3', kind: 'file' })).toBe('📄 song.mp3');
    expect(clipLabel({ name: 'x', kind: 'other' }, NaN)).toBe('x');
  });

  it('makes safe WAV file names for recordings', () => {
    expect(recordingFileName('Recording 2')).toBe('phonkify-recording-2.wav');
    expect(recordingFileName('  Ünïcode / take #3!  ')).toBe('phonkify-n-code-take-3.wav');
    expect(recordingFileName('***')).toBe('phonkify-recording.wav');
  });
});
