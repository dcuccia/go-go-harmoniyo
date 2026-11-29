# S1 — phone bells (archive)

The [Node server and measurement runbook](../../apps/server/README.md),
[controller](../../apps/controller/), [HGP](../../packages/hgp/), and
[sensing](../../packages/sensing/) graduated to product workspaces. Simulated phones
are in [`tools/sim/`](../../tools/sim/); browser checks are in [`tests/e2e/i2/`](../../tests/e2e/i2/).

The original spike is at the [`spike/s1-phone-bell` tag](https://github.com/dcuccia/go-go-harmoniyo/tree/spike/s1-phone-bell/spikes/s1-phone-bell).
See the [S1 report](../../docs/spikes/S1-report.md) and [recorded results](results/).
The optional research tools still run from the root after `npm ci`: `npm run sim -w s1-phone-bell`
regenerates `results/sim-results.md`; `npm run sim:fast -w s1-phone-bell -- --quick` prints only
the fast-rings study. `npm run analyze -w s1-phone-bell -- <session-dir>` replays local traces.
