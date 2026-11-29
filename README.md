<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/design/brand/logo-stacked-light.svg" />
    <source media="(prefers-color-scheme: dark)" srcset="docs/design/brand/logo-stacked-dark.svg" />
    <img src="docs/design/brand/logo-stacked-dark.svg" alt="Go Go HarmoniYo" width="480" />
  </picture>
</h1>

A rhythm game for **handbell ringers**, inspired by games like Guitar Hero and Rock Band. Play
solo, as a family, or as a whole classroom ringing together in front of one shared screen.

> **Go Go HarmoniYo** is the product name
> ([ADR-0009](docs/decisions/0009-product-name.md), [brand guide](docs/design/brand.md)). Always
> write the full name. The repository is `dcuccia/go-go-harmoniyo`; links to its earlier name
> redirect.
> Go Go HarmoniYo is an independent open-source project. It is not affiliated with, endorsed by,
> or sponsored by the makers of any game it mentions. All trademarks belong to their owners.

Notes scroll down per-ringer lanes; players *ring* real (or virtual) bells in time; the game
judges timing, keeps team streaks, and makes learning ensemble music feel like a concert.

> **Status (2026-10-24): alpha in progress.** Spikes S1–S5 and integrations I1/I2
> are merged, with posterity tags `spike/*` and `integration/*`.
> - **Host:** a web-first host on an engine we own, with a TypeScript core
>   ([ADR-0004](docs/decisions/0004-host-strategy.md),
>   [ADR-0005](docs/decisions/0005-shared-core-language.md)). The YARG fork continues as a
>   community/experimental track.
> - **Prototype:** phones drive 1–4 ringers on one TV ([I2](docs/spikes/I2-web-phones.md)). The
>   owner has played it at home with a real Pixel.
> - **Alpha plan:** [docs/plan/v0.1-alpha.md](docs/plan/v0.1-alpha.md) covers scope, exit
>   criteria, the test plan and the release checklist. Milestones:
>   [v0.1.0-alpha](https://github.com/dcuccia/go-go-harmoniyo/milestone/1) and
>   [v0.2 holiday](https://github.com/dcuccia/go-go-harmoniyo/milestone/2).
>
> Alpha: **Nov 15, 2026**. First real target: **holiday 2026** — 3–5 people playing
> Christmas carols in a living room, using their **phones as handbells** and a PC driving the
> TV. Set up a machine with [tools/setup](tools/setup/README.md).
>
> **Play in the browser:** [S9](apps/s9/README.md) runs the host in the TV/tablet
> page. For the **local Node host**, run `npm start` at the repo root with Node.js 22+. It
> checks the setup (ports, network, firewall), installs, builds and opens the game; scan the QR
> code with the phones. See the [local runbook](apps/host/README.md#owner-runbook-tv-playthrough-10-minutes).
> Without Node.js on Windows, use the portable zip
> ([tools/package/windows](tools/package/windows/README.md)): unzip and double-click
> `Play Go Go HarmoniYo.cmd`.

## Guiding principles

1. **Engaging first.** The bar is the feel of commercial rhythm games (Guitar Hero,
   GuitarFreaks, Rock Band): responsive, juicy visuals and sound, not a worksheet.
2. **Educational through-line.** Every feature should also work for a low-budget classroom
   with a projector and a handbell/handchime choir.
3. **Cross-platform is high value.** Hosts on Windows/macOS/Linux/ChromeOS (and ideally a
   browser); controllers on iOS and Android with no app install. Different rendering
   engines are acceptable *if* they share an engine-agnostic core (chart format, scoring,
   timing, input protocol). Web and Avalonia-style portability are preferred patterns.
4. **Decoupled from hardware.** The game talks to a standardized gesture-input protocol.
   Phones, the [digital-handbell](https://github.com/dcuccia/digital-handbell) ESP32-S3
   variant, MIDI, keyboards, and a microphone "listener" are all just input adapters.
5. **Precise timing.** Inputs are timestamped at the source on a synchronized clock and
   judged against the audio clock — never by packet arrival time.
6. **Build on the community where it makes sense.** Prefer forks of and upstream
   contributions to existing open-source rhythm games over reinvention; respect licenses;
   no copyrighted game assets or music. (Per ADR-0004, we own the product engine. We give
   back to YARG through the fork's community track, with owner approval for anything
   upstream.)
7. **Inspired, never copied.** Game ideas are free to use; other games' art, sounds, code, names
   and distinctive looks are not. Every asset is original or openly licensed, with its
   provenance recorded and credited
   ([ADR-0008](docs/decisions/0008-assets-ip-and-attribution.md)).

## Map of this repository

| Path | Purpose |
|---|---|
| [docs/roadmap.md](docs/roadmap.md) | Milestones, dates, and the current decision gate |
| [docs/plan/](docs/plan/v0.1-alpha.md) | Release plans: the [v0.1.0-alpha and holiday plan](docs/plan/v0.1-alpha.md) |
| [docs/epics/](docs/epics/README.md) | Long-lived workstreams (input, engine, songs, audio, …) |
| [docs/spikes/](docs/spikes/README.md) | Time-boxed experiments with explicit questions and kill criteria |
| [docs/decisions/](docs/decisions/README.md) | Architecture decision records (ADRs) |
| [docs/research/landscape.md](docs/research/landscape.md) | Prior art: open-source rhythm games, handbell software, DIY bells |
| [docs/research/naming-go-go-harmonio.md](docs/research/naming-go-go-harmonio.md) | Product-name check (trademarks, stores, domains, handles) for Go Go Harmonio / Go Go HarmoniYo |
| [docs/protocol/](docs/protocol/README.md) | Handbell Gesture Protocol (HGP) — the hardware-agnostic input contract |
| [`packages/hgp/`](packages/hgp/) | Private workspace for HGP types, text frame parsing and clock sync |
| [`packages/core/`](packages/core/) | Shared chart and MIDI models, judging, session timing, team seating and pitch palette |
| [`packages/sensing/`](packages/sensing/) | Pure motion detectors, onset analysis and event matching |
| [`packages/charts/`](packages/charts/) | Chart schema and zero-dependency import, arrangement, validation and export |
| [`content/songs/`](content/songs/), [`content/sources/`](content/sources/), [`content/charts/`](content/charts/) | Song manifest and source files, generated handbell charts, and YARG exports |
| [`tools/charts/`](tools/charts/) | Chart CLIs for the phone host and the checked-in handbell catalog |
| [`contracts/hgp/`](contracts/hgp/) | Language-neutral HGP v0 message and clock vectors |
| [`contracts/judge/`](contracts/judge/) | Language-neutral judge replay and expected team results |
| [`contracts/chart/`](contracts/chart/) | Language-neutral chart schema vectors |
| [`apps/host/`](apps/host/) | The TV game: renderer, audio, input, and lobby shared by both hosts |
| [`apps/controller/`](apps/controller/) | The shared phone controller and browser tools served by the local host |
| [`apps/server/`](apps/server/README.md) | The local Node launcher and HTTPS/WebSocket host, with optional YARG sidecar |
| [`apps/s9/`](apps/s9/) | The in-page browser host, signalling Worker and Capacitor shells |
| [`content/backing/s9/`](content/backing/s9/) | The fixed, reviewed S9 backing score, source WAVs and provenance |
| [`tests/e2e/`](tests/e2e/) | Local Node and S9 browser, controller and audio integration checks |
| [`tools/sim/`](tools/sim/) | Simulated phones (including the optional YARG adapter) and motion fixtures |
| [`spikes/`](spikes/) | Historical experiments, results and graduation pointers |
| [tools/setup/](tools/setup/README.md) | Idempotent machine setup: web stack (`setup-web.ps1`), YARG fork (`setup-yarg.ps1`) |
| [docs/design/](docs/design/visual-identity.md) | Visual identity, the pitch-class colour palette, and the [brand guide](docs/design/brand.md) (name rules, logo direction, mascot brief) |
| [attribution/](attribution/register.json), [ATTRIBUTION.md](ATTRIBUTION.md) | Asset register (provenance + license per asset) and the generated credits |
| [tools/licensing/](tools/licensing/README.md) | License gate, asset-register checks, attribution generator (CI: `licensing`) |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Licenses, asset checklist, gen-AI rules, DCO sign-off |
| [AGENTS.md](AGENTS.md) | How agents (and humans) work in this repo |

## Product development

Run `npm ci` from the repository root on Node.js 22+, then `npm run typecheck` and
`npm test`. The root `package-lock.json` covers `@gogoharmoniyo/hgp`, `@gogoharmoniyo/core`,
`@gogoharmoniyo/sensing`, `@gogoharmoniyo/charts`, the four app workspaces,
the browser test and simulator workspaces, and the standalone S1 and S4 experiments; use
`npm run <script> -w <workspace-name>` to run a script in one of them. `npm run charts`
generates the phone charts; root `npm test` does this first, then runs the app and package
unit tests. For browser checks, see [tests/e2e](tests/e2e/). The
[`product` workflow](.github/workflows/product.yml) generates them during the
S9 Worker dry run; it never deploys. To validate the fixed reviewed backing,
run `npm run deploy:worker -w @gogoharmoniyo/s9 -- --reviewed-backing` or opt in when
dispatching `product` manually.

The [Capacitor shell](apps/s9/README.md#app-shells-app) and
[Windows packager](tools/package/windows/README.md) keep their own installs and
lockfiles. Historical experiments such as S6 are not installed as workspaces.

## Code signing policy

Windows releases (the portable zip on [GitHub Releases](https://github.com/dcuccia/go-go-harmoniyo/releases))
are built from this repository by GitHub Actions on GitHub-hosted runners
([`windows-package.yml`](.github/workflows/windows-package.yml)). Only the project's own program,
`go-go-harmoniyo.exe`, is signed. `cloudflared.exe` keeps Cloudflare's own signature.

**Releases so far are unsigned.** The project is applying to the
[SignPath Foundation](https://signpath.org)'s free code signing for open-source projects
([ADR-0013](docs/decisions/0013-windows-code-signing.md)). Once SignPath accepts, Windows
releases carry:

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by
[SignPath Foundation](https://signpath.org)

- Committers and reviewers: [@dcuccia](https://github.com/dcuccia)
- Approvers: [@dcuccia](https://github.com/dcuccia), who approves every signing request by hand

### Privacy

Go Go HarmoniYo has no accounts, analytics, ads or telemetry, and it doesn't upload logs.

- **Local web server.** The program runs a web server on the PC so that phones can join.
  Phones on the same network can connect to the PC directly.
- **Cloudflare tunnel (on by default).** The program also starts a Cloudflare quick tunnel
  (`trycloudflare.com`), using the included `cloudflared.exe`, so that phones on any network can
  join without a certificate warning. Game traffic between phones and the PC then passes through
  Cloudflare, under [Cloudflare's privacy policy](https://www.cloudflare.com/privacypolicy/).
  While the tunnel starts, the program asks public DNS resolvers (1.1.1.1, 8.8.8.8, 9.9.9.9,
  208.67.222.222) whether the tunnel's address is ready.
- **Staying on your own network.** Start with `--lan-only` to keep everything on your local
  network.
- **Files on the PC.** The PC's certificate and session logs stay on the PC; the Windows zip
  keeps them in `%LOCALAPPDATA%\GoGoHarmoniYo`. To uninstall the zip, delete the game folder and
  that folder (see `README.txt` in the zip).

The Windows zip's `README.txt` repeats this notice, and the program prints a one-line summary
each time it starts.

## License

Code and docs are [MIT](LICENSE), matching digital-handbell. Original art, audio, models and
charts are [CC BY 4.0](LICENSES/CC-BY-4.0.txt); AI-generated assets are
[CC0 1.0](LICENSES/CC0-1.0.txt); third-party files keep their own licenses. Every file is mapped
with [REUSE](https://reuse.software) (`REUSE.toml`, `LICENSES/`); credits are in
[ATTRIBUTION.md](ATTRIBUTION.md) and dependencies in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Forks of third-party projects keep their own
licenses (e.g. YARG is LGPL-3.0-or-later) and live in separate repositories. See
[ADR-0008](docs/decisions/0008-assets-ip-and-attribution.md).
