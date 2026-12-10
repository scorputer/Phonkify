# Architecture

Phonkify is a static, build-free web app written as native ES modules. Code is split by how
testable it is:

```
src/core   pure functions, no DOM or Web Audio   -> unit-tested directly
src/audio  Web Audio scheduling and synthesis    -> unit-tested against a fake AudioContext
src/ui     DOM and canvas                        -> unit-tested with jsdom; app.js checked in-browser
```

## Data flow

```
 file / mic / demo
        │  decodeAudioData
        ▼
   AudioBuffer ──► toMono ──► sliceAudio ──► slices [{start, end}]
        │                                        │
        └──────► buildSliceBuffers ◄─────────────┘   (forward + reversed copies)
                                                 │
 style + seed + slice count ──► generateSong ──► Song (64 steps of lanes)
                                                 │
                          Transport (real time) / renderSong (offline)
                                                 │
                                   scheduleStep ─┴─► instruments + sampler ─► mixing graph
```

## Song model (`src/core/pattern.js`)

A song is 4 bars × 16 sixteenth-note steps. Each lane is an array of 64 entries:

| Lane      | Entry                                                |
| --------- | ---------------------------------------------------- |
| `kick`    | `0` / `1`                                            |
| `snare`   | `0` / `1` (rendered as a clap in Funk)               |
| `hat`     | `0` / `1`                                            |
| `bass`    | `{ note, glide }` on every kick, or `null`           |
| `cowbell` | semitone offset (Phonk) or `null`                    |
| `stab`    | MIDI note (Funk) or `null`                           |
| `chop`    | `{ slice, pitch, reverse, stutter, gain }` or `null` |

Generation is deterministic: `generateSong({ style, sliceCount, seed })` always returns the same
song, which is why the seed is shown in the UI. Chops follow an **A A′ A B** form: a one-bar hook
built from up to four slices, a varied repeat, and a final stutter climb.

Style parameters (tempo range, scales, drum patterns, chop probabilities) live in
`src/core/styles.js`; adding a style means adding an entry there.

## Mixing graph (`src/audio/graph.js`)

```
bass  ─► hard clip (808 drive) ───────────────┐
drums ────────────────────────────────────────┤
chops ─► duck ────────────────────────────────┼─► preMaster ─► low shelf ─► hard clip (blowout)
stabs ─► soft clip ─► duck ───────────────────┘        ─► master gain ─► limiter ─► analyser ─► out
```

"Original" playback bypasses the clipping and goes straight to the master gain, so the original
clip is heard clean.

## Timing

`Transport` uses the standard look-ahead pattern: a 25 ms timer schedules any steps that start
within the next 120 ms at exact `AudioContext` times. UI updates (playhead, active slice) are
sent with `setTimeout` to line up with the audio. Export uses the same `scheduleStep` with an
`OfflineAudioContext`, so the WAV matches what you hear.
