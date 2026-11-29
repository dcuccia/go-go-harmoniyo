# Carol chart pipeline

Private, zero-dependency Node.js workspace, graduated from [S5](../../docs/spikes/S5-report.md).
The [song workflow](../../docs/song-workflow.md) covers authoring and provenance.

Tested with Node 22.18 on Windows; uses only `node:fs`,
`node:path`, `node:test`, so any Node ≥ 20 on Windows/macOS/Linux/ChromeOS (Crostini) should
work. The pipeline modules other than `pipeline.mjs` avoid Node APIs except `Buffer` in the
MIDI writer. From the repository root:

```sh
npm test -w @gogoharmoniyo/charts
npm run build -w @gogoharmoniyo/charts
npm run charts -- --force
node tools/charts/build.mjs --ringers 3,4,5 --arrangements balanced,chord-split,by-range --export-ringers 5 --form short
```

The chart generator ID, schema ID and source-file labels still name S5 for compatibility
with the fixed S9 chart digests. They are provenance strings, not paths read by the build.

## Song form, balanced parts and super easy (chart format 0.3)

Owner feedback from a 4-player session: parts were unbalanced (one player one bass bell, another
four bells), songs too short to get one's bearings, and even Easy too steep for first-timers.
Format 0.3 (all additions optional; 0.1/0.2 charts stay valid):

- **Song form** (`src/form.mjs`, chart `form.sections[]`). `full` (default): intro (the last
  phrase, accompaniment only) · verse × N · interlude + key change up a step before the last verse
  (when there are 3+ verses) · coda (tag of the last phrase, a held final bar, gentle
  ritardando). N is chosen so the piece lands near 150 s (all 24 songs: 2:04–2:59). Verses
  develop: v1 light bass/harmony, v2 fuller, then a descant verse and a quiet verse alternate,
  the last verse is the finale. `short`: the song once. Deterministic, rule-based, no AI content;
  options (`targetSec`, `keyChange`, `descant`, `intro`, `coda`, …) in `FORM_DEFAULTS`.
  Each beat in `harmony.beats` carries its `section`, each section an `energy` the backing uses.
- **Role-aware parts** (`src/parts.mjs`, part `arrangement`, ringer `role` + `name`). Each role
  has its own pitch window, fixed for the piece and starting on a natural (bass and harmony one
  octave each below the tune, descant above it), so a ringer's bells are one role and one
  contiguous region and accidentals travel with their natural.
  - `balanced` (default): Bass (roots/fifths, or the score's own bass line), Harmony (one
    voice-led inner line per hand, or the score's alto/tenor folded into the window), Melody split
    by range, optional Descant ringer. Accompaniment density (chord changes → strong beats → every
    beat) is chosen within each tier's range to even out the ringers' load, penalising bells
    beyond the controller's capacity. SATB sources keep their real bass and inner voices.
  - `chord-split`: up to three ringers share each chord, one tone each (1-3-5, voice-led, in a
    wider window since there is no bass ringer); as many as leave enough tune ringers for the
    tune's bells; the backing plays the bass.
  - `by-range`: the 0.2 algorithm (bells cut into ranges by load, roles ignored), for comparison.
- **Tiers**: `super-easy` (the tune's downbeats and long notes ≥ 1 s apart, ≤ 3 bells per
  ringer, optional bass on chord changes; the host plays the rest of the tune softly from the
  part's `guide`), `easy`, `medium`, `hard`. A descant nobody holds is also a `guide`.
  The Node game and S9 share a stricter ladder for `phone-4zone` only: **Super easy** picks up to
  two pitches per ringer to spread cues through the song, at least 1 s apart. **Easy** keeps
  up to two with at least 450 ms between pitch changes, **Medium** up
  to four with faster changes, and **Hard** the same four-pitch ceiling with faster passages
  and offbeat chord-tone pickups on bells already held. The guide supplies unassigned melody and
  descant notes once; the timing judge and the curated **First Ring** preset are unchanged.
  Jingle Bells Easy keeps one quick same-bell figure from the first chorus in Short and Full:
  three B4 strikes, 250 ms apart on “in a one[-horse]” (source bar 22 through bar 23).
  For the nine carols in #62, Easy also favors pitch pairs with shorter waits between cues,
  retaining at least 85% of each seat's usual cues. The Hard Short By Range duet for
  O Christmas Tree can use weak-beat pickups that change bells on both sides of the pickup.
- **Fairness** (`tools/charts/results/metrics.md`): Jain's index on each ringer's load (strikes + ½ bell
  changes), strikes and bells min–max, mixed-role and one-bell ringers, before (0.2, by-range,
  short) vs after (balanced, full) for the `handbell` and `phone-4zone` profiles.
- **Practice speed**: every time is a `time` or `…Sec` field derived from the tempo map, so a
  reader can stretch the chart (the I2 game scales it for 50–100 % speed).

Committed `content/charts/` carry the balanced arrangement for 4 ringers (every tier; the S1 YARG bridge
defaults to 4 — rebuild with `--ringers 3,4,5` for other counts); the I2 game builds its own charts
with every arrangement, 1–4 ringers and both lengths.

**First Ring (#92)** is a separate opt-in Short preset for Jingle Bells and Deck the Halls.
`src/first-ring.mjs` selects spaced accents from the source melody. Each of 1–4 ringers
has exactly one pitch, and the TV guide plays every melody note that isn't scored. Adding
a ringer adds their accents without replacing the other players' notes. The I2 build emits
`charts/first-ring/<song-id>.json` and advertises it in the song index under
`firstRing: { durationSec, ringerCounts }`. Select the matching `super-easy` / `balanced`
part from that URL only; normal Full and Short charts are unchanged.

## Harmony block (chart format 0.2)

Each chart carries an optional `harmony` object for game-side backing tracks (used by the I2
web game, `apps/host/src/backing/`):

- `chords[]`: `{ tick, time, dur, durSec, symbol, root, bass, tones }` (pitch classes, 0 = C).
  `source` is `lead-sheet` when the file has chord symbols (the 14 ABC songs, including the multi-voice
  ones, whose first voice carries the symbols) and `inferred` otherwise (the 10 Mutopia MIDI files: template matching per strong-beat segment with bass,
  diatonic and tonic bonuses, `src/harmony.mjs`). Inferred chords are plausible, not
  proofread.
- `beats[]`: `{ tick, time, bar, beat, div, strong, chord }` — every beat with times from the
  tempo map (compound meters count dotted quarters, `div` 3), and the chord sounding on it.
- `style`: backing preset (`sleigh-ride`, `march`, `waltz`, `gentle`) from the manifest's
  `options.backingStyle` (or an ABC `%%hh-backing-style` line), else a default from meter and
  tempo.

Readers that don't know `harmony` ignore it (unknown properties are ignored); charts without
it still validate.

## Layout

The manifest and its relative paths did not change: ABC files live beside it in `content/songs/`,
and `../sources/` points to `content/sources/`. Serialized `song.source.file` and
`generator.name` still carry their historical S5 paths to preserve chart bytes, including those
pinned by the S9 review. They are provenance, not runtime paths. The schema's `$id` is also
unchanged; use the local schema file below.

| Path | What |
|---|---|
| [`content/songs/`](../../content/songs/) | 14 self-encoded public-domain carols, CC0-1.0: 12 lead sheets (melody + chord symbols), The Holly and the Ivy as SATB and our own 3-voice arrangement of Carol of the Bells (Shchedryk). Multi-voice files set `melodyVoice`/`bassVoice` in the manifest. See the [asset register](../../attribution/register.json) for provenance and review status. |
| [`content/songs/manifest.json`](../../content/songs/manifest.json) | Per-file source + license register; import options (melody/bass voice, pickup, tempo, `timeSig` meter override, backing style, `corrections` — proofread pitch fixes applied on import, each naming the pitches it replaces, so pinned sources stay byte-identical). The I2 game's song list is generated from it. |
| [`content/sources/mutopia/`](../../content/sources/mutopia/) | 11 public-domain Mutopia editions (`.mid` + `.ly`): ten chart inputs and the melody-only Holly and the Ivy reference for our SATB version. A test checks each SATB melody against the `.ly` soprano line. |
| `src/abc.mjs`, `src/midi.mjs`, `src/musicxml.mjs` | Importers → common score model (`src/score.mjs`) |
| `src/arrange.mjs` | Melody/bass/inner role detection (one pass of the song) |
| `src/form.mjs` | Song form: intro, developing verses, interlude + key change, coda; rule-based descant; role pitch windows |
| `src/parts.mjs` | Tiers, arrangements (balanced / chord split / by range), accompaniment realization, load balancing, fairness |
| `src/harmony.mjs` | Chord timeline + beat grid + backing style for the chart's `harmony` block; chord inference |
| `src/assign.mjs` | Bell→ringer assignment (DP over contiguous natural slots) + playability repair; controller profiles |
| `src/chart.mjs` | Engine-neutral chart JSON builder, handbell-set fit |
| `src/export.mjs` | Clone Hero/YARG `notes.mid` + `song.ini`, General MIDI audition files, ASCII previews |
| [`schema/chart.schema.json`](schema/chart.schema.json) | JSON Schema (2020-12) used by the [chart contract vectors](../../contracts/chart/) |
| `content/charts/*.json` | Generated charts (format 0.3, full form): 4 tiers × 4 ringers, balanced arrangement, per song (profile `handbell`) |
| `content/charts/yarg/<song>/` | Generated `notes.mid` + `song.ini` (4 ringers, balanced; CH Easy/Medium/Hard/Expert = super easy/easy/medium/hard) and `audition-<tier>-r4.mid` |
| `tools/charts/results/` | Local generated measurements and lane previews (ignored) |
| `test/` | `node:test` suite + hand-written MusicXML fixture |

## Licenses

Code: MIT (repo license). `content/songs/*.abc`, `test/fixtures/*`: CC0-1.0 (melodies public domain;
encodings written for this repo). `content/sources/mutopia/*`: public domain (Mutopia "Public Domain"
license, see the song manifest for per-file attribution). Generated charts/exports inherit
their source file's license, recorded in each chart's `song.license`.

## Known limits

- ABC subset: no repeats/endings expansion, no broken rhythm (`>`), no inline fields.
- MusicXML subset: uncompressed partwise only (`.mxl` needs unzip), no repeat expansion.
- MIDI: pickups and melody track must be declared in the manifest when the file lacks them.
- Thresholds in `PROFILES` (swap/switch/repeat times) are assumptions; S1 and playtests should
  calibrate them.
- CH/YARG export has no audio stem; the games need one (`song.ogg`) to play the chart.
