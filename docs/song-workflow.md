# Add a song: source, charts, and backing

Start with **one** song and a rights-cleared edition. The ordinary path is S5 source →
Short/Full gameplay charts → procedural backing. The recorded harp work in
[#118](https://github.com/dcuccia/go-go-harmoniyo/pull/118) is a separate, optional backing
workflow, not part of adding a song and not a way to replace a chart. This runbook applies
[ADR-0008](decisions/0008-assets-ip-and-attribution.md),
[ADR-0011](decisions/0011-ai-assisted-arranging.md), and
[ADR-0015](decisions/0015-reviewed-s9-backing.md); it does not extend them.

## 1. Clear and record the exact source

1. **Identify the work and edition before encoding or arranging.** Record the composer (or
   tradition and tune), publication history, exact edition/editor, publisher and date, and
   a stable archive URL or identifier. A public-domain tune does not clear a later
   transcription, harmonization, translation, lyric, edition file, or recording. Verify each
   item you plan to use separately. If the evidence is unclear, stop and take it to the owner;
   don't download or use a protected score as a shortcut.
2. **Verify the passages.** Prefer a library or archive edition. Record the pages, systems,
   and bars used and what you checked (melody pitches/octaves, rhythm, pickup, repeats, and
   any bass/inner lines taken from the edition). Keep reference-only files out of the repo.
   Record the exact reference artifact, retrieval date, rights evidence, and SHA-256 of any
   reference bytes used when available. If incorporating a third-party file, pin its upstream
   bytes by SHA-256, preserve its original notices and license, and leave the file unmodified.
3. **Keep the rights and hashes distinct.** Record the edition evidence separately from
   our own encoding, harmonization, or backing and its license. Record the working source
   file hash and Git revision with your review evidence. A SHA-256 identifies bytes, not
   permission; I2's `charts/index.json` `sourceHash` is a separate build fingerprint.

## 2. Add the ordinary S5 song and play it

1. Add an ABC lead sheet (melody and chord symbols) or a verified multi-voice source. S5
   also reads MIDI and uncompressed partwise MusicXML. Prefer verified source voices when
   available; melody-only chord inference is not a score proofread. Write out ABC repeats
   and endings; the importer also lacks broken rhythms (`>`) and inline fields. MusicXML
   repeats are not expanded either.
2. Add one entry to the [song manifest](../content/songs/manifest.json) with a
   stable, unique lowercase hyphenated `id`, `file` relative to `content/songs/`, `format`, source
   notes, and license. Use `options.melodyVoice`/`bassVoice` where the voices need explicit
   identification, `pickupTicks` when the source doesn't carry the pickup, and documented
   `timeSig`, `tempoQpm`, or `backingStyle` overrides where warranted. Use guarded
   `corrections` (`voice`, `fromTick`, `was`, `now`, `why`) for verified pitch fixes to a pinned
   file; the importer checks the old pitches instead of silently editing the original.
3. Generate and review both Standard forms. **Short** is one pass through the tune;
   **Full** develops it through intro, verses and coda. The default I2/S9 build uses
   `phone-4zone`, 1–4 ringers, every tier and arrangement, and no last-verse key change.
   I2 generates the song picker from the manifest; don't hand-edit the index or generated
   charts. First Ring is a separate curated preset, not automatically added for a new song.

Use Node.js 22+ for the host commands. From the repository root:

```sh
npm run build -w @gogoharmoniyo/charts
npm test -w @gogoharmoniyo/charts
npm run charts -- --force
npm start -- --lan-only
```

The [handbell build](../packages/charts/README.md) regenerates `content/charts/`, including
the YARG exports under `content/charts/yarg/` (default: Full, four ringers, Balanced, all tiers).
Local metrics and previews go to `tools/charts/results/`. Review the diff rather than bundling
unrelated output churn. `npm run charts` generates separate, ignored `public/charts/<id>.json`,
`public/charts/short/<id>.json`, and `index.json` under I2;
the Node launcher installs missing packages and builds the game. Use the printed TV address
with keyboard or Autoplay first. For LAN phone play, use the same Wi-Fi and follow the
[I2 HTTPS setup](../spikes/i2-web-phones/README.md#owner-runbook-tv-playthrough-10-minutes).

Current source files live under `content/songs/` and `content/sources/`. The `song.source.file`
and `generator.name` fields in built charts keep their historical S5 values for byte stability;
resolve actual inputs via the manifest, not those fields.

Check the tune against the reference, especially pickups, accidentals and cadence. Play Short
and Full at normal and slowed speed, with a sparse beginner part and a fuller part that has
bass or inner bells. Check cue spacing, pitch/zone limits, seat balance, and that unassigned
tune/descant notes are heard once in the TV guide. Listen to the procedural groove at section
changes, under the guide, and at the ending. Fix source/chart defects here; don't mask them
with a new backing. Bring the source comparison and a playable round to the owner for listening
and, for AI assets, a separate human resemblance decision before promotion.

## 3. If auditioning new backing, lock the chart first

For comparison, record the Git revision, source and manifest hashes, I2 `sourceHash`, and
SHA-256 of the exact Short/Full chart JSON. Log the form, arrangement, tier, ringer count,
practice speed, and excerpt start/end bars and ticks. Count bar 1 from the first full bar;
identify pickups separately. **Only the accompaniment may change:** keep melody, key, meter,
tempo map, beat/bar grid, form, count-in anchors, bell pitches, player and guide notes (including
onsets and durations), lane assignments, cue timing, and judging fixed. Practice speed stretches
the same timeline for every comparison; it does not change the judge's real-time windows.

The [fixed catalog's provenance](../spikes/s9-page-host/backing/provenance/README.md) shows the
most recent process:

1. **Fable 5.2 writes a score-aware phrase plan.** Use the cleared S5 source and the actual
   charts, not a recording or generic genre prompt. Mark rests, voiced bass movement,
   inner responses, phrase contrast, and cadences by bar. Use the score's bass/inner
   harmony or the lead-sheet chord tones rather than inventing unrelated harmonies.
   Mark deliberate passing notes and leave space under and between bell attacks. The
   [phrase plans](../spikes/s9-page-host/backing/provenance/specs.mjs) combine compact recipes
   with explicit bar overrides; the [prompt log](../spikes/s9-page-host/backing/provenance/prompts.md)
   records the inputs, prompts, model/version and terms reference.
2. **Realize, then get one bounded Astra 6.2 critique.** Give the independent reviewer the
   reading score, flagged bars, exact chart/part and hashes. Ask for bar/beat-specific
   fixes or rests: harmony/support and passing-note resolution, voice leading/parallel
   intervals, register and headroom, collisions with player and guide bells, and phrase
   arrivals. A line that works over melody alone may clash with fuller variants. Apply
   one targeted revision pass, then rerun the checks and audition that exact export.
3. **Validate deterministically.** The [realizer](../spikes/s9-page-host/backing/provenance/engine.mjs)
   uses source ticks and score harmony; the [exporter](../spikes/s9-page-host/backing/provenance/build.mjs)
   lays the phrases onto Short/Full sections, filters conflicts across built bell parts,
   coalesces same-onset/same-pitch harp attacks without summing gains, and reports flags
   and chart hashes. Check source coverage, bar length, key, range, legal event lengths,
   end-of-chart bounds and the locked bell/cue invariants. Also check the
   [runtime guard](../spikes/i2-web-phones/src/backing/preview-score.ts) on the selected
   part: it clears occupied bass, doubles and close clashes (including guide notes).
   Intentional space or a round with no remaining candidate notes is not a load error;
   leave the bells alone. These checks do not certify musical quality or resemblance.

To reproduce the fixed score's authoring process, use the
[pre-migration checkout in the provenance instructions](../spikes/s9-page-host/backing/provenance/README.md).
After generating its default I2 charts, run from that checkout's root:

```powershell
node spikes\s9-page-host\backing\provenance\build.mjs
```

This is the historical authoring tool, not a product build step. It expects a phrase spec
for every song in the built index and Standard charts without `--key-change`. It writes
ignored `out/manifest.json`, `out/report.json`, and `out/corpus.md` beside the script.
Passing existing song IDs prints a scoped reading copy instead of exporting a sidecar.
It does not author backing for an unknown song or recreate release approval: even line
endings and build-input paths can change the I2 `sourceHash` embedded in a regenerated manifest.

## 4. Listen and rehearse privately

- **Separate arrangement from timbre.** First compare current procedural backing vs.
  the candidate with the same synth, exact chart and bell stem, cue anchors, and matched
  backing level. Then play the **same backing events** (pitches, onsets, lengths, dynamics)
  through synth and recorded harp, level-matched with the same bells. Keep blind clip labels
  neutral and the key/private provenance separate. The
  [I2 offline audio check](../spikes/i2-web-phones/README.md#score-audit-and-audition) has a
  matched-render example (`npm run audio-check -- --audition-dir=<outside-worktree-directory>`
  from I2 after a root `npm ci`, with Chrome installed); it uses fixed audit excerpts, not an
  arbitrary candidate/harp renderer. The playable Node switch compares complete mixes,
  so by itself it cannot tell you whether a preference came from the notes or the timbre.
- **Record separate decisions.** Have the owner listen to the actual playable Short/Full
  candidate and record the preferred version, any unresolved spots, and the exact digest
  reviewed. Separately record the human resemblance reviewer, date and result. A good
  render, a score critique, or a listening preference is not resemblance clearance or
  authorization to ship.

### Node audition: a private candidate against baseline

Put a verified `manifest.json` and the required original WAVs in ordinary files under the
worktree-root `.backing-preview/` (`samples/` for the WAVs). Use the exact default chart
build from this worktree. The
[Node audition contract](../spikes/i2-web-phones/README.md#private-catalog-audition-local-node-only)
requires `backing-preview-v1`, the same I2 `sourceHash`, and **every** catalog ID, with nonempty
`short` and `full` event arrays and no extra IDs or First Ring. This is not a one-song sidecar
format. Events are `[beatIndex, offsetBeats, lengthBeats, midi, voice, velocity]` against that
form's zero-based `harmony.beats` grid, interpolated through tempo changes to the chart end.
The host checks event bounds and the [pinned sample hashes](../spikes/i2-web-phones/src/backing/preview-samples.ts).

```powershell
# From the repo root, after preparing .backing-preview
npm start -- --backing-preview (Join-Path $PWD.Path '.backing-preview')
```

Open the printed `127.0.0.1` TV URL. Pick **Local audition → Candidate** or **Baseline**;
use **Backing for next round → Play again** to keep the round settings. Phones can join
on LAN HTTPS but receive no candidate assets. The opt-in uses a separate build, implies LAN
only, and is not supported by tunnels or the portable package. Keep the sidecar out of
`public/`, distribution output, and Git.

### S9 loopback rehearsal: the already reviewed pack only

Use a checkout that matches the fixed pack's charts and assets. With Node 22+, install the
locked dependencies and generate I2 charts and brand files. Use the same-origin browser build
(no `--signal` or `S9_SIGNAL_ORIGIN` override). From the root in PowerShell:

```powershell
npm ci
npm run charts -w i2-web-phones -- --force
npm run brand -w i2-web-phones
Set-Location spikes\s9-page-host
npm run build -- --test-reviewed-backing
npm run wrangler -- dev --local --ip 127.0.0.1 --port 18961 --assets dist\web-backing-local
```

Open `http://127.0.0.1:18961/`; use keyboard, Autoplay, or a controller tab on this PC.
Wrangler is fetched by the pinned npm script, not a project dependency. Alternatively, serve
the same output with `npm run dev -- --web dist\web-backing-local --host 127.0.0.1`.
Keep either preview on loopback. This rehearses the fixed bytes and the in-page host, not a
new sidecar, public edge caching, or a real phone joining from another device.

## 5. Register assets and keep the release boundary

For an ordinary song PR, follow [Adding assets](../CONTRIBUTING.md#adding-assets): register
the source/encoding and new tracked chart/export assets in
[`attribution/register.json`](../attribution/register.json), with origin, lineage, license,
credits and review evidence as applicable. Update [`REUSE.toml`](../REUSE.toml) for the actual
file licenses. For AI material, verify redistribution terms before use and record the tool,
model, version, terms URL/date and full prompt or prompt log. Describe the musical intent,
not an artist's style or a franchise; don't use protected references. Original human-made
assets are CC BY 4.0, AI assets are CC0, and third-party files keep their own licenses.
If an AI backing is kept in the repo as a spike candidate under ADR-0011,
set `candidate: true` and `credit: false`; pending review means no product use. Keep private
audition outputs private. Run from the root and review the generated changes:

```powershell
node tools\licensing\attribution.mjs
node tools\licensing\license-gate.mjs
reuse lint
git diff --check
```

Include the intake and review evidence, relevant generated assets, and updated credits/notices
in the PR; sign off the commit with `git commit -s`. The S5 manifest is a build input, not a
substitute for the asset register.

**Public S9 is not an ordinary song rollout.** ADR-0015 authorizes only the fixed 24-song
Short/Full pack with source manifest SHA-256
`78be33e61d3613ea8532acb6670570e37c75be08beab540faa89924fddcf1c4d`.
The [bake](../spikes/s9-page-host/scripts/reviewed-backing.mjs) checks the source catalog
digest and provenance, the exact 24 IDs and 48 chart JSON hashes, default key-change
setting, and the harp pins. Release mode also checks the accepted ADR and register review
for that digest. The baked per-form envelope takes the current index's `sourceHash` to
allow equivalent LF/CRLF builds; the note arrays stay unchanged.

**A 25th song can be built and played with ordinary procedural backing, but the reviewed
S9 build cannot take that expanded index today.** Before a public S9 rollout, coordinate
with the owner: keep the deployed reviewed pack intact (for now that can mean leaving the
existing reviewed S9 deployment in place while the song is tried elsewhere), or obtain an
approved extension with new review and matching release validation. Do not edit the digest,
drop an existing song, or turn off reviewed backing just to get a deploy through.

For the reviewed pack, keep the nine used CC0 VSCO-2 CE stereo WAVs and upstream license/README
unchanged. [Sample provenance](../spikes/s9-page-host/backing/provenance/samples.json) records
the upstream revision, recording credits, and hashes. The S9 browser build derives
content-versioned 44.1 kHz mono PCM16 WAVs and Brotli variants. It preserves attacks and sizes
tails for the longest required source span at 50% practice speed, accounting for pitch rate
and onset offset; it logs lengths, limiting events, levels, hashes and Brotli version in
`legal/vsco2-ce/mono-derivation.json`. The original WAVs remain the Node audition inputs;
don't replace them with derivatives or re-vendor the whole sample bank.

For an authorized release, use the
[S9 Worker owner runbook](spikes/S9-report.md#deploy-the-signalling-worker-your-existing-cloudflare-account)
with the matching clean checkout: `npm run deploy:worker -- --reviewed-backing` for the
credential-free dry run from S9, then the main-only **Deploy S9 signalling Worker** workflow
with `reviewed_backing` selected. Without that opt-in it deploys procedural backing.
Check the live build marker and digest, credits, sample loads, Short/Full playback and a
real phone join. Rehearse blocked/failed harp loads and **Play with standard backing**: those
use procedural backing for that round, with no mid-song switch. A part intentionally left
without candidate notes stays bells-only; First Ring stays procedural. Node and native
defaults are unchanged and no live model is needed. Use the previous passing Worker version
for rollback rather than weakening a failed validation.
