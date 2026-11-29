# HGP v0 contract vectors

These are language-neutral fixtures for the existing [HGP v0 draft](../../docs/protocol/hgp-v0.md),
not a new protocol version or a full message schema. `npm test -w @gogoharmoniyo/hgp` runs every
vector against the TypeScript workspace; root `npm test` and the `product` workflow include it.

- [`messages.json`](messages.json) gives a UTF-8 text frame and its expected decoded object, or
  `null` for a rejected envelope. The parser checks only that the frame is a JSON object with a
  string `type`: unknown types and fields survive parsing. Dispatch, per-message checks and
  protocol-version policy belong to the receiver. Examples follow the v0 draft and the
  [S1 host tests](../../spikes/s1-phone-bell/test/host.test.ts).
- [`clock-sync.json`](clock-sync.json) adapts the [S1 clock tests](../../spikes/s1-phone-bell/test/core.test.ts).
  Start each vector with a fresh estimator using its default options. Replay `steps` in order:
  add each `sample` (`t0`/`t3` on the device, `t1`/`t2` on the host), and compare any specified
  `point` (`null` means a rejected sample). For each `ring`, map its source time `t` to
  `hostTimeMs`, then invert that expected host time back to `t`, using `toleranceMs` in both
  directions. `rttP50Ms` and `resets`, when specified, describe the estimator at that step.
  All times and offsets are milliseconds; array order is replay order, not a sort key.

## Optional YARG adapter

With the fork fetched, run `dotnet run --project spikes/s3-yarg-handbell/src/S3Harness -c Release -- selftest`
from the repository root (see the [S3 runbook](../../spikes/s3-yarg-handbell/README.md)).
That command checks YARG's separate `hgp0` UDP bridge, not these JSON vectors. The
[I1 sidecar](../../spikes/s1-phone-bell/src/host/yarg.ts) translates already-synchronized
host times from milliseconds to seconds before sending `hgp0 ring`; YARG then maps the
Node host clock to its own clock with a different estimator. The
[S1 sidecar tests](../../spikes/s1-phone-bell/test/yarg.test.ts) exercise that boundary.

To extend `S3Harness selftest` with shared vectors, load these files with `System.Text.Json`.
Use the frame and four-timestamp vectors only against an implementation of the JSON endpoint
and its device-to-host estimator. On the existing UDP path, reuse the clock vectors'
expected `hostTimeMs` as input to the sidecar (select a valid seat and lane and a non-clamping
arrival time), and check in the harness that `HgpPacket.Parse` reports `hostTimeMs / 1000`
seconds, rounded to the sidecar's six decimal places. Do not feed the JSON frames to the UDP
parser or treat the UDP clock-map tests as validation of the four-timestamp fit.
