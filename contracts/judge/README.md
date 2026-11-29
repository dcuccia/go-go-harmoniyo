# Judge contract vectors

[`team-play.json`](team-play.json) is a short, deterministic chart and ring stream patterned
after the [I2 e2e scenarios](../../spikes/i2-web-phones/scripts/e2e.mjs)
`joy-easy-2-with-host` and `silent-night-late60`. The expected verdicts and team result are
from the pre-migration S4 judge. This is the judge's input chart, not an S5 interchange file;
the backing notes never enter the judge. HGP clock mapping has [separate vectors](../hgp/).

Start a fresh judge with `chart.notes`, the number of `chart.lanes`, and default options.
Apply `steps` in array order. A `ring` produces one verdict; a `sweep` emits zero or more
misses. Compare the flattened output to `expected.verdicts`. A verdict without a `noteId`
is a stray. Times and offsets are song seconds (a positive offset is late). Compare offsets
and accuracy within `1e-9`; compare the remaining fields and final team state exactly.

Run `npm test -w @gogoharmoniyo/core` from the root. Root `npm test` and the `product`
workflow run the same replay.

The [S3 harness](../../spikes/s3-yarg-handbell/README.md) `selftest` currently checks the UDP
adapter, not these scores. To add this replay there, load the JSON with `System.Text.Json`
and feed `steps` to a reference judge implementing the shared timing windows and team
scoring. Do not compare the expected score to YARG's separate per-player multipliers.
