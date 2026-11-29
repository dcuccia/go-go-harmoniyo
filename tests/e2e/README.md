# Browser integration tests

Use Node.js 22+ and install from the repository root with `npm ci`. These checks use
locally installed Chrome by default. They run the real app pages and simulated phones;
they do not require a public deployment, real phones or Cloudflare credentials. Generated
reports are ignored under `tests/e2e/i2/results/` and `tests/e2e/s9/results/`.

| Suite | Commands from the repository root |
|---|---|
| Local TV game (I2) | `npm run e2e -w @gogoharmoniyo/e2e-i2`, plus `e2e:seating`, `e2e:dropin` and `e2e:takeover` in that workspace |
| Local controller and audio | First `npm run build -w @gogoharmoniyo/host`, then `npm run controller-check -w @gogoharmoniyo/e2e-i2`, `npm run controller-pitch-check -w @gogoharmoniyo/e2e-i2` or `npm run webkit-controller-check -w @gogoharmoniyo/e2e-i2`. `npm run audio-check -w @gogoharmoniyo/e2e-i2` builds its own chart inputs |
| Browser host (S9) | Follow the [S9 build and test commands](../../apps/s9/README.md#run-it) for direct, local TURN and local Worker demo paths |

For flags and expected behavior, see the [TV game runbook](../../apps/host/README.md#other-commands)
and [S9 runbook](../../apps/s9/README.md#run-it). Playwright WebKit emulation is informational:
install its matching browser with `npx playwright-core install webkit` (`--with-deps` on Linux).
It is not a substitute for iOS Safari or real device motion.
