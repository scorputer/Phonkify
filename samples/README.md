# Samples

Recorded instruments for Musinity's genres. Every file here must be listed in
[`manifest.json`](manifest.json) under its pack, with the pack's author, source address and
licence. Only **CC0-1.0** (public domain) is accepted, so the app can be shared freely with no
credits or conditions. The tests fail if a file is unlisted, a listed file is missing, or a pack
is incomplete.

To add a pack:

1. Check the licence file inside the pack itself, not just the web page describing it.
2. Keep only the notes the genre needs, trimmed, mono, and compressed small.
3. Measure each note's pitch; do not trust the file names. Libraries number octaves
   differently (VCSL names its pianos and harmonica an octave low), and some recordings are out
   of tune (the banjo was up to 50 cents sharp). Retune onto the note and name the file by its
   real pitch (C4 = MIDI 60), noting any of this in the pack's `notes`.
4. Put them in `samples/<pack-id>/` and add the pack to `manifest.json`, then the instrument to
   `src/core/sampled.js` with zones whose stretch stays within 7 semitones over its range.

Drum hits need no pitch. Keep a soft and a hard hit per drum, start each 1 ms before its onset
(some libraries leave 10 ms of silence first, which would make the drum late), cut it short
with a fade, and peak the hard hit at -1 dBFS and the soft one at -5 dBFS. Add them to a kit in
`src/core/drumkits.js` and match its gain to the synth drum by rendering a song with and without
the kit.
