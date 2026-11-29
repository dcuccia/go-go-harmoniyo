// S9 end-to-end: no Node game host. The TV page hosts the session; the real S1 phone controller
// (mobile emulation, "Touch: on") joins it from the QR link through the local signalling relay and
// WebRTC data channels, gets a chart part, and taps every note of a short song; the game judges.
//   npm run build -w @gogoharmoniyo/s9 && node scripts/e2e.mjs [--song silent-night] [--diff easy] [--relay] [--shots]
// --origin=http://127.0.0.1:18961 runs against `npm run worker` (wrangler dev: the real Worker + Durable Object).
// --relay forces the phone↔TV path through a local TURN server (node-turn), like AP-isolated Wi-Fi.
// --demo runs the production demo routes in a local Wrangler Worker with a test TurnDemo Durable
// Object whose provider seam returns localhost credentials; --demo-fallback forces its relay path.
import { spawn, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const app = join(root, '..', '..', '..', 'apps', 's9');
const outDir = join(root, 'results');
mkdirSync(outDir, { recursive: true });
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const song = opt('song', 'silent-night');
const diff = opt('diff', 'easy');
const relay = argv.includes('--relay');
const unavailable = argv.includes('--trial-unavailable');
const demoUnavailable = argv.includes('--demo-unavailable');
const demoFallback = argv.includes('--demo-fallback');
const demoDisabled = argv.includes('--demo-disabled');
const demo = demoDisabled || demoUnavailable || demoFallback || argv.includes('--demo');
const fallback = unavailable || demoUnavailable || demoFallback || argv.includes('--trial-fallback');
const trial = unavailable || argv.includes('--trial') || argv.includes('--trial-fallback');
const shots = argv.includes('--shots');
const port = Number(opt('port', '18964'));
const turnPort = port + 1;
assert.ok(!(demo && trial), '--demo cannot be combined with --trial');
assert.ok(!(demo && relay), '--demo uses the fixture TURN server; do not combine it with --relay');
const room = trial ? 'T1234567890A' : relay ? 'E2ERLY' : 'E2E001';
const initialRoom = trial ? 'E2E001' : room;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --origin=<url>: use an already-running signalling service (`npm run worker`, i.e. wrangler dev).
const external = opt('origin', '');
assert.ok(!trial || (!external && !relay), 'the fake trial provider requires the local server and unforced ICE');
assert.ok(!demo || !external, 'the demo fixture requires the local Worker');
const base = external || `http://127.0.0.1:${port}`;
let serverLog = '';
let turnServer;
const workerState = demo ? mkdtempSync(join(app, 'dist', 'demo-e2e-')) : '';
let browser;
let workerProcess;

async function startLocal() {
    if (demoFallback) {
      const { default: Turn } = await import('node-turn');
      turnServer = new Turn({
        listeningPort: turnPort, listeningIps: ['127.0.0.1'], relayIps: ['127.0.0.1'],
        authMech: 'long-term', credentials: { s9: 's9-local' }, debugLevel: 'OFF',
      });
      turnServer.start();
    }
    const demoUntil = demoFallback ? 'ongoing' : new Date(Date.now() + 3600_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    assert.ok(!demo || process.env.npm_execpath, 'run demo E2E via npm run e2e');
    const envFile = demo ? join(workerState, '.env') : '';
    if (demo) writeFileSync(envFile, '');
  const args = demo
      ? [process.env.npm_execpath, 'run', 'wrangler', '--', 'dev', '--local', '--port', String(port),
        '--ip', '127.0.0.1', '--persist-to', workerState, '--env-file', envFile,
        ...(demoDisabled ? ['--config', 'wrangler.toml'] : [
          '--config', join(root, 'test', 'wrangler.demo.toml'), '--var', `S9_TURN_DEMO_UNTIL:${demoUntil}`,
          '--var', `S9_DEMO_TURN_PORT:${turnPort}`,
          ...(demoUnavailable ? ['--var', 'S9_DEMO_UNAVAILABLE:1'] : []),
        ])]
    : ['--import', 'tsx', 'server/dev-server.ts', '--port', String(port), '--host', '127.0.0.1', '--no-stun', ...(relay || fallback ? ['--turn-port', String(turnPort)] : [])];
  const p = workerProcess = spawn(process.execPath, args, {
    cwd: app,
      detached: demo && process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false' },
  });
    await new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error('Local S9 server did not start.')), 30000);
      const on = (d) => {
        serverLog += d.toString();
        if (demo ? /Ready on https?:\/\//.test(serverLog) : serverLog.includes('S9 dev server')) {
          clearTimeout(deadline);
          resolve();
        }
      };
      p.stdout.on('data', on);
      p.stderr.on('data', on);
      p.on('error', (err) => { clearTimeout(deadline); reject(err); });
      p.on('exit', (c) => { clearTimeout(deadline); reject(new Error(`dev server exited ${c}:\n${serverLog}`)); });
    });
}

function stopLocal() {
    if (workerProcess?.pid && demo && process.platform === 'win32') {
      // npm → Wrangler → workerd, not just the immediate child.
      const script = `$all = Get-CimInstance Win32_Process
        function Stop-Tree([int]$id) {
          $all | Where-Object ParentProcessId -eq $id | ForEach-Object { Stop-Tree $_.ProcessId }
          Stop-Process -Id $id -ErrorAction SilentlyContinue
          Wait-Process -Id $id -Timeout 3 -ErrorAction SilentlyContinue
        }
        Stop-Tree ${workerProcess.pid}`;
      const encoded = Buffer.from(script, 'utf16le').toString('base64');
      const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded]);
      if (result.status !== 0) console.warn('Could not fully stop the local Wrangler process tree.');
    } else if (workerProcess?.pid && demo) {
      try { process.kill(-workerProcess.pid, 'SIGTERM'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
    } else workerProcess?.kill();
    if (workerState) {
      try { rmSync(workerState, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 }); }
      catch (error) {
        if (error.code !== 'EBUSY' && error.code !== 'EPERM') throw error;
        console.warn('Local Wrangler state is still locked:', workerState);
      }
    }
}
async function check() {
  const errors = [];
  const demoRequests = [];
  const trackDemo = (page) => page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith('/turn-demo')) demoRequests.push({
      path: url.pathname,
      method: req.method(),
      authorization: req.headers().authorization ?? '',
    });
  });
  // TV page: hosts the session. ICE test switches are forwarded to phones through the QR link.
  const ice = relay ? `&turn=${encodeURIComponent(`turn:127.0.0.1:${turnPort}?transport=udp`)}&tu=s9&tc=s9-local&relay=1` : '&ice=none';
  const game = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const localIce = (page) => page.route('**/ice', (route) => route.fulfill({ json: { iceServers: [], turn: false } }));
  if (demo) {
    trackDemo(game);
    await localIce(game); // No public STUN traffic from this local verification.
  }
  const owner = 'a'.repeat(64);
  const hostTicket = 'b'.repeat(64);
  const invite = 'c'.repeat(64);
  const expiresAt = Date.now() + 120_000;
  const grants = [];
  const fakeTrial = async (route) => {
    const req = route.request();
    const auth = req.headers().authorization;
    assert.equal(req.method(), 'POST');
    if (req.url().endsWith('/turn-trial')) {
      assert.equal(auth, `Bearer ${owner}`);
      await route.fulfill({ status: 201, json: { room, hostTicket, invite, expiresAt } });
      return;
    }
    grants.push(auth);
    if (unavailable) {
      await route.fulfill({ status: 503, json: { error: 'relay-unavailable' } });
      return;
    }
    await route.fulfill({ json: {
      expiresAt,
      iceServers: [{ urls: `turn:127.0.0.1:${turnPort}?transport=udp`, username: 's9', credential: 's9-local' }],
    } });
  };
  if (trial) await game.route('**/turn-trial**', fakeTrial);
  await game.addInitScript(() => {
    window.__exitCalls = 0;
    window.Capacitor = { Plugins: { App: {
      addListener: (_, back) => { window.__capBack = back; },
      exitApp: async () => { window.__exitCalls++; },
    } } };
  });
  game.on('pageerror', (e) => errors.push(`game: ${e}`));
  const tvT0 = Date.now();
  const params = demo ? '' : `room=${initialRoom}${ice}&`;
  // Keep software rendering from swamping the headless runner's audio and WebRTC clocks.
  const quality = !shots && !argv.includes('--headed') ? '&bloom=0&particles=0&dpr=1' : '';
  await game.goto(`${base}/?${params}song=${song}&diff=${diff}&ringers=1&form=short&waitPhones=1&start=play&startDelay=3000${quality}`);
  if (trial) {
    await game.getByRole('button', { name: 'Relay trial…' }).click();
    await game.getByLabel('Relay trial owner key').fill(owner);
    await game.locator('#s9-badge form button').click();
    await game.waitForFunction(() => window.__s9host?.trialState === 'ready');
  }
  await game.waitForFunction((r) => window.__s9host?.signalState === 'open' &&
    (document.getElementById('join-url')?.textContent ?? '').includes('/c/?r='), null, { timeout: 20000 });
  const tvReadyMs = Date.now() - tvT0;
  const joinUrl = (await game.textContent('#join-url')).trim();
  const joinLink = new URL(joinUrl);
  const activeRoom = joinLink.searchParams.get('r');
  assert.ok(activeRoom, `join URL has no room: ${joinUrl}`);
  if (trial) {
    assert.equal(joinLink.search, `?r=${room}&trial=1`);
    assert.equal(joinLink.hash, `#invite=${invite}`);
  }
  if (demoDisabled) {
    assert.equal(joinLink.searchParams.has('demo'), false);
    assert.equal(joinLink.hash, '');
  } else if (demo) {
    assert.equal(joinLink.search, `?r=${activeRoom}&demo=1`);
    assert.match(joinLink.hash, /^#invite=[0-9a-f]{64}$/);
    if (demoFallback) {
      const open = await fetch(`${base}/turn-demo`, { method: 'POST', headers: { origin: base } });
      assert.equal(open.status, 201);
      const dormant = await open.json();
      const withoutHost = await fetch(`${base}/turn-demo/${dormant.room}/phone`, {
        method: 'POST', headers: { origin: base, authorization: `Bearer ${dormant.invite}` },
      });
      assert.equal(withoutHost.status, 401, 'a valid room capability cannot mint without an active host');
      const denied = await game.evaluate(async (r) => {
        const response = await fetch(`/turn-demo/${r}/phone`, {
          method: 'POST',
          headers: { authorization: `Bearer ${'0'.repeat(64)}` },
        });
        return { status: response.status, body: await response.json().catch(() => null) };
      }, activeRoom);
      assert.equal(denied.status, 401, 'demo grant rejects an invalid bearer');
    }
  }
  console.log(`TV hosting after ${tvReadyMs} ms`);

  // An Android remote may send centre with no KeyboardEvent.code; the app's Back callback
  // must pop the inner picker before closing a dialog or asking the shell to exit.
  await game.waitForFunction(() => document.querySelector('#seating .part'));
  if (trial) await game.locator('#btn-play').focus();
  await game.keyboard.press('ArrowDown');
  const centre = () => game.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
  const back = () => game.evaluate(() => window.__capBack());
  const focus = (selector) => game.locator(`${selector}:focus`).count();
  await centre(); // Round options
  await centre(); // Edit seating
  await centre(); // Pick a player for the first part
  assert.equal(await focus('#seating .picker'), 1, 'code-less centre opens the seating picker');
  await back();
  assert.equal(await focus('#seating .part'), 1, 'Back closes only the picker');
  await back();
  assert.equal(await focus('#edit-seating'), 1, 'Back restores the seating launcher');
  await back();
  assert.equal(await focus('#open-round'), 1, 'Back restores the lobby launcher');
  assert.equal(await game.evaluate(() => window.__exitCalls), 0, 'Back in a panel never exits');

  const phoneCtx = await browser.newContext({ ...devices['Pixel 7'] });
  const phone = await phoneCtx.newPage();
  if (demo) {
    trackDemo(phone);
    await localIce(phone);
  }
  if (trial) await phone.route('**/turn-trial**', fakeTrial);
  if (fallback) {
    // Disable candidate gathering only for the first (STUN-only) phone connection.
    await phone.addInitScript(() => {
      if (sessionStorage.getItem('allow-direct-for-retry')) return;
      const Peer = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Peer {
        constructor(config) {
          super(config?.iceTransportPolicy === 'all' ? { iceServers: [], iceTransportPolicy: 'relay' } : config);
        }
      };
    });
  }
  phone.on('pageerror', (e) => errors.push(`phone: ${e}`));
  const phoneT0 = Date.now();
  await phone.goto(joinUrl);
  assert.equal(await phone.locator('#bell-label').textContent(), '', 'no fallback pitch before a part is assigned');
  assert.equal(await phone.locator('#connection-target').textContent(), `TV room ${activeRoom}`);
  await phone.fill('#name', 'Pixel');
  await phone.tap('#start');
  await phone.waitForSelector('#main:not([hidden])');
  if (unavailable || demoUnavailable) {
    const notice = phone.getByText('Relay unavailable.', { exact: false });
    await notice.waitFor({ state: 'visible', timeout: 35000 });
    assert.ok(await phone.locator('#bell').isHidden(), 'the relay failure is not displayed as a playable note');
    assert.equal(await phone.evaluate(() => window.__s9?.route), undefined, 'a failed relay is never reported as the selected route');
    if (trial) assert.deepEqual(grants, [`Bearer ${invite}`]);
    if (demo) assert.ok(demoRequests.some(({ path, method }) =>
      method === 'POST' && path.startsWith(`/turn-demo/${activeRoom}/`)), 'demo fallback attempted its grant route');
    if (demoUnavailable) {
      await phone.evaluate(() => sessionStorage.setItem('allow-direct-for-retry', '1'));
      await phone.reload();
      await phone.fill('#name', 'Pixel');
      await phone.tap('#start');
      await phone.waitForFunction(() => window.__s9?.route === 'direct');
      assert.equal(demoRequests.filter(({ path }) => path === `/turn-demo/${activeRoom}/phone`).length, 1);
    }
    assert.deepEqual(errors, []);
    console.log('S9 E2E OK: relay unavailable recovery notice');
    return true;
  }
  await phone.tap('#tap-toggle');
  await phone.waitForFunction(() => window.__s9?.open !== undefined, null, { timeout: 20000 });
  const joinMs = Date.now() - phoneT0;
  await sleep(500);
  const timings = await phone.evaluate(() => window.__s9);
  if (trial) {
    assert.deepEqual(grants, fallback ? [`Bearer ${invite}`, `Bearer ${hostTicket}`] : [], 'only failed direct ICE requests protected grants');
    assert.equal(timings.route, fallback ? 'relay' : 'direct');
  }
  if (demo) {
    const grants = demoRequests.filter(({ path, method, authorization }) =>
      method === 'POST' && path.startsWith(`/turn-demo/${activeRoom}/`) &&
      authorization !== `Bearer ${'0'.repeat(64)}`);
    assert.deepEqual(grants.map(({ path }) => path), fallback ? [`/turn-demo/${activeRoom}/phone`, `/turn-demo/${activeRoom}/host`] : []);
    if (fallback) {
      assert.equal(grants[0].authorization, `Bearer ${new URLSearchParams(joinLink.hash.slice(1)).get('invite')}`);
      assert.notEqual(grants[1].authorization, grants[0].authorization, 'the QR never carries the host bearer');
    }
    assert.equal(timings.route, fallback ? 'relay' : 'direct');
  }
  console.log(`phone joined in ${joinMs} ms (page load → data channel open): ${JSON.stringify(timings)}`);

  // Assignment reaches the phone: zones in the chart's lane colours.
  await phone.waitForFunction(() => document.querySelectorAll('#zones .zone').length >= 2, null, { timeout: 20000 });
  await phone.locator('#connection[data-stage="ready"]').waitFor({ state: 'visible' });
  assert.ok(await phone.locator('#bell').isVisible(), 'the assigned bell is shown once the TV supplies the part');
  if (trial) assert.equal(await phone.locator('#main').getAttribute('data-s9-connection'), 'connected');
  if (demoDisabled) {
    assert.deepEqual(errors, []);
    console.log('S9 E2E OK: primary Worker with demo off joined directly and assigned bells');
    return true;
  }
  const zones = await phone.$$eval('#zones .zone', (els) => els.map((e) => e.querySelector('small')?.textContent ?? ''));
  console.log(`phone zones: ${zones.join(' ')}`);
  await game.waitForFunction(() => window.__i2?.session, null, { timeout: 30000 });
  const lanes = await game.evaluate(() => window.__i2.team.ringers[0].bells.map(({ id }) => id));
  assert.deepEqual(zones, lanes, 'zones follow TV lane order');
  if (diff === 'easy') {
    assert.equal(zones.length, 2);
    const [low, high] = await phone.locator('#zones .zone').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left));
    assert.ok(low < high, 'Easy puts the lower pitch on the left');
  }

  // Note schedule on the shared wall clock (both pages are in one browser on one PC).
  const plan = await game.evaluate(() => {
    const { team, session } = window.__i2;
    const r = team.ringers[0];
    const bellOf = new Map(r.bells.map((b) => [b.lane, b.id]));
    return r.noteIds.map((id) => {
      const n = team.chart.notes[id];
      return { epoch: performance.timeOrigin + session.perfAtSong(n.time), bell: bellOf.get(n.lane) };
    });
  });
  const zoneBox = {};
  for (const [i, id] of zones.entries()) zoneBox[id] = await phone.locator('#zones .zone').nth(i).boundingBox();
  const bellBox = await phone.locator('#bell').boundingBox();
  const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  let selected = null;
  console.log(`tapping ${plan.length} notes…`);
  for (const [k, n] of plan.entries()) {
    const lead = n.epoch - 230 - Date.now();
    if (lead > 0) await sleep(lead);
    if (zones.length > 1 && selected !== n.bell && zoneBox[n.bell]) {
      const c = center(zoneBox[n.bell]);
      await phone.touchscreen.tap(c.x, c.y);
      selected = n.bell;
    }
    if (shots && k === Math.floor(plan.length / 2)) {
      await phone.screenshot({ path: join(outDir, 's9-phone.png') });
      await game.screenshot({ path: join(outDir, 's9-tv.png') });
    }
    const wait = n.epoch - Date.now();
    if (wait > 0) await sleep(wait);
    const c = center(bellBox);
    await phone.touchscreen.tap(c.x, c.y);
  }
  // Snapshot the live phones when the song ends, before Back changes the screen or exits.
  const finished = await game.waitForFunction(() => {
    if (document.title !== 'I2_DONE') return false;
    const h = window.__s9host;
    const g = h.gestures;
    return {
      r: window.__i2Result,
      host: {
        stats: h.stats,
        phones: h.session.phones().map((d) => ({ name: d.name, route: d.route, path: d.path, joinMs: d.joinMs })),
        gestures: g.length,
        via: g.reduce((a, x) => ((a[x.via] = (a[x.via] ?? 0) + 1), a), {}),
        // Arrival latency on the host clock: receive time − the phone's synced source time.
        arrival: g.filter((x) => Number.isFinite(x.th)).map((x) => x.rx - x.th),
      },
    };
  }, null, { timeout: 120000, polling: 500 });
  const { r, host } = await finished.jsonValue();
  await finished.dispose();
  const arr = [...host.arrival].sort((a, b) => a - b);
  const q = (p) => (arr.length ? Math.round(arr[Math.min(arr.length - 1, Math.floor(p * arr.length))] * 100) / 100 : null);
  const p = r.players[0];
  const hit = p.perfect + p.great + p.good;
  const summary = {
    when: new Date().toISOString(),
    browser: `${browser.browserType().name()} ${browser.version()}`,
    relay,
    demo,
    demoFallback,
    song,
    diff,
    tvReadyMs,
    joinMs,
    phoneTimings: timings,
    zones,
    notes: p.notes,
    hit,
    perfect: p.perfect,
    miss: p.miss,
    strays: p.strays,
    offsetMs: p.offsetMs,
    input: r.hgp.input,
    host: { ...host, arrival: undefined, arrivalMs: { n: arr.length, p50: q(0.5), p95: q(0.95), max: q(0.999) } },
    errors,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (!argv.includes('--no-report') && !trial && !demo) writeFileSync(join(outDir, `e2e${external ? '-worker' : ''}${relay ? '-relay' : ''}.json`), JSON.stringify({ ...summary, signal: external || 'dev-server' }, null, 2));
  const routeOk = host.phones[0]?.route === (relay || fallback ? 'relay' : 'direct');
  const ok = hit / p.notes >= 0.8 && errors.length === 0 && routeOk;
  if (!routeOk) console.log(`unexpected route at song completion: ${JSON.stringify(host.phones)}`);
  if (!ok) return false;

  assert.equal(await focus('#btn-again'), 1, 'Results focuses Play again');
  assert.equal(await game.textContent('#btn-again'), 'Play again');
  assert.match(await game.textContent('#res-difficulty'), new RegExp(diff.replace('-', ' '), 'i'));
  await game.keyboard.press('ArrowRight');
  assert.equal(await focus('#res-change-difficulty'), 1, 'remote moves from Play again to Change difficulty');
  await centre();
  assert.equal(await focus('#sel-diff'), 1, 'remote opens the difficulty choices');
  await back();
  assert.equal(await focus('#res-change-difficulty'), 1, 'Back from the difficulty picker restores Results focus');
  await game.keyboard.press('ArrowRight');
  await centre();
  assert.equal(await game.locator('#song-picker').isVisible(), true);
  await back();
  assert.equal(await focus('#res-choose-song'), 1, 'Back from the song picker restores Results focus');
  const phoneId = await game.evaluate(() => window.__i2.seats[0]);
  await back();
  assert.equal(await focus('#btn-play'), 1, 'Back from results restores Play');
  assert.deepEqual(await game.evaluate(() => ({ room: window.__i2.link.info.joinUrl, seat: window.__i2.seats[0] })), { room: joinUrl, seat: phoneId });
  assert.equal(await phone.locator('#main').isVisible(), true, 'Back keeps the joined controller open');
  await centre();
  const started = () => window.__i2.session && document.title !== 'I2_DONE';
  await game.waitForFunction(() => window.__i2.session || document.querySelector('#reconnect-round').open);
  if (await game.locator('#reconnect-round').isVisible()) {
    // The local TURN fixture may briefly lose the controller after the song. Wait for the same
    // seat to reconnect, then commit again; rejoining alone must not start a round.
    assert.equal(await focus('#wait-reconnect'), 1);
    await game.waitForFunction(() => document.querySelector('#wait-reconnect').textContent === 'Play');
    assert.equal(await game.evaluate(() => window.__i2.session), null);
    assert.deepEqual(await game.evaluate(() => ({ room: window.__i2.link.info.joinUrl, seat: window.__i2.seats[0] })), { room: joinUrl, seat: phoneId });
    await centre();
  }
  await game.waitForFunction(started);
  await back();
  assert.equal(await focus('#end-round .primary'), 1, 'live Back confirms and defaults to Keep playing');
  await centre();
  assert.equal(await game.locator('#hud').isVisible(), true, 'Keep playing leaves the round live');
  await back();
  await game.keyboard.press('ArrowDown');
  await centre();
  assert.equal(await focus('#btn-play'), 1, 'End round restores Play focus');
  assert.equal(await game.evaluate(() => window.__exitCalls), 0, 'Back from results never exits');
  await back();
  assert.equal(await game.evaluate(() => window.__exitCalls), 1, 'Back exits only at the top-level lobby');
  assert.deepEqual(errors, []);
  return true;
}
let ok;
try {
  if (!external) await startLocal();
  if (demo) {
    const [mode, publicIce] = await Promise.all(['turn-demo', 'ice'].map(async (path) => {
      const response = await fetch(`${base}/${path}`, { signal: AbortSignal.timeout(3000) });
      assert.equal(response.status, 200);
      return response.json();
    }));
    assert.equal(mode.enabled, !demoDisabled);
    assert.deepEqual(publicIce, { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478'] }], turn: false });
  }
  browser = await chromium.launch({
    channel: opt('channel', 'chrome'),
    headless: !argv.includes('--headed'),
    args: ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--enable-unsafe-swiftshader'],
  });
  ok = await check();
} catch (error) {
  if (demo) console.error(serverLog);
  throw error;
} finally {
  await browser?.close();
  turnServer?.stop?.();
  stopLocal();
}
if (!unavailable && !demoUnavailable) {
  console.log(ok ? 'S9 E2E OK' : 'S9 E2E FAILED');
}
process.exit(ok ? 0 : 1);
