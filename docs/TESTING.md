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
2. **Play** starts audio; the playhead moves and the playing slice highlights on the waveform.
3. **Phonk ↔ Funk** switches while playing; the grid row labels name the current voices.
4. With **Start with the original, then warp** ticked, Phonk/Funk play the clip, warp just before
   the last syllable ends, and the beat drops; the badge shows the intro while it runs. Stop
   during the intro silences it at once. Unticked, the beat starts immediately.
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
   shows "Custom" after a nudge to a tempo that is not a preset. Disabled in Original.
10. Clicking kick, snare, hat and percussion cells toggles them; a new kick gets a bass note.
11. Loading a WAV/MP3 file (picker and drag and drop) updates the name, slices and pattern.
12. **Record mic** asks for permission, records, and stops on the second click or at 15 s.
13. Slice sensitivity changes the slice count. **Input gain** changes the clip level live; the
    readout shows the peak and turns red above 0 dBFS.
14. Mix sliders change the sound live, including **Melody**, **Bass** and **Drums**; **Reset**
    restores defaults.
    **Auto** remixes on the chosen loop count while playing, keeping tempo, locks and mix; its
    on/off state and interval survive a reload. The **beat code** changes on every remix;
    **Copy** puts it on the clipboard, and pasting a code (also in another browser) and pressing
    **Load** or Enter gives the same beat, instruments and tempo. A bad code shows a message.
15. **Export WAV** downloads a file that plays back the same arrangement.
16. After a deploy, repeat 1–5 on <https://scorputer.github.io/Phonkify/>.
17. At a narrow window (≈ 400 px) the page does not scroll sideways; the grid scrolls on its own.
