# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Instrument pool**: every remix draws a melody voice (cowbell, warp brass, accordion,
  mariachi trumpet, marimba, siren lead, music box), a bass voice (808, tuba oom-pah, reese,
  distorted saw) and a new **percussion** lane (clave, shaker, conga, open hat, güiro or none).
  Picks are weighted by style but every voice can appear in either, for the crossover sound of
  current edits. The melody rhythm (busy motif or off-beat stabs) is also drawn per remix.
- **Instruments panel** to choose each voice, with a lock per lane that keeps it through Remix.
  Locking a voice never changes the beat, bass line or chops of a seed.
- The pattern grid labels rows with the song's voices, and percussion cells can be edited.
- **Original → warp intro** (on by default): Phonk and Funk play the clip untouched, then just
  before its last syllable ends the tape slows down, the syllable stutters down in pitch over a
  noise riser, and the beat drops.
- **Vocal break** bar in every loop: the beat drops out and the hook slices play back in order,
  so the sample is unmistakable. The pattern grid now labels each bar's section.
- Loaded and recorded clips are normalised, so quiet mic recordings sit as loud as the beat.
- An output safety clipper after the limiter keeps peaks below 0 dBFS.

- MIT `LICENSE`, and a README note that it covers the code, not audio users remix.
- GitHub Pages deployment workflow and `npm run build:site`, publishing only the app files.
- Tests that every page reference and module import resolves with exact case, as Pages requires.

### Fixed

- CI now tests on Node 22 and 24. Vitest and jsdom require Node 22.12+, so the Node 20 job
  failed; `engines` in `package.json` now says so.

### Changed

- The `cowbell` and `stab` lanes are now one `melody` lane of MIDI notes, played by the chosen
  voice; the stab bus is now the melody bus. Phonk is no longer always cowbell and Funk no
  longer always brass.
- The clip is far more prominent. Chops are mixed after the blowout clipper (the beat is still
  smashed, the clip stays intelligible), the chop bus is boosted, chops duck only partly under the
  kick, and defaults are Chops 90 % / Beat 70 %. For a mic-level clip the gap to the beat dropped
  from about 10 dB to about 3 dB.

### Fixed

- 808 notes now stop at the next kick instead of ringing on until the next 808 note.

## [7.0.0] - 2026-12-10

A rewrite around the "Original vs Phonk vs Funk" meme format: the user's own clip is now the
main instrument.

### Added

- Load an audio file (picker or drag and drop) or record up to 15 s from the microphone.
- Automatic slicing at syllables/hits (energy-based onset detection), with a sensitivity control
  and an equal-slice fallback for steady sounds.
- Built-in demo clip (formant-synthesised voice) so the app makes sound straight away.
- **Original / Phonk / Funk** styles with seeded, reproducible arrangements and a **Remix** button.
- Chop events with pitch shift, reverse and stutter; last bar is a rising stutter climb.
- Funk "warp brass" stabs (detuned saws with pitch scoop and vibrato).
- Hard-clipped 808 with glides, master **Blowout** (bass boost + clip), kick-driven ducking.
- Editable kick/snare/hat grid; slice-coloured chop lane; waveform shows the playing slice.
- WAV export via offline rendering.
- Keyboard shortcuts, accessible controls (roles, labels, focus styles).
- Modular ES-module source, 126 unit tests with coverage thresholds, ESLint, Prettier and a
  GitHub Actions CI workflow.

### Changed

- The single 1,900-line HTML file is split into `src/core`, `src/audio` and `src/ui`.
- Tailwind and Lucide CDN dependencies replaced with a local stylesheet; the app runs offline.

### Removed

- The v6.0 smooth-jazz instruments (Rhodes, sax), XY pad, tempo curves, delay and reverb.
  The v6.0 prototype is preserved unchanged in `legacy/`.

## [6.0.0]

- "Studio Smooth Jazz Warp" single-file prototype (see `legacy/`).
