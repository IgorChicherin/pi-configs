// Offline: execute the installed handler/shared capture seam, with no extension startup.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Fail closed if a test accidentally reaches a provider.
globalThis.fetch = () => { throw new Error('Network forbidden in offline tests'); };
const root = join(homedir(), '.pi/agent/npm/node_modules/pi-active-memory');
const require = createRequire(join(root, 'package.json'));
const { createJiti } = require('jiti');
const jiti = createJiti(import.meta.url);
const { DeferredSerialQueue } = await jiti.import(join(root, 'src/background-queue.ts'));
const { boundedContext } = await jiti.import(join(root, 'src/utils.ts'));
const { DEFAULT_CONFIG } = await jiti.import(join(root, 'src/config.ts'));
const { MemoryEngine } = await jiti.import(join(root, 'src/memory-engine.ts'));
const { JsonVectorStore } = await jiti.import(join(root, 'src/stores/json-store.ts'));
const source = await readFile(join(root, 'src/index.ts'), 'utf8');
// Evaluate the actual input registration, shared helper and command, not a copied implementation.
const start = source.indexOf('  pi.on("input",');
const end = source.indexOf('  pi.on("before_agent_start",', start);
assert(start >= 0 && end > start);
const build = new Function('pi', 'captureQueue', 'boundedContext', 'engine', 'config', `
  let generation = 1, paused = false, investigation, capturedCount = 0, lastError;
  const activity = undefined, setStatus = () => {};
  ${stripTypeScriptTypes(source.slice(start, end))}
  return { pause() { paused = true; }, invalidate() { generation++; }, count() { return capturedCount; } };
`);
function harness(capture = async () => 1, config = structuredClone(DEFAULT_CONFIG), initialized = true) {
  const commands = new Map(), events = new Map(), notices = [], calls = [];
  const queue = new DeferredSerialQueue();
  const state = build({ registerCommand: (name, value) => commands.set(name, value), on: (name, fn) => events.set(name, fn) },
    queue, boundedContext, initialized ? { capture: async (...args) => { calls.push(args); return capture(...args); } } : undefined, config);
  let entries = [];
  const ctx = { sessionManager: { buildContextEntries: () => entries }, ui: { notify: (...args) => notices.push(args) } };
  return { ...state, calls, notices, queue, ctx, setEntries(value) { entries = value; },
    remember: text => commands.get('remember').handler(text, ctx),
    input: text => events.get('input')({ source: 'interactive', text }, ctx) };
}
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const tick = () => new Promise(resolve => setImmediate(resolve));

const gate = deferred();
const success = harness(() => gate.promise);
let finished = false;
const pending = success.remember('  My keyboard is a Kinesis Advantage360.  ').then(() => { finished = true; });
await tick();
assert.equal(finished, false);
assert.deepEqual(success.notices, []);
gate.resolve(1);
await pending;
assert.equal(success.calls[0][0], 'My keyboard is a Kinesis Advantage360.');
assert.deepEqual(success.notices, [['Saved 1 memory record(s)', 'info']]);
assert.equal(success.count(), 1);

const zero = harness(async () => 0);
await zero.remember('A durable fact');
assert.match(zero.notices[0][0], /^Not saved: already present or rejected/);
const error = harness(async () => { throw new Error('synthetic disk failure'); });
await error.remember('A durable fact');
assert.match(error.notices[0][0], /^Save not confirmed: synthetic disk failure/);
assert.equal(error.notices[0][1], 'error');
assert.equal(error.count(), 0);
const empty = harness();
await empty.remember(' \n ');
assert.deepEqual(empty.notices, [['Usage: /remember <fact>', 'info']]);
assert.equal(empty.calls.length, 0);
for (const mode of ['uninitialized', 'plugin-disabled', 'capture-disabled']) {
  const config = structuredClone(DEFAULT_CONFIG);
  if (mode === 'plugin-disabled') config.enabled = false;
  if (mode === 'capture-disabled') config.capture.enabled = false;
  const h = harness(undefined, config, mode !== 'uninitialized');
  await h.remember('A durable fact');
  assert.match(h.notices[0][0], /^Not saved:.*disabled or not initialized/);
  assert.equal(h.calls.length, 0);
}
const paused = harness();
paused.pause();
paused.input('Automatic capture must stay paused');
await paused.remember('Explicit capture works while paused');
assert.equal(paused.calls.length, 1);
assert.equal(paused.count(), 1);

const first = deferred();
const serial = harness(text => text === 'automatic' ? first.promise : Promise.resolve(1));
serial.input('automatic');
await tick();
const queued = serial.remember('explicit');
await tick();
assert.deepEqual(serial.calls.map(c => c[0]), ['automatic']);
first.resolve(1);
await queued;
assert.deepEqual(serial.calls.map(c => c[0]), ['automatic', 'explicit']);
assert.equal(serial.count(), 2);

const snapshot = harness();
const entries = [{ type: 'message', message: { role: 'user', content: 'original context' } }];
snapshot.setEntries(entries);
const snapped = snapshot.remember('A durable fact');
snapshot.setEntries([{ type: 'message', message: { role: 'assistant', content: 'later context' } }]);
await snapped;
assert.equal(snapshot.calls[0][1], boundedContext(entries, DEFAULT_CONFIG.capture.contextCharacters));
const stale = harness();
const staleResult = stale.remember('Must not cross sessions');
stale.invalidate();
await staleResult;
assert.equal(stale.calls.length, 0);
assert.match(stale.notices[0][0], /session changed/);
const recovery = harness(async text => { if (text === 'bad') throw new Error('expected'); return 1; });
await Promise.all([recovery.remember('bad'), recovery.remember('good')]);
assert.equal(recovery.count(), 1);
assert.match(recovery.notices[1][0], /^Saved/);
console.log('PASS: actual handler and shared queue: success/await/zero/error/empty/disabled/pause/ordering/context/session/recovery');

const directory = await mkdtemp(join(tmpdir(), 'remember-offline-'));
try {
  const fact = 'My primary keyboard is a Kinesis Advantage360.';
  const responses = [
    { memories: [{ text: fact, kind: 'fact', scope: 'global', confidence: 1, evidence: fact }] },
    { accept: true },
  ];
  const storePath = join(directory, 'vectors.json');
  const store = new JsonVectorStore(storePath);
  const engine = new MemoryEngine(structuredClone(DEFAULT_CONFIG), store,
    { model: 'offline', embed: async texts => texts.map(() => [1, 0]) },
    { selectedModel: () => 'offline', json: async () => { assert(responses.length); return responses.shift(); } },
    'offline-project', 'offline-session', directory);
  const real = harness((...args) => engine.capture(...args));
  await real.remember(fact);
  assert.match(real.notices[0][0], /^Saved 1/);
  const persisted = JSON.parse(await readFile(storePath, 'utf8'));
  assert.equal(persisted.rows.length, 1);
  assert.equal(persisted.rows[0].record.source.actor, 'user');
  assert.equal(persisted.rows[0].record.source.userText, fact);
  assert.equal(persisted.rows[0].record.source.cause, 'explicit_user_statement');
  assert.equal(responses.length, 0);
  console.log('PASS: command -> real MemoryEngine -> temporary JSON persistence with user provenance (fake providers)');

  const patch = JSON.parse(await readFile(new URL('../patches/pi-active-memory-1.9.0-remember.json', import.meta.url), 'utf8'));
  const packageRoot = join(directory, 'package');
  await mkdir(join(packageRoot, 'src'), { recursive: true });
  const packageJson = join(packageRoot, 'package.json'), index = join(packageRoot, 'src/index.ts');
  const original = source.replace(patch.newText, patch.oldText);
  await writeFile(packageJson, JSON.stringify({ name: 'pi-active-memory', version: '1.9.0' }));
  await writeFile(index, original);
  const apply = () => execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/apply-active-memory-remember.mjs', import.meta.url)), packageRoot], { stdio: 'pipe' });
  apply();
  assert.equal(await readFile(index, 'utf8'), source);
  assert.equal(await readFile(`${index}.remember-1.9.0.bak`, 'utf8'), original);
  apply(); // Idempotent.
  await writeFile(index, `${original}\n// other local change\n`);
  assert.throws(apply, /Unexpected index.ts/);
  await writeFile(packageJson, JSON.stringify({ name: 'pi-active-memory', version: '1.9.1' }));
  assert.throws(apply, /requires pi-active-memory 1.9.0/);
  console.log('PASS: patch apply/backup/idempotence/source guard/version guard');
} finally {
  await rm(directory, { recursive: true, force: true });
}
