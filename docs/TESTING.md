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
3. **Phonk ↔ Funk** switches while playing; Funk shows brass notes in the Bell / Brass row.
4. **Original** plays the clip once, then the button returns to **Play**. Remix and BPM are disabled.
5. **Remix** (button and <kbd>R</kbd>) changes the seed and pattern.
6. BPM − / + changes tempo without changing the pattern.
7. Clicking kick, snare and hat cells toggles them; a new kick gets an 808 note.
8. Loading a WAV/MP3 file (picker and drag and drop) updates the name, slices and pattern.
9. **Record mic** asks for permission, records, and stops on the second click or at 15 s.
10. Slice sensitivity changes the slice count.
11. Mix sliders change the sound live; **Reset** restores defaults.
12. **Export WAV** downloads a file that plays back the same arrangement.
13. After a deploy, repeat 1–4 on <https://scorputer.github.io/Phonkify/>.
14. At a narrow window (≈ 400 px) the page does not scroll sideways; the grid scrolls on its own.
