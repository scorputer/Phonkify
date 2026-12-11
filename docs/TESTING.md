# Testing

## Automated

```sh
npm run coverage
```

- `tests/core` covers the pure logic: RNG, music maths, slicing, pattern generation, distortion
  curves, WAV encoding and the demo clip.
- `tests/audio` runs the audio modules against `tests/helpers/fakeAudio.js`, a small fake of the
  Web Audio API that records nodes, connections, start/stop times and parameter automation.
- `tests/ui` covers grid and waveform rendering with jsdom.
- `tests/site.test.js` checks the Pages build: only app files are published, and every link and
  import is relative and matches the file name's case (Pages runs on case-sensitive Linux).

Coverage thresholds (lines 90 %, branches 85 %, functions 90 %) are enforced in
`vitest.config.js` and run in CI. `src/ui/app.js` is excluded: it only wires DOM events to the
tested modules and is checked with the manual list below.

Every bug fix should come with a test that fails before the fix.

## Manual browser checklist

Run `npm start` and open <http://localhost:5173>. Check before each release:

1. The page loads with the demo clip, its waveform, slice markers and a pattern; no console errors.
   The root address shows **MUSINITY** in cyan and amber. `phonkify/` (and `?skin=phonkify`) shows
   **PHONKIFY** in purple and pink, looking exactly as before. The footer links each skin to the
   other. A link with `?code=<beat code>` loads that beat, in either skin.
2. **Play** starts audio; the playhead moves and the playing slice highlights on the waveform.
3. **Phonk ↔ Funk ↔ Polka** (buttons and <kbd>2</kbd>–<kbd>4</kbd>; keys beyond the skin's
   genres do nothing) switch while playing; the
   grid row labels name the current voices, and long labels end in … with the full name on
   hover. Polka bounces: tuba and an 808 boom on 1, accordion on 2, tuba on 3, accordion on 4
   and its and; it mostly draws accordion and tuba, and its beat codes start with K.
   **House** (Musinity only, <kbd>5</kbd>) pumps: kick on every beat, clap on 2 and 4, hats and
   bass between the kicks, and piano or FM chords; its beat codes start with H. The recorded
   pianos sound like real pianos (not the synth pluck) once loaded, a second or so after the
   first House beat; the Network panel shows the `samples/vcsl/...` files load only then.
   **Country** (Musinity only, <kbd>6</kbd>) plays boom-chick: upright bass and kick on 1 and 3
   (root, then fifth), brush snare on 2 and 4, a banjo, twang guitar or harmonica rolling through
   the chords; its beat codes start with C, and its tempos read "Country" or "Custom", never
   another genre's preset. The recordings sound in tune with each other and with the synths.
   Its drums are recorded (a real kick, brushed snare and hi-hat; the Network panel shows the
   `samples/virtuosity/...` and `samples/karoryfer/brush-snare/...` files) and sit at about
   the level of the synth drums, the hits between beats softer.
   **Death metal** (Musinity only, <kbd>7</kbd>) hammers: double kick, gallop or blast beats with
   a clicky kick, a distorted guitar chugging low power chords, a gritty bass on eighths and a
   growled-down vocal; it rarely adds a layer, and its beat codes start with D. Its snare and
   hi-hat are recorded (`samples/karoryfer/swirly/...`); the kick stays the synth click kick.
   Phonk, Funk, Polka and House load no drum files and sound exactly as before.
   **Trance** (Musinity only, <kbd>8</kbd>) builds: four-on-the-floor kick with a clap on 2
   and 4, a bass rolling between the kicks, and sixteenth-note arpeggios, mostly on the wide
   Supersaw; its tempos read "Trance" or "Custom" and its beat codes start with T.
   **K-pop** (Musinity only, <kbd>9</kbd>) bounces: a four-on-the-floor, dancehall or trap
   kick with the 808 on it, a clap, and a catchy hook that repeats and answers itself, often
   on the Whistle; its tempos read "K-pop" or "Custom" and its beat codes start with S.
   **Jazz** (Musinity only, <kbd>0</kbd>) swings: a recorded ride with the and of each beat
   late, brushes on 2 and 4, a soft kick that does not pump the mix, a walking upright bass,
   and piano or vibraphone chords or a tenor sax line; its tempos read "Medium swing" or
   "Custom", its beat codes start with J, and the shortcut hint reads 1–9, 0.
4. With the **intro** ticked, Play gives: the clip, one loud hit, the clip again, the beat
   creeping in muffled halfway through it, then the full drop two bars later. The status shows
   the intro while it runs. Stop during the intro silences it at once, and the next Play is not
   muffled. Remix during the intro lets it finish and drops the new beat; changing the clip
   during it restarts the intro. The intro never replays on loop wraps or auto-remixes.
   Unticked, the beat starts immediately.
5. In the **Vocal break** bar the beat drops out and the clip is clearly audible. Its first hit
   is clean; later hits drift in pitch and distort, differently on each remix (hover a chop cell
   to see its effects). **Break FX** at 0 makes the break clean; at 100 it is heavily warped.
6. **Original** plays the clip once, then the button returns to **Play**. Remix and BPM are disabled.
7. **Remix** (button and <kbd>R</kbd>) changes the seed, pattern and instruments; the toast
   names the new melody and bass.
8. Choosing a voice in **Instruments** changes the sound at once and ticks its **Lock**; locked
   voices survive Remix, unlocked ones change. Unlocking lets the lane be re-drawn. In Original
   the panel is disabled. With percussion set to None the row reads "Percussion (off)".
   The **Layer** voice and interval change the doubled line; choosing an interval locks the
   layer, and with the layer set to None the interval is disabled and the row reads
   "Layer (off)".
9. BPM − / + changes tempo without changing the pattern. The preset list jumps to its tempo and
   shows "Custom" after a nudge to a tempo that is not a preset. Disabled in Original. It lists
   only the current genre's presets (plus Slowed, Sped up and Nightcore); in Phonkify it is the
   7.6 list.
10. Clicking kick, snare, hat and percussion cells toggles them; a new kick gets a bass note.
11. Loading a WAV/MP3 file (picker and drag and drop) updates the name, slices and pattern,
    and adds it to the **Clip** dropdown under the demo clip, newest first, keeping the last
    five. Choosing an entry switches to it; the same file can be loaded again.
12. **Record mic** asks for permission, records, and stops on the second click or at 15 s. The
    take is added to the dropdown as "Recording N"; **Save recording** is enabled only for a
    recording and downloads it as a WAV that plays back.
13. Slice sensitivity changes the slice count. **Input gain** changes the clip level live; the
    readout shows the peak and turns red above 0 dBFS.
14. Mix sliders change the sound live, including **Melody**, **Bass** and **Drums**; **Reset**
    restores defaults.
    **Auto** is on, every 2 loops, on a first visit (clear site data to check). It remixes on
    the chosen loop count while playing, counting from the drop, keeping tempo, locks and mix;
    its on/off state and interval survive a reload. The **beat code** changes on every remix;
    **Copy** puts it on the clipboard, and pasting a code (also in another browser) and pressing
    **Load** or Enter gives the same beat, instruments and tempo. A bad code shows a message.
15. **Export WAV** downloads a file that plays back the same arrangement, with the recorded
    piano in a House beat even if it was exported straight after choosing House.
16. After a deploy, repeat 1–5 on <https://scorputer.github.io/Phonkify/>.
17. At a narrow window (≈ 400 px) the page does not scroll sideways; the grid scrolls on its own.
    The genre buttons wrap onto a second line rather than being cut off.
