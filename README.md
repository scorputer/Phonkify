# Musinity (and Phonkify)

[![CI](https://github.com/scorputer/Phonkify/actions/workflows/ci.yml/badge.svg)](https://github.com/scorputer/Phonkify/actions/workflows/ci.yml)

Turn any short recording into a track in the genre of your choice, right in the browser.

**Musinity** is the app; **Phonkify** is one of its _skins_: the same engine, configured to make
the **Original vs Phonk vs Funk** (plus **Polka**) meme loops, with its own name and colours.

| Skin     | Address                                     | Genres                                                                                       |
| -------- | ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Musinity | `index.html` (the site root)                | Every genre: so far Phonk, Funk, Polka, House, Country, Death metal, Trance, K-pop and Jazz. |
| Phonkify | `phonkify/` (redirects to `?skin=phonkify`) | Original, Phonk, Funk, Polka.                                                                |

Skins are plain data in `src/core/skins.js`. A link with `?code=<beat code>` opens a shared
beat directly.

Load a clip (or record one), and the app slices it at each syllable or hit, then rearranges the
slices over a generated beat:

| Style           | What you get                                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Original**    | The clip as recorded, no beat.                                                                                                          |
| **Phonk**       | Drift phonk: busy 16th-note melody, sliding bass, the hook chopped and pitched, a stutter climb in the last bar.                        |
| **Funk**        | Brazilian funk: tresillo kick, blown-out bass, off-beat melody stabs, stutter chops.                                                    |
| **Polka**       | Polka phonk: tuba "oom" on beats 1 and 3, accordion "pah" on 2 and 4 with a pickup, a blown-out 808 boom on the 1.                      |
| **House**       | Musinity only: four-on-the-floor kick, clap on 2 and 4, offbeat hats and bass, recorded piano chord stabs.                              |
| **Country**     | Musinity only: boom-chick upright bass on 1 and 3, brush snare on 2 and 4, banjo and guitar rolls, harmonica.                           |
| **Death metal** | Musinity only: double-kick or blast beats, distorted power-chord riffs chugging on a low Phrygian root, growled-down vocal.             |
| **Trance**      | Musinity only: four-on-the-floor kick, rolling offbeat bass, supersaw arpeggios through epic minor chords, at 134-142 BPM.              |
| **K-pop**       | Musinity only: dance-pop, dancehall or trap beats with a sliding 808 and whistled or synth call-and-response hooks over the pop chords. |
| **Jazz**        | Musinity only: swung ride and brushes, walking upright bass, rootless piano or vibraphone comping and tenor sax lines over ii-V-I.      |

Every remix also draws its **instruments** from a pool, so the combinations keep changing:

| Lane       | Voices                                                                                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Melody     | Cowbell, Warp brass, Accordion, Mariachi trumpet, Marimba, Siren lead, Music box, Pan flute, Synth pluck, Kalimba, Choir, House piano\*, FM stab\*, Twang guitar\*, Banjo\*, Harmonica\*, Metal guitar\*, Supersaw, Whistle, Tenor sax\*, Vibraphone\* |
| Bass       | 808, Tuba oom-pah, Reese, Distorted saw, Sub sine, Wobble, Slap bass, Upright bass\*, Metal bass\*                                                                                                                                                     |
| Percussion | None, Clave, Shaker, Conga, Open hat, Güiro, Tambourine, Timbales, Finger snap                                                                                                                                                                         |
| Layer      | None, or any melody voice, doubling the melody at an interval                                                                                                                                                                                          |

\* Recorded instruments (real CC0 recordings, see [Credits](#credits)); the pianos and the
vibraphone play chords.
They load the first time a beat uses them; until then a synth stands in.

The style only _weights_ the draw (Phonk leans to cowbell and 808, Funk to brass, trumpet and
tuba, Polka strongly to accordion and tuba, House to the pianos, sub bass and shaker, Country
to the guitar, banjo, harmonica and upright bass, Death metal to the metal guitar and bass and
no layer, Trance to the supersaw, saw bass and open hats, K-pop to the whistle, plucks and 808, Jazz to the sax, piano, vibraphone and upright bass). Every voice can be picked by hand in any
genre, because the edits that go viral mix genres freely; each recorded instrument is only
_drawn_ by the genre it was added for, so older beats sound exactly as they did.

**Drums** are synthesised, except in three genres that play recorded kits: Country a club kit
with a brushed snare, Death metal a rock snare and tight hat over its synth click kick, and Jazz a
ride cymbal, brushes and a feathered kick. Each drum has a soft and a hard hit, the hard one on
the beat.

**Try it:** <https://scorputer.github.io/Phonkify/>

Each loop is four bars: **Hook**, **Groove**, a **Vocal break** where the beat drops out and
the clip is played back slice by slice, each hit after the first randomly drifting in pitch and
distorted (hard clip, fuzz or bitcrush), and a stutter **Climb**. With the intro on, Play
starts with your clip untouched, one loud hit, the clip again, and the beat creeping in muffled
before it drops in full on a bar line. Auto-remix is on by default, bringing a new beat every
two loops; turn it off, or lock instruments, to stay on one you like.

Hit **Remix** for a new arrangement, tweak the mix, and **Export WAV**. Nothing is uploaded;
all audio processing happens locally with the Web Audio API.

## Running it

It is a static site with no build step. Serve the folder with any static server
(ES modules do not load from `file://`):

```sh
npm install
npm start          # serves http://localhost:5173
```

Then open <http://localhost:5173>.

### Controls

| Control           | What it does                                                                         |
| ----------------- | ------------------------------------------------------------------------------------ |
| Clip              | Switch between the demo clip and the files and recordings from this visit (last 5).  |
| Load / drop file  | Any audio (or video) format your browser can decode. Short clips (2–10 s) work best. |
| Record mic        | Up to 15 seconds from the microphone.                                                |
| Save recording    | Downloads the selected mic recording as a WAV file.                                  |
| Slice sensitivity | Higher finds more slices. Steady sounds fall back to equal slices.                   |
| Input gain        | −12 to +12 dB on the clip, before chopping and distortion. Shows the resulting peak. |
| Intro toggle      | On Play: clip, loud hit, clip again, muffled creep-in, then the drop on a bar line.  |
| Blowout           | Bass boost and hard clipping on the beat (the clip stays clear on top).              |
| 808 drive         | Hard clipping on the 808 only.                                                       |
| Tempo             | − / + nudge by 2 BPM; the preset list jumps to popular phonk and funk tempos.        |
| Auto              | On by default: remix every 1, 2 or 4 loops, keeping style, tempo, locks and mix.     |
| Instruments       | Pick the melody, layer, bass and percussion voice. Picking one locks it.             |
| Layer interval    | Unison, octave up/down, third or fifth above the melody. Locks with the layer.       |
| Lock              | A locked voice survives **Remix**; unlocked lanes are re-drawn each time.            |
| Warp              | Pitch scoop, vibrato and detune on the brass, trumpet, accordion and siren.          |
| Break FX          | Strength of the random pitch drift and distortion in the vocal break. 0 is clean.    |
| Pump              | How much the melody (fully) and chops (partly) duck under each kick.                 |
| Melody/Bass/Drums | Channel levels, 0–150 %, on top of Beat (bass after the 808 clipper).                |
| Beat code         | The current beat as a short code. **Copy** it to share; paste one and **Load** it.   |
| Pattern grid      | Click kick, snare, hat or percussion cells to edit. Kick edits add/remove the bass.  |

Keyboard: <kbd>Space</kbd> play/stop, <kbd>R</kbd> remix, <kbd>1</kbd> up to the number of
genres the skin offers picks a genre; in Musinity <kbd>1</kbd>–<kbd>9</kbd> and <kbd>0</kbd> for
the tenth, Jazz.

### Sharing a beat

Each beat has a **beat code** such as `P1-0839031b-140-30271` (style letter: `P` Phonk, `F`
Funk, `K` Polka, `H` House, `C` Country, `D` Death metal, `T` Trance, `S` K-pop (for Seoul: `K` is Polka's) or `J` Jazz; then code version, seed, BPM, then the melody, bass, percussion and layer instruments and the layer
interval). Anyone who loads it gets the same drums, bass line, melody, instruments and tempo.
The chops always come from their own clip, so the same code over a different recording gives
the same beat with their voice on it. Mix settings are not part of the code.

## Development

```sh
npm test           # unit tests (Vitest)
npm run coverage   # tests with coverage thresholds (as run in CI)
npm run lint       # ESLint
npm run format     # Prettier
npm run check      # lint + format check + tests
```

CI runs lint, the format check and the tests with coverage on Node 22 and 24 for every push and
pull request (`.github/workflows/ci.yml`).

### Versioning

Releases follow [Semantic Versioning](https://semver.org/) and are recorded in
[CHANGELOG.md](CHANGELOG.md). To cut a release:

1. Move the `[Unreleased]` notes under a new `## [x.y.z] - YYYY-MM-DD` heading and add its
   compare link at the bottom.
2. `npm version x.y.z --no-git-tag-version`, and set the header badge in `index.html` to `vx.y`.
   A test fails if these three disagree.
3. Commit, then tag: `git tag -a vx.y.z -m "Musinity x.y.z"`.

### Deployment

CI runs on pushes to every branch; only pushes to `main` publish the site to GitHub Pages
(`.github/workflows/pages.yml`). Only `index.html`, `styles.css`, `src/`, `phonkify/`,
`samples/` and `LICENSE` are published; `npm run build:site` assembles the same files into `_site/` locally.

One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the code is organised and
[docs/TESTING.md](docs/TESTING.md) for the test strategy and manual browser checklist.

## Project layout

```
index.html, styles.css   UI shell
src/core/                Pure logic: slicing, pattern generation, DSP curves, WAV encoding
src/audio/               Web Audio: mixing graph, instruments, voices, sampler, scheduler, render
src/ui/                  DOM: app controller, pattern grid, waveform
scripts/                 build-site.js: assembles the Pages site
tests/                   Vitest suites (+ a fake Web Audio context in tests/helpers)
legacy/                  The v6.0 single-file prototype, kept for reference
```

## Browser support

Current Chrome, Edge, Firefox and Safari. Recording needs microphone permission and a secure
context (`localhost` or HTTPS).

## Credits

Every recording is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
by its author. Thank you to:

- **Versilian Studios**, [Versilian Community Sample Library](https://github.com/sgossner/VCSL):
  House piano, FM stab, Harmonica, Tenor sax and Vibraphone.
- **D. Smolken** and **Karoryfer Samples**:
  [Emilyguitar](https://github.com/sfzinstruments/karoryfer.emilyguitar) (Twang guitar) and the
  [double bass](https://github.com/sfzinstruments/dsmolken.double-bass) (Upright bass).
- **itsclipping**, [Ganjo](https://github.com/sfzinstruments/ganjo): Banjo.
- **Brian Wood** and **Karoryfer Samples**:
  [Black And Green Guitars](https://github.com/sfzinstruments/karoryfer.black-and-green-guitars)
  (Metal guitar, recorded clean; the app adds the distortion) and
  [Black And Blue Basses](https://github.com/sfzinstruments/karoryfer.black-and-blue-basses)
  (Metal bass).
- **Virtuosity Musical Instruments** (drums by Austin McMahon),
  [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums): the Country kick and
  hi-hat, and the Jazz ride.
- **Karoryfer Samples**: [Frankensnare](https://github.com/sfzinstruments/karoryfer.frankensnare)
  (Country brush snare) and [Swirly Drums](https://github.com/sfzinstruments/karoryfer.swirly-drums)
  (Death metal snare and hi-hat).

Each pack, its source files and licence are listed in
[`samples/manifest.json`](samples/manifest.json).

## License

The code is released under the [MIT License](LICENSE).

The license covers Phonkify's source code only. Audio you load, record or export with the app
keeps its own copyright: you are responsible for having the rights to use any clips you remix
and to share what you make from them.
