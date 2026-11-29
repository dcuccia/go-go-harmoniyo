# Epics

Long-lived workstreams. Each epic lists goals, holiday-MVP slice, later scope, and open
questions. Spikes feed epics; ADRs record decisions.

| ID | Epic | Holiday MVP? |
|---|---|---|
| E01 | [Input & timing / Handbell Gesture Protocol](#e01-input--timing--handbell-gesture-protocol-hgp) | Yes |
| E02 | [Phone-as-bell controller](#e02-phone-as-bell-controller) | Yes |
| E03 | [Game host & engine](#e03-game-host--engine) | Yes |
| E04 | [Songs, charts & arrangement pipeline](#e04-songs-charts--arrangement-pipeline) | Yes |
| E05 | [Bell audio](#e05-bell-audio) | Yes |
| E06 | [Gameplay, scoring & team play](#e06-gameplay-scoring--team-play) | Yes |
| E07 | [Visual & aural engagement ("juice")](#e07-visual--aural-engagement-juice) | Yes |
| E08 | [Classroom & coaching](#e08-classroom--coaching) | No |
| E09 | [Hardware adapters](#e09-hardware-adapters) | No |
| E10 | [Community, upstream & licensing](#e10-community-upstream--licensing) | Partly |
| E11 | [Distribution & cross-platform packaging](#e11-distribution--cross-platform-packaging) | Yes |

---

## E01 Input & timing / Handbell Gesture Protocol (HGP)

**Goal:** one hardware-agnostic contract for gesture input with source timestamps on a
synchronized clock, so any device (phone, ESP32-S3 bell, MIDI, keyboard, mic listener) can
drive any host.
- MVP: HGP v0 — device hello/capabilities, clock sync, `ring` events (+ optional `damp`),
  bell assignment from host to device. Judging uses source timestamps mapped to host audio
  clock.
- Later: full technique vocabulary (shake, martellato, pluck, thumb damp, LV, echo),
  intensity/velocity, battery/health, BLE and serial bindings, firmware reference impl.
- Open: transport (WebSocket/TLS on LAN vs WebRTC data channel vs relay); target timestamp
  accuracy (p95 ≤ 15 ms?); how to calibrate per-device sensor latency.
  - S1 (emulated, physical pending): LAN sync error ≈ 1 ms p95; the ~60 Hz sensor rate dominates
    (≈ 8 ms per-device p95; two-phone p95 ≈ 15 ms), so the 15 ms target should apply per device.
    Per-device latency → input-offset calibration (median strike − beat in a metronome run).
    Transport: ADR-0006 (Accepted 2026-10-25). Draft spec: [hgp-v0.md](../protocol/hgp-v0.md).
  - Hosts must hold a note's verdict for an arrival lookahead (Wi-Fi power-save spikes ~200 ms).
- Spikes: S1. Spec lives in [docs/protocol/](../protocol/README.md).

## E02 Phone-as-bell controller

**Goal:** any phone becomes a bell by scanning a QR code — no install.
- MVP: web page on iOS Safari + Android Chrome; motion permission flow; strike detection;
  shows assigned bell(s)/note name and color; wake lock; reconnect.
- **Former top alpha bug, [#10](https://github.com/dcuccia/go-go-harmoniyo/issues/10) (resolved
  2026-10-23).** Real Pixel rings didn't register. The causes were a guest Wi-Fi that couldn't
  reach the PC (fixed with `--tunnel`, see [#19](https://github.com/dcuccia/go-go-harmoniyo/pull/19)) and a UX misunderstanding: zones *select* a bell
  and the swing rings it. Swing detection works on a real Pixel.
- **Decided (owner, 2026-10-25), input mode ([#20](https://github.com/dcuccia/go-go-harmoniyo/issues/20)):**
  a per-phone setting. *Swing* (touch selects a zone, a swing rings it) is the default for
  ensembles; *Tap* (tapping a zone rings it) is for solo play, fast passages and accessibility.
  Built for v0.2 after the S1 fast-ring work lands.
- **Decided (owner, 2026-10-25), guest join ([#35](https://github.com/dcuccia/go-go-harmoniyo/issues/35)):**
  the self-signed certificate stays the default with `--tunnel` as the fallback; a trusted
  certificate comes later, once a domain exists.
- iPhone work for the holiday:
  [#31](https://github.com/dcuccia/go-go-harmoniyo/issues/31) and
  [#34](https://github.com/dcuccia/go-go-harmoniyo/issues/34) (see the
  [alpha plan](../plan/v0.1-alpha.md)).
- Open: one phone covering 2+ bells (tilt/orientation, on-screen thumb zones, gesture
  direction, or difficulty-based single-bell parts?); local vs host sound; iOS silent switch
  and Web Audio; phone-holder ergonomics (see handbellSTLs).
  - S5 data: carol melodies need 8–11 distinct bells, so 1 bell per phone is infeasible for
    3–5 ringers and 2 bells per phone overflows on most songs; ~4 bells per phone (zones) fits
    6/8 carols on easy and medium with 4 ringers. Needs measured bell-switch and re-strike
    times from S1 to calibrate the pipeline's controller profiles.
  - S1: 4 sticky thumb zones (touch selects, swing rings; next bell glows) are implemented and
    scored (right-bell %, touch→ring lead). Physical usability is pending (runbook test D).
    Fallbacks: two phones per player, or 1–2 bells per phone. A six-ring axis calibration is
    essential (false rings 4–27 % → 0 % in emulation). Sound on the phone is recommended.
  - iOS (unverified): permission must be requested from the Start tap; behaviour after a
    self-signed-certificate bypass; `navigator.audioSession` for the silent switch; no haptics.
  - I2 ([report](../spikes/I2-web-phones.md)): with S5's `phone-4zone` profile, 4 ringers fit
    ≤ 4 bells per phone on easy/medium for most carols, but 1–2 ringers and hard tiers still
    overflow; I2 lets the host ring the least-used overflow bells. Host `cues` make the
    next zone glow; zones laid out as a lane row (I1's `assign.ringer`) match the TV highway.
  - Fast repeated rings (owner, 4-player session: "a little too difficult to do multiple rings
    in rapid succession"): the S1 detector caught only the forward half of a back-and-forth
    shake (~45 % of 8ths, ~25 % of 16ths at 140 bpm in emulation). The phone now adapts to its
    own `cues`: in fast passages the refractory follows the note spacing, flick-sized strokes
    count and both directions of a shake ring → 92–98 % of 8ths/16ths at 100–140 bpm at 60 Hz,
    with false rings while idle unchanged. A per-phone Normal/Quick sensitivity is set in the I2
    lobby (`assign.ring`). Open: re-tune on real fast-passage traces (the stroke model is
    synthetic); whether players shake or flick; whether the max-rate (~9 rings/s emulated) holds
    on iPhone at 60 Hz. See the [S1 report](../spikes/S1-report.md#fast-repeated-rings-eighth-and-sixteenth-notes).
  - Native controller apps (S8, [report §3](../spikes/S8-report.md#3-phone-controllers)): keep
    the web controller via QR. Native apps would add iOS haptics but bring App Store 4.2
    ("repackaged website") risk, a local-network prompt and store accounts. Revisit only if
    haptics or sensor rates prove necessary.
  - Hosted controller (S9, [report §2](../spikes/S9-report.md#2-trusted-controller-and-signalling)):
    the same web controller served from the Worker's HTTPS origin (no certificate warning,
    motion sensors allowed) joins the TV by room code over WebRTC. Open: iOS motion permission
    and sensor rate on that origin with a real iPhone; phones on mobile data or guest Wi-Fi
    (TURN).
- Spikes: S1, S8, S9.

## E03 Game host & engine

**Goal:** the shared-screen game, as engaging as commercial rhythm games, cross-platform.
- MVP: Windows PC → TV. Note highway with per-ringer lanes, song select, results screen.
- Candidates: YARG fork (+ HGP input), web-native (TypeScript + WebGL/WebGPU), .NET core
  with Avalonia/Blazor shells, osu! ruleset (fallback). Multiple hosts allowed only on a
  shared core.
- Decided (M2):
  - [ADR-0004](../decisions/0004-host-strategy.md): the product host is web-first, on an
    engine we own. The YARG fork is a community/experimental track.
  - [ADR-0005](../decisions/0005-shared-core-language.md): the shared core is TypeScript,
    with HGP + chart JSON as language-neutral contracts tested by golden vectors.
  - The alpha path is the I2 host.
- Open: frame pacing on low-end classroom hardware; audio clock accuracy in browsers
  (`AudioContext.outputLatency`).
- Decided (owner, 2026-10-25): product code layout ([ADR-0010](../decisions/0010-product-layout.md),
  Accepted, option A): npm workspaces with `packages/`, `apps/`, `content/` and `contracts/`; the
  alpha shipped from `spikes/i2-web-phones`; product code now runs from [`apps/`](../../apps/)
  and integration tests from [`tests/e2e/`](../../tests/e2e/). The TV page's default port is
  18900 (loopback only), with automatic fallback to the next free port
  ([#53](https://github.com/dcuccia/go-go-harmoniyo/issues/53)).
- Learned (S3 Phase A): a YARG "thin fork" reuses Five-Lane Keys for up to 5 ringers × 5 bells,
  with band score and practice mode for free; ~13–20 agent-days to holiday MVP. Host is desktop
  only (Win x64/macOS/Linux x86_64; no browser/ChromeOS/ARM). YARG's engine clamps late-arriving
  inputs to "now", so network input needs a lookbehind seam. If the web host judges in TypeScript
  and YARG in C#, the two hosts would not share a core.
  See [S3 report](../spikes/S3-report.md).
- Learned (S3 Phase B):
  - The thin fork [`dcuccia/YARG@handbell-spike`](https://github.com/dcuccia/YARG/tree/handbell-spike)
    builds headlessly (Unity 6000.3.5f2; 13 min full player build, 1.3 min incremental).
  - Phones join as virtual bell devices and get auto-profiles.
  - A 40 ms input lookbehind makes modeled typical Wi-Fi judging exact (stock: p95 32 ms error).
  - ≈3–5.5 agent-days remain to the Nov 15 alpha on this path.
  - See [Phase B results](../spikes/S3-report.md#phase-b-results).
- Learned (S2):
  - S2: YARG.Core runs in browser-wasm (bit-identical scoring vs desktop, ~107 KB brotli, ~1.7 MB
    total with the .NET runtime) after a small `YargLogger` patch; a TS host could call it via
    `[JSExport]`. Engines must run a fixed latency budget behind the audio clock so networked,
    source-timestamped strikes arrive in time. Unmeasured: WASM AOT, Safari.
  - S2: handbell mode can start as per-ringer Pro Keys engines with no YARG.Core changes
    (≤25 semitones per chart); a first-class instrument touches ~45 YARG.Core files.
- Learned (S4):
  - S4: Chrome/Windows holds 60 fps+ at 1080p and 4K on an integrated GPU with bloom (4× MSAA is
    the expensive part); `getOutputTimestamp()` mapping jitter < 0.12 ms; real Chromebook and
    Safari/Firefox still untested; render-scale/auto-quality needed for low-end hosts.
- Learned (I1, phones → YARG fork; [report](../spikes/I1-yarg-phones.md)):
  - The S1 host doubles as the YARG sidecar (`npm run yarg`). One phone = one ringer seat = one
    stable YARG bell device (`ringerN`), so a dropped or swapped phone keeps the same YARG profile.
  - YARG reports the loaded song and each ringer's part/difficulty back to the sidecar, so phones
    get that ringer's chart bells (lane k = k-th bell, YARG lane colours on the phone).
  - Simulated phones → real built YARG: 182/182 rings registered on 4 ringer devices, 0 drops.
    In-song judging with real phones is still unverified (owner run).
  - Open: lookbehind budget for real phones (S1 predicts arrival ≈ 40–65 ms, above the 40 ms
    default; start at 60 ms); whether phone-local bell sound plus YARG's bell stems sounds doubled.
- Learned (I2, phones → web host; [report](../spikes/I2-web-phones.md)):
  - I2: 1–4 side-by-side S4 highways (one WebGL context each, reused) hold the 165 Hz panel
    headless on the owner's laptop; one shared-lane-group highway was not tried. Phone rings
    reach the game page through the S1 Node host (dashboard WebSocket relay, ~35 ms p50 in
    simulation); a production host would embed the HGP server or run it as a sidecar.
- Open (S8, [report §2](../spikes/S8-report.md#2-which-device-is-the-host-in-a-store-world)):
  which device hosts in a store world.
  - The Node host doesn't fit well inside Android TV or iOS apps: nodejs-mobile is on Node 18,
    cloudflared has no Android build, iOS servers run only in the foreground, and tvOS has no web
    view.
  - Proposed [ADR-0014](../decisions/0014-store-era-host-architecture.md) (revised 2026-11-10,
    the owner's direction): the TV or tablet app is the host, with no PC. It runs the game and
    the TypeScript host logic in its WebView; phones use the hosted web controller; a small free
    signalling service connects them over WebRTC data channels. The PC zip stays the offline
    option. The S9 working prototype (a separate session) informs acceptance.
  - S9 ([report](../spikes/S9-report.md)), emulated on one PC: S1's host logic (now
    `HostSession`, shared with the Node host) runs in the TV page; phones join through a
    Cloudflare Worker + Durable Object and talk over two WebRTC data channels. Join 22 ms p50,
    clock-sync error < 1 ms p95, Silent Night 32/32 hits; rings reach the game in 13–14 ms p50
    (33–37 ms through the Node host). Open: real-device runs (Gemini, iPad, phones on guest
    Wi-Fi and mobile data); a host secret per room; the data-channel transport in the HGP
    contract.
- Spikes: S2, S3, S4, (S7, formerly S6), S8, S9.

## E04 Songs, charts & arrangement pipeline

**Goal:** turn sheet music into playable, fair handbell charts for N ringers at several
difficulties.
- MVP: import MIDI / MusicXML of public-domain carols; derive bell set; assign bells to
  ringers (handbell conventions: adjacent naturals + their sharps); difficulty tiers
  (melody-only → full); per-file source/license metadata; ≥5 carols.
- Later: chart editor; import/map Clone Hero/YARG charts (`.chart`, `.mid`, `.sng`);
  handbell notation symbols; arrangement sharing.
- Open: engine-neutral chart format vs reuse RB/CH MIDI conventions; sources (Mutopia,
  IMSLP, self-authored) and their per-file licenses.
- Learned (S3 Phase B): YARG drops a chart from its library entirely if the folder has no audio
  stem. Exports must include at least one stem; per-ringer stems also give per-ringer
  mute-on-miss. Prefer opus/ogg over WAV.
- Learned (S2):
  - S2: YARG.Core parses RB-style `PART REAL_KEYS_X` MIDI and `.chart` in-memory (browser too);
    Pro Keys tracks can carry handbell parts within a 25-semitone window (C3–C5 as written).
- Learned (S5, see [report](../spikes/S5-report.md)): engine-neutral JSON proposed as source of truth
  ([ADR-0007](../decisions/0007-chart-format.md), Accepted 2026-10-25), RB/CH `.mid` as export; corpus of 8
  carols (5 self-encoded CC0 lead sheets + 3 Mutopia public-domain MIDI). 4 ringers is the
  sweet spot. Still open: easy-tier load fairness (melody pitch histograms are peaked — allow
  non-contiguous bells on easy?), hard-tier melody concentrating on one ringer, pitch-set
  reduction when a phone covers ≤ 2 bells, bell-synth audio render for exports, proofreading
  workflow for self-encoded songs.
- Chart format 0.2 (S5, for the I2 backing track): optional `harmony` block — chord symbols,
  beat grid (tempo/meter changes resolved to seconds) and a backing style per song. Mutopia
  scores without chord symbols get chords inferred from their notes (unproofread).
- Learned (S6, AI-assisted arranging; [report](../spikes/S6-report.md), [ADR-0011](../decisions/0011-ai-assisted-arranging.md) Accepted 2026-10-25):
  - qwen3:8b (8B general LLM) is not a usable arranger: melody-only chord inference is worse than
    S5's matcher (chord-tone fit 0.53–0.66 vs 0.83–0.97), proofreading returns its input, and
    descants are degenerate (tune copied a 3rd up, or a looped example). 7 of 24 descant/intro
    outputs pass bar/range checks after repairs; intros/endings fail in 3/4.
  - Validate-then-keep works: S6's ABC writer/validators (bar lengths, range, chord-tone fit,
    parallels, variety, playability) catch every bad output and are reusable for human edits.
  - Generated material only enters as a register `candidate` (CC0, provenance, review pending);
    originals are never replaced.
  - Holly now uses the approved [SATB source](../../ATTRIBUTION.md#s5-the-holly-and-the-ivy-abc).
    [S6 #110](../spikes/S6-report.md#follow-up-longer-phrase-planning-110) tests extra model
    time on an upper-bell phrase plan with that harmony locked, against a stronger
    deterministic reference. Whether a listener prefers a candidate is still open.
  - Owner blind listening (2026-10-25): only *Deck the Halls* B sounded "decent". B was the
    qwen3:8b candidate, whose AI parts were only the intro and ending (the rest procedural), so
    the value came from song form, not AI harmony. No *Holly and the Ivy* clip (AMT, LLM or
    procedural) sounded like a realistic arrangement: the source is melody-only with inferred
    chords. Real SATB sources come first; rule-based intros/endings are a cheap next step.
- **Decided (owner, 2026-10-25), part balancing:** role-aware (melody, bass, harmony) with a
  balanced load per ringer, plus a chord-split option.
- **"Real arrangements" policy (owner, 2026-10-25):** public-domain hymnal SATB harmonizations
  are usable (the edition or file must also be free to use, ADR-0008). Published modern handbell
  and choral arrangements need publisher licensing (a possible future partnership, not holiday
  scope). Follow-up: search for public-domain (pre-1929) handbell/chime arrangements
  ([#59](https://github.com/dcuccia/go-go-harmoniyo/issues/59)).
- Spikes: S5, S6.

## E05 Bell audio

**Goal:** a beautiful, license-clean bell sound with low latency.
- MVP: modal/additive synthesis (handbells are tuned with a strong 12th partial) or CC0 /
  self-recorded samples; backing track optional.
- **Decided (owner, 2026-10-25, [#40](https://github.com/dcuccia/go-go-harmoniyo/issues/40)):** a
  tuned synth for the holiday release (phones and TV). Recorded family handbells are optional,
  only if the owner records them by about Dec 1 (CC BY 4.0, in the asset register).
- Open: sound on host vs phone vs both; latency budget.
  - Direction (ADR-0004): move to **real recorded handbell samples**, with a per-file
    license.
  - S1: recommends sound on the phone (TV/HDMI/Bluetooth audio adds 50–150+ ms on the host).
    `/meter` in the S1 harness measures knock→sound latency; results are pending.
  - S4: an additive synth (fundamental + tuned 12th + inharmonic partials) is pleasant but not
    "beautiful"; Windows shared-mode output adds ~50 ms between a host-side ring and its sound.
  - Backing track (I2, procedural): the TV synthesises a groove from each chart's chords —
    sleigh bells, light kick/snare or brushes, walking/root–fifth bass, organ or warm pad — in
    four style presets set from chart metadata (`sleigh-ride`, `march`, `waltz`, `gentle`), with
    a count-in. No samples, so it is license-clean by construction. It is scheduled on the same
    AudioContext timeline as the chart (render check: onsets within 0.06 ms of their slot; E2E
    judging unchanged, 0 late schedules) and leaves out bass/inner tones the bells play. Default
    mix ≈ 12–14 dB under the bells. Open: does a synth groove under phone bells feel right in a
    living room, or does it need recorded loops/stems; a real ducking/limiter stage; per-song
    hand-tuned patterns (intros, endings, fills); whether phones should play a quiet click.
  - S6 (AI accompaniment): the Anticipatory Music Transformer (Apache-2.0 code and weights) runs
    as a sandboxed node container (weights baked in, no network). The small model on CPU wrote
    orchestral scatter: 14–15 instruments, chord fit 0.30–0.40, 33–38 % clashes with the tune;
    slow without a KV cache (~14 min per carol on CPU). Open: the medium model on the node GPU,
    restricted to 1–3 instruments. In the owner's blind listen (2026-10-25) the small CPU model's
    clips were not preferred for either song ([previews](../../spikes/s6-ai-arranging/previews/README.md)).

## E06 Gameplay, scoring & team play

**Goal:** fun that teaches ensemble ringing.
- MVP: timing windows (Perfect/Great/Good/Miss), per-ringer and team streaks, team
  multiplier, difficulty levels, practice mode (slow-down, loop section), results screen.
- Later: "star power" analogue (e.g. team-wide perfect phrase), damp scoring, sight-reading
  mode, achievements, replays.
- **Decided (owner, 2026-10-25):** tempo for beginners is a **practice-speed slider plus a
  *Super easy* tier**. A phone that joins mid-song is **queued for the next song**; a live
  takeover of a part the TV is playing comes later.
- Open: how unforgiving to be with kids vs experienced ringers; scoring missed damps.
  - S2: YARG's per-player combo multiplier penalizes split parts (same perfect play: 23,160 as
    one player vs 15,360 over 4 ringers); team play needs a team/band multiplier. With ±70 ms
    windows, total strike-timing error σ ≲ 20 ms → 100 % hits; σ 35 ms → 91 %; σ 50 ms → 76 %.
  - I2: team score/streak/multiplier is S4's single `Judge` over all ringers' lanes (one miss
    breaks the team streak); per-ringer hits/accuracy/timing on each highway and in results.
    Parts nobody holds are rung by the host. Open: per-ringer streaks/multipliers vs team-only.

## E07 Visual & aural engagement ("juice")

**Goal:** commercial-game feel: 3D highway, hit flashes, particles, streak fire, crowd/
audience reactions, festive themes (holiday theme for M5).
- Open: art pipeline and asset licenses (CC0/CC-BY, commissioned, procedural).
  - Decided ([ADR-0008](../decisions/0008-assets-ip-and-attribution.md)): original assets CC BY
    4.0, AI-generated CC0 with logged provenance and a human resemblance review; ideas are free,
    other games' expression and trade dress are not. Our principles and the pitch-class palette:
    [visual identity](../design/visual-identity.md). Lane colours moved to that palette in
    [#12](https://github.com/dcuccia/go-go-harmoniyo/issues/12) (colour follows the bell's pitch,
    not its lane; naturals' lightness was stepped after a colour-vision check).
  - S4: procedural neon highway + bloom/particles reaches "Clone Hero default" level; the gap to
    GH/RB is mostly scene/environment art, authored models/animation and UI design, not the engine.
  - Aural juice (I2): a procedural festive backing track (see E05) turns melody-only Easy into a
    fuller song; lobby has Backing on/off + volume and a Count-in toggle (defaults: on, 50 %).
  - Owner feedback (4-player session): *"more sophisticated backing tracks and special sound
    effects for feedback on performance"*. The backing now reads 4-bar phrases (fills, crash,
    sleigh-bell rolls, glockenspiel glissandos, bass variations, celesta, strings lift) and ends
    with a ritardando tag over a fermata. Performance SFX, all synthesised: streak sparkles,
    multiplier whoosh, a soft miss "boop", a perfect-phrase fanfare on the current chord (a first
    taste of E06's "team-wide perfect phrase") and accuracy-scaled applause; 10–25 dB under a
    bell and ducked while bells ring; lobby on/off + volume. Open: does the miss cue feel kind
    to kids in practice; should applause be per ringer; recorded (CC0) crowd sounds later?
    Next ideas: sleigh-bell swells on streaks, a cymbal/bell tree on full-team perfect phrases,
    the backing thinning out on misses (classic "band drops out") — all procedural.

## E08 Classroom & coaching

**Goal:** low-budget classroom use with 8–12 ringers.
- Later: teacher dashboard, roster/bell assignment, coaching mode that conducts a real
  choir without sensors (for RP2040 bells or acoustic bells), progress tracking.

## E09 Hardware adapters

**Goal:** physical bells as first-class inputs, decoupled from the game.
- ESP32-S3 digital-handbell speaking HGP over Wi-Fi (coordinate with
  [digital-handbell](https://github.com/dcuccia/digital-handbell)).
- Microphone "listener": onset + pitch detection to score real bells/chimes or the
  standalone RP2040 bells.
- MIDI / keyboard / game-controller adapters for development and accessibility.
- Direction (ADR-0004): digital handbells are a **premium peripheral**. The preferred link
  for bells is an **ESP-NOW → USB gateway dongle** (Web Serial, with HID/MIDI fallbacks);
  phones use WSS, then WebRTC. See the
  [connectivity research](../research/connectivity-and-deployment.md) and ADR-0006
  (Proposed).

## E10 Community, upstream & licensing

**Goal:** build on and give back to existing projects; keep licensing clean.
- Track forks (e.g. YARG under LGPL-3.0) in separate repos; propose upstream-friendly seams
  (e.g. generic network input devices, custom lane counts) only with owner approval.
  - S2 drafted (not filed) a YARG.Core issue: `YargLogger` static ctor starts a thread and
    crashes browser-wasm; see [S2 report](../spikes/S2-report.md#the-blocker-and-the-patch).
- License register for code, assets, songs, samples.
  - Done ([ADR-0008](../decisions/0008-assets-ip-and-attribution.md)): REUSE (`REUSE.toml`,
    `LICENSES/`), [asset register](../../attribution/register.json) → generated
    [ATTRIBUTION.md](../../ATTRIBUTION.md) and in-game `credits.json`, dependency license gate →
    [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md), all checked in CI. Audit:
    [IP audit 2026-10-23](../research/ip-audit-2026-10-23.md).
  - Decided by owner (2026-10-23): MPL-2.0 and Unlicense allowlisted; S2 LGPL patch kept
    (EX-005); copyleft adoption gate added (YARG.Core, the fork and `mediabunny` are
    spike-only, gate pending).
  - Open: product name
    ([#13](https://github.com/dcuccia/go-go-harmoniyo/issues/13)); proofread the S5 AI-encoded
    lead sheets.
- Decided ([ADR-0004](../decisions/0004-host-strategy.md)):
  [`dcuccia/YARG@handbell-spike`](https://github.com/dcuccia/YARG/tree/handbell-spike) is a
  community/experimental track (snapshot tag `handbell-spike-2026-10-23`).
  - Keep it buildable with [`tools/setup/setup-yarg.ps1`](../../tools/setup/setup-yarg.ps1).
  - Backport HGP input and the YARG/CH exporter to the YARG community where useful.
  - Upstream seams only with owner approval. No product dependency on YARG.
- Open (S3 Phase A): a YARG-based host is **non-commercial only** (BASS is free for non-commercial
  use only; YARG also ships CC BY-NC crowd SFX). Draft upstream issues (latency budget for network
  input devices; software device registration) are in the [S3 report](../spikes/S3-report.md).
  Owner to raise them in YARG's Discord first. Git LFS pushes to and pulls from a fork count
  against YARC-Official's quota, so keep fork LFS traffic minimal.

## E11 Distribution & cross-platform packaging

**Goal:** easy setup at home and in classrooms.
- MVP: Windows host install/run; phones join via QR code over home Wi-Fi with valid HTTPS.
  - S1: alpha uses a self-signed cert (one warning tap per phone) or a Cloudflare quick tunnel;
    guest and school networks isolate clients (use the relay). On Windows, allow Node through the
    firewall for Private networks and use `127.0.0.1` rather than `localhost`. See ADR-0006.
- Later: macOS/Linux/ChromeOS hosts; hosted web version; offline classroom kit.
- Portable Windows zip ([#43](https://github.com/dcuccia/go-go-harmoniyo/issues/43),
  [tools/package/windows](../../tools/package/windows/README.md)): a Node 22 single executable
  app with the prebuilt game and a pinned `cloudflared.exe`. No Node, npm or admin needed, and
  state lives in `%LOCALAPPDATA%\GoGoHarmoniYo`. CI builds it as an artifact.
- Open questions:
  - Code signing: unsigned builds get a SmartScreen warning, and Smart App Control blocks them.
    S8 ([report](../spikes/S8-report.md#1-code-signing-for-the-windows-zip)) signed the SEA exe
    with a test certificate and it still works, if Node's signature is removed before
    `postject`. **[ADR-0013](../decisions/0013-windows-code-signing.md), Accepted
    2026-11-10**: apply to SignPath Foundation now (free; the owner submits the application);
    Certum Open Source as the fallback; a Microsoft Store (MSIX) listing later. Azure is rejected
    on cost. No option except the Store removes SmartScreen's "unrecognized" warning on day one.
  - Our own exe icon and name. The firewall dialog says "Node.js JavaScript Runtime". S8:
    rcedit before `postject` works and is required for SignPath.
  - macOS and Linux packages (the same SEA approach). macOS needs Developer ID and notarization
    (an Apple Developer account; the SEA needs the JIT entitlements). The Mac App Store is not
    advised (S8).
  - Listing cloudflared's Go dependency notices.
  - App stores and TV boxes (S8):
    - The DIRECTV Gemini is Android TV with Google Play. The owner's (probably the V2, Android
      TV 14) has no browser, so it needs our app. Sideloading on it is unverified (owner check).
    - Running today's Node host inside store apps is fragile. **Proposed
      [ADR-0014](../decisions/0014-store-era-host-architecture.md)**: the TV or tablet app is the
      host (no PC), running the host logic in its WebView. The S9 working prototype comes first.
    - S9 ([report](../spikes/S9-report.md#3-app-shells)): **Capacitor 8** shells. CI
      (`s9-page-host.yml`) builds a debug-signed Android TV/tablet APK (leanback launcher,
      banner, D-pad) and an unsigned iPad simulator build. Open: a release keystore as a CI
      secret; a TestFlight job (App Store Connect API key) or the owner's Mac; Maven (AndroidX,
      Cordova) notices for the APK; D-pad and WebView performance on the real Gemini.
    - Test builds (sideloaded APKs on GitHub Releases, TestFlight) don't wait for clearance.
    - Before any public store listing:
      - trademark clearance (ADR-0009);
      - the account and ownership questions in the
        [S8 report §4](../spikes/S8-report.md#4-account-and-ownership).

