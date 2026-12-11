# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [8.7.1] - 2026-12-10

### Fixed

- A unit test that checks every recorded chord stays in range timed out on CI (Node 24). It
  made one assertion per note across 150 songs of every genre, so each new genre slowed it,
  and it was already at 4.5-4.8 s of its 5 s budget. It now collects any problems and asserts
  once (about 3x faster, with a clearer failure listing) and has a 15 s budget. No change to
  the app.

## [8.7.0] - 2026-12-10

### Added

- **Jazz** genre (Musinity only, button and <kbd>0</kbd>): swung eighths, a walking upright
  bass stepping into each chord, a recorded ride cymbal's spang-a-lang with brushes on 2 and 4
  and a feathered kick, and ii-V-I turnarounds in a major key at 112-168 BPM. Its beat codes
  start with `J`, and it has a 132 BPM "Medium swing" tempo preset.
- **Comping** (rootless seventh chords in the Charleston and other rhythms) and swung
  eighth-note **lines**.
- **Recorded jazz instruments**, CC0: _Tenor sax_ and _Vibraphone_ (VCSL, both an octave above
  their file names, tuned to within 1 cent) and a ride cymbal (Virtuosity Drums). About 1.6 MB,
  loaded only when used.

### Changed

- <kbd>0</kbd> picks the tenth genre, and the shortcut hint reads 1–9, 0.
- The new voices are never drawn in the other genres, so their seeds and beat codes play
  exactly as before.

## [8.6.0] - 2026-12-10

### Added

- **K-pop** genre (Musinity only, button and <kbd>9</kbd>): dance-pop, dancehall or trap kicks
  with the bass and a sliding 808 on them, a clap, and the pop progressions (vi-IV-I-V and the
  "royal road" IV-V-iii-vi) in a major key at 112-128 BPM. Its beat codes start with `S` (for
  Seoul; `K` is Polka's), and it has a 124 BPM "K-pop" tempo preset.
- **Hooks**: a pentatonic call that repeats with a new ending, comes back, and is answered on
  the root, the way a K-pop chorus does.
- **Whistle** melody voice, never drawn in the older genres, so their seeds and beat codes play
  exactly as before.

## [8.5.0] - 2026-12-10

### Added

- **Trance** genre (Musinity only, button and <kbd>8</kbd>): four-on-the-floor kick with a
  clap on 2 and 4, a bass rolling on the three sixteenths between kicks, and sixteenth-note
  arpeggios through epic minor chords at 134-142 BPM. Its beat codes start with `T`, and it
  has a 138 BPM "Trance" tempo preset.
- **Supersaw** melody voice: seven detuned saws, the trance lead. It is never drawn in the
  older genres, so their seeds and beat codes play exactly as before; it can be picked by hand
  in any genre.

## [8.4.0] - 2026-12-10

### Added

- **Recorded drum kits**, CC0, for two genres. Country plays a club kit (Virtuosity Drums kick
  and hi-hat) with a brushed snare (Karoryfer Frankensnare). Death metal plays a rock snare and
  tight hi-hat (Karoryfer Swirly Drums) over its synth click kick, which no CC0 kit matched.
  Each drum has a soft and a hard hit: hard on the beat, soft between. About 0.3 MB, loaded
  only when one of the two genres plays.

### Changed

- Phonk, Funk, Polka and House keep their synth drums, and every genre's seeds and beat codes
  produce the same songs as in 8.3. Until a kit has loaded, the synth drums stand in.

## [8.3.0] - 2026-12-10

All three genres planned for Musinity are now in.

### Added

- **Death metal** genre (Musinity only, button and <kbd>7</kbd>): sixteenth-note double kick,
  gallop or blast beats with a clicky kick, chugging riffs on a low Phrygian root, an
  eighth-note bass on the root and a vocal pitched down to a growl, at 140-180 BPM. Its beat
  codes start with `D`.
- **Recorded metal instruments**, CC0: _Metal guitar_ (Karoryfer Black And Green Guitars,
  staccato notes recorded clean, played as power chords through the app's own distortion and
  speaker filter) and _Metal bass_ (Karoryfer Black And Blue Basses, picked). About 0.5 MB.
- Voices can play fixed-interval chords (`chordSemitones`), and recorded instruments can have
  drive.

### Changed

- Tempo presets belong to genres: each genre lists its own plus Slowed, Sped up and
  Nightcore, so no genre shows another's name. Phonkify's list is the same as in 7.6 again
  (8.1 and 8.2 had added House and Country presets to it).
- A recorded chord moves into its instrument's range by whole octaves as one, keeping its shape.
- The new voices are never drawn in the other genres, so their seeds and beat codes play
  exactly as before.

## [8.2.0] - 2026-12-10

### Added

- **Country** genre (Musinity only, button and <kbd>6</kbd>): boom-chick bass on 1 and 3
  (root, then fifth, with a walk-up), a brush snare on 2 and 4, eighth-note or train-beat hats,
  and banjo-style rolls through I-IV-V chords in a major key at 100-118 BPM. Its beat codes
  start with `C`.
- **Recorded country instruments**, all CC0: _Twang guitar_ (Karoryfer Emilyguitar, a clean
  electric), _Banjo_ (itsclipping Ganjo), _Harmonica_ (VCSL Hohner Special 20) and _Upright
  bass_ (D. Smolken's 1958 double bass, plucked). About 1.9 MB, loaded when first used.
- Bass voices can be recorded instruments too, with a synth standing in until they load.
- A 112 BPM _Country_ tempo preset.

### Changed

- The genre buttons wrap onto a second line on narrow screens instead of being cut off.
- The new voices are never drawn in Phonk, Funk, Polka or House, so their seeds and beat codes
  play exactly as before.

### Fixed

- The banjo recordings were up to half a semitone sharp at the source; they ship retuned.

## [8.1.1] - 2026-12-10

### Fixed

- CI and Pages deploy used GitHub Actions that run on the deprecated Node 20 (a warning on
  every run, and a failure once runners drop it). They are now on their Node 24 majors:
  `checkout` and `setup-node` v7, `configure-pages` v6, `upload-pages-artifact` v5 and
  `deploy-pages` v5. A test keeps every workflow at these majors or newer, and checks CI
  tests the lowest Node version `package.json` supports.

## [8.1.0] - 2026-12-10

The first new Musinity genre, and the first real instruments.

### Added

- **House** genre (Musinity only, button and <kbd>5</kbd>): four-on-the-floor kick, clap on
  2 and 4, offbeat hats, and a bass on the offbeats that bounces up an octave, in Dorian at
  120-126 BPM. Its beat codes start with `H`.
- **Recorded piano**: _House piano_ (a Yamaha upright) and _FM stab_ (a Yamaha TX81Z
  electric piano) play real CC0 recordings from the Versilian Community Sample Library,
  as three-note chord stabs. They load when first used (about 1 MB in all); a synth plays
  until they arrive, and Export WAV waits for them.
- A 124 BPM _House_ tempo preset; 120 is now _Memphis / house_.

### Changed

- Genres can give a voice weight 0: Remix never draws it there, but it can be picked by
  hand. The new piano voices have weight 0 in Phonk, Funk and Polka, so their seeds and beat
  codes play exactly as before.
- Notes outside a recorded instrument's range are moved by octaves into it, so a recording
  is never stretched out of shape.

### Fixed

- The changelog headings for 7.6.0 and 7.4.0 were lost in later releases; they are back,
  and a test now checks every release has a heading and a compare link.

## [8.0.0] - 2026-12-10

The app is now **Musinity**, with **Phonkify** as one of its skins. Phonkify looks and plays
exactly as in 7.6, and every beat code still works.

### Added

- **Skins**: one engine, several apps. Musinity (the site root, cyan and amber) is the parent
  app that will offer every genre; Phonkify (`phonkify/`, purple and pink) makes the phonk,
  funk and polka meme loops. The footer links each to the other.
- **Shareable links**: `?code=<beat code>` opens a beat directly. A code for a genre the skin
  does not offer offers to open it in one that does.
- **Sampled instruments** engine, ready for the genres to come: recordings at a few notes are
  played at any pitch, fetched only when needed, with the synth playing until they load.
- **Sample licence manifest** (`samples/manifest.json`): every shipped recording must be
  listed with its author, source and a CC0 licence, or the tests fail.

### Changed

- **Breaking:** the site root now opens Musinity. Phonkify moves to `phonkify/`.
- Genres describe themselves (beat-code letter, clap snare, 808 boom), so adding one is a
  matter of data. The genre buttons and number-key shortcuts come from the skin.
- CI runs on pushes to every branch, not only `main`.

## [7.6.0] - 2026-12-10

### Added

- **Polka** style (button and <kbd>4</kbd>): tuba "oom" on beats 1 and 3 (root, then fifth),
  accordion "pah" chords on 2 and 4 with a pickup on the and of 4, and a blown-out 808 boom
  under the tuba on the 1, in harmonic minor. It draws accordion and tuba most of the time.
  Its beat codes start with `K`; Phonk and Funk codes are unchanged.

### Fixed

- Long grid row labels (such as "Accordion (fifth above)") spilled over the first cells of
  their row. They now end in an ellipsis, with the full label on hover.

## [7.5.0] - 2026-12-10

### Added

- **Clip** dropdown in the source panel, replacing the "Use demo clip" button. It starts on
  the demo clip; files you load and mic recordings are added for this visit (the last five),
  so you can switch back and forth between them. Nothing is stored between visits.
- **Save recording** downloads the selected mic recording as a WAV file.

### Changed

- **New intro.** Play now runs: the clip clean, one loud hit from one of the coming beat's own
  instruments (picked from the seed, so a beat code reproduces it), the clip again, then the
  beat creeps in muffled and quiet halfway through the second play for two bars before the
  full drop on a bar line. The clip tape-stops into the drop if it is still playing, or warps
  on its last syllable if it ends sooner. The intro plays only when you press Play: loop wraps,
  remixes and auto-remixes never replay it, and Auto counts loops from the drop. Changing the
  clip during the intro restarts it with the new clip. Export WAV includes it once.
- **Auto-remix is on by default**, every 2 loops. A setting you saved before is kept.

## [7.4.0] - 2026-12-10

### Added

- **Input gain** for the clip (−12 to +12 dB), applied before chopping and distortion, with a
  peak readout that turns red when the clip runs hot.
- **Melody**, **Bass** and **Drums** channel levels (0–150 %) in the mix.
- **Auto-remix** toggle: while playing, remix every 1, 2 or 4 loops, keeping the style, tempo,
  locked instruments and mix. The new beat starts exactly on the loop boundary, and the setting
  is remembered between visits.
- **Beat codes** (e.g. `P1-0839031b-140-30271`) replace the seed badge. Copy one to share it;
  loading one gives anyone the same beat, instruments and tempo over their own clip.

### Fixed

- Setting the tempo by hand no longer changes the pattern: generation skipped the tempo draw
  when a BPM was set, so after a BPM nudge, changing an instrument also changed the drums,
  bass line and melody.

## [7.3.0] - 2026-12-10

### Added

- **Vocal break effects**: every break hit after the first gets a random pitch drift (a tape-like
  glide of 1–4 semitones down, or 0.5–2 up) and a random distortion (hard clip, fuzz or bitcrush)
  at a random strength. Different on each remix, and listed in each chop cell's tooltip.
- **Break FX** mix slider (default 60 %) to set how strong those effects are; 0 is the clean
  break of 7.2.

## [7.2.0] - 2026-12-10

### Added

- **Layer**: a second melody voice that plays the same notes as the melody, at unison, an octave
  up or down, or a diatonic third or fifth above. Drawn per remix (off about one time in nine)
  and chosen in the Instruments panel with its own interval selector and lock. It has its own
  grid row.
- More voices. Melody: pan flute, synth pluck, kalimba, choir. Bass: sub sine, wobble, slap
  bass. Percussion: tambourine, timbales, finger snap.
- **Tempo presets** dropdown next to BPM: Slowed 80, Memphis phonk 120, Brazilian funk 130,
  Drift phonk 140, Hard drift 150, Sped up 160, Nightcore 175. It shows "Custom" for any other
  tempo.
- A test that the version in `package.json`, the changelog and the page header agree.

### Changed

- The Remix toast names the layer too, e.g. "Accordion + Kalimba · Tuba oom-pah · Clave".
- Tempo limits moved to `src/core/tempo.js`.

## [7.1.0] - 2026-12-10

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

[Unreleased]: https://github.com/scorputer/Phonkify/compare/v8.7.1...HEAD
[8.7.1]: https://github.com/scorputer/Phonkify/compare/v8.7.0...v8.7.1
[8.7.0]: https://github.com/scorputer/Phonkify/compare/v8.6.0...v8.7.0
[8.6.0]: https://github.com/scorputer/Phonkify/compare/v8.5.0...v8.6.0
[8.5.0]: https://github.com/scorputer/Phonkify/compare/v8.4.0...v8.5.0
[8.4.0]: https://github.com/scorputer/Phonkify/compare/v8.3.0...v8.4.0
[8.3.0]: https://github.com/scorputer/Phonkify/compare/v8.2.0...v8.3.0
[8.2.0]: https://github.com/scorputer/Phonkify/compare/v8.1.1...v8.2.0
[8.1.1]: https://github.com/scorputer/Phonkify/compare/v8.1.0...v8.1.1
[8.1.0]: https://github.com/scorputer/Phonkify/compare/v8.0.0...v8.1.0
[8.0.0]: https://github.com/scorputer/Phonkify/compare/v7.6.0...v8.0.0
[7.6.0]: https://github.com/scorputer/Phonkify/compare/v7.5.0...v7.6.0
[7.5.0]: https://github.com/scorputer/Phonkify/compare/v7.4.0...v7.5.0
[7.4.0]: https://github.com/scorputer/Phonkify/compare/v7.3.0...v7.4.0
[7.3.0]: https://github.com/scorputer/Phonkify/compare/v7.2.0...v7.3.0
[7.2.0]: https://github.com/scorputer/Phonkify/compare/v7.1.0...v7.2.0
[7.1.0]: https://github.com/scorputer/Phonkify/compare/v7.0.0...v7.1.0
[7.0.0]: https://github.com/scorputer/Phonkify/compare/v6.0.0...v7.0.0
[6.0.0]: https://github.com/scorputer/Phonkify/releases/tag/v6.0.0
