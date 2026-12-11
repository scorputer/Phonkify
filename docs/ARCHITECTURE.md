# Architecture

Musinity is a static, build-free web app written as native ES modules. Phonkify is one of its
skins (see [Skins](#skins-srccoreskinsjs)). Code is split by how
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

| Lane     | Entry                                                                     |
| -------- | ------------------------------------------------------------------------- |
| `kick`   | `0` / `1`                                                                 |
| `snare`  | `0` / `1` (rendered as a clap in Funk)                                    |
| `hat`    | `0` / `1`                                                                 |
| `perc`   | velocity `0`..`1` for the percussion voice                                |
| `bass`   | `{ note, glide }` on every kick (or the style's `bassPattern`), or `null` |
| `melody` | MIDI note or `null`                                                       |
| `layer`  | MIDI note or `null`: the melody moved by an interval                      |
| `chop`   | `{ slice, pitch, reverse, stutter, gain }` or `null`                      |

The song also records `voices` (`{ melody, bass, perc, layer }` voice ids), `melodyPattern`
(`'motif'`, a busy repeated 16th-note line, `'offbeat'`, climbing off-beat stabs, or
`'oompah'`, Polka's accordion on beats 2 and 4 plus a pickup on the and of 4, or `'stab'`,
House chord stabs in one of `STAB_RHYTHMS` through the loop) and
`layerInterval` (a `LAYER_INTERVALS` id). Fixed intervals (octaves) shift by semitones; thirds
and fifths move along the style's scale (`transposeInScale` in `src/core/music.js`), so the
harmony stays in key.

**Polka** is built from the same lanes. Its kick (and so its bass, the tuba) is on beats 1
and 3; `bassStepDegrees` puts the fifth on beat 3 and `glideChance: 0` keeps the "oom"s
short. The progression is drawn before the melody so `generateOompah` can voice the
accordion's chords from it (chord tones on 2 and 4, a pickup near the next bar's root on the
and of 4). `boomOnOne` makes `scheduleStep` add an 808 under the kick on beat 1 of each bar,
at the tuba's note, ringing at most three sixteenths so it clears before the "pah". Phonk and
Funk draw in exactly the same order as before, so their seeds and beat codes are unchanged.

**House** keeps the kick four on the floor and gives the bass its own rhythm: `bassPattern`
puts it on the offbeats, and `bassStepDegrees` lifts the second and fourth an octave.
Toggling a kick therefore leaves a House bass alone. Its `'stab'` melody, like `'oompah'`,
draws the progression first (`CHORD_PATTERNS` in `pattern.js`), and `generateStabs` puts the
top note of each bar's chord on a one-bar rhythm; the voice stacks the rest of the chord.

**Country** uses the major scale and Polka's boom-chick shape: kick and bass on 1 and 3
(`bassStepDegrees` puts the fifth on 3, and the third on an optional walk-up on the and of 4),
a brush snare on 2 and 4 and eighth-note or train-beat hats. Its `'roll'` melody is another
chord pattern: `generateRolls` picks eighth notes through each bar's chord (root, third, fifth,
octave) in one of `ROLL_ORDERS`, the way a banjo rolls.

**Death metal** is Phrygian. Its kick is a sixteenth-note double kick, a gallop or blast
eighths, with `clickKick` adding a beater click (`playKickClick`) and ducking the mix only on the
beat. The bass has its own eighth-note `bassPattern` on the bar's root. Its `'riff'` melody
(`generateRiff`) repeats one of `RIFF_CELLS` on each bar's root at `RIFF_ROOT_MIDI`, two octaves
below the melody: chugs on the root with dark accents, which the metal guitar plays as power
chords.

**Trance** is in natural minor over epic loops (i-VI-III-VII and friends). The kick is four on
the floor with a clap on 2 and 4, and the bass rolls on the three sixteenths after each kick
(`bassPattern`), never on it. Its `'arp'` melody (`generateArp`) runs sixteenth notes through
each bar's chord tones (root, third, fifth, octave) in one of `ARP_ORDERS`. The `supersaw`
voice (`playSupersaw`) stacks seven saws detuned by `SUPERSAW_DETUNE`, widened by warp and
scaled by the square root of seven so it is about as loud as a single voice.

**K-pop** is in major over the pop progressions (vi-IV-I-V, and the "royal road" IV-V-iii-vi),
with the bass on a four-on-the-floor, tresillo or hip-hop kick and a sliding 808. Its `'hook'`
melody (`generateHook`) picks one of `HOOK_RHYTHMS` and walks the major pentatonic
(`HOOK_STEPS`) in small steps: the call on bars 1 and 3, the call with a new ending on bar 2,
and an answer that lands on the root on bar 4. It does not follow the chords, so it sits with
`motif` and `offbeat` in `MELODY_PATTERNS`. The `whistle` voice (`playWhistle`) is a sine an
octave up that scoops into the pitch, with a quiet second partial and a delayed vibrato.

**Jazz** swings eighths: with `swingEighths`, `swingOffset` delays only the and of each beat,
two thirds of a sixteenth late at full swing (the last triplet), instead of every odd
sixteenth. Its bass walks (`walkingBass`, `generateWalkingBass`): a quarter note on every beat
from the chord's root through two chord or scale tones into a scale step above or below the
next bar's root, so toggling a kick leaves it alone. The hat lane carries the ride's
"spang-a-lang" with no rolls (`noHatRoll`, still drawn so seeds are unchanged), played by the
`jazz` kit's ride recording; `duck: false` stops the feathered kick pumping the mix. Its
`'comp'` melody (`generateComp`) puts each bar's seventh on one of `COMP_RHYTHMS` (Charleston
first); a chord voice stacks the fifth and third under it, a rootless voicing. Its `'line'`
melody (`generateLine`) is a stepwise eighth-note phrase that breathes every two bars. The
tenor sax and vibraphone are recorded. Jazz is the tenth genre, so number keys map through
`styleForKey` (1-9, then 0) and `styleKeysHtml` writes the hint.

Generation is deterministic: `generateSong({ style, sliceCount, seed })` always returns the same
song, which is why the seed is shown in the UI. Bars follow `SECTIONS`: **hook** (a one-bar motif
from up to four slices), **groove** (a varied repeat), **break** (the beat drops to a single kick
and the hook slices play in order on every eighth note) and **climb** (rising stutters).

Break chops after the first carry random effects from `makeBreakFx`: `drift` (semitones the
pitch glides across the hit, 1–4 down or 0.5–2 up, down two times in three) and `distortion` (`{ type, amount }`, with
type `clip`, `fuzz` or `crush`). They are stored at full strength; `playChop` scales them by the
mix's `breakFx`, inserts a cached waveshaper curve (`breakDistortionCurve`) and a make-up
gain cut after it (largest for clip, none for bitcrush). The chop bus and limiter still make a
distorted break sound 1–2 dB denser than a clean one, while staying below the full-beat bars.

## Voices (`src/core/voices.js`, `src/audio/voices.js`)

`VOICES` lists each lane's voices with a weight per genre; percussion voices also carry
a one-bar velocity pattern. A weight of 0 means Remix never draws the voice in that genre
(it can still be picked by hand); `pickVoice` never returns one. New voices go at the end of
their list with weight 0 in the existing genres, so old seeds and beat codes keep their picks.
A melody or bass voice may be `sampled` (a `SAMPLED_INSTRUMENTS` id); a melody voice may also
play chords: `chordSteps` (scale steps from the note, `[0, -2, -4]` for a triad) or
`chordSemitones` (fixed intervals, `[0, 7]` for a power chord). `voicedNotes` in the scheduler
builds the chord, each note at `CHORD_NOTE_VOL`, and moves a recorded chord into its
instrument's range by whole octaves as one (`foldChordIntoRange`), so its shape never changes. `pickVoices(style, rng, locked)` makes a weighted draw for every
lane and then applies locks. It always draws every lane, so a lock never shifts the others, and
new lanes are appended to `VOICE_LANES` so existing seeds keep their earlier picks.

Voices use their own random streams, derived from the seed: one for the picks, one for the
percussion pattern and one for the layer interval. Locking or changing a voice therefore leaves the drums, bass line, melody
and chops of a seed unchanged; changing the percussion voice changes only the `perc` lane.

`src/audio/voices.js` has a synth per voice and the `playMelody` / `playBass` / `playPerc`
dispatchers the scheduler calls. A test checks every catalog id has a player. To add a voice,
add it to the catalog with weights, write its synth, register it in the player table, and
it shows up in the picker automatically.

## Intro (`src/core/intro.js`, `src/audio/intro.js`)

`planIntro` takes the clip (length, slices) and the song current at Play and returns the
timeline, in seconds from the start of the intro:

| Time         | What plays                                                                     |
| ------------ | ------------------------------------------------------------------------------ |
| 0            | The clip, clean.                                                               |
| `hit.time`   | One loud hit (`pickIntroHit`): the song's melody, layer or bass voice, seeded. |
| `secondPlay` | The clip again, one beat later, so the hit can ring.                           |
| `creepStart` | Halfway through the second play: the beat, muffled, no chops, over a riser.    |
| `beatStart`  | Two bars (`creepSteps` = 32) later, on the creep-in's bar line: the drop.      |

The second play tape-stops (`warpTime`) into the drop if it is still playing then, or on its
last syllable if it ends sooner. The hit uses its own salted random stream, so a beat code
reproduces it.

`scheduleIntro` plays the clip, the hit and the riser through gain "gates" that Stop closes.
The creep-in beat is scheduled step by step by the transport (and the offline render) using
`creepSong`, which drops the vocal chops, while `muffleBeat` low-passes and quietens the beat
bus; `openBeat` opens it at the drop, where the song starts again from step 0. The creep-in is
not a loop, so `onLoop` (and Auto) count from the drop. The intro only runs from
`Transport.start()`, never on a loop wrap; `Transport.inIntro` is true until the drop, and the
app restarts playback when the clip changes during it.

Style parameters (tempo range, scales, drum patterns, chop probabilities) live in
`src/core/styles.js`; adding a style means adding an entry there.

## Mixing graph (`src/audio/graph.js`)

```
bass  ─► hard clip (808 drive) ─┐
drums ──────────────────────────┼─► preMaster ─► low shelf ─► hard clip (blowout) ─► beat filter ─► beat fade ─┐
melody ► soft clip ─► duck ─────┘                                                                                ├─► master gain
chops ─► soft clip ─► chop duck ─────────────────────────────────────────────────────────────────────────────────┘
master gain ─► limiter ─► safety clip ─► analyser ─► out
```

Chops join after the blowout clipper, so the beat can be smashed while the clip stays
intelligible on top. Loaded clips are normalised (`src/core/level.js`) before slicing.
"Original" playback, and the intro's clip plays, go straight to the master gain. The beat
filter (low-pass) and fade are open (20 kHz, 1) except during the intro's creep-in.

The clip's level is its normalisation gain times the user's **input gain** (`clipLevel`), baked
into the slice buffers, so it acts before every shaper. The **Melody**, **Bass** and **Drums**
levels scale the melody bus, the gain after the 808 clipper and the drum bus, on top of **Beat**.

## Auto-remix (`src/core/autoremix.js`)

The transport calls `onLoop(loopsDone)` each time the song wraps, before scheduling the next
loop, and then re-reads the song. The app remixes when `isRemixLoop(loopsDone, every)` is true,
pinning the current tempo and keeping style, locks and mix, so the new song starts exactly on
the loop boundary. The on/off state and interval are saved in `localStorage`. With nothing
saved, Auto is on every 2 loops (`DEFAULT_AUTO_REMIX`); a saved choice always wins.

## Source clips (`src/core/clips.js`)

The **Clip** dropdown lists the demo clip, then the files and recordings of this visit, newest
first, capped at `MAX_SESSION_CLIPS` (5). The list is pure data in memory, with the decoded
`AudioBuffer` as each entry's payload; nothing is persisted. **Save recording** encodes the
selected recording with `encodeWav`.

## Skins (`src/core/skins.js`)

One engine, several apps. A skin is data: `name`, `title`, `tagline`, the `styles` (genres) it
offers in button order, its `defaultStyle` and a `theme` (`accent`, `accent2`, `accentText`,
applied as the CSS variables `--accent`, `--accent-2` and `--accent-text`). `skinFromSearch`
picks the skin from `?skin=` (default `musinity`); `phonkify/index.html` only redirects to
`../?skin=phonkify`, keeping any `?code=` and `#hash`. The app builds the genre buttons, the
number-key shortcuts (<kbd>1</kbd> to the number of genres) and the footer link to the other
skin from it. `skinProblems` validates a skin, and a test runs it on every skin.

Styles describe themselves (`codeLetter`, `clapSnare`, `boomOnOne`, …), so no module outside
`styles.js` names a genre. A beat code for a genre the current skin lacks offers to open it in
a skin that has it (`skinForStyle`, `skinUrl`).

## Sampled instruments (`src/core/samplemap.js`, `src/audio/samplebank.js`)

Recorded instruments sit alongside the synths. An instrument is a list of zones
(`{ midi, url }`, recordings at known notes); `nearestZone` picks the closest recording and the
playback rate that reaches the note, and `uncoveredNotes` checks that no note needs stretching
more than `MAX_STRETCH_SEMITONES`. `SampleBank` fetches and decodes each file once, on demand,
from `samples/`; `playNote` returns `false` while a recording is not loaded yet, so the caller can
play the synth instead.

`src/core/sampled.js` defines the instruments (`SAMPLED_INSTRUMENTS`: zones, a gain and the
`range` they cover; a test checks every note of each range is covered). Zone notes are the
measured pitch of each file. `foldIntoRange` moves any other note by octaves into the range,
so an octave layer never stretches a recording. `playMelody` and `playBass` play a `sampled` voice through
the `SampleBank` passed as `res.samples` when its zones are loaded, and its synth otherwise
(a recorded bass note does not slide). An instrument with `drive` plays through a shared
chain per destination (`driveInput` in `audio/voices.js`): a high-pass to keep the low end
tight, a `tanh` clipper (`driveCurve`), a speaker-like low-pass and a level trim. The Black And
Green guitar is recorded clean and gets its metal sound this way.
The app keeps one bank, decoding in an `OfflineAudioContext` so no user gesture is needed,
starts loading a song's recorded voices as soon as it is generated, and waits for them before
Export WAV.

**Recorded drum kits** (`src/core/drumkits.js`, `src/audio/drumkit.js`). A style may name a
kit with `drumKit` (Country, Death metal and Jazz do); the others keep the synth drums. `DRUM_KITS`
gives each kit a soft and a hard file per drum, and a gain matched to the synth drum it replaces.
`drumHit` picks the hard hit on the beat and the soft one between beats; a drum the kit leaves
out (the Death metal kick, which keeps its click) returns `null`. `scheduleStep` tries
`playDrumHit` first and plays the synth drum when it returns `false`: no kit, no bank, or the
file not loaded yet. The kit is a property of the style, not the song, so songs and beat codes
are unchanged, and the app preloads it with the song's recorded voices.

Every shipped file must be listed in `samples/manifest.json` with its pack's author, source
address and licence. Only `CC0-1.0` is allowed (`ALLOWED_SAMPLE_LICENSES`). A test fails if a
file in `samples/` is not listed, a listed file is missing, or a pack is incomplete.

## Beat codes (`src/core/beatcode.js`)

`encodeBeatCode(song)` writes style, code version, seed, BPM and the catalogue index of each
voice and of the layer interval. `decodeBeatCode` validates and reverses it, and
`settingsForCode` turns it into app settings, locking only the voices, interval and tempo that
differ from what the seed would pick by itself. Generation draws the tempo even when it is
overridden, so a code's BPM never changes its patterns. Because codes store indices, the voice
and interval catalogues are append-only; a test pins known codes.

## Tempo presets (`src/core/tempo.js`)

`BPM_PRESETS` are named tempos; one with `styles` is offered only in those genres, one without
in all (Slowed, Sped up, Nightcore). `presetsForStyle` lists a genre's presets and
`presetForBpm(bpm, style)` finds the one the header shows, so a genre never shows another
genre's name. Phonk, Funk and Polka share theirs, keeping Phonkify's list as it was.

## Timing

`Transport` uses the standard look-ahead pattern: a 25 ms timer schedules any steps that start
within the next 120 ms at exact `AudioContext` times. UI updates (playhead, active slice) are
sent with `setTimeout` to line up with the audio. Export uses the same `scheduleStep` with an
`OfflineAudioContext`, so the WAV matches what you hear.
