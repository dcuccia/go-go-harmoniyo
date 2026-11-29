# Handbell Gesture Protocol — HGP v0 (draft)

- Status: **Draft** from spike S1 (2026-10-23). Implemented by
  [`spikes/s1-phone-bell`](../../spikes/s1-phone-bell/); reference types and parser now live in
  [`packages/hgp/src/hgp.ts`](../../packages/hgp/src/hgp.ts). Not frozen: v0 may change until
  a host engine adopts it.
- Requirements: [README.md](README.md). Rationale and measurements:
  [S1 report](../spikes/S1-report.md).

## 1. Conventions

- Messages are **JSON objects in UTF-8 text frames**, one message per frame, each with a
  string `type`. Receivers **ignore unknown fields and unknown `type`s**.
- `hello` and `welcome` carry `v` (protocol major version, `0`). A host that can't speak the
  device's `v` closes the connection.
- Times are **milliseconds as floating-point numbers**.
  - **Device time** (`t`, `t0`, `t3`, `sel`): the device's monotonic clock. Browsers use
    `performance.now()` (event `timeStamp`s share that origin).
  - **Host time** (`th`, `t1`, `t2`, `start`, `hostTime`): the host's monotonic clock. The
    host maps host time to its audio clock internally; devices never see the audio clock.
- Bell ids are scientific pitch names (`"C5"`, `"F#4"`); `midi` is the MIDI note number.

## 2. Transport bindings

| Binding | Use | Notes |
|---|---|---|
| **WebSocket** `wss://<host>/hgp` | Required. Control + timing | Secure context needed for phone motion sensors. `TCP_NODELAY` on the host. |
| **WebRTC data channel** label `hgp`, `ordered: false`, `maxRetransmits: 0` | Optional, timing messages only (`sync`, `gesture`) | Signalled with `rtc` messages over the WebSocket. A device keeps a separate clock-sync state per channel. |
| BLE GATT, UDP, serial | Future (ESP32-S3 bells, E09) | Same messages; a compact binary encoding may be added in v1. |

The WebSocket stays open even when a data channel is active; `hello`, `assign`, `config`,
`test`, `status`, `raw`, `result` always use it.

## 3. Session flow

```mermaid
sequenceDiagram
  participant D as Device (phone)
  participant H as Host
  D->>H: hello {deviceId, kind, sensors, gestures}
  H->>D: welcome {deviceId, session, hostTime}
  H->>D: assign {bells[1..4], sound, select}
  loop burst 10× @50 ms, then every 250 ms
    D->>H: sync {id, t0}
    H->>D: sync {id, t0, t1, t2}
  end
  Note over D: detect ring at device time t → th = t + offset(t)
  D->>H: gesture {seq, g:"ring", t, th, bell, vel, det}
  Note over H: judge th against the chart (host audio clock)
  D->>H: status {rateHz, rttMin, rttP50, drift, …} every 1 s
```

Reconnect: devices reconnect with back-off and the **same `deviceId`** (persisted on the device), so
the host restores bell assignment. Devices reset clock sync on reconnect and when the page becomes
visible again.

- **Back-off:** exponential from 0.5 s to a 5 s cap with equal jitter (each delay uniform in
  [d/2, d]). It resets only after a connection stayed open **≥ 5 s**, so a connection that is closed
  right after `hello` keeps backing off instead of retrying every 0.5 s. One connection at a time per
  device: a pending retry is cancelled by any newer connect, and events from an old socket are ignored.
- **One connection per `deviceId`, newest wins.** When a `hello` arrives for a `deviceId` that already
  has an open connection, the host sends the old connection `replaced` and closes it with WebSocket
  close code **4001** (reason `replaced`). The device keeps its bells, seat and Ready state (it is
  the same device), and the host does not broadcast a device change for it. A device that gets
  `replaced` (or close code 4001) **must not auto-reconnect** — that would kick the newer connection
  back, forever (the 2026-10-25 "joining thrash": two tabs of one phone alternated every ~0.7 s). It
  stands by and offers "Use this tab"; tapping it reconnects with `hello.takeover: true`. Devices that
  predate `replaced` simply reconnect as before (unknown `type`s are ignored).
- **One controller tab per browser.** Every tab of a browser shares the persisted `deviceId`, so the
  S1 controller lets only one tab be the bell: a [Web Lock](https://developer.mozilla.org/docs/Web/API/Web_Locks_API)
  held for the page's life (Chrome/Edge, Firefox, Safari/iOS 15.4+), or a localStorage heartbeat on
  older Safari (which has neither Web Locks nor BroadcastChannel). A second tab — e.g. the TV's join QR
  scanned again on a phone that already plays — shows "This phone is connected in another tab — Use
  this tab" **without connecting**, so the playing tab keeps playing mid-song. "Use this tab" steals
  the lock (the old tab stands by at once) and sends `hello.takeover`.

## 4. Messages: device → host

| `type` | Fields | Notes |
|---|---|---|
| `hello` | `v`, `deviceId`, `kind` (`phone`·`bell`·`keyboard`·`midi`·`listener`·`sim`), `name?`, `app?`, `ua?`, `sensors?` `{api, rateHz?, gyro?}`, `gestures?` (supported `g` values), `sound?` (can play locally), `tab?` (per-page id, for logs), `takeover?` (`true`: the user chose "Use this tab") | First message. A second `hello` for a connected `deviceId` replaces the older connection (§3). |
| `sync` | `id`, `t0` | Clock-sync request (§6). |
| `gesture` | `seq`, `g`, `t`, `th?`, `err?`, `bell?`, `sel?`, `vel?`, `det?`, `src?` | See §5. |
| `status` | free-form diagnostics: `api`, `rateHz`, `rttMin`, `rttP50`, `drift` (ppm), `syncN`, `transport`, `visible`, `mode`, `sens?` (ring sensitivity in effect), `battery?` | ~1 Hz; also serves as keep-alive. |
| `raw` | `off` (host − device at batch end), `cols` (e.g. `["t","ax","ay","az","gx","gy","gz"]`), `s` (rows) | Optional diagnostic sensor stream (~4 batches/s). |
| `result` | `test`, `data` | Test/diagnostic results (environment, calibration, latency meter). |
| `rtc` | `kind: "offer"`, `sdp` | Non-trickle WebRTC offer. |
| `claim` | `part` (index into the last `parts.parts`; `-1` = sit out) | Lobby (I2 seating chart): the player picks a part. If someone holds it, the two swap **at once** (v0: the other player is not asked; a consent step is a possible v1 option). The host relays it to the game, which owns the seating and answers with a new `parts`. |
| `ready` | `ready` (boolean) | Lobby: the player's ✓ Ready toggle. Informational — the game can start without everyone ready. Cleared when a song starts. |

## 5. Gesture events

| Field | Meaning |
|---|---|
| `seq` | Per-connection, per-transport sequence number (gaps = loss). |
| `g` | Gesture type (§7). |
| `t` | **Source timestamp of the physical gesture** in device time — back-dated by the detector to the ring moment, not the time of detection. |
| `th` | `t` mapped to host time by the device's clock sync. Hosts judge with `th` (+ a per-device input-offset calibration), **never with arrival time**. |
| `err` | Device's bound on the mapping error (min RTT / 2), ms. |
| `bell` | Bell id. **Required when the device has more than one bell.** |
| `sel` | Device time at which `bell` became selected (multi-bell devices); `t − sel` is the selection lead. |
| `vel` | Intensity 0..1 (v0: peak angular speed / 1000 deg/s). |
| `det` | Detection delay: emission time − `t`, ms. |
| `src` | `motion` · `touch` · `key` · … |

Hosts should keep a note's judgement open until its timing window **plus the expected arrival
delay** has passed (S1: arrival − source ≈ 30–40 ms typical on LAN; Wi-Fi power-save spikes
can reach ~200 ms), then judge using `th`.

## 6. Clock synchronisation

Device-initiated NTP-style exchange; the host only echoes:

```
device → host  {type:"sync", id, t0}             t0 = device send time
host → device  {type:"sync", id, t0, t1, t2}     t1 = host receive, t2 = host send
device: t3 = receive time
  offset = ((t1 − t0) + (t2 − t3)) / 2    (host − device)
  rtt    = (t3 − t0) − (t2 − t1)
```

Recommended estimator (reference: [`clock-sync.ts`](../../packages/hgp/src/clock-sync.ts)):
burst of 10 pings at 50 ms,
then one every 250 ms (this also keeps phone Wi-Fi out of power-save); keep 60 s of samples;
take the minimum-RTT sample in each 5 s bucket; keep buckets within `rttMin + max(3 ms, rttMin)`;
once they span ≥ 20 s fit `offset + drift·(t − ref)` by RTT-weighted least squares (drift
clamped to ±300 ppm), else use the median of the best three. Reset on a low-RTT sample that
disagrees by > 50 ms (clock jump) and on reconnect/visibility change. Hosts must answer `sync`
immediately and take `t1` as early as possible on receipt.

## 7. Gesture vocabulary

| `g` | v0 status | Meaning |
|---|---|---|
| `ring` | **Implemented** (phones) | Handbell stroke; `t` = moment the stroke is stopped (clapper strike). |
| `impact` | **Implemented** (phones) | Sharp knock/clink; used for timing tests. |
| `tap` | **Implemented** (touch) | Screen tap as a ring (accessibility/fallback). |
| `damp` | Reserved | Bell stopped against the body/shoulder. |
| `lv` | Reserved | Let vibrate (no damp). |
| `shake` | Reserved | Shake / trill (`vel` = rate). |
| `martellato`, `martellato-lift` | Reserved | Bell struck on a padded table (and lifted). |
| `pluck`, `thumb-damp`, `echo`, `swing`, `gyro`, `mallet` | Reserved | Handbell techniques for later devices. |

## 8. Messages: host → device

| `type` | Fields | Notes |
|---|---|---|
| `welcome` | `v`, `deviceId`, `session`, `hostTime` | |
| `sync` | `id`, `t0`, `t1`, `t2` | Echo of the request. |
| `assign` | `bells` (1–4 × `{id, label, midi, color}`, low→high; up to 5 in YARG mode, one per lane), `sound` (`device`·`host`·`both`·`none`), `select` (`single`·`zones`), optional `ringer` (`{slot, title, song?}`, I1 YARG mode; `slot` −1 = no free seat), optional `ring` (`{sens?, ioi?}`: `sens` `normal`·`quick`, `ioi` ms) | Who plays sound, which bells, how the device selects among them, and (YARG mode) which ringer seat/highway the device drives. A merged lane has `id` `"F4+G4"`; the device sends either bell id. `ring` tunes ring detection (see *Fast passages* below); devices that don't know it ignore it. |
| `config` | `mode?` (`ring`·`impact`), `record?` (stream `raw`), `detector?` (threshold overrides), `calibrate?` | |
| `test` | `action` (`start`·`stop`), `id`, `test` (`metronome`·`idle`·`clink`·`latency`), `start?` (host time of beat 0), `period?`, `count?`, `durationMs?`, `expect?` (bell id per beat) | Spike test orchestration; a game host would send chart cues instead. |
| `cues` | `at` (host times, ms), `bells` (bell id per note) | I2 web host: this device's notes for the song, sent at song start (empty arrays clear). The device glows the zone of the next note not more than ~120 ms in the past. Purely a display hint; judging stays on the host. |
| `parts` | `phase` (`lobby`·`play`), `song?`, `parts` (array of `{index, name, range, bells, notes, perSec, level, player: {kind: "phone"·"keyboard"·"tv", id?, name}, ready?}`), `you` (this device's part index, −1 = not in a part), `ready` (this device's Ready), `next?` (this device joined during a round and gets a part when the next one starts) | I2 seating chart: the arrangement's parts and who plays each, for the phone's "Pick your part" list. `name` is musical where the chart has note roles ("Melody", "Bass", "Harmony", "Low melody", …) else "Ringer N"; `level` is a 1–5 difficulty meter; `bells` use the pitch-class colours. Sent whenever it changes and to every device that joins; `phase: "play"` hides the list during a song (with `next`, the phone shows "you're in for the next song" instead). `song` may carry the practice speed ("… · 50% speed"). The device's actual bells still come from `assign`. |
| `rtc` | `kind` (`answer`·`error`), `sdp?`, `error?` | |
| `replaced` | `reason`, `hostTime` | A newer connection with this `deviceId` said `hello` (newest wins). Sent just before the host closes this connection with code 4001. The device must not auto-reconnect; it may offer "Use this tab" (§3). |

**Lobby flow (I2 seating chart).** The game (a `dashboard` client of the S1 host) sends
`{"type":"cmd","cmd":"parts", phase, song, parts, waiting?}`; the host stores it, adds each device's `you`,
`ready` and `next` (its id is in `waiting`) and sends `parts` to every phone (and to phones that join later). A phone's `claim`
reaches the game as `{"type":"claim", deviceId, name, part}`; `ready` is kept by the host and shown
in the `devices` list (`ready` per device). The host broadcasts `devices` when something
meaningful changes (join, leave, rename, assignment, Ready, sync/sensor state) plus a 3 s
heartbeat for diagnostics — not every second — so a game can rebuild its lobby on change only.
Bursts are coalesced (at most one broadcast per 200 ms), and a reconnect or takeover of a device
that was online with the same name and bells is not a change.
Devices that ignore `parts` (I1/YARG mode, older controllers) are unaffected: their seat and bells
still come from `assign` (`assign.ringer.slot` = part index in I2, YARG seat in I1).

**Fast passages (`assign.ring`, `cues`).** A ring detector tuned for one full stroke + return per note
catches at most every other note of a back-and-forth shake, and nothing faster than its refractory
period. The device therefore adapts per sample to the music around now (S1 `ring-detector.ts`
`adaptParams`, measurements in the [S1 report](../spikes/S1-report.md#fast-repeated-rings-eighth-and-sixteenth-notes)):

- **Expected IOI.** With `cues`, the device computes the local inter-onset interval of its own
  notes (`expectedIoi`: shortest gap between consecutive cue times whose span, from 250 ms before
  the first to 150 ms after the second, contains now; notes < 40 ms apart count once). Without
  cues it uses `assign.ring.ioi` (the part's shortest IOI, a song-wide fallback for hosts that
  can't send cues), but not while `parts.phase` is `lobby`.
- **Fast passage** (IOI ≤ 400 ms Normal, ≤ 450 ms Quick): the refractory period becomes
  0.6 × IOI (≥ 65 ms), smaller "flick" strokes count (lower arm/peak/deceleration thresholds) and,
  with a calibrated axis, **both directions of a shake ring** — like a real handbell's clapper.
  A rebound right after a ring, and a backward stroke much smaller than the ring before it (a
  relaxed return swing), are not rings.
- **`sens: "quick"`** (set per phone in the lobby) lowers the thresholds everywhere and treats
  slower passages as fast. Default `normal` outside fast passages is exactly the v0 detector.

Thresholds only ever go down from the device's base values, so `config.detector` overrides that
are stricter still win. Judging is unchanged: gestures still carry back-dated source times.

## 9. Multi-bell devices

Carol charts need 8–11 bells for 3–5 ringers ([S5, PR #3](https://github.com/dcuccia/go-go-harmoniyo/pull/3)), so a phone may
hold up to **4 bells**. v0 behaviour (`select: "zones"`):

- The device shows one on-screen zone per bell (2×2 grid in the thumb's reach). Touching a
  zone **selects** that bell and it stays selected (sticky); the swing provides the timing.
- Each `gesture` carries the selected `bell` and `sel`. The host judges a ring against the
  next note **for that bell**; a ring with the wrong bell is a miss for the expected note.
- Hosts may cue the next bell (S1's test makes the next zone glow; the I2 web host sends
  `cues`). With `assign.ringer` set the zones are laid out as one column per bell, in the
  same left→right order and colours as that ringer's highway lanes. Other selection schemes
  (tilt, swing direction, two phones per player) can be added as new `select` values without
  changing `gesture`.

## 10. Examples

```json
{"type":"hello","v":0,"deviceId":"dev-k3j9x2","kind":"phone","name":"Dad","sensors":{"api":"devicemotion"},"gestures":["ring","impact","tap"],"sound":true}
{"type":"assign","bells":[{"id":"G4","label":"G","midi":67,"color":"hsl(0 75% 52%)"},{"id":"A4","label":"A","midi":69,"color":"hsl(67 75% 52%)"}],"sound":"device","select":"zones"}
{"type":"gesture","seq":12,"g":"ring","t":20877.95,"th":34791.02,"err":1.3,"bell":"A4","sel":20512.4,"vel":0.5,"det":9.1,"src":"motion"}
{"type":"parts","phase":"lobby","song":"Jingle Bells (easy)","parts":[{"index":0,"name":"Low melody","range":"D4–G4","bells":[{"id":"D4","label":"D","midi":74,"color":"hsl(…)"}],"notes":18,"perSec":0.28,"level":1,"player":{"kind":"phone","id":"dev-k3j9x2","name":"Dad"},"ready":true},{"index":1,"name":"High melody","range":"A4–E5","bells":[],"notes":79,"perSec":1.23,"level":3,"player":{"kind":"tv","name":"TV"}}],"you":0,"ready":true}
{"type":"claim","part":1}
{"type":"ready","ready":true}
```

## 11. Open for v1

Binary/BLE encoding for ESP32-S3 bells; authentication/pairing (session code in the QR);
host-initiated sync for devices without a reliable clock; per-device latency calibration as
a protocol step; `damp`/`shake` detection on phones; battery/health; optional consent for a
lobby `claim` that swaps with another player ("Bob wants your part — OK?").
